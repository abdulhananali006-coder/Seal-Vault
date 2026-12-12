import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { supabase, supabaseConfigured } from "@/services/supabase";
import { useAuth } from "@/context/AuthContext";

export default function Signup() {
  const { session, loading } = useAuth();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkEmail, setCheckEmail] = useState(false);

  // Already logged in? Go straight to the app.
  if (!loading && session) {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!supabaseConfigured) {
      setError("Supabase is not configured. Check the frontend/.env file.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }

    setBusy(true);
    const { data, error: err } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: fullName.trim() },
        emailRedirectTo: window.location.origin,
      },
    });
    setBusy(false);

    if (err) {
      setError(err.message);
      return;
    }
    // If email confirmation is switched on, there is no session yet.
    if (!data.session) {
      setCheckEmail(true);
    }
    // If there is a session, AuthContext sees it and this page redirects.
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

  if (checkEmail) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4 py-10">
        <div className="surface w-full max-w-md p-8 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-soft text-emerald">
            <CheckCircle2 className="h-6 w-6" />
          </span>
          <h1 className="mt-5 font-display text-2xl font-semibold tracking-tight text-graphite">
            Check your email
          </h1>
          <p className="mt-2 text-sm text-muted">
            We sent a confirmation link to {email}. Open it, then come back and
            log in.
          </p>
          <Link
            to="/login"
            className="mt-6 inline-block text-sm font-medium text-indigo hover:underline"
          >
            Go to log in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="surface w-full max-w-md p-8">
        <p className="font-display text-2xl font-semibold tracking-tight text-graphite">
          SealVault
        </p>
        <h1 className="mt-6 font-display text-3xl font-semibold tracking-tight text-graphite">
          Create your account.
        </h1>
        <p className="mt-2 text-sm text-muted">
          Sign up to query SOPs and verify compliance evidence.
        </p>

        <button
          type="button"
          onClick={handleGoogle}
          className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-paper px-4 py-2.5 text-sm font-medium text-graphite transition-colors hover:bg-ivory"
        >
          Sign up with Google
        </button>

        <div className="my-5 flex items-center gap-3 text-xs text-muted">
          <span className="h-px flex-1 bg-line" />
          or use your email
          <span className="h-px flex-1 bg-line" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label" htmlFor="fullName">
              Full name
            </label>
            <input
              id="fullName"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your name"
              className="input"
            />
          </div>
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
              placeholder="At least 8 characters"
              className="input"
            />
          </div>
          <div>
            <label className="label" htmlFor="confirm">
              Confirm password
            </label>
            <input
              id="confirm"
              type="password"
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Type it again"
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
            Create account
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-muted">
          Already have an account?{" "}
          <Link to="/login" className="font-medium text-indigo hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}