"""Tests for file-level, segment-level, and on-chain tamper verification."""

from pathlib import Path

from app import ingestion, verification
from app.db import get_connection


def _seed_two_segment_record(monkeypatch) -> tuple[str, Path]:
    monkeypatch.setattr(
        ingestion,
        "embed_documents",
        lambda texts: [[0.5, 0.5, 0.0] for _ in texts],
    )
    monkeypatch.setattr(ingestion, "MAX_TOKENS", 12)
    monkeypatch.setattr(ingestion, "OVERLAP", 0)

    content = (
        "Calibration schedule. Balances require formal external calibration every six months.\n\n"
        "Out of tolerance. Failing instruments must be quarantined within forty eight hours."
    ).encode("utf-8")

    res = ingestion.ingest_document(
        title="Equipment_Calibration_SOP.txt",
        domain_tag="Calibration",
        revision="1.4",
        data=content,
        original_filename="Equipment_Calibration_SOP.txt",
    )
    row = get_connection().execute(
        "SELECT storage_uri FROM artifacts WHERE record_uid = ?",
        (res["record_uid"],),
    ).fetchone()
    return res["record_uid"], Path(row["storage_uri"])


def test_verify_record_persists_clean_and_tampered_checks(
    isolated_vault, monkeypatch
):
    uid, file_path = _seed_two_segment_record(monkeypatch)

    clean = verification.verify_record(uid, persist=True)
    assert clean["status"] == "verified"
    assert clean["chain_status"] == "unconfigured"
    assert clean["changed_segments"] == []
    assert clean["check_uid"].startswith("CHK-")

    # Tamper only the second section on disk
    original = file_path.read_text(encoding="utf-8")
    tampered = original.replace("forty eight hours", "ninety six hours")
    assert tampered != original
    file_path.write_text(tampered, encoding="utf-8")

    bad = verification.verify_record(uid, persist=True)
    assert bad["status"] == "modified"
    assert bad["computed_hash"] != bad["expected_hash"]
    assert "SEG-0002" in bad["changed_segments"]
    assert "SEG-0001" not in bad["changed_segments"]

    checks = verification.list_integrity_checks(limit=10)
    assert len(checks) == 2
    assert checks[0]["check_uid"] == bad["check_uid"]
    assert checks[0]["changed_segments"] == ["SEG-0002"]


def test_verify_missing_file_returns_unknown(isolated_vault, monkeypatch):
    uid, file_path = _seed_two_segment_record(monkeypatch)
    file_path.unlink()

    res = verification.verify_record(uid, persist=True)
    assert res["status"] == "unknown"
    assert res["computed_hash"] == ""


def test_verify_handles_unanchored_vs_on_chain_mismatch(
    isolated_vault, monkeypatch
):
    uid, _ = _seed_two_segment_record(monkeypatch)

    # 1. Unanchored chain with CHAIN_REQUIRED=False remains locally verified
    monkeypatch.setattr(
        verification,
        "verify_record_on_chain",
        lambda _uid, _hash: {
            "chain_status": "unanchored",
            "anchored": False,
            "on_chain_hash": None,
            "on_chain_match": None,
            "chain_id": 31337,
            "contract_address": "0x1111111111111111111111111111111111111111",
        },
    )
    unanchored = verification.verify_record(uid, persist=False)
    assert unanchored["status"] == "verified"
    assert unanchored["chain_status"] == "unanchored"

    # 2. When CHAIN_REQUIRED=True, unanchored cannot pass as verified
    monkeypatch.setattr(verification, "CHAIN_REQUIRED", True)
    req = verification.verify_record(uid, persist=False)
    assert req["status"] == "unknown"

    # 3. Even if local SQLite matched disk, an on-chain mismatch flags modified
    monkeypatch.setattr(verification, "CHAIN_REQUIRED", False)
    monkeypatch.setattr(
        verification,
        "verify_record_on_chain",
        lambda _uid, _hash: {
            "chain_status": "mismatch",
            "anchored": True,
            "on_chain_hash": "a" * 64,
            "on_chain_match": False,
            "chain_id": 31337,
            "contract_address": "0x1111111111111111111111111111111111111111",
        },
    )
    mismatch = verification.verify_record(uid, persist=True)
    assert mismatch["status"] == "modified"
    assert mismatch["chain_status"] == "mismatch"
    assert mismatch["on_chain_hash"] == "a" * 64
