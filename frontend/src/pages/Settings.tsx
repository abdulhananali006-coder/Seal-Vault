import { useEffect, useState } from "react";
import Page from "@/components/common/Page";
import CopyButton from "@/components/common/CopyButton";
import { getChainStatus } from "@/services/api";
import type { ChainConfigStatus } from "@/types";
import { useAuth } from "@/context/AuthContext";
import { supabaseConfigured } from "@/services/supabase";

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function Settings() {
  const { user, profile } = useAuth();
  const [chainInfo, setChainInfo] = useState<ChainConfigStatus | null>(null);
  const [apiHealthy, setApiHealthy] = useState<boolean | null>(null);

  const apiBase =
    import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

  useEffect(() => {
    getChainStatus()
      .then(setChainInfo)
      .catch(() => setChainInfo(null));

    fetch(`${apiBase}/health`)
      .then((res) => setApiHealthy(res.ok))
      .catch(() => setApiHealthy(false));
  }, [apiBase]);

  const displayName =
    profile?.full_name || user?.email?.split("@")[0] || "User";
  const roleLabel = profile?.role === "admin" ? "Administrator" : "Viewer";
  const email = user?.email ?? "";

  const frontendRpc = import.meta.env.VITE_CHAIN_RPC_URL?.trim() || "";
  const frontendContract = import.meta.env.VITE_CONTRACT_ADDRESS?.trim() || "";
  const effectiveRpc = frontendRpc || chainInfo?.rpc_url || "Not configured";
  const effectiveContract =
    frontendContract ||
    chainInfo?.contract_address ||
    "Not deployed / unconfigured";

  return (
    <Page>
      <header className="max-w-2xl">
        <p className="overline mb-3">Configuration</p>
        <h1 className="font-display text-hero font-semibold tracking-tight text-graphite">
          Settings
        </h1>
        <p className="mt-2 text-[15px] text-muted">
          Authenticated operator profile and live backend, API, and
          RecordRegistry contract configuration.
        </p>
      </header>

      <div className="mt-8 space-y-10">
        {/* Account & Supabase auth */}
        <section>
          <h2 className="mb-3 text-[15px] font-semibold text-graphite">
            Account &amp; authentication
          </h2>
          <div className="surface p-5">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-indigo text-lg font-semibold text-white">
                  {initialsOf(displayName)}
                </span>
                <div>
                  <p className="text-sm font-medium text-graphite">
                    {displayName}
                  </p>
                  <p className="text-xs text-muted">{roleLabel}</p>
                </div>
              </div>
              <span className="chip bg-emerald-soft text-emerald">
                {supabaseConfigured ? "Supabase active" : "Auth unconfigured"}
              </span>
            </div>
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Full name</label>
                <input
                  className="input"
                  value={displayName}
                  readOnly
                  disabled
                />
              </div>
              <div>
                <label className="label">Role</label>
                <input className="input" value={roleLabel} readOnly disabled />
              </div>
              <div className="sm:col-span-2">
                <label className="label">Email</label>
                <input
                  className="input"
                  type="email"
                  value={email}
                  readOnly
                  disabled
                />
              </div>
              {user?.id && (
                <div className="sm:col-span-2">
                  <label className="label">User ID</label>
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-ivory p-3">
                    <code className="mono break-all text-graphite">
                      {user.id}
                    </code>
                    <CopyButton value={user.id} />
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Backend API status */}
        <section>
          <h2 className="mb-3 text-[15px] font-semibold text-graphite">
            Backend API
          </h2>
          <div className="surface space-y-3 p-5">
            <div className="flex items-center justify-between rounded-xl border border-line bg-ivory px-3 py-2.5">
              <div>
                <p className="text-[11px] text-muted">Health check</p>
                <p className="text-sm font-medium text-graphite">
                  {apiHealthy === null
                    ? "Checking…"
                    : apiHealthy
                      ? "Connected (/health OK)"
                      : "Unreachable"}
                </p>
              </div>
              <span
                className={
                  apiHealthy
                    ? "chip bg-emerald-soft text-emerald"
                    : "chip bg-garnet-soft text-garnet"
                }
              >
                {apiHealthy === null
                  ? "Checking"
                  : apiHealthy
                    ? "Online"
                    : "Offline"}
              </span>
            </div>
            <div className="rounded-xl border border-line bg-ivory p-3">
              <p className="mb-1 text-[11px] text-muted">VITE_API_BASE_URL</p>
              <div className="flex items-center justify-between gap-2">
                <code className="mono break-all text-graphite">{apiBase}</code>
                <CopyButton value={apiBase} />
              </div>
            </div>
          </div>
        </section>

        {/* Blockchain network */}
        <section>
          <h2 className="mb-3 text-[15px] font-semibold text-graphite">
            Blockchain network (RecordRegistry)
          </h2>
          <div className="surface space-y-3 p-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-line bg-ivory px-3 py-2.5">
                <p className="text-[11px] text-muted">Backend status</p>
                <p className="text-sm font-medium text-graphite">
                  {chainInfo
                    ? chainInfo.can_write
                      ? "Anchoring active"
                      : chainInfo.configured
                        ? "Read-only"
                        : "Unconfigured"
                    : "Unavailable"}
                </p>
              </div>
              <div className="rounded-xl border border-line bg-ivory px-3 py-2.5">
                <p className="text-[11px] text-muted">Chain ID</p>
                <p className="mono text-sm text-graphite">
                  {chainInfo?.chain_id ?? "—"}
                </p>
              </div>
              <div className="col-span-2 rounded-xl border border-line bg-ivory px-3 py-2.5 sm:col-span-1">
                <p className="text-[11px] text-muted">Chain required</p>
                <p className="text-sm font-medium text-graphite">
                  {chainInfo ? (chainInfo.chain_required ? "Yes" : "Optional") : "—"}
                </p>
              </div>
            </div>
            <div className="rounded-xl border border-line bg-ivory p-3">
              <p className="mb-1 text-[11px] text-muted">Configured RPC URL</p>
              <div className="flex items-center justify-between gap-2">
                <code className="mono break-all text-graphite">
                  {effectiveRpc}
                </code>
                {(frontendRpc || chainInfo?.rpc_url) && (
                  <CopyButton value={effectiveRpc} />
                )}
              </div>
            </div>
            <div className="rounded-xl border border-line bg-ivory p-3">
              <p className="mb-1 text-[11px] text-muted">Contract address</p>
              <div className="flex items-center justify-between gap-2">
                <code className="mono break-all text-graphite">
                  {effectiveContract}
                </code>
                {(frontendContract || chainInfo?.contract_address) && (
                  <CopyButton value={effectiveContract} />
                )}
              </div>
            </div>
            <p className="text-xs text-muted">
              Values are read from <code>VITE_CHAIN_RPC_URL</code>,{" "}
              <code>VITE_CONTRACT_ADDRESS</code>, and backend{" "}
              <code>GET /api/v1/audit/chain</code>.
            </p>
          </div>
        </section>
      </div>
    </Page>
  );
}
