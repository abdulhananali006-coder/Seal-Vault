"""File-level, segment-level, and on-chain integrity verification."""

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

from app.chain import verify_record_on_chain
from app.chunking import chunk_blocks
from app.config import CHAIN_REQUIRED
from app.db import get_connection
from app.extraction import extract_blocks
from app.ids import generate_check_id

MAX_TOKENS = 500
OVERLAP = 50


def _detect_changed_segments(
    record_uid: str,
    file_bytes: bytes,
    original_filename: str,
) -> list[str]:
    conn = get_connection()
    stored_rows = conn.execute(
        "SELECT segment_code, segment_sha256 FROM text_segments "
        "WHERE record_uid = ? ORDER BY id ASC",
        (record_uid,),
    ).fetchall()
    if not stored_rows:
        return []

    try:
        blocks = extract_blocks(file_bytes, original_filename)
        current_pieces = chunk_blocks(blocks, MAX_TOKENS, OVERLAP)
    except Exception:
        return [r["segment_code"] for r in stored_rows]

    current_hashes = {p.segment_sha256 for p in current_pieces}
    changed: list[str] = []
    for idx, row in enumerate(stored_rows):
        stored_hash = row["segment_sha256"]
        positional_match = (
            idx < len(current_pieces) and current_pieces[idx].segment_sha256 == stored_hash
        )
        if not positional_match and stored_hash not in current_hashes:
            changed.append(row["segment_code"])
    return changed


def _latest_chain_tx(record_uid: str) -> dict:
    conn = get_connection()
    row = conn.execute(
        """
        SELECT chain_tx_hash, block_number, chain_id, contract_address
        FROM artifact_revisions
        WHERE record_uid = ? AND chain_tx_hash IS NOT NULL
        ORDER BY id DESC
        LIMIT 1
        """,
        (record_uid,),
    ).fetchone()
    if not row:
        return {
            "chain_tx_hash": None,
            "block_number": None,
            "chain_id": None,
            "contract_address": None,
        }
    return dict(row)


def verify_record(record_uid: str, persist: bool = True) -> dict:
    conn = get_connection()
    row = conn.execute(
        "SELECT title, revision, sha256_digest, storage_uri, original_filename "
        "FROM artifacts WHERE record_uid = ?",
        (record_uid,),
    ).fetchone()
    checked_at = datetime.now(timezone.utc).isoformat()
    check_uid = generate_check_id()

    if not row:
        return {
            "check_uid": check_uid,
            "record_uid": record_uid,
            "record_title": "",
            "revision": "",
            "expected_hash": "",
            "computed_hash": "",
            "status": "unknown",
            "changed_segments": [],
            "checked_at": checked_at,
            "chain_status": "unconfigured",
            "on_chain_hash": None,
            "chain_tx_hash": None,
            "block_number": None,
            "chain_id": None,
            "contract_address": None,
        }

    file_path = Path(row["storage_uri"])
    expected_hash = row["sha256_digest"]
    tx_meta = _latest_chain_tx(record_uid)

    if not file_path.exists():
        computed_hash = ""
        status = "unknown"
        changed_segments: list[str] = []
        chain_verif = {
            "chain_status": "unconfigured",
            "on_chain_hash": None,
            "chain_id": tx_meta["chain_id"],
            "contract_address": tx_meta["contract_address"],
        }
    else:
        file_bytes = file_path.read_bytes()
        computed_hash = hashlib.sha256(file_bytes).hexdigest()
        chain_verif = verify_record_on_chain(record_uid, computed_hash)

        local_match = computed_hash == expected_hash
        on_chain_anchored = bool(chain_verif.get("anchored"))
        on_chain_match = chain_verif.get("on_chain_match")

        if not local_match or (on_chain_anchored and on_chain_match is False):
            status = "modified"
            changed_segments = _detect_changed_segments(
                record_uid, file_bytes, row["original_filename"]
            )
        elif CHAIN_REQUIRED and chain_verif.get("chain_status") in (
            "unconfigured",
            "unanchored",
            "unavailable",
        ):
            status = "unknown"
            changed_segments = []
        else:
            status = "verified"
            changed_segments = []

    result = {
        "check_uid": check_uid,
        "record_uid": record_uid,
        "record_title": row["title"],
        "revision": row["revision"],
        "expected_hash": expected_hash,
        "computed_hash": computed_hash,
        "status": status,
        "changed_segments": changed_segments,
        "checked_at": checked_at,
        "chain_status": chain_verif.get("chain_status", "unconfigured"),
        "on_chain_hash": chain_verif.get("on_chain_hash"),
        "chain_tx_hash": tx_meta["chain_tx_hash"],
        "block_number": tx_meta["block_number"],
        "chain_id": chain_verif.get("chain_id") or tx_meta["chain_id"],
        "contract_address": chain_verif.get("contract_address") or tx_meta["contract_address"],
    }

    if persist:
        conn.execute(
            """
            INSERT INTO integrity_checks (
                check_uid, record_uid, record_title, revision,
                expected_hash, computed_hash, status, changed_segments, checked_at,
                chain_status, on_chain_hash, chain_tx_hash, block_number, chain_id, contract_address
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                check_uid,
                record_uid,
                row["title"],
                row["revision"],
                expected_hash,
                computed_hash,
                status,
                json.dumps(changed_segments),
                checked_at,
                result["chain_status"],
                result["on_chain_hash"],
                result["chain_tx_hash"],
                result["block_number"],
                result["chain_id"],
                result["contract_address"],
            ),
        )
        conn.commit()

    return result


def verify_records(record_uids: list[str], persist: bool = True) -> dict[str, dict]:
    return {uid: verify_record(uid, persist=persist) for uid in dict.fromkeys(record_uids)}


def list_modified_records() -> list[dict]:
    """Indexed artifacts currently failing their integrity check (non-persisting scan)."""
    conn = get_connection()
    rows = conn.execute(
        "SELECT record_uid, title, domain_tag, revision FROM artifacts WHERE ingest_state = 'indexed'"
    ).fetchall()
    modified = []
    for row in rows:
        check = verify_record(row["record_uid"], persist=False)
        if check["status"] == "modified":
            modified.append({**dict(row), "changed_segments": check["changed_segments"]})
    return modified


def list_integrity_checks(limit: int = 50) -> list[dict]:
    conn = get_connection()
    rows = conn.execute(
        """
        SELECT check_uid, record_uid, record_title, revision,
               expected_hash, computed_hash, status, changed_segments, checked_at,
               chain_status, on_chain_hash, chain_tx_hash, block_number, chain_id, contract_address
        FROM integrity_checks
        ORDER BY id DESC
        LIMIT ?
        """,
        (limit,),
    ).fetchall()
    out = []
    for row in rows:
        item = dict(row)
        item["changed_segments"] = json.loads(item.get("changed_segments") or "[]")
        out.append(item)
    return out
