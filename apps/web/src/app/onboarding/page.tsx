import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Check, Crosshair, KeyRound, Rocket } from "lucide-react";
import { Eyebrow } from "@/components/app/ui";
import { UnfoldMark } from "@/components/marketing/brand";
import { marketingFontClass } from "@/components/marketing/fonts";
import { ensureUserProfile, requireUser } from "@/lib/auth";
import { getWorkspaceForUser } from "@/lib/workspace";
import { OrganizationForm } from "./organization-form";
import "@/components/app/app.css";

export const metadata = {
  title: "Create a workspace — Unfold",
};

export default function OnboardingPage() {
  return (
    <div className={`dsh ${marketingFontClass}`}>
      <div className="dsh-auth">
        <div className="dsh-auth-top">
          <Link href="/" className="dsh-brand" aria-label="Unfold home">
            <UnfoldMark className="dsh-brand-mark" />
            <span>Unfold</span>
          </Link>
          <div className="dsh-auth-top-links">
            <Link href="/">Back to site</Link>
          </div>
        </div>

        <main className="dsh-auth-solo">
          <div className="dsh-auth-card dsh-auth-solo-card">
            <div className="dsh-auth-steps" aria-label="Onboarding progress">
              <span className="dsh-auth-step is-active">
                <i aria-hidden>1</i> Workspace
              </span>
              <span className="dsh-auth-sep" aria-hidden />
              <span className="dsh-auth-step">
                <i aria-hidden>2</i> Project
              </span>
              <span className="dsh-auth-sep" aria-hidden />
              <span className="dsh-auth-step">
                <i aria-hidden>3</i> Install
              </span>
            </div>

            <Eyebrow>New workspace</Eyebrow>
            <h1 className="dsh-auth-title">Create your workspace</h1>
            <p className="dsh-auth-lede">
              A workspace holds your projects, their environments and their
              tours. Next you&apos;ll create a project, then copy the runtime
              snippet into your app.
            </p>

            <div className="dsh-auth-form">
              <Suspense fallback={<OnboardingSkeleton />}>
                <OnboardingContent />
              </Suspense>
            </div>
          </div>

          <div className="dsh-auth-points-inline">
            <span>
              <Check aria-hidden />
              Dev, staging and production environments
            </span>
            <span>
              <Crosshair aria-hidden />
              Pick real elements in your app
            </span>
            <span>
              <KeyRound aria-hidden />
              Public keys with origin allow-lists
            </span>
            <span>
              <Rocket aria-hidden />
              Immutable publishes with rollback
            </span>
          </div>
        </main>
      </div>
    </div>
  );
}

async function OnboardingContent() {
  const user = await requireUser();
  await ensureUserProfile(user);

  const workspace = await getWorkspaceForUser(user.id);

  if (workspace) {
    redirect("/dashboard");
  }

  return (
    <>
      <p className="dsh-hint" style={{ marginTop: 0 }}>
        Signed in as <b style={{ color: "var(--d-ink)" }}>{user.email}</b>.
      </p>
      <OrganizationForm />
    </>
  );
}

function OnboardingSkeleton() {
  return (
    <div aria-hidden>
      <span
        className="dsh-skel"
        style={{ display: "block", width: 190, height: 10 }}
      />
      <span
        className="dsh-skel"
        style={{ display: "block", width: "100%", height: 40, marginTop: 16 }}
      />
      <span
        className="dsh-skel"
        style={{ display: "block", width: 120, height: 10, marginTop: 16 }}
      />
      <span
        className="dsh-skel"
        style={{ display: "block", width: "100%", height: 40, marginTop: 12 }}
      />
    </div>
  );
}
