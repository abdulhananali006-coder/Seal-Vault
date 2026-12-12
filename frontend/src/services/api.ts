// REST client for SealVault /api/v1 backend endpoints.

import type {
  AuditFlagItem,
  ChainConfigStatus,
  ChatMessage,
  Citation,
  DocumentType,
  IngestResult,
  IntegrityCheckItem,
  SealRecord,
  VerificationStatus,
} from "@/types";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

export function inferDocType(name: string): DocumentType {
  const ext = name.split(".").pop()?.toLowerCase();
  if (ext === "docx") return "DOCX";
  if (ext === "txt") return "TXT";
  if (ext === "md" || ext === "markdown") return "MD";
  return "PDF";
}

export function deriveDisplayStatus(record: SealRecord): VerificationStatus {
  if (record.ingest_state === "failed") return "failed";
  if (record.ingest_state === "processing") return "processing";
  if (record.verification_status === "unknown") return "pending";
  return record.verification_status;
}

export async function getRecords(): Promise<SealRecord[]> {
  const res = await fetch(`${API_BASE_URL}/api/v1/records`);
  if (!res.ok) {
    throw new Error(`Could not load records (${res.status})`);
  }
  return (await res.json()) as SealRecord[];
}

export async function getRecordById(
  recordUid: string,
): Promise<SealRecord | undefined> {
  const res = await fetch(
    `${API_BASE_URL}/api/v1/records/${encodeURIComponent(recordUid)}`,
  );
  if (res.status === 404) return undefined;
  if (!res.ok) {
    throw new Error(`Could not load record (${res.status})`);
  }
  return (await res.json()) as SealRecord;
}

export async function uploadRecord(
  file: File,
  title: string,
  domainTag: string,
  revision: string,
  description = "",
  createdBy = "",
): Promise<IngestResult> {
  const form = new FormData();
  form.append("file", file);
  form.append("title", title);
  form.append("domain_tag", domainTag);
  form.append("revision", revision);
  form.append("description", description);
  form.append("created_by", createdBy);

  const res = await fetch(`${API_BASE_URL}/api/v1/records`, {
    method: "POST",
    body: form,
  });
  const data = await res.json();
  if (res.status === 409) {
    return {
      record_uid: "",
      ingest_state: "duplicate",
      chunk_count: 0,
      sha256_digest: "",
      error: data.detail ?? "This file is already registered.",
      skipped: false,
    };
  }
  if (!res.ok) {
    return {
      record_uid: "",
      ingest_state: "failed",
      chunk_count: 0,
      sha256_digest: "",
      error: data.detail ?? "Indexing failed",
      skipped: false,
    };
  }
  return data as IngestResult;
}

export async function reindexRecord(recordUid: string): Promise<IngestResult> {
  const res = await fetch(
    `${API_BASE_URL}/api/v1/records/${encodeURIComponent(recordUid)}/reindex`,
    { method: "POST" },
  );
  const data = await res.json();
  if (!res.ok) {
    return {
      record_uid: recordUid,
      ingest_state: "failed",
      chunk_count: 0,
      sha256_digest: "",
      error: data.detail ?? "Reprocessing failed",
      skipped: false,
    };
  }
  return data as IngestResult;
}

export async function deleteRecord(recordUid: string): Promise<void> {
  const res = await fetch(
    `${API_BASE_URL}/api/v1/records/${encodeURIComponent(recordUid)}`,
    { method: "DELETE" },
  );
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail ?? `Could not delete record (${res.status})`);
  }
}

export async function anchorRecord(recordUid: string): Promise<SealRecord> {
  const res = await fetch(
    `${API_BASE_URL}/api/v1/records/${encodeURIComponent(recordUid)}/anchor`,
    { method: "POST" },
  );
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail ?? `On-chain anchoring failed (${res.status})`);
  }
  return (await res.json()) as SealRecord;
}

export async function getChainStatus(): Promise<ChainConfigStatus> {
  const res = await fetch(`${API_BASE_URL}/api/v1/audit/chain`);
  if (!res.ok) {
    throw new Error(`Could not load chain status (${res.status})`);
  }
  return (await res.json()) as ChainConfigStatus;
}

export async function verifyRecord(
  recordUid: string,
): Promise<IntegrityCheckItem> {
  const res = await fetch(
    `${API_BASE_URL}/api/v1/records/${encodeURIComponent(recordUid)}/verify`,
    { method: "POST" },
  );
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail ?? `Verification failed (${res.status})`);
  }
  return (await res.json()) as IntegrityCheckItem;
}

export async function getIntegrityChecks(
  limit = 50,
): Promise<IntegrityCheckItem[]> {
  const res = await fetch(`${API_BASE_URL}/api/v1/audit/checks?limit=${limit}`);
  if (!res.ok) {
    throw new Error(`Could not load integrity checks (${res.status})`);
  }
  return (await res.json()) as IntegrityCheckItem[];
}

export async function getAuditFlags(limit = 50): Promise<AuditFlagItem[]> {
  const res = await fetch(`${API_BASE_URL}/api/v1/audit/flags?limit=${limit}`);
  if (!res.ok) {
    throw new Error(`Could not load audit flags (${res.status})`);
  }
  return (await res.json()) as AuditFlagItem[];
}

interface BackendQueryResponse {
  status: ChatMessage["status"];
  answer: string;
  sources: Citation[];
  provider_used: string | null;
}

export async function askCopilot(question: string): Promise<ChatMessage> {
  const res = await fetch(`${API_BASE_URL}/api/v1/chat/query`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  });

  let data: BackendQueryResponse;
  try {
    data = await res.json();
  } catch {
    throw new Error(`Evidence query failed (${res.status})`);
  }
  if (!res.ok && !data.status) {
    throw new Error(`Evidence query failed (${res.status})`);
  }

  return {
    id: `m-${Date.now()}`,
    role: "assistant",
    content: data.answer,
    timestamp: new Date().toISOString(),
    citations: data.sources,
    status: data.status,
    provider_used: data.provider_used,
  };
}
