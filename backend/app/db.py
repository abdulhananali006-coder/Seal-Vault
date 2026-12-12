"""SQLite storage for SealVault artifacts, revisions, text segments, and audit logs."""

import sqlite3
import threading
from pathlib import Path

from app.config import VAULT_DB_PATH, VAULT_STORAGE_DIR

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
DATA_DIR.mkdir(exist_ok=True)
DB_PATH = Path(VAULT_DB_PATH) if VAULT_DB_PATH else DATA_DIR / "vault.db"
DB_PATH.parent.mkdir(parents=True, exist_ok=True)

STORAGE_DIR = (
    Path(VAULT_STORAGE_DIR)
    if VAULT_STORAGE_DIR
    else Path(__file__).resolve().parent.parent / "storage"
)
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

_local = threading.local()


def get_connection() -> sqlite3.Connection:
    conn = getattr(_local, "conn", None)
    if conn is None:
        conn = sqlite3.connect(DB_PATH, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute("PRAGMA journal_mode = WAL")
        conn.execute("PRAGMA busy_timeout = 5000")
        _local.conn = conn
    return conn


def init_db() -> None:
    conn = get_connection()
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS artifacts (
            record_uid TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            domain_tag TEXT NOT NULL,
            revision TEXT NOT NULL,
            sha256_digest TEXT NOT NULL,
            original_filename TEXT NOT NULL,
            storage_uri TEXT NOT NULL,
            ingest_state TEXT NOT NULL DEFAULT 'processing',
            error TEXT,
            chunk_count INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            created_by TEXT NOT NULL DEFAULT '',
            byte_size INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS artifact_revisions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            record_uid TEXT NOT NULL REFERENCES artifacts(record_uid) ON DELETE CASCADE,
            revision TEXT NOT NULL,
            sha256_digest TEXT NOT NULL,
            byte_size INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            note TEXT NOT NULL DEFAULT '',
            chain_tx_hash TEXT,
            block_number INTEGER,
            chain_id INTEGER,
            contract_address TEXT
        );

        CREATE INDEX IF NOT EXISTS idx_artifact_revisions_uid
            ON artifact_revisions(record_uid);

        CREATE TABLE IF NOT EXISTS text_segments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            record_uid TEXT NOT NULL REFERENCES artifacts(record_uid) ON DELETE CASCADE,
            segment_code TEXT NOT NULL,
            page_num INTEGER,
            section_heading TEXT NOT NULL DEFAULT '',
            line_range TEXT NOT NULL DEFAULT '',
            text TEXT NOT NULL,
            embedding_json TEXT NOT NULL,
            segment_sha256 TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_text_segments_uid
            ON text_segments(record_uid);

        CREATE TABLE IF NOT EXISTS query_audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp TEXT NOT NULL,
            question TEXT NOT NULL,
            status TEXT NOT NULL,
            flag_reason TEXT,
            sources_used TEXT,
            provider_used TEXT
        );

        CREATE TABLE IF NOT EXISTS integrity_checks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            check_uid TEXT NOT NULL UNIQUE,
            record_uid TEXT NOT NULL REFERENCES artifacts(record_uid) ON DELETE CASCADE,
            record_title TEXT NOT NULL,
            revision TEXT NOT NULL,
            expected_hash TEXT NOT NULL,
            computed_hash TEXT NOT NULL,
            status TEXT NOT NULL,
            changed_segments TEXT NOT NULL DEFAULT '[]',
            checked_at TEXT NOT NULL,
            chain_status TEXT NOT NULL DEFAULT 'unconfigured',
            on_chain_hash TEXT,
            chain_tx_hash TEXT,
            block_number INTEGER,
            chain_id INTEGER,
            contract_address TEXT
        );

        CREATE INDEX IF NOT EXISTS idx_integrity_checks_uid
            ON integrity_checks(record_uid);
        """
    )
    _migrate_columns(
        conn,
        "artifact_revisions",
        {"contract_address": "ALTER TABLE artifact_revisions ADD COLUMN contract_address TEXT"},
    )
    _migrate_columns(
        conn,
        "integrity_checks",
        {
            "chain_status": "ALTER TABLE integrity_checks ADD COLUMN chain_status TEXT NOT NULL DEFAULT 'unconfigured'",
            "on_chain_hash": "ALTER TABLE integrity_checks ADD COLUMN on_chain_hash TEXT",
            "chain_tx_hash": "ALTER TABLE integrity_checks ADD COLUMN chain_tx_hash TEXT",
            "block_number": "ALTER TABLE integrity_checks ADD COLUMN block_number INTEGER",
            "chain_id": "ALTER TABLE integrity_checks ADD COLUMN chain_id INTEGER",
            "contract_address": "ALTER TABLE integrity_checks ADD COLUMN contract_address TEXT",
        },
    )
    conn.commit()


def _migrate_columns(conn: sqlite3.Connection, table: str, statements: dict[str, str]) -> None:
    existing = {row["name"] for row in conn.execute(f"PRAGMA table_info({table})")}
    for col, stmt in statements.items():
        if col not in existing:
            conn.execute(stmt)
