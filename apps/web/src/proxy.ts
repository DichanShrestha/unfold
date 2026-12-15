import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/env";

/**
 * Refreshes the Supabase session cookie before rendering and keeps signed-out
 * visitors away from the dashboard.
 *
 * This is a convenience boundary, not the authorization layer: every page and
 * Server Function re-checks the session and the organization membership
 * itself, because a matcher change can silently remove proxy coverage.
 */
export async function proxy(request: NextRequest) {
  const config = getSupabaseConfig();
  const { pathname } = request.nextUrl;
  const needsSession =
    pathname.startsWith("/dashboard") || pathname.startsWith("/onboarding");

  if (!config) {
    return needsSession
      ? redirectTo(request, "/login", NextResponse.next({ request }))
      : NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }

        response = NextResponse.next({ request });

        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // getClaims verifies the JWT and refreshes an expiring session, writing the
  // refreshed cookies through setAll above.
  const { data } = await supabase.auth.getClaims();
  const isAuthenticated = Boolean(data?.claims.sub);

  if (!isAuthenticated && needsSession) {
    return redirectTo(request, "/login", response);
  }

  if (isAuthenticated && pathname === "/login") {
    return redirectTo(request, "/dashboard", response);
  }

  return response;
}

function redirectTo(
  request: NextRequest,
  pathname: string,
  carry: NextResponse,
): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";

  const redirect = NextResponse.redirect(url);

  for (const cookie of carry.cookies.getAll()) {
    redirect.cookies.set(cookie);
  }

  return redirect;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
