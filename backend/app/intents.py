"""Platform-state questions answered directly from SealVault database/verification data."""

import re

from app.db import get_connection
from app.verification import list_modified_records

_MODIFIED_DOCS_RE = re.compile(
    r"(which|what)\s+(documents?|records?|sops?)\s+(have\s+been\s+|are\s+)?(modified|tampered|changed)",
    re.I,
)
_DOC_COUNT_RE = re.compile(
    r"how\s+many\s+(documents?|records?|sops?)\s+(are\s+there|do\s+(we|you)\s+have|are\s+(indexed|registered|uploaded))?",
    re.I,
)
_VERIFICATION_HOWTO_RE = re.compile(
    r"how\s+(does|do)\s+(the\s+)?(verification|integrity\s+check|blockchain)\s+work",
    re.I,
)


def handle_platform_intent(question: str) -> str | None:
    """Returns a direct answer string if this is a platform question, else None."""
    q = question.strip()

    if _MODIFIED_DOCS_RE.search(q):
        modified = list_modified_records()
        if not modified:
            return "No indexed records currently fail their integrity check — all are Verified."
        names = ", ".join(f"{d['title']} ({d['record_uid']})" for d in modified)
        return f"{len(modified)} record(s) have failed their integrity check (Modified): {names}."

    if _DOC_COUNT_RE.search(q):
        conn = get_connection()
        total = conn.execute("SELECT COUNT(*) AS n FROM artifacts").fetchone()["n"]
        indexed = conn.execute(
            "SELECT COUNT(*) AS n FROM artifacts WHERE ingest_state = 'indexed'"
        ).fetchone()["n"]
        return (
            f"SealVault currently has {total} registered record(s), "
            f"{indexed} of which are indexed and searchable by Evidence Copilot."
        )

    if _VERIFICATION_HOWTO_RE.search(q):
        return (
            "Each record's SHA-256 fingerprint and per-segment hashes are recorded at registration. "
            "Verification re-computes the file SHA-256 on disk and checks individual segments: "
            "an exact match means Verified, while any change flags Modified and identifies altered segments."
        )

    return None
