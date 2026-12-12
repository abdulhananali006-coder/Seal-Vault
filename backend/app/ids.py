"""Server-side identifier helpers for SealVault."""

import secrets
import time

_CROCKFORD32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"


def _short_ulid(prefix: str) -> str:
    ms = int(time.time() * 1000)
    ts_chars = []
    for _ in range(8):
        ts_chars.append(_CROCKFORD32[ms & 31])
        ms >>= 5
    rand_bits = secrets.randbits(20)
    rand_chars = [_CROCKFORD32[(rand_bits >> (5 * i)) & 31] for i in range(4)]
    return f"{prefix}-{''.join(reversed(ts_chars))}{''.join(rand_chars)}"


def generate_record_id() -> str:
    """Generate a server-side REC-<short-ulid> record identifier."""
    return _short_ulid("REC")


def generate_check_id() -> str:
    """Generate a server-side CHK-<short-ulid> integrity check identifier."""
    return _short_ulid("CHK")
