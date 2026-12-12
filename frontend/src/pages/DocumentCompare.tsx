
import { useState } from "react";
import { Link } from "react-router-dom";
import { sha256File } from "@/utils/crypto";
import CopyButton from "@/components/common/CopyButton";
import {
  FileSearch,
  ShieldCheck,
  ShieldAlert,
  ArrowLeft
} from "lucide-react";

export default function DocumentCompare() {
  const [file1, setFile1] = useState<File | null>(null);
  const [file2, setFile2] = useState<File | null>(null);

  const [hash1, setHash1] = useState("");
  const [hash2, setHash2] = useState("");

  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function resetResult() {
    setHash1("");
    setHash2("");
    setResult("");
    setError("");
  }

  async function compareFiles() {
    resetResult();

    if (!file1 || !file2) {
      setError("Please select both files.");
      return;
    }

    const maxSize = 50 * 1024 * 1024;

    if (file1.size > maxSize || file2.size > maxSize) {
      setError("Each file must be 50 MB or smaller.");
      return;
    }

    setBusy(true);

    try {
      const firstHash = await sha256File(file1);
      const secondHash = await sha256File(file2);

      setHash1(firstHash);
      setHash2(secondHash);

      if (firstHash === secondHash) {
        setResult("match");
      } else {
        setResult("different");
      }
    } catch {
      setError("Unable to calculate file hashes.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen px-4 py-10">

      <div className="mx-auto max-w-4xl">

        <Link
          to="/login"
          className="flex items-center gap-2 text-sm text-indigo"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to login
        </Link>

        <div className="surface mt-6 p-8">

          <div className="flex items-center gap-3">
            <FileSearch className="h-8 w-8 text-indigo" />

            <h1 className="font-display text-3xl font-semibold text-graphite">
              Document Comparison
            </h1>
          </div>

          <p className="mt-3 text-sm text-muted">
            Compare two files using SHA-256 hashing.
            Your files are processed locally in your browser.
          </p>

          <div className="mt-8 grid gap-5 md:grid-cols-2">

            <div className="rounded-xl border border-line p-5">

              <label htmlFor="original-file" className="label">
                Original Document
              </label>

              <input
                id="original-file"
                type="file"
                disabled={busy}
                className="mt-3 block w-full text-sm"
                onChange={(e) => {
                  setFile1(e.target.files?.[0] ?? null);
                  resetResult();
                }}
              />

              {file1 && (
                <p className="mt-3 break-all text-sm text-muted">
                  Selected: {file1.name}
                </p>
              )}

            </div>

            <div className="rounded-xl border border-line p-5">

              <label htmlFor="comparison-file" className="label">
                Comparison Document
              </label>

              <input
                id="comparison-file"
                type="file"
                disabled={busy}
                className="mt-3 block w-full text-sm"
                onChange={(e) => {
                  setFile2(e.target.files?.[0] ?? null);
                  resetResult();
                }}
              />

              {file2 && (
                <p className="mt-3 break-all text-sm text-muted">
                  Selected: {file2.name}
                </p>
              )}

            </div>

          </div>

          <button
            type="button"
            onClick={compareFiles}
            disabled={busy || !file1 || !file2}
            className="mt-6 w-full rounded-xl bg-indigo px-4 py-3 font-medium text-white disabled:opacity-50"
          >
            {busy ? "Comparing..." : "Compare Documents"}
          </button>

          {error && (
            <p role="alert" className="mt-4 text-sm text-garnet">
              {error}
            </p>
          )}

          {result && (
            <div aria-live="polite" className="mt-8 space-y-4">

              <div
                className={`flex items-center gap-3 rounded-xl p-5 ${
                  result === "match"
                    ? "bg-emerald-soft text-emerald"
                    : "bg-garnet-soft text-garnet"
                }`}
              >

                {result === "match" ? (
                  <ShieldCheck className="h-8 w-8 shrink-0" />
                ) : (
                  <ShieldAlert className="h-8 w-8 shrink-0" />
                )}

                <div>
                  <h2 className="text-lg font-semibold">
                    {result === "match"
                      ? "Files Match"
                      : "Files Are Different"}
                  </h2>

                  <p className="text-sm">
                    {result === "match"
                      ? "Both files have the same SHA-256 hash."
                      : "The files have different SHA-256 hashes."}
                  </p>
                </div>

              </div>

              <div className="rounded-xl border border-line p-4">
                <p className="label">Original SHA-256 Hash</p>

                <p className="mt-2 break-all font-mono text-xs">
                  {hash1}
                </p>

                <CopyButton value={hash1} label="Copy hash" />
              </div>

              <div className="rounded-xl border border-line p-4">
                <p className="label">Comparison SHA-256 Hash</p>

                <p className="mt-2 break-all font-mono text-xs">
                  {hash2}
                </p>

                <CopyButton value={hash2} label="Copy hash" />
              </div>

              <p className="text-xs text-muted">
                This comparison checks file integrity only.
                It does not establish blockchain registration
                or document authenticity.
              </p>

            </div>
          )}

        </div>

      </div>

    </div>
  );
}
