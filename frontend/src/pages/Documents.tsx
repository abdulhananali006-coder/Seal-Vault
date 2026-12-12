import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Search,
  LayoutGrid,
  Rows3,
  Plus,
  FileSearch,
  Eye,
  Loader2,
  AlertTriangle,
  RotateCcw,
} from "lucide-react";
import Page from "@/components/common/Page";
import StatusBadge from "@/components/common/StatusBadge";
import CopyButton from "@/components/common/CopyButton";
import Pagination from "@/components/common/Pagination";
import EmptyState from "@/components/common/EmptyState";
import DocumentCard from "@/components/documents/DocumentCard";
import DocumentInspector from "@/components/documents/DocumentInspector";
import RegisterRecordDrawer from "@/components/documents/RegisterRecordDrawer";
import { useRecords } from "@/context/RecordsContext";
import {
  anchorRecord,
  deriveDisplayStatus,
  inferDocType,
  reindexRecord,
  verifyRecord,
} from "@/services/api";
import type { SealRecord, VerificationStatus } from "@/types";
import { usePagination } from "@/hooks/usePagination";
import { cn, formatDate, shortHash } from "@/utils/format";

type View = "grid" | "list";
type StatusFilter = "all" | VerificationStatus;

export default function Documents() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { records, loading, error: loadError, refresh } = useRecords();
  const [view, setView] = useState<View>("grid");
  const [query, setQuery] = useState("");
  const [domainTag, setDomainTag] = useState("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);

  const [reprocessingId, setReprocessingId] = useState<string | null>(null);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [anchoringId, setAnchoringId] = useState<string | null>(null);
  const [anchorError, setAnchorError] = useState<string | null>(null);

  const selected: SealRecord | null = useMemo(
    () =>
      selectedUid
        ? records.find((r) => r.record_uid === selectedUid) ?? null
        : null,
    [records, selectedUid],
  );

  const categories = useMemo(
    () => Array.from(new Set(records.map((r) => r.domain_tag))).sort(),
    [records],
  );

  useEffect(() => {
    const id = searchParams.get("doc");
    if (id) {
      setSelectedUid(id);
    }
    if (searchParams.get("upload") === "1") {
      setUploadOpen(true);
    }
  }, [searchParams]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((r) => {
      const displayStatus = deriveDisplayStatus(r);
      const mq =
        !q ||
        r.title.toLowerCase().includes(q) ||
        r.record_uid.toLowerCase().includes(q) ||
        r.created_by.toLowerCase().includes(q);
      const mc = domainTag === "all" || r.domain_tag === domainTag;
      const ms = status === "all" || displayStatus === status;
      return mq && mc && ms;
    });
  }, [records, query, domainTag, status]);

  const pager = usePagination(filtered, view === "grid" ? 9 : 8);

  function closeInspector() {
    setSelectedUid(null);
    setAnchorError(null);
    if (searchParams.get("doc")) {
      const next = new URLSearchParams(searchParams);
      next.delete("doc");
      setSearchParams(next, { replace: true });
    }
  }

  function closeUpload() {
    setUploadOpen(false);
    if (searchParams.get("upload")) {
      const next = new URLSearchParams(searchParams);
      next.delete("upload");
      setSearchParams(next, { replace: true });
    }
  }

  async function reprocess(id: string) {
    setReprocessingId(id);
    try {
      await reindexRecord(id);
    } finally {
      setReprocessingId(null);
      await refresh();
    }
  }

  async function runVerify(id: string) {
    setVerifyingId(id);
    try {
      await verifyRecord(id);
    } finally {
      setVerifyingId(null);
      await refresh();
    }
  }

  async function runAnchor(id: string) {
    setAnchoringId(id);
    setAnchorError(null);
    try {
      await anchorRecord(id);
      await refresh();
    } catch (err) {
      setAnchorError(
        err instanceof Error ? err.message : "On-chain anchoring failed.",
      );
    } finally {
      setAnchoringId(null);
    }
  }

  return (
    <Page width="wide">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="overline mb-2">Controlled Repository</p>
          <h1 className="font-display text-hero font-semibold tracking-tight text-graphite">
            Document Vault
          </h1>
          <p className="mt-2 max-w-lg text-[15px] text-muted">
            {loading
              ? "Loading…"
              : `${records.length} registered record${records.length === 1 ? "" : "s"}`}
            , each fingerprinted with SHA-256 and segment-level hashes.
          </p>
        </div>
        <button onClick={() => setUploadOpen(true)} className="btn-primary">
          <Plus className="h-4 w-4" /> Register record
        </button>
      </div>

      {/* Controls */}
      <div className="mt-8 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              pager.setPage(1);
            }}
            placeholder="Search records by title, REC-ID, or author…"
            className="input pl-10"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={domainTag}
            onChange={(e) => {
              setDomainTag(e.target.value);
              pager.setPage(1);
            }}
            className="input w-auto cursor-pointer py-2"
          >
            <option value="all">All domains</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as StatusFilter);
              pager.setPage(1);
            }}
            className="input w-auto cursor-pointer py-2"
          >
            <option value="all">All statuses</option>
            <option value="verified">Verified</option>
            <option value="modified">Modified</option>
            <option value="processing">Processing</option>
            <option value="failed">Failed</option>
          </select>
          <div className="flex items-center rounded-xl border border-line bg-paper p-0.5">
            <button
              onClick={() => setView("grid")}
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
                view === "grid"
                  ? "bg-ivory text-graphite"
                  : "text-muted hover:text-graphite",
              )}
              aria-label="Grid view"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              onClick={() => setView("list")}
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
                view === "list"
                  ? "bg-ivory text-graphite"
                  : "text-muted hover:text-graphite",
              )}
              aria-label="List view"
            >
              <Rows3 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="mt-6">
        {loading && records.length === 0 ? (
          <div className="surface flex items-center justify-center gap-2 py-16 text-sm text-muted">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading vault records…
          </div>
        ) : loadError && records.length === 0 ? (
          <div className="surface flex flex-col items-center gap-3 py-16 text-center">
            <AlertTriangle className="h-5 w-5 text-garnet" />
            <p className="text-sm text-garnet">{loadError}</p>
            <p className="text-xs text-muted">
              Is the SealVault backend running at the configured API URL?
            </p>
            <button onClick={() => void refresh()} className="btn-secondary mt-1">
              <RotateCcw className="h-3.5 w-3.5" /> Retry
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="surface">
            <EmptyState
              icon={FileSearch}
              title={
                records.length === 0
                  ? "No records registered yet"
                  : "No records found"
              }
              description={
                records.length === 0
                  ? "Register your first controlled SOP or compliance file."
                  : "Try a different search term or clear the filters."
              }
            />
          </div>
        ) : view === "grid" ? (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {pager.pageItems.map((rec) => (
                <DocumentCard
                  key={rec.record_uid}
                  record={rec}
                  onOpen={(r) => setSelectedUid(r.record_uid)}
                />
              ))}
            </div>
            <div className="mt-4">
              <Pagination
                {...pager}
                onPrev={pager.prev}
                onNext={pager.next}
                onPage={pager.setPage}
              />
            </div>
          </>
        ) : (
          <div className="surface overflow-hidden">
            <div className="divide-y divide-line">
              {pager.pageItems.map((rec) => {
                const displayStatus = deriveDisplayStatus(rec);
                return (
                  <div
                    key={rec.record_uid}
                    onClick={() => setSelectedUid(rec.record_uid)}
                    className="flex cursor-pointer items-center gap-4 px-4 py-3.5 transition-colors hover:bg-ivory/70"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ivory text-[10px] font-semibold text-muted">
                      {inferDocType(rec.title)}
                    </span>
                    <div className="min-w-0 flex-[2]">
                      <p className="truncate text-sm font-medium text-graphite">
                        {rec.title}
                      </p>
                      <p className="truncate text-xs text-muted">
                        {rec.domain_tag} · {rec.record_uid}
                      </p>
                    </div>
                    <span className="hidden flex-1 text-sm text-muted md:block">
                      v{rec.revision}
                    </span>
                    <span className="hidden flex-1 text-sm text-muted lg:block">
                      {formatDate(rec.created_at)}
                    </span>
                    <span
                      className="hidden flex-1 items-center gap-1.5 md:flex"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="mono text-xs text-muted">
                        {shortHash(rec.sha256_digest, 6, 4)}
                      </span>
                      <CopyButton value={rec.sha256_digest} />
                    </span>
                    <StatusBadge status={displayStatus} size="sm" />
                    {rec.ingest_state === "failed" && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          void reprocess(rec.record_uid);
                        }}
                        disabled={reprocessingId === rec.record_uid}
                        className="btn-ghost h-8 rounded-lg px-2 text-xs"
                      >
                        {reprocessingId === rec.record_uid ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="h-3.5 w-3.5" />
                        )}
                        Reprocess
                      </button>
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedUid(rec.record_uid);
                      }}
                      className="btn-ghost h-8 w-8 rounded-lg p-0"
                      aria-label="Inspect"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="border-t border-line px-2">
              <Pagination
                {...pager}
                onPrev={pager.prev}
                onNext={pager.next}
                onPage={pager.setPage}
              />
            </div>
          </div>
        )}
      </div>

      <DocumentInspector
        record={selected}
        onClose={closeInspector}
        onReprocess={selected ? () => void reprocess(selected.record_uid) : undefined}
        onVerify={selected ? () => void runVerify(selected.record_uid) : undefined}
        onAnchor={selected ? () => void runAnchor(selected.record_uid) : undefined}
        reprocessing={!!selected && reprocessingId === selected.record_uid}
        verifying={!!selected && verifyingId === selected.record_uid}
        anchoring={!!selected && anchoringId === selected.record_uid}
        anchorError={anchorError}
      />

      <RegisterRecordDrawer
        open={uploadOpen}
        onClose={closeUpload}
      />
    </Page>
  );
}
