import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Badge } from "@onboarding/ui/components/badge";
import { ensureUserProfile, requireUser } from "@/lib/auth";
import { getWorkspaceForUser } from "@/lib/workspace";
import { OrganizationForm } from "./organization-form";

export const metadata = {
  title: "Create a workspace — Onboarding Builder",
};

export default function OnboardingPage() {
  return (
    <div className="relative flex min-h-svh flex-1 items-center justify-center overflow-hidden px-5 py-16">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,color-mix(in_oklch,var(--primary)_10%,transparent),transparent_70%)]"
      />
      <div className="w-full max-w-md">
        <Suspense fallback={<OnboardingSkeleton />}>
          <OnboardingContent />
        </Suspense>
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
    <div className="rounded-2xl border border-border/80 bg-card p-7 shadow-[0_24px_80px_-56px] shadow-foreground/30">
      <Badge variant="outline">Step 1 of 2</Badge>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">
        Name your workspace
      </h1>
      <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
        Signed in as{" "}
        <span className="font-medium text-foreground">{user.email}</span>. A
        workspace holds your projects, environments and onboarding flows.
      </p>

      <OrganizationForm />

      <p className="mt-6 border-t border-border/70 pt-4 text-[11px] text-muted-foreground">
        Next: create a project and receive development, staging and production
        keys.
      </p>
    </div>
  );
}

function OnboardingSkeleton() {
  return (
    <div
      className="rounded-2xl border border-border/80 bg-card p-7"
      aria-hidden
    >
      <div className="h-5 w-20 animate-pulse rounded-full bg-muted" />
      <div className="mt-4 h-7 w-52 animate-pulse rounded bg-muted" />
      <div className="mt-3 h-4 w-full animate-pulse rounded bg-muted" />
      <div className="mt-6 h-9 animate-pulse rounded-lg bg-muted" />
      <div className="mt-4 h-9 animate-pulse rounded-lg bg-muted" />
    </div>
  );
}
