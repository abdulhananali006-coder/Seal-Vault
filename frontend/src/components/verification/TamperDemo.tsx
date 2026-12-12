import { useEffect, useState } from "react";
import {
  CheckCircle2,
  XCircle,
  FileText,
  Lock,
  Pencil,
  RotateCcw,
  ShieldAlert,
  AlertTriangle,
} from "lucide-react";
import CopyButton from "@/components/common/CopyButton";
import HashDiff from "@/components/common/HashDiff";
import { sha256Text, hashesEqual } from "@/utils/crypto";
import { cn } from "@/utils/format";

const ORIGINAL_TEXT = `EQUIPMENT CALIBRATION SOP (SAMPLE - SYNTHETIC DATA)
Revision 1.4

1. Micropipettes must perform within ±1.0% accuracy at nominal volume.
2. Analytical balances require formal external calibration every 6 months.
3. Out-of-tolerance instruments require a CAPA investigation within 48 hours.
`;

interface Registration {
  hash: string;
  at: Date;
}

/**
 * Interactive tampering sandbox using real Web Crypto SHA-256 digests.
 */
export default function TamperDemo() {
  const [text, setText] = useState(ORIGINAL_TEXT);
  const [registered, setRegistered] = useState<Registration | null>(null);
  const [currentHash, setCurrentHash] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!registered) return;
    let cancelled = false;
    sha256Text(text)
      .then((h) => {
        if (!cancelled) setCurrentHash(h);
      })
      .catch((err) => {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Could not hash text.");
      });
    return () => {
      cancelled = true;
    };
  }, [text, registered]);

  const outcome: "verified" | "modified" | null =
    registered && currentHash
      ? hashesEqual(currentHash, registered.hash)
        ? "verified"
        : "modified"
      : null;

  async function register() {
    setError(null);
    setBusy(true);
    try {
      const h = await sha256Text(text);
      setRegistered({ hash: h, at: new Date() });
      setCurrentHash(h);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not hash text.");
    } finally {
      setBusy(false);
    }
  }

  function applySampleTampering() {
    setText((t) => t.replace("48 hours", "480 hours"));
  }

  function reset() {
    setText(ORIGINAL_TEXT);
    setRegistered(null);
    setCurrentHash(null);
    setError(null);
  }

  const buttonClass =
    "inline-flex items-center gap-1.5 rounded-xl border border-line bg-paper px-3.5 py-2 text-sm font-medium text-graphite transition-colors hover:bg-ivory disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <div className="surface overflow-hidden">
      <div className="flex items-center gap-3 border-b border-line px-5 py-4">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo">
          <ShieldAlert className="h-4 w-4" />
        </span>
        <div>
          <p className="text-sm font-semibold text-graphite">Tamper sandbox</p>
          <p className="text-xs text-muted">
            Snapshot an SOP baseline with SHA-256, edit a tolerance or deadline,
            and watch the digest diverge immediately.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 p-5 lg:grid-cols-2">
        {/* Left: the document */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium text-graphite">
            <FileText className="h-4 w-4 text-muted" />
            Equipment_Calibration_SOP_SAMPLE.txt
          </div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={!registered}
            rows={9}
            className={cn(
              "input mono w-full resize-y text-xs leading-relaxed",
              !registered && "opacity-70",
            )}
          />
          {!registered && (
            <p className="text-xs text-muted">
              Record the baseline hash first. Then the text becomes editable to
              simulate silent tampering.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              onClick={register}
              disabled={!!registered || busy}
              className={buttonClass}
            >
              <Lock className="h-4 w-4" />
              1. Snapshot baseline
            </button>
            <button
              onClick={applySampleTampering}
              disabled={!registered}
              className={buttonClass}
            >
              <Pencil className="h-4 w-4" />
              2. Tamper (48 hours → 480 hours)
            </button>
            <button onClick={reset} className={buttonClass}>
              <RotateCcw className="h-4 w-4" />
              Reset
            </button>
          </div>
          {registered && (
            <p className="text-xs text-muted">
              You can also edit any single character in the text box above.
            </p>
          )}
        </div>

        {/* Right: hashes + verdict */}
        <div className="space-y-4">
          <div>
            <p className="label">Recorded baseline hash</p>
            <div className="flex min-h-[46px] items-center justify-between gap-2 rounded-xl border border-line bg-ivory p-3">
              {registered ? (
                <>
                  <code className="mono break-all text-graphite">
                    {registered.hash}
                  </code>
                  <CopyButton value={registered.hash} />
                </>
              ) : (
                <span className="text-xs text-muted">Not recorded yet.</span>
              )}
            </div>
            {registered && (
              <p className="mt-1.5 text-xs text-muted">
                Recorded {registered.at.toLocaleString()}
              </p>
            )}
          </div>

          <div>
            <p className="label">Current hash · recomputed live</p>
            <div className="flex min-h-[46px] items-center rounded-xl border border-line bg-ivory p-3">
              {registered && currentHash ? (
                outcome === "modified" ? (
                  <HashDiff expected={registered.hash} actual={currentHash} />
                ) : (
                  <code className="mono break-all text-graphite">
                    {currentHash}
                  </code>
                )
              ) : (
                <span className="text-xs text-muted">
                  Appears after baseline snapshot.
                </span>
              )}
            </div>
          </div>

          {error ? (
            <div className="flex items-start gap-2 rounded-xl border border-garnet/25 bg-garnet-soft px-4 py-3 text-sm text-garnet">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : outcome ? (
            <div
              className={cn(
                "flex items-center gap-3 rounded-xl border px-4 py-3.5 animate-fade-in",
                outcome === "verified"
                  ? "border-emerald/20 bg-emerald-soft"
                  : "border-garnet/25 bg-garnet-soft",
              )}
            >
              <span
                className={cn(
                  "flex h-10 w-10 items-center justify-center rounded-full text-white",
                  outcome === "verified" ? "bg-emerald" : "bg-garnet",
                )}
              >
                {outcome === "verified" ? (
                  <CheckCircle2 className="h-5 w-5" />
                ) : (
                  <XCircle className="h-5 w-5" />
                )}
              </span>
              <div>
                <p
                  className={cn(
                    "text-sm font-semibold",
                    outcome === "verified" ? "text-emerald" : "text-garnet",
                  )}
                >
                  {outcome === "verified"
                    ? "Verified: document unchanged"
                    : "Modified: tampering detected"}
                </p>
                <p className="text-xs text-graphite/70">
                  {outcome === "verified"
                    ? "The hash matches the baseline record."
                    : "Highlighted hex characters show where the SHA-256 digest diverged."}
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-line bg-ivory/50 px-4 py-3.5 text-sm text-muted">
              The verdict appears after you snapshot the baseline.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
