import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@onboarding/ui/components/badge";
import { isAuthConfigured } from "@/lib/env";
import { GoogleSignIn } from "./google-sign-in";

export const metadata = {
  title: "Sign in — Onboarding Builder",
};

const signInErrors: Record<string, string> = {
  callback: "That sign-in link is invalid or has expired. Start again.",
  oauth: "Google sign-in was cancelled or rejected. Try again.",
};

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <div className="flex min-h-svh flex-1 items-center justify-center px-5 py-16">
      <div className="w-full max-w-sm">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-[10px] bg-primary text-primary-foreground">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden className="size-4">
              <circle cx="12" cy="12" r="3.25" fill="currentColor" />
              <path
                d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          </span>
          <span className="text-[15px] font-semibold tracking-tight">
            Onboarding Builder
          </span>
          <Badge variant="outline">M1</Badge>
        </Link>

        <h1 className="mt-8 text-2xl font-semibold tracking-tight">
          Sign in to continue
        </h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
          Use your Google account. There is no password to remember or reset.
        </p>

        <Suspense fallback={<SignInSkeleton />}>
          <SignInPanel searchParams={searchParams} />
        </Suspense>

        <p className="mt-8 border-t border-border/70 pt-4 text-[11px] leading-relaxed text-muted-foreground">
          Sessions are cookie-based and verified on the server. We store your
          email and display name; no password and no Google access token ever
          reaches our database.
        </p>
      </div>
    </div>
  );
}

async function SignInPanel({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const initialError = error ? signInErrors[error] : undefined;

  if (!isAuthConfigured()) {
    return <SetupNotice />;
  }

  return <GoogleSignIn initialError={initialError} />;
}

function SignInSkeleton() {
  return (
    <div className="mt-6" aria-hidden>
      <div className="h-11 animate-pulse rounded-lg bg-muted" />
      <div className="mt-8 h-16 animate-pulse rounded-lg bg-muted" />
    </div>
  );
}

function SetupNotice() {
  return (
    <div className="mt-6 rounded-xl border border-border/80 bg-card p-4">
      <Badge variant="outline">Setup required</Badge>
      <p className="mt-3 text-[13px] leading-relaxed">
        Supabase Auth is not configured. Add the project URL and publishable key
        to
        <code className="mx-1 rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">
          apps/web/.env
        </code>
        and restart the dev server.
      </p>
      <pre className="mt-3 overflow-x-auto rounded-lg border border-border bg-muted/50 p-3 font-mono text-[11px] leading-relaxed">
        {`NEXT_PUBLIC_SUPABASE_URL="https://<ref>.supabase.co"
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="sb_publishable_…"`}
      </pre>
      <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
        Never put a service-role or secret key here. Then enable the Google
        provider in Supabase → Authentication → Providers, with
        <code className="mx-1 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">
          /auth/callback
        </code>
        as an allowed redirect URL.
      </p>
    </div>
  );
}
