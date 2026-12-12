"""Query audit logging for the SealVault Evidence Copilot."""

import json
from datetime import datetime, timezone

from app.db import get_connection


def log_query(
    question: str,
    status: str,
    flag_reason: str | None = None,
    sources_used: list[str] | None = None,
    provider_used: str | None = None,
) -> None:
    conn = get_connection()
    conn.execute(
        """
        INSERT INTO query_audit_logs (timestamp, question, status, flag_reason, sources_used, provider_used)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (
            datetime.now(timezone.utc).isoformat(),
            question[:1000],
            status,
            flag_reason,
            json.dumps(sources_used or []),
            provider_used,
        ),
    )
    conn.commit()


_FLAGGED_STATUSES = ("invalid", "blocked", "out_of_scope", "insufficient_evidence", "error")


def recent_flags(limit: int = 50) -> list[dict]:
    conn = get_connection()
    placeholders = ",".join("?" for _ in _FLAGGED_STATUSES)
    rows = conn.execute(
        f"""
        SELECT timestamp, question, status, flag_reason, sources_used, provider_used
        FROM query_audit_logs
        WHERE status IN ({placeholders}) OR (flag_reason IS NOT NULL AND flag_reason != '')
        ORDER BY id DESC
        LIMIT ?
        """,
        (*_FLAGGED_STATUSES, limit),
    ).fetchall()
    out = []
    for row in rows:
        item = dict(row)
        item["sources_used"] = json.loads(item.get("sources_used") or "[]")
        out.append(item)
    return out
