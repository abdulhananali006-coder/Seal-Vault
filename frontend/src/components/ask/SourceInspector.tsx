import { useEffect, useState } from "react";
import {
  ShieldCheck,
  ShieldAlert,
  Clock,
  FileText,
  ExternalLink,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import type { Citation, SealRecord } from "@/types";
import { useRecords } from "@/context/RecordsContext";
import { getRecordById } from "@/services/api";
import CopyButton from "@/components/common/CopyButton";
import { cn, formatDateTime, shortHash } from "@/utils/format";

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 py-2.5">
      <span className="text-sm text-muted">{label}</span>
      <span className="text-right text-sm font-medium text-graphite">
        {children}
      </span>
    </div>
  );
}

/** Inspection panel for a cited segment, backed by live /api/v1/records/{id}. */
export default function SourceInspector({
  citation,
  onClose,
}: {
  citation: Citation;
  onClose?: () => void;
}) {
  const { getRecord } = useRecords();
  const cachedRecord = getRecord(citation.record_uid);
  const [fetchedRecord, setFetchedRecord] = useState<SealRecord | null>(null);

  useEffect(() => {
    if (cachedRecord) {
      setFetchedRecord(null);
      return;
    }
    let cancelled = false;
    getRecordById(citation.record_uid)
      .then((rec) => {
        if (!cancelled) setFetchedRecord(rec ?? null);
      })
      .catch(() => {
        if (!cancelled) setFetchedRecord(null);
      });
    return () => {
      cancelled = true;
    };
  }, [citation.record_uid, cachedRecord]);

  const record = cachedRecord ?? fetchedRecord;

  const verified = citation.verification_status === "verified";
  const pending = citation.verification_status === "unknown";
  const digest = citation.sha256_digest || record?.sha256_digest || "";
  const latestAnchored = record?.revisions.find((r) => !!r.chain_tx_hash);
  const chainTx = record?.chain_tx_hash || latestAnchored?.chain_tx_hash;
  const blockNum = record?.block_number ?? latestAnchored?.block_number;
  const chainId = record?.chain_id ?? latestAnchored?.chain_id;
  const contractAddress =
    record?.contract_address ?? latestAnchored?.contract_address;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo">
            <FileText className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="overline">Evidence inspector</p>
            <p className="truncate text-sm font-semibold text-graphite">
              {citation.title}
            </p>
          </div>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="btn-ghost h-8 w-8 rounded-lg p-0"
            aria-label="Close inspector"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
        {/* Verdict */}
        <div
          className={cn(
            "flex items-center gap-3 rounded-xl border px-4 py-3",
            pending
              ? "border-line bg-ivory"
              : verified
                ? "border-emerald/20 bg-emerald-soft"
                : "border-garnet/25 bg-garnet-soft",
          )}
        >
          <span
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-full",
              pending
                ? "bg-muted text-white"
                : verified
                  ? "bg-emerald text-white"
                  : "bg-garnet text-white",
            )}
          >
            {pending ? (
              <Clock style={{ width: 18, height: 18 }} />
            ) : verified ? (
              <ShieldCheck style={{ width: 18, height: 18 }} />
            ) : (
              <ShieldAlert style={{ width: 18, height: 18 }} />
            )}
          </span>
          <div>
            <p
              className={cn(
                "text-sm font-semibold",
                pending ? "text-graphite" : verified ? "text-emerald" : "text-garnet",
              )}
            >
              {pending
                ? "Verification unavailable"
                : verified
                  ? "Integrity verified"
                  : citation.segment_tampered
                    ? "Cited segment modified"
                    : "Source file modified"}
            </p>
            <p className="text-xs text-graphite/70">
              {pending
                ? "Record file could not be verified on disk."
                : verified
                  ? "Recomputed SHA-256 matches the registered record."
                  : "On-disk bytes differ from the recorded SHA-256 digest."}
            </p>
          </div>
        </div>

        {/* Integrity */}
        {!pending && digest && (
          <div>
            <p className="overline mb-2">SHA-256 fingerprint</p>
            <div className="rounded-xl border border-line bg-ivory p-3">
              <div className="flex items-center justify-between gap-2">
                <code className="mono break-all text-graphite">{digest}</code>
                <CopyButton value={digest} />
              </div>
            </div>
          </div>
        )}

        {/* Source metadata */}
        <div>
          <p className="overline mb-1">Record metadata</p>
          <div className="divide-y divide-line rounded-xl border border-line bg-paper px-3">
            <Field label="Record ID">
              <span className="mono">{citation.record_uid}</span>
            </Field>
            {citation.revision && (
              <Field label="Revision">v{citation.revision}</Field>
            )}
            {citation.section_heading && (
              <Field label="Section">{citation.section_heading}</Field>
            )}
            {citation.page_num != null && (
              <Field label="Page">{citation.page_num}</Field>
            )}
            {citation.line_range && (
              <Field label="Lines">{citation.line_range}</Field>
            )}
            <Field label="Segment">
              <span className="mono">{citation.segment_code}</span>
            </Field>
            {citation.score != null && citation.score > 0 && (
              <Field label="Retrieval score">
                <span className="mono text-xs">
                  {citation.score.toFixed(3)} (vec{" "}
                  {(citation.vector_score ?? 0).toFixed(3)} / kw{" "}
                  {(citation.keyword_score ?? 0).toFixed(3)})
                </span>
              </Field>
            )}
            {record && (
              <>
                <Field label="Registered">
                  {formatDateTime(record.created_at)}
                </Field>
                <Field label="On-chain anchor">
                  {chainTx ? (
                    <span className="inline-flex flex-col items-end gap-0.5">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="mono">{shortHash(chainTx, 8, 6)}</span>
                        <CopyButton value={chainTx} />
                      </span>
                      <span className="text-[11px] text-muted">
                        {blockNum != null ? `Block #${blockNum.toLocaleString()}` : ""}
                        {chainId != null ? ` · Chain ${chainId}` : ""}
                      </span>
                    </span>
                  ) : (
                    <span className="text-xs text-muted">
                      {record.chain_status === "verified"
                        ? "Verified on-chain"
                        : record.chain_status === "mismatch"
                          ? "On-chain hash mismatch"
                          : "Unanchored (no on-chain tx recorded)"}
                    </span>
                  )}
                </Field>
                {contractAddress && (
                  <Field label="Contract">
                    <span className="inline-flex items-center gap-1">
                      <span className="mono">{shortHash(contractAddress, 6, 4)}</span>
                      <CopyButton value={contractAddress} />
                    </span>
                  </Field>
                )}
              </>
            )}
          </div>
        </div>

        {citation.excerpt && (
          <div>
            <p className="overline mb-1">Cited segment text</p>
            <blockquote className="rounded-xl border-l-2 border-indigo bg-ivory px-3 py-2.5 text-sm italic text-graphite/80">
              “{citation.excerpt}”
            </blockquote>
          </div>
        )}
      </div>

      <div className="border-t border-line px-5 py-3">
        <Link
          to={`/vault?doc=${encodeURIComponent(citation.record_uid)}`}
          className="btn-secondary w-full"
        >
          Open in Document Vault <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
