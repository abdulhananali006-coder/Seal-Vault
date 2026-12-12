import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  ArrowUpRight,
  Sparkles,
  FileText,
  ShieldCheck,
  ShieldAlert,
  Activity,
  Clock,
  CheckCircle2,
  XCircle,
  CornerDownLeft,
} from "lucide-react";
import Page from "@/components/common/Page";
import StatusBadge from "@/components/common/StatusBadge";
import { useRecords } from "@/context/RecordsContext";
import {
  deriveDisplayStatus,
  getIntegrityChecks,
  inferDocType,
} from "@/services/api";
import type { IntegrityCheckItem } from "@/types";
import { formatDate, timeAgo, cn } from "@/utils/format";

const prompts = [
  "How quickly must a Serious Adverse Event be reported?",
  "What PPE and biosafety cabinet rules apply in BSL-2?",
  "What is the out-of-tolerance CAPA procedure for instruments?",
  "Compare reporting timelines across our clinical and biosafety docs.",
];

export default function Home() {
  const navigate = useNavigate();
  const { records } = useRecords();
  const [q, setQ] = useState("");
  const [checks, setChecks] = useState<IntegrityCheckItem[]>([]);

  useEffect(() => {
    getIntegrityChecks(10)
      .then(setChecks)
      .catch(() => setChecks([]));
  }, []);

  const totalRecords = records.length;
  const verifiedRecords = records.filter(
    (r) => r.verification_status === "verified",
  ).length;
  const modifiedRecords = records.filter(
    (r) => r.verification_status === "modified",
  ).length;

  const metrics = [
    { label: "Records indexed", value: totalRecords, icon: FileText, to: "/vault" },
    {
      label: "Verified sources",
      value: verifiedRecords,
      icon: ShieldCheck,
      accent: "text-emerald",
      to: "/audit",
    },
    {
      label: "Modified sources",
      value: modifiedRecords,
      icon: ShieldAlert,
      accent: "text-garnet",
      to: "/audit",
    },
    {
      label: "Audit checks logged",
      value: checks.length,
      icon: Activity,
      to: "/audit",
    },
  ];

  const recentRecords = records.slice(0, 5);
  const recentChecks = checks.slice(0, 5);
  const health =
    totalRecords === 0 ? 0 : Math.round((verifiedRecords / totalRecords) * 100);

  function ask(text: string) {
    const query = text.trim();
    if (!query) return;
    navigate(`/copilot?q=${encodeURIComponent(query)}`);
  }

  return (
    <Page width="wide">
      {/* Hero */}
      <header className="max-w-2xl">
        <p className="overline mb-3">SOP &amp; Compliance Console</p>
        <h1 className="font-display text-display font-semibold tracking-tight text-graphite text-balance">
          Compliance evidence, verified.
        </h1>
        <p className="mt-4 text-[17px] leading-relaxed text-muted text-balance">
          Query controlled SOPs, clinical protocols, and calibration records
          with segment-level SHA-256 integrity checks.
        </p>
      </header>

      {/* Ask box */}
      <div className="mt-8 max-w-2xl">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(q);
          }}
          className="group rounded-2xl border border-line bg-paper p-2 shadow-card transition-shadow focus-within:shadow-lift"
        >
          <div className="flex items-center gap-2">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo text-white">
              <Sparkles className="h-5 w-5" />
            </span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Ask anything about your controlled SOPs…"
              className="flex-1 bg-transparent px-1 py-2 text-[15px] text-graphite outline-none placeholder:text-muted"
            />
            <button
              type="submit"
              className="btn-primary h-10 px-4"
              disabled={!q.trim()}
            >
              Ask
              <CornerDownLeft className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
        <div className="mt-3 flex flex-wrap gap-2">
          {prompts.map((p) => (
            <button
              key={p}
              onClick={() => ask(p)}
              className="rounded-full border border-line bg-paper px-3 py-1.5 text-[13px] text-muted transition-colors hover:border-[#cbd5e1] hover:text-graphite"
            >
              {p}
            </button>
          ))}
        </div>

        {/* Quick actions */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Link
            to="/vault?upload=1"
            className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1.5 text-[13px] font-medium text-indigo transition-colors hover:bg-lavender"
          >
            <FileText className="h-3.5 w-3.5" />
            Register a record
          </Link>
          <Link
            to="/audit"
            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-soft px-3 py-1.5 text-[13px] font-medium text-emerald transition-colors hover:brightness-[0.97]"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Verify a file
          </Link>
        </div>
      </div>

      {/* Metrics */}
      <div className="mt-12 grid grid-cols-2 gap-x-8 gap-y-6 border-y border-line py-6 lg:grid-cols-4">
        {metrics.map((m) => (
          <Link key={m.label} to={m.to} className="group block">
            <div className="flex items-center gap-2 text-muted">
              <m.icon className={cn("h-4 w-4", m.accent)} />
              <span className="text-[13px]">{m.label}</span>
            </div>
            <p className="mt-1.5 font-display text-[32px] font-semibold tracking-tight text-graphite">
              {m.value}
            </p>
          </Link>
        ))}
      </div>

      {/* Two-column composition */}
      <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-5">
        {/* Recent vault records */}
        <section className="lg:col-span-3">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-graphite">
              Vault records
            </h2>
            <Link
              to="/vault"
              className="inline-flex items-center gap-1 text-[13px] font-medium text-indigo hover:text-indigo-600"
            >
              Open vault <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="surface divide-y divide-line overflow-hidden">
            {recentRecords.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">
                No indexed records loaded yet.
              </p>
            ) : (
              recentRecords.map((rec) => (
                <Link
                  key={rec.record_uid}
                  to={`/vault?doc=${encodeURIComponent(rec.record_uid)}`}
                  className="flex items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-ivory/70"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ivory text-[10px] font-semibold text-muted">
                    {inferDocType(rec.title)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-graphite">
                      {rec.title}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {rec.record_uid} · v{rec.revision} ·{" "}
                      {formatDate(rec.created_at)}
                    </p>
                  </div>
                  <StatusBadge status={deriveDisplayStatus(rec)} size="sm" />
                </Link>
              ))
            )}
          </div>
        </section>

        {/* Recent integrity checks + health */}
        <section className="lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-graphite">
              Integrity checks
            </h2>
            <Link
              to="/audit"
              className="inline-flex items-center gap-1 text-[13px] font-medium text-indigo hover:text-indigo-600"
            >
              Audit center <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="surface mb-4 p-4">
            <div className="flex items-center justify-between">
              <p className="text-[13px] text-muted">Vault integrity health</p>
              <span className="text-[13px] font-semibold text-emerald">
                {health}% verified
              </span>
            </div>
            <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-ivory">
              <div
                className="h-full rounded-full bg-emerald transition-all"
                style={{ width: `${health}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-muted">
              {modifiedRecords} record
              {modifiedRecords === 1 ? "" : "s"} need review.
            </p>
          </div>

          <div className="surface divide-y divide-line overflow-hidden">
            {recentChecks.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">
                No integrity checks logged yet. Query Evidence Copilot or verify
                a record in the Audit Center.
              </p>
            ) : (
              recentChecks.map((v) => (
                <div
                  key={v.check_uid}
                  className="flex items-center gap-3 px-4 py-3"
                >
                  <span
                    className={cn(
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
                      v.status === "verified"
                        ? "bg-emerald-soft text-emerald"
                        : "bg-garnet-soft text-garnet",
                    )}
                  >
                    {v.status === "verified" ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : (
                      <XCircle className="h-4 w-4" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-graphite">
                      {v.record_title}
                    </p>
                    <p className="flex items-center gap-1 text-xs text-muted">
                      <Clock className="h-3 w-3" />
                      {timeAgo(v.checked_at)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </Page>
  );
}
