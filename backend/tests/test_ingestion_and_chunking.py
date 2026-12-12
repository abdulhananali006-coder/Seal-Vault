"""Unit and integration tests for extraction, chunking, and ingestion."""

import hashlib

import pytest

from app import config, ingestion
from app.chunking import chunk_blocks, chunk_text
from app.db import get_connection
from app.extraction import extract_blocks


def test_extract_txt_preserves_null_page_and_line_ranges():
    sample = (
        "Purpose. This SOP defines calibration intervals.\n\n"
        "Acceptance tolerances. Micropipettes must perform within 1.0% accuracy.\n"
        "Balances must meet 0.1 mg repeatability."
    ).encode("utf-8")

    blocks = extract_blocks(sample, "Equipment_Calibration_SOP.txt")
    assert len(blocks) == 2
    assert all(b.page_num is None for b in blocks)
    assert blocks[0].section_heading == "Purpose"
    assert blocks[0].line_range == "1-1"
    assert blocks[1].section_heading == "Acceptance tolerances"
    assert blocks[1].line_range == "3-4"


def test_extract_rejects_unsupported_or_empty():
    with pytest.raises(ValueError, match="Unsupported file type"):
        extract_blocks(b"hello", "archive.zip")

    with pytest.raises(ValueError, match="No readable text"):
        extract_blocks(b"   \n\n  ", "empty.txt")


def test_chunk_text_respects_max_tokens_and_overlap():
    s1 = "First sentence has six words here."
    s2 = "Second sentence also has six words."
    s3 = "Third sentence adds six more words."
    text = f"{s1} {s2} {s3}"

    chunks = chunk_text(text, max_tokens=12, overlap=3)
    assert len(chunks) >= 2
    assert all(len(c.split()) <= 12 for c in chunks)
    # Trailing overlap words from chunk 0 should appear at start of chunk 1.
    tail = chunks[0].split()[-3:]
    assert chunks[1].split()[:3] == tail


def test_chunk_blocks_computes_segment_sha256():
    sample = b"Purpose. Keep reagents between 2 C and 8 C."
    blocks = extract_blocks(sample, "Clinical_Trial_Protocol.txt")
    pieces = chunk_blocks(blocks, max_tokens=500, overlap=50)
    assert len(pieces) == 1
    expected_digest = hashlib.sha256(pieces[0].text.encode("utf-8")).hexdigest()
    assert pieces[0].segment_sha256 == expected_digest


def test_ingest_document_hashes_persists_and_rejects_duplicates(
    isolated_vault, monkeypatch
):
    monkeypatch.setattr(
        ingestion,
        "embed_documents",
        lambda texts: [[1.0, 0.0, 0.0] for _ in texts],
    )

    data = b"Purpose. Biosafety Level 2 containment rules."
    res = ingestion.ingest_document(
        title="Biosafety_Manual.txt",
        domain_tag="Biosafety",
        revision="3.1",
        data=data,
        original_filename="Biosafety_Manual.txt",
        created_by="QA Lead",
    )

    assert res["ingest_state"] == "indexed"
    assert res["record_uid"].startswith("REC-")
    assert res["chunk_count"] == 1
    assert res["sha256_digest"] == hashlib.sha256(data).hexdigest()
    assert res["chain_status"] == "unanchored"

    conn = get_connection()
    seg = conn.execute(
        "SELECT segment_code, page_num, section_heading, segment_sha256 "
        "FROM text_segments WHERE record_uid = ?",
        (res["record_uid"],),
    ).fetchone()
    assert seg["segment_code"] == "SEG-0001"
    assert seg["page_num"] is None
    assert seg["section_heading"] == "Purpose"
    assert len(seg["segment_sha256"]) == 64

    # Idempotent re-ingest with same record_uid & bytes
    same = ingestion.ingest_document(
        title="Biosafety_Manual.txt",
        domain_tag="Biosafety",
        revision="3.1",
        data=data,
        original_filename="Biosafety_Manual.txt",
        record_uid=res["record_uid"],
    )
    assert same["skipped"] is True

    # Duplicate bytes under a fresh record_uid are rejected
    dup = ingestion.ingest_document(
        title="Duplicate_Copy.txt",
        domain_tag="Biosafety",
        revision="3.1",
        data=data,
        original_filename="Duplicate_Copy.txt",
    )
    assert dup["ingest_state"] == "duplicate"
    assert dup["existing_record_uid"] == res["record_uid"]


def test_ingest_rejects_empty_and_oversized_files(isolated_vault, monkeypatch):
    empty = ingestion.ingest_document(
        title="Empty.txt",
        domain_tag="General",
        revision="1.0",
        data=b"",
        original_filename="Empty.txt",
    )
    assert empty["ingest_state"] == "failed"

    monkeypatch.setattr(ingestion, "MAX_UPLOAD_SIZE_BYTES", 10)
    oversized = ingestion.ingest_document(
        title="Big.txt",
        domain_tag="General",
        revision="1.0",
        data=b"0123456789ABCDEF",
        original_filename="Big.txt",
    )
    assert oversized["ingest_state"] == "failed"
    assert "exceeds" in oversized["error"]
    assert config.MAX_UPLOAD_SIZE_BYTES > 0
