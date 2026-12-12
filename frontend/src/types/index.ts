// Shared domain types for SealVault (aligned with /api/v1 backend payloads).

export type VerificationStatus =
  | "verified"
  | "modified"
  | "pending"
  | "processing"
  | "failed";

export type DocumentType = "PDF" | "DOCX" | "TXT" | "MD";

export interface RecordRevision {
  revision: string;
  sha256_digest: string;
  byte_size: number;
  created_at: string;
  note: string;
  chain_tx_hash?: string | null;
  block_number?: number | null;
  chain_id?: number | null;
  contract_address?: string | null;
}

export interface SealRecord {
  record_uid: string;
  title: string;
  domain_tag: string;
  revision: string;
  ingest_state: "processing" | "indexed" | "failed";
  error?: string | null;
  chunk_count: number;
  created_at: string;
  description: string;
  created_by: string;
  byte_size: number;
  sha256_digest: string;
  verification_status: "verified" | "modified" | "unknown";
  changed_segments: string[];
  chain_status?: string;
  on_chain_hash?: string | null;
  chain_tx_hash?: string | null;
  block_number?: number | null;
  chain_id?: number | null;
  contract_address?: string | null;
  revisions: RecordRevision[];
}

export interface IntegrityCheckItem {
  check_uid: string;
  record_uid: string;
  record_title: string;
  revision: string;
  expected_hash: string;
  computed_hash: string;
  status: "verified" | "modified" | "unknown";
  changed_segments: string[];
  checked_at: string;
  chain_status?: string;
  on_chain_hash?: string | null;
  chain_tx_hash?: string | null;
  block_number?: number | null;
  chain_id?: number | null;
  contract_address?: string | null;
}

export interface ChainConfigStatus {
  configured: boolean;
  can_write: boolean;
  rpc_url: string;
  contract_address: string;
  chain_id?: number | null;
  chain_required: boolean;
}

export interface AuditFlagItem {
  timestamp: string;
  question: string;
  status: string;
  flag_reason?: string | null;
  sources_used: string[];
  provider_used?: string | null;
}

export interface Citation {
  record_uid: string;
  title: string;
  revision?: string | null;
  page_num?: number | null;
  section_heading: string;
  line_range: string;
  segment_code: string;
  verification_status: "verified" | "modified" | "unknown";
  segment_tampered: boolean;
  sha256_digest: string;
  score?: number;
  vector_score?: number;
  keyword_score?: number;
  excerpt?: string | null;
}

export type AskAIStatus =
  | "ok"
  | "invalid"
  | "blocked"
  | "out_of_scope"
  | "insufficient_evidence"
  | "error";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  citations?: Citation[];
  status?: AskAIStatus;
  provider_used?: string | null;
}

export interface Conversation {
  id: string;
  title: string;
  created_at: string;
  messages: ChatMessage[];
}

export interface IngestResult {
  record_uid: string;
  ingest_state: "indexed" | "failed" | "duplicate";
  chunk_count: number;
  sha256_digest: string;
  chain_status?: string;
  chain_tx_hash?: string | null;
  block_number?: number | null;
  chain_id?: number | null;
  contract_address?: string | null;
  error?: string | null;
  existing_record_uid?: string | null;
  existing_title?: string | null;
  skipped: boolean;
}
