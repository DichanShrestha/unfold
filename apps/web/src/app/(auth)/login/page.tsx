import Link from "next/link";
import { Suspense } from "react";
import { Check, History, ShieldCheck } from "lucide-react";
import { Eyebrow } from "@/components/app/ui";
import { MavcueMark } from "@/components/marketing/brand";
import { marketingFontClass } from "@/components/marketing/fonts";
import { isAuthConfigured } from "@/lib/env";
import { GoogleSignIn } from "./google-sign-in";
import "@/components/app/app.css";

export const metadata = {
  title: "Sign in — Mavcue",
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
    <div className={`dsh ${marketingFontClass}`}>
      <div className="dsh-auth">
        <div className="dsh-auth-top">
          <Link href="/" className="dsh-brand" aria-label="Mavcue home">
            <MavcueMark className="dsh-brand-mark" />
            <span>Mavcue</span>
          </Link>
          <div className="dsh-auth-top-links">
            <Link href="/">Back to site</Link>
          </div>
        </div>

        <main className="dsh-auth-solo">
          <div className="dsh-auth-card dsh-auth-solo-card">
            <Eyebrow>Welcome back</Eyebrow>
            <h1 className="dsh-auth-title">Sign in to Mavcue</h1>
            <p className="dsh-auth-lede">
              Continue with your Google account. No password to remember or
              reset.
            </p>

            <div className="dsh-auth-form">
              <Suspense fallback={<SignInSkeleton />}>
                <SignInPanel searchParams={searchParams} />
              </Suspense>
            </div>

            <p className="dsh-auth-foot">
              New here? Signing in creates a workspace on the next screen.
            </p>
          </div>

          <div className="dsh-auth-points-inline">
            <span>
              <Check aria-hidden />
              Session is a verified cookie
            </span>
            <span>
              <History aria-hidden />
              Projects stay exactly as you left them
            </span>
            <span>
              <ShieldCheck aria-hidden />
              No password or access token stored
            </span>
          </div>
        </main>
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
    <div aria-hidden>
      <span
        className="dsh-skel"
        style={{ display: "block", width: "100%", height: 42 }}
      />
      <span
        className="dsh-skel"
        style={{ display: "block", width: 210, height: 10, marginTop: 12 }}
      />
    </div>
  );
}

function SetupNotice() {
  return (
    <div>
      <p className="dsh-notice is-amber">
        <ShieldCheck aria-hidden />
        <span>
          Sign-in is not configured for this deployment. Contact your workspace
          administrator.
        </span>
      </p>
    </div>
  );
}
