import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Search,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  ArrowRight,
  Loader2,
  Flag,
  RefreshCw,
  Blocks,
  Wrench,
  AlertTriangle,
} from "lucide-react";
import Page from "@/components/common/Page";
import Modal from "@/components/common/Modal";
import CopyButton from "@/components/common/CopyButton";
import EmptyState from "@/components/common/EmptyState";
import HashDiff from "@/components/common/HashDiff";
import LiveCheck from "@/components/verification/LiveCheck";
import TamperDemo from "@/components/verification/TamperDemo";
import { useRecords } from "@/context/RecordsContext";
import {
  anchorRecord,
  getAuditFlags,
  getChainStatus,
  getIntegrityChecks,
  verifyRecord,
} from "@/services/api";
import type {
  AuditFlagItem,
  ChainConfigStatus,
  IntegrityCheckItem,
} from "@/types";
import { cn, formatDateTime, shortHash, timeAgo } from "@/utils/format";

type AuditTab = "checks" | "anchors" | "tools";
type Filter = "all" | "verified" | "modified";

const TABS: { key: AuditTab; label: string; icon: typeof ShieldCheck }[] = [
  { key: "checks", label: "Integrity checks", icon: ShieldCheck },
  { key: "anchors", label: "On-chain anchors", icon: Blocks },
  { key: "tools", label: "Local file check & sandbox", icon: Wrench },
];

