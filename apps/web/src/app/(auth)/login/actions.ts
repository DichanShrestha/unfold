"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { SignInFormState } from "@/lib/form-state";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isGoogleSignInEnabled } from "@/lib/supabase/settings";

async function getOrigin(): Promise<string> {
  const requestHeaders = await headers();
  const host =
    requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const protocol = requestHeaders.get("x-forwarded-proto") ?? "http";

  return `${protocol}://${host ?? "localhost:3000"}`;
}

const GOOGLE_DISABLED_MESSAGE =
  "Google sign-in is not enabled for this Supabase project. Turn it on in Authentication → Providers → Google, then try again.";

/**
 * Google is the only sign-in method (ADR 0007). We never see or store a
 * password; Supabase completes the OAuth exchange and returns a PKCE `code` to
 * `/auth/callback`, which turns it into a cookie session.
 */
export async function signInWithGoogle(
  _previousState: SignInFormState,
  _formData: FormData,
): Promise<SignInFormState> {
  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    return {
      error:
        "Supabase is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and a publishable key.",
    };
  }

  if ((await isGoogleSignInEnabled()) === false) {
    return { error: GOOGLE_DISABLED_MESSAGE };
  }

  const origin = await getOrigin();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origin}/auth/callback?next=/dashboard`,
      queryParams: { prompt: "select_account" },
    },
  });

  if (error || !data.url) {
    console.error("[auth] google oauth start failed", error);

    return {
      error:
        "Could not start Google sign-in. Check the Google provider settings in Supabase and try again.",
    };
  }

  // The PKCE verifier was written to cookies by the Supabase client above, so
  // the callback can exchange the code for a session.
  redirect(data.url);
}
