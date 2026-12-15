import "server-only";

import { getSupabaseConfig } from "@/lib/env";

type AuthSettings = {
  external?: Record<string, boolean>;
  disable_signup?: boolean;
};

/**
 * Google sign-in is the only method (ADR 0007), so a project with the provider
 * switched off would bounce users to a raw JSON error page. This asks the
 * project first and lets the UI explain what to fix.
 *
 * Returns `null` when the check itself fails, so an unreachable settings
 * endpoint never blocks a sign-in attempt that might otherwise work.
 */
export async function isGoogleSignInEnabled(): Promise<boolean | null> {
  const config = getSupabaseConfig();

  if (!config) {
    return false;
  }

  try {
    const response = await fetch(`${config.url}/auth/v1/settings`, {
      headers: { apikey: config.anonKey },
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });

    if (!response.ok) {
      return null;
    }

    const settings = (await response.json()) as AuthSettings;

    return settings.external?.google === true;
  } catch {
    return null;
  }
}
