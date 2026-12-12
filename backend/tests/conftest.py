"""Shared pytest fixtures providing isolated SQLite vault.db and storage dirs."""

import sys
from pathlib import Path

import pytest

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app import db, ingestion


def _close_thread_conn() -> None:
    conn = getattr(db._local, "conn", None)
    if conn is not None:
        conn.close()
        db._local.conn = None


@pytest.fixture()
def isolated_vault(tmp_path, monkeypatch):
    """Redirect DB_PATH and STORAGE_DIR to a clean temporary directory per test."""
    _close_thread_conn()
    test_db = tmp_path / "vault.db"
    test_storage = tmp_path / "storage"
    test_storage.mkdir(parents=True, exist_ok=True)

    monkeypatch.setattr(db, "DB_PATH", test_db)
    monkeypatch.setattr(db, "STORAGE_DIR", test_storage)
    monkeypatch.setattr(ingestion, "STORAGE_DIR", test_storage)
    db.init_db()

    yield {"db_path": test_db, "storage_dir": test_storage}

    _close_thread_conn()
