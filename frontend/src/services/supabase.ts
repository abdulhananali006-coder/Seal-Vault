import { createClient } from "@supabase/supabase-js";

// Settings come from the private frontend/.env file (never uploaded to Git).
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as
  | string
  | undefined;

/** True when real Supabase settings are present in .env. */
export const supabaseConfigured =
  !!url && !!key && !url.startsWith("PASTE_") && !key.startsWith("PASTE_");

/**
 * The one shared Supabase client used by the whole app.
 * If .env is missing, harmless dummy values are used so the app still opens
 * (login will simply show a "not configured" message).
 */
export const supabase = createClient(
  supabaseConfigured ? (url as string) : "http://localhost",
  supabaseConfigured ? (key as string) : "missing-key",
);