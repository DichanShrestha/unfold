import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Local-only session seam for driving the authenticated app from an automation
 * browser, which Google refuses to complete OAuth in ("This browser or app may
 * not be secure").
 *
 * This is not a sign-in method for the product: it does not render a UI, it
 * only signs in the single account named by `DEV_AUTH_EMAIL`, and it is a 404
 * in production and unless `ALLOW_DEV_AUTH=true` is set explicitly.
 */
function devCredentials(): { email: string; password: string } | null {
  if (process.env.NODE_ENV === "production") {
    return null;
  }

  if (process.env.ALLOW_DEV_AUTH !== "true") {
    return null;
  }

  const email = process.env.DEV_AUTH_EMAIL;
  const password = process.env.DEV_AUTH_PASSWORD;

  return email && password ? { email, password } : null;
}

export async function POST() {
  const credentials = devCredentials();

  if (!credentials) {
    return new NextResponse("Not found", { status: 404 });
  }

  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase is not configured." },
      { status: 503 },
    );
  }

  const { data, error } = await supabase.auth.signInWithPassword(credentials);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }

  return NextResponse.json({
    ok: true,
    userId: data.user?.id ?? null,
    email: data.user?.email ?? null,
  });
}
