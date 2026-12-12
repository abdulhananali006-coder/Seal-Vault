import { useMemo, useRef, useState } from "react";
import {
  UploadCloud,
  FileText,
  X,
  Check,
  Loader2,
  Fingerprint,
  Database,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";
import Drawer from "@/components/common/Drawer";
import CopyButton from "@/components/common/CopyButton";
import { useAuth } from "@/context/AuthContext";
import { useRecords } from "@/context/RecordsContext";
import { uploadRecord } from "@/services/api";
import { cryptoAvailable, sha256File } from "@/utils/crypto";
import { cn, formatKb } from "@/utils/format";

type StepState = "idle" | "active" | "done" | "warning";

const DEFAULT_DOMAINS = [
  "Clinical",
  "Biosafety",
  "Calibration",
  "Quality",
  "Regulatory",
  "SOP",
  "General",
];

const steps = [
  { key: "validate", label: "Validate document bytes", icon: UploadCloud },
  { key: "hash", label: "Compute SHA-256 fingerprint", icon: Fingerprint },
  { key: "index", label: "Register REC-ID, index & anchor", icon: Database },
];

interface Picked {
  name: string;
  sizeKb: number;
  raw: File;
}

export default function RegisterRecordDrawer({
  open,
  onClose,
  onRegistered,
}: {
  open: boolean;
  onClose: () => void;
  onRegistered?: (recordUid: string) => void;
}) {
  const { profile, user } = useAuth();
  const { records, refresh } = useRecords();
  const [file, setFile] = useState<Picked | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [domainTag, setDomainTag] = useState("Clinical");
  const [revision, setRevision] = useState("1.0");
  const [approved, setApproved] = useState(false);
  const [states, setStates] = useState<StepState[]>(steps.map(() => "idle"));
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    recordUid: string;
    hash: string;
    chunkCount?: number;
    chainStatus?: string;
    chainTxHash?: string | null;
    blockNumber?: number | null;
    chainId?: number | null;
    indexWarning?: string;
  } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const domains = useMemo(
    () =>
      Array.from(
        new Set([...DEFAULT_DOMAINS, ...records.map((r) => r.domain_tag)]),
      ).sort(),
    [records],
  );

  function pick(f: File | undefined) {
    if (!f) return;
    setFile({
      name: f.name,
      sizeKb: Math.max(1, Math.round(f.size / 1024)),
      raw: f,
    });
    if (!title) setTitle(f.name.replace(/\.[^.]+$/, ""));
    setResult(null);
    setError(null);
    setStates(steps.map(() => "idle"));
  }

  function reset() {
    setFile(null);
    setTitle("");
    setDescription("");
    setRevision("1.0");
    setApproved(false);
    setResult(null);
    setError(null);
    setRunning(false);
    setStates(steps.map(() => "idle"));
  }

  async function run() {
    if (!file || !approved || running) return;
    setRunning(true);
    setResult(null);
    setError(null);
    const next: StepState[] = steps.map(() => "idle");

    try {
      next[0] = "active";
      setStates([...next]);
      if (file.raw.size === 0) {
        throw new Error("The selected file is empty.");
      }
      next[0] = "done";
      setStates([...next]);

      next[1] = "active";
      setStates([...next]);
      const hash = await sha256File(file.raw);
      next[1] = "done";
      setStates([...next]);

      next[2] = "active";
      setStates([...next]);
      const ingestResult = await uploadRecord(
        file.raw,
        title || file.name,
        domainTag,
        revision,
        description,
        profile?.full_name || profile?.email || user?.email || "User",
      );
      if (ingestResult.ingest_state === "duplicate") {
        throw new Error(
          ingestResult.error ?? "This file is already registered.",
        );
      }
      const recordUid = ingestResult.record_uid;
      let chunkCount: number | undefined;
      let indexWarning: string | undefined;
      if (ingestResult.ingest_state === "failed") {
        next[2] = "warning";
        setStates([...next]);
        indexWarning =
          ingestResult.error ??
          "Could not index the record for Evidence Copilot.";
      } else {
        chunkCount = ingestResult.chunk_count;
        next[2] = "done";
        setStates([...next]);
      }

      await refresh();
      setResult({
        recordUid,
        hash,
        chunkCount,
        chainStatus: ingestResult.chain_status,
        chainTxHash: ingestResult.chain_tx_hash,
        blockNumber: ingestResult.block_number,
        chainId: ingestResult.chain_id,
        indexWarning,
      });
      setFile(null);
      setTitle("");
      setDescription("");
      setApproved(false);
      if (recordUid) onRegistered?.(recordUid);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not register the document.",
      );
      setStates(steps.map((_, i) => (next[i] === "done" ? "done" : "idle")));
    } finally {
      setRunning(false);
    }
  }

  const canRun = !!file && approved && !running;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width="lg"
      title="Register controlled record"
      subtitle="Fingerprint SOPs, protocols, and manuals with SHA-256"
    >
      <div className="space-y-6">
        <div className="flex items-start gap-2 rounded-xl border border-indigo/15 bg-indigo-50 px-3.5 py-3 text-xs text-indigo-700">
          <Fingerprint className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            SHA-256 is computed in your browser and re-verified on the server
            with a generated <code className="mono">REC-&lt;ulid&gt;</code> ID.
            When a RecordRegistry contract is configured, the digest is anchored
            on-chain.
            {!cryptoAvailable() && (
              <span className="mt-1 block font-medium text-garnet">
                Web Crypto is unavailable here. Open over https or localhost.
              </span>
            )}
          </span>
        </div>

        {/* File dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            pick(e.dataTransfer.files?.[0]);
          }}
          onClick={() => inputRef.current?.click()}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors",
            dragOver
              ? "border-indigo bg-indigo-50"
              : "border-line bg-ivory/40 hover:border-[#cbd5e1] hover:bg-ivory",
          )}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.docx,.txt,.md"
            className="hidden"
            onChange={(e) => pick(e.target.files?.[0])}
          />
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo">
            <UploadCloud className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-medium text-graphite">
              Drag &amp; drop a controlled document
            </p>
            <p className="mt-0.5 text-xs text-muted">
              or click to browse · PDF, DOCX, TXT, MD
            </p>
          </div>
        </div>

        {file && (
          <div className="flex items-center gap-3 rounded-xl border border-line bg-ivory px-3 py-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo">
              <FileText className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-graphite">
                {file.name}
              </p>
              <p className="text-xs text-muted">{formatKb(file.sizeKb)}</p>
            </div>
            <button
              onClick={() => {
                setFile(null);
                setResult(null);
                setStates(steps.map(() => "idle"));
              }}
              className="btn-ghost h-8 w-8 rounded-lg p-0"
              aria-label="Remove"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Metadata form */}
        <div className="space-y-4">
          <div>
            <label className="label">Record title</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Equipment Calibration SOP"
              className="input"
            />
          </div>
          <div>
            <label className="label">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="Short scope summary…"
              className="input resize-none"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Domain tag</label>
              <select
                value={domainTag}
                onChange={(e) => setDomainTag(e.target.value)}
                className="input cursor-pointer"
              >
                {domains.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Revision</label>
              <input
                value={revision}
                onChange={(e) => setRevision(e.target.value)}
                className="input"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-ivory px-3.5 py-3">
            <input
              type="checkbox"
              checked={approved}
              onChange={(e) => setApproved(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-line accent-indigo"
            />
            <span className="text-xs leading-relaxed text-muted">
              I confirm this document is{" "}
              <span className="font-medium text-graphite">
                officially approved
              </span>{" "}
              and may be registered as a controlled compliance record.
            </span>
          </label>

          <div className="flex items-center justify-end gap-2">
            <button onClick={reset} disabled={running} className="btn-secondary">
              Reset
            </button>
            <button onClick={run} disabled={!canRun} className="btn-primary">
              {running ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Registering…
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" /> Register record
                </>
              )}
            </button>
          </div>
        </div>

        {/* Pipeline steps */}
        <div className="rounded-2xl border border-line bg-ivory/60 p-4">
          <p className="overline mb-3">Registration pipeline</p>
          <ol className="space-y-1">
            {steps.map((step, i) => {
              const s = states[i];
              return (
                <li key={step.key} className="flex items-center gap-3 py-1.5">
                  <div
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border text-xs font-semibold transition-colors",
                      s === "done"
                        ? "border-emerald/30 bg-emerald-soft text-emerald"
                        : s === "warning"
                          ? "border-amber/40 bg-amber-soft text-amber"
                          : s === "active"
                            ? "border-indigo/30 bg-indigo-50 text-indigo"
                            : "border-line bg-paper text-muted",
                    )}
                  >
                    {s === "done" ? (
                      <Check className="h-4 w-4" />
                    ) : s === "warning" ? (
                      <AlertTriangle className="h-4 w-4" />
                    ) : s === "active" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <step.icon className="h-4 w-4" />
                    )}
                  </div>
                  <p
                    className={cn(
                      "text-sm",
                      s === "idle" ? "text-muted" : "font-medium text-graphite",
                    )}
                  >
                    {step.label}
                  </p>
                </li>
              );
            })}
          </ol>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-garnet/25 bg-garnet-soft p-4 text-sm text-garnet animate-fade-in">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <div className="space-y-3 rounded-xl border border-emerald/20 bg-emerald-soft p-4 animate-fade-in">
            <p className="flex items-center gap-2 text-sm font-semibold text-emerald">
              <Check className="h-4 w-4" /> Registered · {result.recordUid}
            </p>
            {result.chunkCount !== undefined && (
              <p className="text-[11px] text-graphite/70">
                Indexed into Evidence Copilot · {result.chunkCount} segment
                {result.chunkCount === 1 ? "" : "s"}
              </p>
            )}
            {result.indexWarning && (
              <div className="flex items-start gap-2 rounded-lg border border-amber/30 bg-amber-soft px-3 py-2 text-xs text-amber">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Registered in Vault, but indexing failed:{" "}
                  {result.indexWarning}
                </span>
              </div>
            )}
            <div>
              <p className="text-[11px] text-graphite/70">SHA-256 digest</p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <code className="mono break-all text-graphite">
                  {result.hash}
                </code>
                <CopyButton value={result.hash} />
              </div>
            </div>
            <div>
              <p className="text-[11px] text-graphite/70">
                On-chain attestation
              </p>
              {result.chainTxHash ? (
                <div className="mt-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <code className="mono break-all text-graphite">
                      {result.chainTxHash}
                    </code>
                    <CopyButton value={result.chainTxHash} />
                  </div>
                  <p className="text-[11px] text-graphite/70">
                    {result.blockNumber != null
                      ? `Block #${result.blockNumber.toLocaleString()}`
                      : ""}
                    {result.chainId != null
                      ? ` · Chain ID ${result.chainId}`
                      : ""}
                  </p>
                </div>
              ) : (
                <p className="mt-1 text-xs text-graphite/70">
                  Registered off-chain ({result.chainStatus || "unanchored"})
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </Drawer>
  );
}