export default function Verification() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab") as AuditTab | null;
  const activeTab: AuditTab =
    tabParam === "anchors" || tabParam === "tools" ? tabParam : "checks";

  const { records, refresh: refreshRecords } = useRecords();

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<IntegrityCheckItem | null>(null);

  const [checks, setChecks] = useState<IntegrityCheckItem[]>([]);
  const [flags, setFlags] = useState<AuditFlagItem[]>([]);
  const [chainInfo, setChainInfo] = useState<ChainConfigStatus | null>(null);
  const [targetUid, setTargetUid] = useState("");
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [anchoringUid, setAnchoringUid] = useState<string | null>(null);
  const [anchorError, setAnchorError] = useState<string | null>(null);

  useEffect(() => {
    if (records.length > 0 && !targetUid) {
      setTargetUid(records[0].record_uid);
    }
  }, [records, targetUid]);

  const loadAuditData = useCallback(async () => {
    setLoading(true);
    try {
      const [c, f, ch] = await Promise.all([
        getIntegrityChecks(50),
        getAuditFlags(25),
        getChainStatus().catch(() => null),
      ]);
      setChecks(c);
      setFlags(f);
      setChainInfo(ch);
    } catch {
      // Keep UI usable even if backend is offline
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAuditData();
  }, [loadAuditData]);

  function switchTab(tab: AuditTab) {
    const next = new URLSearchParams(searchParams);
    if (tab === "checks") {
      next.delete("tab");
    } else {
      next.set("tab", tab);
    }
    setSearchParams(next, { replace: true });
  }

  async function runServerCheck() {
    if (!targetUid || verifying) return;
    setVerifying(true);
    try {
      const latest = await verifyRecord(targetUid);
      setChecks((prev) => [latest, ...prev]);
      setSelected(latest);
      await refreshRecords();
    } finally {
      setVerifying(false);
    }
  }

  async function runAnchor(recordUid: string) {
    setAnchoringUid(recordUid);
    setAnchorError(null);
    try {
      await anchorRecord(recordUid);
      await refreshRecords();
      await loadAuditData();
    } catch (err) {
      setAnchorError(
        err instanceof Error ? err.message : "On-chain anchoring failed.",
      );
    } finally {
      setAnchoringUid(null);
    }
  }

  const passed = checks.filter((v) => v.status === "verified").length;
  const failed = checks.filter((v) => v.status === "modified").length;
  const rate =
    checks.length === 0 ? 0 : Math.round((passed / checks.length) * 100);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return checks.filter((v) => {
      const mq =
        !q ||
        v.record_title.toLowerCase().includes(q) ||
        v.check_uid.toLowerCase().includes(q) ||
        v.record_uid.toLowerCase().includes(q);
      const mf = filter === "all" || v.status === filter;
      return mq && mf;
    });
  }, [checks, query, filter]);

  const stats = [
    { label: "Checks logged", value: checks.length, tone: "" },
    { label: "Verified", value: passed, tone: "text-emerald" },
    { label: "Modified", value: failed, tone: "text-garnet" },
    { label: "Pass rate", value: `${rate}%`, tone: "" },
  ];

  const anchoredCount = records.filter(
    (r) => !!r.chain_tx_hash || r.chain_status === "verified",
  ).length;

  return (
    <Page width="wide">
      <header className="max-w-2xl">
        <p className="overline mb-3">Audit Center</p>
        <h1 className="font-display text-hero font-semibold tracking-tight text-graphite text-balance">
          Integrity &amp; compliance audit.
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted text-balance">
          Verify stored files against SHA-256 and on-chain RecordRegistry
          attestations, inspect flagged Copilot queries, or test local file
          hashes.
        </p>
      </header>

      {/* Tabs */}
      <div className="mt-8 flex flex-wrap items-center gap-1.5 border-b border-line pb-3">
        {TABS.map((t) => {
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => switchTab(t.key)}
              className={cn(
                "inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-indigo text-white shadow-subtle"
                  : "text-muted hover:bg-black/[0.04] hover:text-graphite",
              )}
            >
              <t.icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {activeTab === "checks" && (
        <div className="mt-6 space-y-8">
          {/* Server-side integrity check runner */}
          <div className="surface flex flex-col gap-3 p-5 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label className="label">Run server-side record verification</label>
              <select
                value={targetUid}
                onChange={(e) => setTargetUid(e.target.value)}
                className="input cursor-pointer"
              >
                {records.length === 0 ? (
                  <option value="">No registered records available</option>
                ) : (
                  records.map((r) => (
                    <option key={r.record_uid} value={r.record_uid}>
                      {r.title} · {r.record_uid} (v{r.revision})
                    </option>
                  ))
                )}
              </select>
            </div>
            <button
              onClick={() => void runServerCheck()}
              disabled={!targetUid || verifying}
              className="btn-primary h-[42px]"
            >
              {verifying ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
              Verify &amp; log check
            </button>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 gap-x-8 gap-y-6 border-y border-line py-6 lg:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label}>
                <p className="text-[13px] text-muted">{s.label}</p>
                <p
                  className={cn(
                    "mt-1.5 font-display text-[32px] font-semibold tracking-tight text-graphite",
                    s.tone,
                  )}
                >
                  {s.value}
                </p>
              </div>
            ))}
          </div>

          {/* Integrity check history */}
          <div>
            <div className="flex items-center justify-between">
              <p className="overline">Persisted integrity check history</p>
              <button
                onClick={() => void loadAuditData()}
                className="btn-ghost h-8 px-2.5 text-xs"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Refresh
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search by record title, REC-ID, or CHK-ID…"
                  className="input pl-10"
                />
              </div>
              <div className="flex items-center rounded-xl border border-line bg-paper p-0.5">
                {(["all", "verified", "modified"] as Filter[]).map((f) => (
                  <button
                    key={f}
                    onClick={() => setFilter(f)}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-sm font-medium capitalize transition-colors",
                      filter === f
                        ? "bg-ivory text-graphite"
                        : "text-muted hover:text-graphite",
                    )}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 surface overflow-hidden">
              {loading ? (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading audit
                  history…
                </div>
              ) : filtered.length === 0 ? (
                <EmptyState
                  icon={ShieldCheck}
                  title="No integrity checks recorded"
                  description="Run a verification above or query Evidence Copilot to persist checks."
                />
              ) : (
                <div className="divide-y divide-line">
                  {filtered.map((v) => (
                    <button
                      key={v.check_uid}
                      onClick={() => setSelected(v)}
                      className="flex w-full items-center gap-4 px-4 py-4 text-left transition-colors hover:bg-ivory/70"
                    >
                      <span
                        className={cn(
                          "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
                          v.status === "verified"
                            ? "bg-emerald-soft text-emerald"
                            : "bg-garnet-soft text-garnet",
                        )}
                      >
                        {v.status === "verified" ? (
                          <CheckCircle2 className="h-5 w-5" />
                        ) : (
                          <XCircle className="h-5 w-5" />
                        )}
                      </span>
                      <div className="min-w-0 flex-[2]">
                        <p className="truncate text-sm font-medium text-graphite">
                          {v.record_title}
                        </p>
                        <p className="truncate text-xs text-muted">
                          {v.check_uid} · {v.record_uid} · v{v.revision} ·{" "}
                          {timeAgo(v.checked_at)}
                          {v.chain_status && v.chain_status !== "unconfigured"
                            ? ` · chain: ${v.chain_status}`
                            : ""}
                        </p>
                      </div>
                      <div className="hidden min-w-0 flex-1 items-center gap-2 lg:flex">
                        <span className="mono text-xs text-muted">
                          {shortHash(v.expected_hash, 6, 4)}
                        </span>
                        <ArrowRight className="h-3 w-3 text-muted" />
                        <span
                          className={cn(
                            "mono text-xs",
                            v.status === "modified" ? "text-garnet" : "text-muted",
                          )}
                        >
                          {shortHash(v.computed_hash, 6, 4)}
                        </span>
                      </div>
                      <span
                        className={cn(
                          "chip shrink-0",
                          v.status === "verified"
                            ? "bg-emerald-soft text-emerald"
                            : "bg-garnet-soft text-garnet",
                        )}
                      >
                        {v.status === "verified" ? "Verified" : "Modified"}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Flagged query audit log */}
          <div>
            <p className="overline">Flagged Copilot queries</p>
            <div className="mt-4 surface overflow-hidden">
              {flags.length === 0 ? (
                <EmptyState
                  icon={Flag}
                  title="No flagged queries logged"
                  description="Blocked, out-of-scope, insufficient-evidence, or tampered-source queries appear here."
                />
              ) : (
                <div className="divide-y divide-line">
                  {flags.map((f, idx) => (
                    <div
                      key={`${f.timestamp}-${idx}`}
                      className="flex flex-col gap-1 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-graphite">
                          {f.question}
                        </p>
                        <p className="text-xs text-muted">
                          {f.flag_reason || f.status} · {timeAgo(f.timestamp)}
                        </p>
                      </div>
                      <span className="chip shrink-0 bg-amber-soft text-amber">
                        {f.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === "anchors" && (
        <div className="mt-6 space-y-6">
          {/* Live chain status */}
          <div className="surface grid grid-cols-1 gap-4 p-5 sm:grid-cols-4">
            <div>
              <p className="text-xs text-muted">Chain integration</p>
              <p className="mt-1 text-sm font-semibold text-graphite">
                {chainInfo
                  ? chainInfo.can_write
                    ? "Anchoring active"
                    : chainInfo.configured
                      ? "Read-only"
                      : "Unconfigured"
                  : "Unavailable"}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted">Anchored records</p>
              <p className="mt-1 text-sm font-semibold text-graphite">
                {anchoredCount} / {records.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted">Chain ID</p>
              <p className="mono mt-1 text-sm text-graphite">
                {chainInfo?.chain_id ?? "—"}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted">RecordRegistry</p>
              <p className="mono mt-1 truncate text-xs text-graphite">
                {chainInfo?.contract_address || "Not configured"}
              </p>
            </div>
          </div>

          {anchorError && (
            <div className="flex items-start gap-2 rounded-xl border border-garnet/25 bg-garnet-soft px-4 py-3 text-sm text-garnet">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{anchorError}</span>
            </div>
          )}

          {/* Records on-chain attestation ledger */}
          <div className="surface overflow-hidden">
            {records.length === 0 ? (
              <EmptyState
                icon={Blocks}
                title="No records in Vault"
                description="Register controlled records in the Document Vault to inspect or anchor their SHA-256 attestations."
              />
            ) : (
              <div className="divide-y divide-line">
                {records.map((r) => {
                  const isAnchored =
                    !!r.chain_tx_hash ||
                    r.chain_status === "verified" ||
                    r.chain_status === "mismatch";
                  return (
                    <div
                      key={r.record_uid}
                      className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-medium text-graphite">
                            {r.title}
                          </p>
                          <span className="mono text-xs text-muted">
                            {r.record_uid} · v{r.revision}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted">
                          <span className="mono">
                            SHA-256: {shortHash(r.sha256_digest, 8, 6)}
                          </span>
                          {r.chain_tx_hash && (
                            <span className="inline-flex items-center gap-1 mono">
                              Tx: {shortHash(r.chain_tx_hash, 8, 6)}
                              <CopyButton value={r.chain_tx_hash} />
                            </span>
                          )}
                          {r.block_number != null && (
                            <span>Block #{r.block_number.toLocaleString()}</span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            "chip",
                            r.chain_status === "verified"
                              ? "bg-emerald-soft text-emerald"
                              : r.chain_status === "mismatch"
                                ? "bg-garnet-soft text-garnet"
                                : "bg-ivory text-muted",
                          )}
                        >
                          {r.chain_status || "unanchored"}
                        </span>
                        {!isAnchored && r.ingest_state === "indexed" && (
                          <button
                            onClick={() => void runAnchor(r.record_uid)}
                            disabled={anchoringUid === r.record_uid}
                            className="btn-secondary h-8 px-3 text-xs"
                          >
                            {anchoringUid === r.record_uid ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Blocks className="h-3.5 w-3.5" />
                            )}
                            Anchor on-chain
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === "tools" && (
        <div className="mt-6 space-y-6">
          <LiveCheck />
          <TamperDemo />
        </div>
      )}

      {/* Comparison modal */}
      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        size="lg"
        title="Integrity check details"
        subtitle={
          selected ? `${selected.check_uid} · ${selected.record_title}` : undefined
        }
      >
        {selected && (
          <div className="space-y-5">
            <div
              className={cn(
                "flex items-center gap-3 rounded-xl border px-4 py-3.5",
                selected.status === "verified"
                  ? "border-emerald/20 bg-emerald-soft"
                  : "border-garnet/25 bg-garnet-soft",
              )}
            >
              <span
                className={cn(
                  "flex h-10 w-10 items-center justify-center rounded-full",
                  selected.status === "verified"
                    ? "bg-emerald text-white"
                    : "bg-garnet text-white",
                )}
              >
                {selected.status === "verified" ? (
                  <CheckCircle2 className="h-5 w-5" />
                ) : (
                  <XCircle className="h-5 w-5" />
                )}
              </span>
              <div>
                <p
                  className={cn(
                    "text-sm font-semibold",
                    selected.status === "verified"
                      ? "text-emerald"
                      : "text-garnet",
                  )}
                >
                  {selected.status === "verified"
                    ? "Hashes match — integrity verified"
                    : "Hashes differ — document modified"}
                </p>
                <p className="text-xs text-graphite/70">
                  Checked {formatDateTime(selected.checked_at)}
                </p>
              </div>
            </div>

            {selected.changed_segments.length > 0 && (
              <div className="rounded-xl border border-garnet/25 bg-garnet-soft p-3.5 text-xs text-garnet">
                Changed segments:{" "}
                <span className="mono font-semibold">
                  {selected.changed_segments.join(", ")}
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-ivory p-3.5 text-xs">
              <div>
                <p className="text-muted">Chain verification</p>
                <p className="mt-0.5 font-medium text-graphite capitalize">
                  {selected.chain_status || "unconfigured"}
                </p>
              </div>
              <div>
                <p className="text-muted">Chain / Block</p>
                <p className="mt-0.5 mono text-graphite">
                  {selected.chain_id != null ? `ID ${selected.chain_id}` : "—"}
                  {selected.block_number != null
                    ? ` · #${selected.block_number.toLocaleString()}`
                    : ""}
                </p>
              </div>
              {selected.chain_tx_hash && (
                <div className="col-span-2">
                  <p className="text-muted">Anchor transaction</p>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <code className="mono break-all text-graphite">
                      {selected.chain_tx_hash}
                    </code>
                    <CopyButton value={selected.chain_tx_hash} />
                  </div>
                </div>
              )}
              {selected.on_chain_hash && (
                <div className="col-span-2">
                  <p className="text-muted">On-chain anchored SHA-256</p>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <code className="mono break-all text-graphite">
                      {selected.on_chain_hash}
                    </code>
                    <CopyButton value={selected.on_chain_hash} />
                  </div>
                </div>
              )}
            </div>

            <div>
              <p className="overline mb-2">Expected · registered SHA-256</p>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-ivory p-3">
                <code className="mono break-all text-graphite">
                  {selected.expected_hash}
                </code>
                <CopyButton value={selected.expected_hash} />
              </div>
            </div>

            <div>
              <p className="overline mb-2">Computed · current on-disk file</p>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-ivory p-3">
                <HashDiff
                  expected={selected.expected_hash}
                  actual={selected.computed_hash}
                />
                {selected.computed_hash && (
                  <CopyButton value={selected.computed_hash} />
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </Page>
  );
}
