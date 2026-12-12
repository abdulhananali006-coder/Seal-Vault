"""Heading, paragraph, and sentence-aware text chunking with overlap."""

import hashlib
import re
from dataclasses import dataclass

from app.extraction import ExtractedBlock


@dataclass
class SegmentPiece:
    page_num: int | None
    section_heading: str
    line_range: str
    text: str
    segment_sha256: str


_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+")


def _word_count(text: str) -> int:
    return len(text.split())


def _split_long_unit(unit: str, max_tokens: int, overlap: int) -> list[str]:
    """Split a single long unit at sentence boundaries, falling back to words."""
    sentences = [s.strip() for s in _SENTENCE_SPLIT_RE.split(unit.strip()) if s.strip()]
    if len(sentences) <= 1 and _word_count(unit) > max_tokens:
        words = unit.split()
        step = max(1, max_tokens - min(overlap, max_tokens - 1))
        out = []
        start = 0
        while start < len(words):
            end = min(start + max_tokens, len(words))
            out.append(" ".join(words[start:end]))
            if end == len(words):
                break
            start += step
        return out

    chunks: list[str] = []
    cur: list[str] = []
    cur_words = 0
    for sent in sentences:
        sw = _word_count(sent)
        if sw > max_tokens:
            if cur:
                chunks.append(" ".join(cur))
                cur, cur_words = [], 0
            chunks.extend(_split_long_unit(sent, max_tokens, overlap))
            continue
        if cur and cur_words + sw > max_tokens:
            chunks.append(" ".join(cur))
            # Retain trailing overlap words into the next chunk
            if overlap > 0:
                tail_words = " ".join(cur).split()[-overlap:]
                cur = [" ".join(tail_words)] if tail_words else []
                cur_words = len(tail_words)
            else:
                cur, cur_words = [], 0
        cur.append(sent)
        cur_words += sw
    if cur:
        chunks.append(" ".join(cur))
    return chunks


def chunk_text(text: str, max_tokens: int = 500, overlap: int = 50) -> list[str]:
    """Recursively split text (\n\n -> \n -> sentence -> word) with bounded overlap."""
    cleaned = text.strip()
    if not cleaned:
        return []
    if _word_count(cleaned) <= max_tokens:
        return [re.sub(r"\s+", " ", cleaned)]

    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", cleaned) if p.strip()]
    units: list[str] = []
    for p in paragraphs:
        if _word_count(p) <= max_tokens:
            units.append(re.sub(r"\s+", " ", p))
        else:
            lines = [ln.strip() for ln in p.splitlines() if ln.strip()]
            for ln in lines:
                if _word_count(ln) <= max_tokens:
                    units.append(ln)
                else:
                    units.extend(_split_long_unit(ln, max_tokens, overlap))

    chunks: list[str] = []
    cur: list[str] = []
    cur_words = 0
    for unit in units:
        uw = _word_count(unit)
        if cur and cur_words + uw > max_tokens:
            joined = " ".join(cur).strip()
            if joined:
                chunks.append(joined)
            if overlap > 0:
                tail_words = joined.split()[-overlap:]
                cur = [" ".join(tail_words)] if tail_words else []
                cur_words = len(tail_words)
            else:
                cur, cur_words = [], 0
        cur.append(unit)
        cur_words += uw
    if cur:
        joined = " ".join(cur).strip()
        if joined:
            chunks.append(joined)
    return chunks


def chunk_blocks(
    blocks: list[ExtractedBlock],
    max_tokens: int = 500,
    overlap: int = 50,
) -> list[SegmentPiece]:
    """Merge adjacent small blocks sharing the same page/section or split large ones."""
    pieces: list[SegmentPiece] = []
    if not blocks:
        return pieces

    # Group consecutive non-paginated or same-page blocks sharing a section heading
    # when combined size stays within max_tokens, preserving line ranges cleanly.
    grouped: list[ExtractedBlock] = []
    for blk in blocks:
        if (
            grouped
            and grouped[-1].page_num == blk.page_num
            and grouped[-1].section_heading == blk.section_heading
            and _word_count(grouped[-1].text) + _word_count(blk.text) <= max_tokens
        ):
            prev = grouped[-1]
            merged_range = _merge_line_ranges(prev.line_range, blk.line_range)
            grouped[-1] = ExtractedBlock(
                page_num=prev.page_num,
                section_heading=prev.section_heading,
                line_range=merged_range,
                text=f"{prev.text}\n\n{blk.text}",
            )
        else:
            grouped.append(blk)

    for blk in grouped:
        for seg_text in chunk_text(blk.text, max_tokens=max_tokens, overlap=overlap):
            digest = hashlib.sha256(seg_text.encode("utf-8")).hexdigest()
            pieces.append(
                SegmentPiece(
                    page_num=blk.page_num,
                    section_heading=blk.section_heading,
                    line_range=blk.line_range,
                    text=seg_text,
                    segment_sha256=digest,
                )
            )
    return pieces


def _merge_line_ranges(first: str, second: str) -> str:
    if not first:
        return second
    if not second or first == second:
        return first
    if "-" in first and "-" in second:
        start = first.split("-")[0]
        end = second.split("-")[-1]
        return f"{start}-{end}"
    return f"{first}..{second}"
