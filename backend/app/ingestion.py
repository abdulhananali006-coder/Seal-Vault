"""Document ingestion pipeline: extract -> segment -> embed -> persist -> anchor."""

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

from app.chain import anchor_record_on_chain
from app.chunking import chunk_blocks
from app.config import MAX_UPLOAD_SIZE_BYTES
from app.db import STORAGE_DIR, get_connection
from app.embeddings import embed_documents
from app.extraction import extract_blocks
from app.ids import generate_record_id

MAX_TOKENS = 500
OVERLAP = 50


def ingest_document(
    title: str,
    domain_tag: str,
    revision: str,
    data: bytes,
    original_filename: str,
    description: str = "",
    created_by: str = "",
    record_uid: str | None = None,
) -> dict:
    conn = get_connection()
    assigned_uid = record_uid or generate_record_id()

    if not data:
        return {
            "record_uid": assigned_uid,
            "ingest_state": "failed",
            "chunk_count": 0,
            "sha256_digest": "",
            "chain_status": "unanchored",
            "error": "The uploaded file is empty.",
            "skipped": False,
        }
    if len(data) > MAX_UPLOAD_SIZE_BYTES:
        mb = len(data) / (1024 * 1024)
        limit_mb = MAX_UPLOAD_SIZE_BYTES / (1024 * 1024)
        return {
            "record_uid": assigned_uid,
            "ingest_state": "failed",
            "chunk_count": 0,
            "sha256_digest": "",
            "chain_status": "unanchored",
            "error": f"File is {mb:.1f} MB, which exceeds the {limit_mb:.0f} MB limit.",
            "skipped": False,
        }

    sha256_digest = hashlib.sha256(data).hexdigest()

    existing = conn.execute(
        "SELECT sha256_digest, ingest_state, chunk_count FROM artifacts WHERE record_uid = ?",
        (assigned_uid,),
    ).fetchone()
    if (
        existing
        and existing["sha256_digest"] == sha256_digest
        and existing["ingest_state"] == "indexed"
    ):
        return {
            "record_uid": assigned_uid,
            "ingest_state": "indexed",
            "chunk_count": existing["chunk_count"],
            "sha256_digest": sha256_digest,
            "chain_status": "unanchored",
            "skipped": True,
        }

    duplicate = conn.execute(
        "SELECT record_uid, title FROM artifacts "
        "WHERE sha256_digest = ? AND ingest_state = 'indexed' AND record_uid != ?",
        (sha256_digest, assigned_uid),
    ).fetchone()
    if duplicate:
        return {
            "record_uid": assigned_uid,
            "ingest_state": "duplicate",
            "chunk_count": 0,
            "sha256_digest": sha256_digest,
            "chain_status": "unanchored",
            "existing_record_uid": duplicate["record_uid"],
            "existing_title": duplicate["title"],
            "error": (
                f"This exact file is already registered as "
                f"{duplicate['title']} ({duplicate['record_uid']})."
            ),
            "skipped": False,
        }

    ext = Path(original_filename).suffix.lower()
    storage_uri = STORAGE_DIR / f"{assigned_uid}{ext}"
    storage_uri.write_bytes(data)
    now = datetime.now(timezone.utc).isoformat()

    conn.execute(
        """
        INSERT INTO artifacts (
            record_uid, title, domain_tag, revision, sha256_digest,
            original_filename, storage_uri, ingest_state, error,
            chunk_count, created_at, description, created_by, byte_size
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, 'processing', NULL, 0, ?, ?, ?, ?)
        ON CONFLICT(record_uid) DO UPDATE SET
            title=excluded.title,
            domain_tag=excluded.domain_tag,
            revision=excluded.revision,
            sha256_digest=excluded.sha256_digest,
            original_filename=excluded.original_filename,
            storage_uri=excluded.storage_uri,
            ingest_state='processing',
            error=NULL,
            created_at=excluded.created_at,
            description=excluded.description,
            created_by=excluded.created_by,
            byte_size=excluded.byte_size
        """,
        (
            assigned_uid,
            title,
            domain_tag,
            revision,
            sha256_digest,
            original_filename,
            str(storage_uri),
            now,
            description,
            created_by,
            len(data),
        ),
    )
    conn.execute("DELETE FROM text_segments WHERE record_uid = ?", (assigned_uid,))
    conn.commit()

    try:
        blocks = extract_blocks(data, original_filename)
        pieces = chunk_blocks(blocks, MAX_TOKENS, OVERLAP)
        if not pieces:
            raise ValueError("No extractable text found in document")

        embeddings = embed_documents([p.text for p in pieces])

        for idx, (piece, embedding) in enumerate(zip(pieces, embeddings), start=1):
            conn.execute(
                """
                INSERT INTO text_segments (
                    record_uid, segment_code, page_num, section_heading,
                    line_range, text, embedding_json, segment_sha256
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    assigned_uid,
                    f"SEG-{idx:04d}",
                    piece.page_num,
                    piece.section_heading,
                    piece.line_range,
                    piece.text,
                    json.dumps(embedding),
                    piece.segment_sha256,
                ),
            )

        anchor = anchor_record_on_chain(
            assigned_uid,
            revision,
            sha256_digest,
            supersede=(existing is not None),
        )

        conn.execute(
            "UPDATE artifacts SET ingest_state = 'indexed', chunk_count = ? WHERE record_uid = ?",
            (len(pieces), assigned_uid),
        )
        note = (
            "Indexed & anchored on-chain"
            if anchor.get("anchored")
            else "Indexed into SealVault (unanchored)"
        )
        conn.execute(
            """
            INSERT INTO artifact_revisions (
                record_uid, revision, sha256_digest, byte_size, created_at, note,
                chain_tx_hash, block_number, chain_id, contract_address
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                assigned_uid,
                revision,
                sha256_digest,
                len(data),
                now,
                note,
                anchor.get("chain_tx_hash"),
                anchor.get("block_number"),
                anchor.get("chain_id"),
                anchor.get("contract_address"),
            ),
        )
        conn.commit()
        return {
            "record_uid": assigned_uid,
            "ingest_state": "indexed",
            "chunk_count": len(pieces),
            "sha256_digest": sha256_digest,
            "chain_status": anchor.get("status", "unanchored"),
            "chain_tx_hash": anchor.get("chain_tx_hash"),
            "block_number": anchor.get("block_number"),
            "chain_id": anchor.get("chain_id"),
            "contract_address": anchor.get("contract_address"),
            "skipped": False,
        }
    except Exception as exc:
        conn.execute(
            "UPDATE artifacts SET ingest_state = 'failed', error = ? WHERE record_uid = ?",
            (str(exc), assigned_uid),
        )
        conn.commit()
        return {
            "record_uid": assigned_uid,
            "ingest_state": "failed",
            "chunk_count": 0,
            "sha256_digest": sha256_digest,
            "chain_status": "unanchored",
            "error": str(exc),
            "skipped": False,
        }


