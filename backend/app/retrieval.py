"""Hybrid retrieval and integrity enrichment for SealVault Evidence Copilot."""

from app.config import (
    EXCLUDE_MODIFIED_SOURCES,
    MAX_SEGMENTS_PER_RECORD,
    RELEVANCE_THRESHOLD,
    TOP_K,
)
from app.embeddings import embed_query
from app.schemas import RetrievedSegment
from app.vector_store import ScoredSegment, keyword_search, search
from app.verification import verify_records


def _apply_diversity_cap(
    candidates: list[ScoredSegment],
    limit: int,
    cap_per_record: int,
) -> list[ScoredSegment]:
    if cap_per_record <= 0:
        return candidates[:limit]

    selected: list[ScoredSegment] = []
    overflow: list[ScoredSegment] = []
    counts: dict[str, int] = {}

    for seg in candidates:
        n = counts.get(seg.record_uid, 0)
        if n < cap_per_record:
            selected.append(seg)
            counts[seg.record_uid] = n + 1
        else:
            overflow.append(seg)
        if len(selected) >= limit:
            return selected

    for seg in overflow:
        if len(selected) >= limit:
            break
        selected.append(seg)
    return selected


def retrieve_context(
    question: str,
    top_k: int = TOP_K,
) -> tuple[list[RetrievedSegment], list[str], float]:
    """Returns (usable_segments, excluded_modified_record_uids, best_score)."""
    query_embedding = embed_query(question)
    candidates = search(query_embedding, top_k=max(top_k * 4, 12), question=question)
    best_score = max((c.vector_score for c in candidates), default=0.0)

    relevant = [
        c
        for c in candidates
        if c.vector_score >= RELEVANCE_THRESHOLD or c.keyword_score >= 0.5
    ]

    if not relevant:
        kw_hits = keyword_search(question, top_k=top_k)
        relevant = kw_hits
        if kw_hits:
            best_score = max(best_score, RELEVANCE_THRESHOLD)

    relevant = _apply_diversity_cap(relevant, limit=top_k * 2, cap_per_record=MAX_SEGMENTS_PER_RECORD)

    checks = verify_records([c.record_uid for c in relevant], persist=True)
    excluded_uids: list[str] = []
    usable: list[ScoredSegment] = []
    for seg in relevant:
        verif = checks.get(seg.record_uid, {})
        status = verif.get("status", "unknown")
        if EXCLUDE_MODIFIED_SOURCES and status == "modified":
            if seg.record_uid not in excluded_uids:
                excluded_uids.append(seg.record_uid)
            continue
        usable.append(seg)

    usable = usable[:top_k]

    return (
        [
            RetrievedSegment(
                record_uid=seg.record_uid,
                record_title=seg.record_title,
                revision=seg.revision,
                page_num=seg.page_num,
                section_heading=seg.section_heading,
                line_range=seg.line_range,
                segment_code=seg.segment_code,
                text=seg.text,
                verification_status=checks.get(seg.record_uid, {}).get("status", "unknown"),
                changed_segments=checks.get(seg.record_uid, {}).get("changed_segments", []),
                score=seg.score,
                vector_score=seg.vector_score,
                keyword_score=seg.keyword_score,
            )
            for seg in usable
        ],
        excluded_uids,
        best_score,
    )
