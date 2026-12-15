/**
 * Supabase configuration is optional at build time so the app can run (and
 * build) before credentials exist. Nothing here is a secret: publishable
 * (anon) keys are public by design, and authorization is enforced in server
 * code.
 */
export type SupabaseConfig = {
  url: string;
  anonKey: string;
};

export function getSupabaseConfig(): SupabaseConfig | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // Supabase's newer publishable keys replace the legacy anon key. Support
  // both so either naming works.
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    return null;
  }

  return { url, anonKey };
}

export function isAuthConfigured(): boolean {
  return getSupabaseConfig() !== null;
}
