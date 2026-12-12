"""Centralized, env-driven configuration for SealVault."""

import os

TOP_K = int(os.getenv("TOP_K", "4"))

# Cosine similarity floor a segment must clear to qualify semantically.
RELEVANCE_THRESHOLD = float(os.getenv("RELEVANCE_THRESHOLD", "0.60"))

# Hybrid scoring weights (vector cosine + lexical overlap) and per-record diversity cap.
HYBRID_VECTOR_WEIGHT = float(os.getenv("HYBRID_VECTOR_WEIGHT", "0.75"))
HYBRID_KEYWORD_WEIGHT = float(os.getenv("HYBRID_KEYWORD_WEIGHT", "0.25"))
MAX_SEGMENTS_PER_RECORD = int(os.getenv("MAX_SEGMENTS_PER_RECORD", "2"))

# Verification status and RAG retrieval are independent by default so Modified
# records stay searchable and are surfaced with explicit tamper warnings.
EXCLUDE_MODIFIED_SOURCES = os.getenv("EXCLUDE_MODIFIED_SOURCES", "false").lower() in (
    "1",
    "true",
    "yes",
)

MAX_QUESTION_LENGTH = int(os.getenv("MAX_QUESTION_LENGTH", "500"))
QUERY_RATE_LIMIT = os.getenv("QUERY_RATE_LIMIT", "30/minute")

LLM_TIMEOUT_SECONDS = int(os.getenv("LLM_TIMEOUT_SECONDS", "20"))
LLM_TEMPERATURE = float(os.getenv("LLM_TEMPERATURE", "0.2"))
LLM_MAX_OUTPUT_TOKENS = int(os.getenv("LLM_MAX_OUTPUT_TOKENS", "800"))

MAX_UPLOAD_SIZE_MB = int(os.getenv("MAX_UPLOAD_SIZE_MB", "20"))
MAX_UPLOAD_SIZE_BYTES = MAX_UPLOAD_SIZE_MB * 1024 * 1024

# Optional overrides for SQLite DB and stored artifact directory (helpful for tests/deployments).
VAULT_DB_PATH = os.getenv("VAULT_DB_PATH", "").strip()
VAULT_STORAGE_DIR = os.getenv("VAULT_STORAGE_DIR", "").strip()

# --- On-chain RecordRegistry integration ---
CHAIN_RPC_URL = os.getenv("CHAIN_RPC_URL", "").strip()
CONTRACT_ADDRESS = os.getenv("CONTRACT_ADDRESS", "").strip()
SIGNER_PRIVATE_KEY = os.getenv("SIGNER_PRIVATE_KEY", "").strip()
CHAIN_ID = int(os.getenv("CHAIN_ID", "0"))
CHAIN_REQUIRED = os.getenv("CHAIN_REQUIRED", "false").lower() in ("1", "true", "yes")
CHAIN_TX_TIMEOUT_SECONDS = int(os.getenv("CHAIN_TX_TIMEOUT_SECONDS", "30"))
