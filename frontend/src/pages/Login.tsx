import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { AlertTriangle, Loader2 } from "lucide-react";
import { supabase, supabaseConfigured } from "@/services/supabase";
import { useAuth } from "@/context/AuthContext";

export default function Login() {
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Already logged in? Go straight to the app.
  if (!loading && session) {
    return <Navigate to={from} replace />;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!supabaseConfigured) {
      setError("Supabase is not configured. Check the frontend/.env file.");
      return;
    }
    setBusy(true);
    const { error: err } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setBusy(false);
    if (err) {
      setError(err.message);
    } else {
      navigate(from, { replace: true });
    }
  }

  async function handleGoogle() {
    setError(null);
    if (!supabaseConfigured) {
      setError("Supabase is not configured. Check the frontend/.env file.");
      return;
    }
    const { error: err } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    if (err) setError(err.message);
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="surface w-full max-w-md p-8">
        <p className="font-display text-2xl font-semibold tracking-tight text-graphite">
          SealVault
        </p>
        <h1 className="mt-6 font-display text-3xl font-semibold tracking-tight text-graphite">
          Welcome back.
        </h1>
        <p className="mt-2 text-sm text-muted">
          Log in to query SOPs and verify compliance evidence.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="label" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="input"
            />
          </div>
          <div>
            <label className="label" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Your password"
              className="input"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-garnet/25 bg-garnet-soft px-4 py-3 text-sm text-garnet">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Log in
          </button>
        </form>

        <div className="my-5 flex items-center gap-3 text-xs text-muted">
          <span className="h-px flex-1 bg-line" />
          or
          <span className="h-px flex-1 bg-line" />
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-paper px-4 py-2.5 text-sm font-medium text-graphite transition-colors hover:bg-ivory"
        >
          Continue with Google
        </button>

        <p className="mt-6 text-center text-sm text-muted">
          New here?{" "}
          <Link to="/signup" className="font-medium text-indigo hover:underline">
            Create an account
          </Link>
        </p>
        <p className="mt-4 text-center text-sm text-muted">
  <Link
    to="/compare"
    className="font-medium text-indigo hover:underline"
  >
    Compare Documents Without Logging In
  </Link>
</p>
      </div>
    </div>
  );
}