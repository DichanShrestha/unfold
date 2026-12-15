import "server-only";

import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getDb } from "@/lib/db";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AuthUser = {
  id: string;
  email: string;
  displayName: string | null;
};

function readDisplayName(metadata: unknown): string | null {
  if (typeof metadata !== "object" || metadata === null) {
    return null;
  }

  const record = metadata as Record<string, unknown>;
  const candidate = record.full_name ?? record.name;

  return typeof candidate === "string" && candidate.trim().length > 0
    ? candidate.trim().slice(0, 120)
    : null;
}

/**
 * Reads and verifies the session from cookies. Returns `null` when Supabase is
 * not configured or the visitor is signed out; it never throws for those cases
 * so pages can render an honest setup state instead of a 500.
 */
export async function getAuthUser(): Promise<AuthUser | null> {
  // Supabase's client reads `Date.now()` when it checks session expiry. With
  // partial prefetching that counts as an unstable value, so wait for a real
  // request first (see next-prerender-runtime-current-time).
  await connection();

  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    return null;
  }

  const { data, error } = await supabase.auth.getClaims();

  if (error || !data) {
    return null;
  }

  const claims = data.claims;
  const id = typeof claims.sub === "string" ? claims.sub : null;
  const email = typeof claims.email === "string" ? claims.email : null;

  if (!id || !email) {
    return null;
  }

  return {
    id,
    email,
    displayName: readDisplayName(claims.user_metadata),
  };
}

export async function requireUser(): Promise<AuthUser> {
  const user = await getAuthUser();

  if (!user) {
    redirect("/login");
  }

  return user;
}

/**
 * Mirrors the Supabase user into our own table so organizations, memberships
 * and flows can reference a stable local id. Called only from authenticated
 * server code, never from a client bundle.
 */
export async function ensureUserProfile(user: AuthUser) {
  const db = getDb();

  return db.user.upsert({
    where: { id: user.id },
    update: {
      email: user.email,
      displayName: user.displayName,
    },
    create: {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
    },
  });
}
