import Link from "next/link";
import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { UnfoldMark } from "@/components/marketing/brand";
import { marketingFontClass } from "@/components/marketing/fonts";
import { AppNav } from "@/components/app/nav";
import { requireWorkspace } from "@/lib/workspace";
import { signOut } from "@/app/(auth)/actions";
import "@/components/app/app.css";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className={`dsh dsh-app ${marketingFontClass}`}>
      <aside className="dsh-rail">
        <Link href="/dashboard" className="dsh-rail-brand" aria-label="Unfold dashboard">
          <UnfoldMark className="dsh-brand-mark" />
          <span>Unfold</span>
        </Link>

        <Suspense fallback={<WorkspaceSkeleton />}>
          <WorkspaceCard />
        </Suspense>

        <AppNav />

        <div className="dsh-rail-foot">
          <Suspense fallback={<AccountSkeleton />}>
            <AccountMenu />
          </Suspense>
        </div>
      </aside>

      <main className="dsh-content">{children}</main>
    </div>
  );
}

async function WorkspaceCard() {
  const { workspace } = await requireWorkspace();
  const initials = workspace.organization.name.slice(0, 2).toUpperCase();

  return (
    <div className="dsh-ws">
      <span className="dsh-ws-mark" aria-hidden>
        {initials}
      </span>
      <span className="dsh-ws-copy">
        <span className="dsh-ws-name">{workspace.organization.name}</span>
        <span className="dsh-ws-slug">
          {workspace.organization.slug} · {workspace.role.toLowerCase()}
        </span>
      </span>
    </div>
  );
}

async function AccountMenu() {
  const { user } = await requireWorkspace();
  const initial = (user.email ?? "?").slice(0, 1).toUpperCase();

  return (
    <div className="dsh-account">
      <span className="dsh-avatar" aria-hidden>
        {initial}
      </span>
      <span className="dsh-account-copy">
        <span className="dsh-account-email">{user.email}</span>
      </span>
      <form action={signOut}>
        <button
          type="submit"
          className="dsh-signout"
          aria-label="Sign out"
          title="Sign out"
        >
          <LogOut aria-hidden />
        </button>
      </form>
    </div>
  );
}

function WorkspaceSkeleton() {
  return (
    <div className="dsh-ws" aria-hidden>
      <span className="dsh-skel" style={{ width: 30, height: 30, borderRadius: 8 }} />
      <span className="dsh-ws-copy">
        <span className="dsh-skel" style={{ display: "block", width: 96, height: 9 }} />
        <span
          className="dsh-skel"
          style={{ display: "block", width: 64, height: 7, marginTop: 5 }}
        />
      </span>
    </div>
  );
}

function AccountSkeleton() {
  return (
    <div className="dsh-account" aria-hidden>
      <span className="dsh-skel" style={{ width: 26, height: 26, borderRadius: 999 }} />
      <span className="dsh-skel" style={{ width: 112, height: 9 }} />
    </div>
  );
}
