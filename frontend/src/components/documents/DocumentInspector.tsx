import {
  FileText,
  Calendar,
  User2,
  Hash,
  Blocks,
  AlertTriangle,
  Loader2,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import Drawer from "@/components/common/Drawer";
import StatusBadge from "@/components/common/StatusBadge";
import CopyButton from "@/components/common/CopyButton";
import { deriveDisplayStatus, inferDocType } from "@/services/api";
import type { SealRecord } from "@/types";
import { formatDateTime, formatKb, shortHash } from "@/utils/format";

function Meta({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof FileText;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
      <div className="flex-1">
        <p className="text-xs text-muted">{label}</p>
        <div className="text-sm font-medium text-graphite">{children}</div>
      </div>
    </div>
  );
}

export default function DocumentInspector({
  record,
  onClose,
  onReprocess,
  onVerify,
  onAnchor,
  reprocessing,
  verifying,
  anchoring,
  anchorError,
}: {
  record: SealRecord | null;
  onClose: () => void;
  onReprocess?: () => void;
  onVerify?: () => void;
  onAnchor?: () => void;
  reprocessing?: boolean;
  verifying?: boolean;
  anchoring?: boolean;
  anchorError?: string | null;
}) {
  const sizeKb = record ? Math.max(1, Math.round(record.byte_size / 1024)) : 0;
  const docType = record ? inferDocType(record.title) : "TXT";
  const latestAnchored = record?.revisions.find((r) => !!r.chain_tx_hash);
  const chainTx = record?.chain_tx_hash || latestAnchored?.chain_tx_hash;
  const blockNum = record?.block_number ?? latestAnchored?.block_number;
  const chainId = record?.chain_id ?? latestAnchored?.chain_id;
  const contractAddress =
    record?.contract_address ?? latestAnchored?.contract_address;

  return (
    <Drawer
      open={!!record}
      onClose={onClose}
      width="lg"
      title={record?.title}
      subtitle={record ? `${record.record_uid} · ${record.domain_tag}` : undefined}
    >
      {record && (
        <div className="space-y-7">
          {/* Preview header */}
          <div className="flex items-center gap-4 rounded-2xl border border-line bg-ivory p-4">
            <div className="flex h-14 w-12 items-center justify-center rounded-lg bg-indigo text-[11px] font-semibold text-white shadow-subtle">
              {docType}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-graphite">
                {record.title}
              </p>
              <p className="mt-0.5 text-xs text-muted">
                {formatKb(sizeKb)} · v{record.revision} · {record.chunk_count} segments
              </p>
            </div>
            <StatusBadge status={deriveDisplayStatus(record)} />
          </div>

          {record.ingest_state === "failed" && (
            <div className="flex items-start gap-3 rounded-xl border border-garnet/25 bg-garnet-soft p-4">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-garnet" />
              <div className="flex-1">
                <p className="text-sm font-semibold text-garnet">
                  Indexing failed
                </p>
                <p className="mt-0.5 text-xs text-graphite/70">
                  {record.error ??
                    "An unknown error occurred while processing this record."}
                </p>
                {onReprocess && (
                  <button
                    onClick={onReprocess}
                    disabled={reprocessing}
                    className="btn-secondary mt-3 h-8 px-3 text-xs"
                  >
                    {reprocessing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="h-3.5 w-3.5" />
                    )}
                    Reprocess
                  </button>
                )}
              </div>
            </div>
          )}

          {record.verification_status === "modified" &&
            record.changed_segments.length > 0 && (
              <div className="flex items-start gap-3 rounded-xl border border-garnet/25 bg-garnet-soft p-4">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-garnet" />
                <div className="flex-1">
                  <p className="text-sm font-semibold text-garnet">
                    Tampered segments detected
                  </p>
                  <p className="mt-1 text-xs text-graphite/80">
                    Changed segments:{" "}
                    <span className="mono font-medium">
                      {record.changed_segments.join(", ")}
                    </span>
                  </p>
                </div>
              </div>
            )}

          {record.description && (
            <p className="text-sm leading-relaxed text-muted">
              {record.description}
            </p>
          )}

          {/* SHA-256 */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <p className="overline">SHA-256 digest</p>
              {onVerify && (
                <button
                  onClick={onVerify}
                  disabled={verifying}
                  className="btn-secondary h-7 px-2.5 text-xs"
                >
                  {verifying ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-3 w-3" />
                  )}
                  Verify now
                </button>
              )}
            </div>
            <div className="rounded-xl border border-line bg-ivory p-3">
              <div className="flex items-center justify-between gap-2">
                <code className="mono break-all text-graphite">
                  {record.sha256_digest || "Not yet computed"}
                </code>
                {record.sha256_digest && (
                  <CopyButton value={record.sha256_digest} />
                )}
              </div>
            </div>
          </section>

          {/* Metadata */}
          <section className="divide-y divide-line rounded-xl border border-line px-4">
            <Meta icon={Hash} label="Record ID">
              <span className="mono">{record.record_uid}</span>
            </Meta>
            <Meta icon={User2} label="Registered by">
              {record.created_by || "System seed"}
            </Meta>
            <Meta icon={Calendar} label="Registration timestamp">
              {formatDateTime(record.created_at)}
            </Meta>
            <Meta icon={Blocks} label="On-chain anchor">
              {chainTx || record.chain_status === "verified" || record.chain_status === "mismatch" ? (
                <div className="space-y-1">
                  {chainTx && (
                    <span className="inline-flex items-center gap-2">
                      <span className="mono">{shortHash(chainTx, 8, 6)}</span>
                      <CopyButton value={chainTx} />
                      {blockNum != null && (
                        <span className="text-xs text-muted">
                          block #{blockNum.toLocaleString()}
                        </span>
                      )}
                    </span>
                  )}
                  <p className="text-xs text-muted">
                    Status:{" "}
                    <span className="font-medium text-graphite">
                      {record.chain_status || "anchored"}
                    </span>
                    {chainId != null ? ` · Chain ID ${chainId}` : ""}
                  </p>
                  {contractAddress && (
                    <p className="mono text-[11px] text-muted">
                      Contract: {shortHash(contractAddress, 8, 6)}
                    </p>
                  )}
                  {record.chain_status === "mismatch" && record.on_chain_hash && (
                    <p className="text-xs text-garnet">
                      On-chain digest differs:{" "}
                      <span className="mono">
                        {shortHash(record.on_chain_hash, 10, 6)}
                      </span>
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <span className="block text-xs text-muted">
                    {record.chain_status === "unavailable"
                      ? "Chain RPC unavailable — showing local SHA-256 verification only"
                      : "Unanchored (not yet written to RecordRegistry)"}
                  </span>
                  {onAnchor && record.ingest_state === "indexed" && (
                    <button
                      onClick={onAnchor}
                      disabled={anchoring}
                      className="btn-secondary h-7 px-2.5 text-xs"
                    >
                      {anchoring ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Blocks className="h-3 w-3" />
                      )}
                      Anchor on-chain
                    </button>
                  )}
                  {anchorError && (
                    <p className="text-xs text-garnet">{anchorError}</p>
                  )}
                </div>
              )}
            </Meta>
          </section>

          {/* Revision history */}
          <section>
            <p className="overline mb-3">Revision history</p>
            <ol className="relative space-y-5 border-l border-line pl-5">
              {[...record.revisions].reverse().map((v, i) => (
                <li key={`${v.revision}-${v.created_at}`} className="relative">
                  <span
                    className={`absolute -left-[23px] top-1 h-2.5 w-2.5 rounded-full border-2 border-paper ${
                      i === 0 ? "bg-indigo" : "bg-[#cbd5e1]"
                    }`}
                  />
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-graphite">
                      Revision {v.revision}
                    </p>
                    <span className="text-xs text-muted">
                      {formatDateTime(v.created_at)}
                    </span>
                  </div>
                  {v.note && <p className="text-xs text-muted">{v.note}</p>}
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <span className="mono text-muted">
                      {shortHash(v.sha256_digest, 10, 6)}
                    </span>
                    <CopyButton value={v.sha256_digest} />
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </Drawer>
  );
}
