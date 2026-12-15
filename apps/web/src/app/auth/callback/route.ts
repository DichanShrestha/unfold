import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * OAuth landing point. Supabase sends the browser back here with a PKCE
 * `code`, or with `error`/`error_description` when consent was denied.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const oauthError = searchParams.get("error");
  const requestedNext = searchParams.get("next") ?? "/dashboard";
  const next = requestedNext.startsWith("/") ? requestedNext : "/dashboard";

  if (oauthError) {
    console.warn("[auth] oauth callback error", {
      error: oauthError,
      description: searchParams.get("error_description"),
    });

    return NextResponse.redirect(new URL("/login?error=oauth", origin));
  }

  if (code) {
    const supabase = await createSupabaseServerClient();

    if (supabase) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);

      if (!error) {
        return NextResponse.redirect(new URL(next, origin));
      }

      console.error("[auth] code exchange failed", error);
    }
  }

  return NextResponse.redirect(new URL("/login?error=callback", origin), {
    status: 303,
  });
}
