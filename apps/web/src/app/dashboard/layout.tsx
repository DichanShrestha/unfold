import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@onboarding/ui/components/badge";
import { requireWorkspace } from "@/lib/workspace";
import { signOut } from "@/app/(auth)/actions";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-background">
      <header className="border-b border-border/70 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-4 px-5 sm:px-8">
          <div className="flex items-center gap-5">
            <Link href="/dashboard" className="flex items-center gap-2.5">
              <span className="grid size-7 place-items-center rounded-lg bg-primary text-primary-foreground">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden
                  className="size-3.5"
                >
                  <circle cx="12" cy="12" r="3.25" fill="currentColor" />
                  <path
                    d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              <span className="text-[14px] font-semibold tracking-tight">
                Onboarding Builder
              </span>
            </Link>
            <nav aria-label="Dashboard" className="hidden sm:block">
              <Link
                href="/dashboard"
                className="text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                Projects
              </Link>
            </nav>
          </div>

          <Suspense fallback={<div className="h-7 w-40 animate-pulse rounded-full bg-muted" />}>
            <AccountMenu />
          </Suspense>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-9 sm:px-8 sm:py-12">
        {children}
      </main>
    </div>
  );
}

async function AccountMenu() {
  const { user, workspace } = await requireWorkspace();

  return (
    <div className="flex items-center gap-3">
      <div className="hidden text-right sm:block">
        <p className="text-[12px] font-medium leading-none">
          {workspace.organization.name}
        </p>
        <p className="mt-1 text-[11px] leading-none text-muted-foreground">
          {user.email}
        </p>
      </div>
      <Badge variant="secondary">
        {workspace.role.toLowerCase()}
      </Badge>
      <form action={signOut}>
        <button
          type="submit"
          className="text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          Sign out
        </button>
      </form>
    </div>
  );
}
