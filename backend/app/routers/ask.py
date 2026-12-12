"""Evidence Copilot query endpoint (/api/v1/chat/query)."""

import re

from fastapi import APIRouter, Request

from app.config import QUERY_RATE_LIMIT
from app.db import get_connection
from app.intents import handle_platform_intent
from app.llm_client import LLMError, generate_answer
from app.prompts import INSUFFICIENT_EVIDENCE_MESSAGE, OUT_OF_SCOPE_MESSAGE
from app.querylog import log_query
from app.rate_limit import limiter
from app.retrieval import retrieve_context
from app.schemas import QueryRequest, QueryResponse, RetrievedSegment, SourceCitation
from app.security import check_question

router = APIRouter()


def _is_cited(seg: RetrievedSegment, answer: str) -> bool:
    """Require an exact segment_code token match paired with record title or UID."""
    if not seg.segment_code:
        return False
    code_match = re.search(rf"\b{re.escape(seg.segment_code)}\b", answer)
    if not code_match:
        return False
    return seg.record_title in answer or seg.record_uid in answer


def _cited_segments(segments: list[RetrievedSegment], answer: str) -> list[RetrievedSegment]:
    return [s for s in segments if _is_cited(s, answer)]


def _digest_map(record_uids: list[str]) -> dict[str, str]:
    if not record_uids:
        return {}
    conn = get_connection()
    placeholders = ",".join("?" for _ in record_uids)
    rows = conn.execute(
        f"SELECT record_uid, sha256_digest FROM artifacts WHERE record_uid IN ({placeholders})",
        tuple(record_uids),
    ).fetchall()
    return {r["record_uid"]: r["sha256_digest"] for r in rows}


@router.post("/chat/query", response_model=QueryResponse)
@limiter.limit(QUERY_RATE_LIMIT)
def ask(request: Request, payload: QueryRequest) -> QueryResponse:
    question = payload.question

    # 1. Input gatekeeping: empty / oversized / prompt injection.
    check = check_question(question)
    if check.status == "invalid":
        log_query(question, "invalid", check.reason)
        return QueryResponse(
            status="invalid",
            answer=check.reason or "Your question could not be processed.",
            sources=[],
        )
    if check.status == "blocked":
        log_query(question, "blocked", check.reason)
        return QueryResponse(status="blocked", answer=OUT_OF_SCOPE_MESSAGE, sources=[])

    # 2. Platform intents answered directly from SQLite/verification state.
    platform_answer = handle_platform_intent(question)
    if platform_answer is not None:
        log_query(question, "ok", provider_used="platform")
        return QueryResponse(
            status="ok",
            answer=platform_answer,
            sources=[],
            provider_used="platform",
        )

    # 3. Hybrid retrieval + integrity verification.
    segments, excluded_modified_uids, _best_score = retrieve_context(question)
    if not segments:
        reason = (
            f"{len(excluded_modified_uids)} candidate record(s) excluded as Modified"
            if excluded_modified_uids
            else "no segment cleared the relevance threshold"
        )
        log_query(question, "out_of_scope", reason)
        return QueryResponse(status="out_of_scope", answer=OUT_OF_SCOPE_MESSAGE, sources=[])

    # 4. LLM generation (Gemini primary, Grok fallback).
    try:
        answer_text, provider_used = generate_answer(question, segments)
    except LLMError as exc:
        log_query(question, "error", str(exc))
        return QueryResponse(
            status="error",
            answer="The Evidence Copilot service is busy right now. Please try again in a moment.",
            sources=[],
        )

    # 5. Refusal post-checks & strict segment-level citation validation.
    normalized = answer_text.strip()
    if OUT_OF_SCOPE_MESSAGE in normalized:
        log_query(question, "out_of_scope", "model refusal", provider_used=provider_used)
        return QueryResponse(
            status="out_of_scope",
            answer=OUT_OF_SCOPE_MESSAGE,
            sources=[],
            provider_used=provider_used,
        )
    if INSUFFICIENT_EVIDENCE_MESSAGE in normalized:
        log_query(
            question,
            "insufficient_evidence",
            "model refusal",
            provider_used=provider_used,
        )
        return QueryResponse(
            status="insufficient_evidence",
            answer=INSUFFICIENT_EVIDENCE_MESSAGE,
            sources=[],
            provider_used=provider_used,
        )

    used = _cited_segments(segments, answer_text)
    digests = _digest_map(list({s.record_uid for s in used}))
    sources = [
        SourceCitation(
            record_uid=s.record_uid,
            title=s.record_title,
            revision=s.revision,
            page_num=s.page_num,
            section_heading=s.section_heading,
            line_range=s.line_range,
            segment_code=s.segment_code,
            verification_status=s.verification_status,
            segment_tampered=(s.segment_code in s.changed_segments),
            sha256_digest=digests.get(s.record_uid, ""),
            score=round(s.score, 4),
            vector_score=round(s.vector_score, 4),
            keyword_score=round(s.keyword_score, 4),
            excerpt=s.text,
        )
        for s in used
    ]

    tampered_flag = (
        "cited modified source"
        if any(src.verification_status == "modified" for src in sources)
        else None
    )
    log_query(
        question,
        "ok",
        flag_reason=tampered_flag,
        sources_used=[s.record_uid for s in sources],
        provider_used=provider_used,
    )
    return QueryResponse(
        status="ok",
        answer=answer_text,
        sources=sources,
        provider_used=provider_used,
    )
