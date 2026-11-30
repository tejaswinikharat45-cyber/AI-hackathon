import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Shared Supabase client for the customer app.
 *
 * Reads the project URL and the public "anon" key from the environment (see .env.example).
 * When they are missing it is `null`, and the app keeps running on its built-in demo data,
 * so nothing breaks before the project is connected.
 *
 * Never put the secret `service_role` key in this app: the anon key is the only one meant for browsers,
 * and the database's row-level security rules decide what it may do.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabase: SupabaseClient | null = url && anonKey ? createClient(url, anonKey) : null;

export const supabaseConfigured = supabase !== null;

/** Quick health check: true when the project answers and the schema has been installed. */
export async function checkSupabase(): Promise<{ ok: boolean; message: string }> {
  if (!supabase) return { ok: false, message: "Supabase keys are not set (see .env.example)." };
  const { error } = await supabase.from("listings").select("id", { head: true, count: "exact" }).limit(1);
  if (error) return { ok: false, message: error.message };
  return { ok: true, message: "Connected to Supabase." };
}
