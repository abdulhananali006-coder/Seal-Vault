"""Pydantic models for SealVault API endpoints (consistent snake_case)."""

from typing import Optional

from pydantic import BaseModel


class RevisionInfo(BaseModel):
    revision: str
    sha256_digest: str
    byte_size: int
    created_at: str
    note: str = ""
    chain_tx_hash: Optional[str] = None
    block_number: Optional[int] = None
    chain_id: Optional[int] = None
    contract_address: Optional[str] = None


class RecordDetail(BaseModel):
    record_uid: str
    title: str
    domain_tag: str
    revision: str
    ingest_state: str  # processing | indexed | failed
    error: Optional[str] = None
    chunk_count: int
    created_at: str
    description: str = ""
    created_by: str = ""
    byte_size: int
    sha256_digest: str
    verification_status: str  # verified | modified | unknown
    changed_segments: list[str] = []
    chain_status: str = "unconfigured"
    on_chain_hash: Optional[str] = None
    chain_tx_hash: Optional[str] = None
    block_number: Optional[int] = None
    chain_id: Optional[int] = None
    contract_address: Optional[str] = None
    revisions: list[RevisionInfo] = []


class IngestResponse(BaseModel):
    record_uid: str
    ingest_state: str  # indexed | failed | duplicate
    chunk_count: int = 0
    sha256_digest: str = ""
    chain_status: str = "unanchored"
    chain_tx_hash: Optional[str] = None
    block_number: Optional[int] = None
    chain_id: Optional[int] = None
    contract_address: Optional[str] = None
    error: Optional[str] = None
    existing_record_uid: Optional[str] = None
    existing_title: Optional[str] = None
    skipped: bool = False


class IntegrityCheckItem(BaseModel):
    check_uid: str
    record_uid: str
    record_title: str
    revision: str
    expected_hash: str
    computed_hash: str
    status: str  # verified | modified | unknown
    changed_segments: list[str] = []
    checked_at: str
    chain_status: str = "unconfigured"
    on_chain_hash: Optional[str] = None
    chain_tx_hash: Optional[str] = None
    block_number: Optional[int] = None
    chain_id: Optional[int] = None
    contract_address: Optional[str] = None


class ChainConfigStatus(BaseModel):
    configured: bool
    can_write: bool
    rpc_url: str
    contract_address: str
    chain_id: Optional[int] = None
    chain_required: bool


class RetrievedSegment(BaseModel):
    """A single segment handed to the LLM as grounding context."""

    record_uid: str
    record_title: str
    revision: Optional[str] = None
    page_num: Optional[int] = None
    section_heading: str = ""
    line_range: str = ""
    segment_code: str
    text: str
    verification_status: str = "unknown"
    changed_segments: list[str] = []
    score: float = 0.0
    vector_score: float = 0.0
    keyword_score: float = 0.0


class SourceCitation(BaseModel):
    """A validated source citation returned alongside an Evidence Copilot answer."""

    record_uid: str
    title: str
    revision: Optional[str] = None
    page_num: Optional[int] = None
    section_heading: str = ""
    line_range: str = ""
    segment_code: str
    verification_status: str = "unknown"
    segment_tampered: bool = False
    sha256_digest: str = ""
    score: float = 0.0
    vector_score: float = 0.0
    keyword_score: float = 0.0
    excerpt: Optional[str] = None


class QueryRequest(BaseModel):
    question: str


class QueryResponse(BaseModel):
    status: str  # ok | invalid | blocked | out_of_scope | insufficient_evidence | error
    answer: str
    sources: list[SourceCitation] = []
    provider_used: Optional[str] = None


class AuditFlagItem(BaseModel):
    timestamp: str
    question: str
    status: str
    flag_reason: Optional[str] = None
    sources_used: list[str] = []
    provider_used: Optional[str] = None