def anchor_existing_record(record_uid: str) -> dict:
    """Anchor an already-indexed record on RecordRegistry and record tx metadata."""
    conn = get_connection()
    row = conn.execute(
        "SELECT record_uid, revision, sha256_digest, byte_size, ingest_state "
        "FROM artifacts WHERE record_uid = ?",
        (record_uid,),
    ).fetchone()
    if not row:
        raise ValueError(f"Unknown record: {record_uid}")
    if row["ingest_state"] != "indexed":
        raise ValueError(f"Record {record_uid} must be indexed before anchoring.")

    anchor = anchor_record_on_chain(
        row["record_uid"],
        row["revision"],
        row["sha256_digest"],
        supersede=False,
    )
    if anchor.get("chain_tx_hash"):
        latest_rev = conn.execute(
            "SELECT id FROM artifact_revisions WHERE record_uid = ? ORDER BY id DESC LIMIT 1",
            (record_uid,),
        ).fetchone()
        if latest_rev:
            conn.execute(
                """
                UPDATE artifact_revisions
                SET chain_tx_hash = ?, block_number = ?, chain_id = ?, contract_address = ?,
                    note = 'Anchored on-chain'
                WHERE id = ?
                """,
                (
                    anchor["chain_tx_hash"],
                    anchor["block_number"],
                    anchor["chain_id"],
                    anchor["contract_address"],
                    latest_rev["id"],
                ),
            )
            conn.commit()
    return anchor


def reindex_document(record_uid: str) -> dict:
    conn = get_connection()
    row = conn.execute(
        "SELECT title, domain_tag, revision, storage_uri, original_filename, "
        "description, created_by FROM artifacts WHERE record_uid = ?",
        (record_uid,),
    ).fetchone()
    if not row:
        raise ValueError(f"Unknown record: {record_uid}")
    data = Path(row["storage_uri"]).read_bytes()
    return ingest_document(
        title=row["title"],
        domain_tag=row["domain_tag"],
        revision=row["revision"],
        data=data,
        original_filename=row["original_filename"],
        description=row["description"],
        created_by=row["created_by"],
        record_uid=record_uid,
    )


def delete_document(record_uid: str) -> bool:
    conn = get_connection()
    row = conn.execute(
        "SELECT storage_uri FROM artifacts WHERE record_uid = ?",
        (record_uid,),
    ).fetchone()
    cur = conn.execute("DELETE FROM artifacts WHERE record_uid = ?", (record_uid,))
    conn.commit()
    if row:
        Path(row["storage_uri"]).unlink(missing_ok=True)
    return cur.rowcount > 0


def get_revision_history(record_uid: str) -> list[dict]:
    conn = get_connection()
    rows = conn.execute(
        """
        SELECT revision, sha256_digest, byte_size, created_at, note,
               chain_tx_hash, block_number, chain_id, contract_address
        FROM artifact_revisions
        WHERE record_uid = ?
        ORDER BY id ASC
        """,
        (record_uid,),
    ).fetchall()
    return [dict(row) for row in rows]
