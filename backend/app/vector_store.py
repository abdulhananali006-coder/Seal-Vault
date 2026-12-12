"""Vectorized cosine + lexical hybrid search over text_segments."""

import json
import re
from dataclasses import dataclass

import numpy as np

from app.config import HYBRID_KEYWORD_WEIGHT, HYBRID_VECTOR_WEIGHT
from app.db import get_connection

_STOPWORDS = {
    "a", "an", "the", "is", "are", "was", "were", "be", "been", "of", "to",
    "in", "on", "for", "and", "or", "what", "which", "who", "how", "do",
    "does", "did", "i", "my", "me", "with", "as", "that", "this", "it",
    "must", "can", "from", "by", "at", "within",
}


@dataclass
class ScoredSegment:
    score: float
    vector_score: float
    keyword_score: float
    record_uid: str
    record_title: str
    revision: str
    page_num: int | None
    section_heading: str
    line_range: str
    segment_code: str
    text: str


def _significant_terms(question: str) -> list[str]:
    return [w for w in re.findall(r"[a-z0-9]+", question.lower()) if w not in _STOPWORDS]


def _lexical_score(terms: list[str], text: str, heading: str, title: str) -> float:
    if not terms:
        return 0.0
    haystack = f"{title} {heading} {text}".lower()
    hits = sum(1 for t in terms if t in haystack)
    return hits / len(terms)


def search(
    query_embedding: list[float],
    top_k: int = 4,
    question: str = "",
) -> list[ScoredSegment]:
    conn = get_connection()
    rows = conn.execute(
        """
        SELECT s.record_uid, s.segment_code, s.page_num, s.section_heading,
               s.line_range, s.text, s.embedding_json,
               a.title AS record_title, a.revision
        FROM text_segments s
        JOIN artifacts a ON a.record_uid = s.record_uid
        WHERE a.ingest_state = 'indexed'
        """
    ).fetchall()
    if not rows:
        return []

    q = np.asarray(query_embedding, dtype=np.float32)
    q_norm = float(np.linalg.norm(q))
    matrix = np.asarray([json.loads(r["embedding_json"]) for r in rows], dtype=np.float32)
    if q_norm > 0:
        row_norms = np.linalg.norm(matrix, axis=1) * q_norm
        safe_norms = np.where(row_norms > 0, row_norms, 1.0)
        cosines = (matrix @ q) / safe_norms
        cosines = np.where(row_norms > 0, cosines, 0.0)
    else:
        cosines = np.zeros(len(rows), dtype=np.float32)

    terms = _significant_terms(question) if question else []
    total_w = HYBRID_VECTOR_WEIGHT + HYBRID_KEYWORD_WEIGHT
    vw = HYBRID_VECTOR_WEIGHT / total_w if total_w > 0 else 1.0
    kw = HYBRID_KEYWORD_WEIGHT / total_w if total_w > 0 else 0.0

    scored: list[ScoredSegment] = []
    for row, vec_s in zip(rows, cosines.tolist()):
        lex_s = _lexical_score(terms, row["text"], row["section_heading"], row["record_title"]) if terms else 0.0
        hybrid = (vw * vec_s + kw * lex_s) if terms else vec_s
        scored.append(
            ScoredSegment(
                score=float(hybrid),
                vector_score=float(vec_s),
                keyword_score=float(lex_s),
                record_uid=row["record_uid"],
                record_title=row["record_title"],
                revision=row["revision"],
                page_num=row["page_num"],
                section_heading=row["section_heading"],
                line_range=row["line_range"],
                segment_code=row["segment_code"],
                text=row["text"],
            )
        )
    scored.sort(key=lambda s: s.score, reverse=True)
    return scored[:top_k]


def keyword_search(question: str, top_k: int = 4) -> list[ScoredSegment]:
    terms = _significant_terms(question)
    if not terms:
        return []

    conn = get_connection()
    rows = conn.execute(
        """
        SELECT s.record_uid, s.segment_code, s.page_num, s.section_heading,
               s.line_range, s.text,
               a.title AS record_title, a.revision
        FROM text_segments s
        JOIN artifacts a ON a.record_uid = s.record_uid
        WHERE a.ingest_state = 'indexed'
        """
    ).fetchall()

    scored: list[ScoredSegment] = []
    for row in rows:
        lex_s = _lexical_score(terms, row["text"], row["section_heading"], row["record_title"])
        if lex_s == 0.0:
            continue
        scored.append(
            ScoredSegment(
                score=lex_s,
                vector_score=0.0,
                keyword_score=lex_s,
                record_uid=row["record_uid"],
                record_title=row["record_title"],
                revision=row["revision"],
                page_num=row["page_num"],
                section_heading=row["section_heading"],
                line_range=row["line_range"],
                segment_code=row["segment_code"],
                text=row["text"],
            )
        )
    scored.sort(key=lambda s: s.score, reverse=True)
    return scored[:top_k]
