"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Blocks, FolderPlus, LayoutGrid, Sparkles } from "lucide-react";
import { cx } from "@/lib/cx";
import { TestFooter } from "@/components/test-footer";

const navItems = [
  { href: "/", label: "Overview", icon: LayoutGrid, tour: "nav-overview" },
  {
    href: "/projects/new",
    label: "New project",
    icon: FolderPlus,
    tour: "nav-new-project",
  },
  {
    href: "/settings/integrations",
    label: "Integrations",
    icon: Blocks,
    tour: "nav-integrations",
  },
] as const;

const pageTitles: Record<string, string> = {
  "/": "Overview",
  "/projects/new": "New project",
  "/settings/integrations": "Integrations",
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-line bg-surface/75 backdrop-blur md:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-line px-5">
          <span className="grid size-8 place-items-center rounded-lg bg-warm text-sm font-semibold text-white shadow-sm">
            A
          </span>
          <div className="leading-none">
            <p className="text-[15px] font-semibold tracking-tight">Acme</p>
            <p className="mt-1 text-[10px] uppercase tracking-[0.16em] text-soft">
              Studio
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-5" aria-label="Main">
          {navItems.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                data-tour={item.tour}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors",
                  active
                    ? "bg-accent-soft text-accent-strong"
                    : "text-soft hover:bg-page hover:text-ink",
                )}
              >
                <Icon className="size-4" strokeWidth={1.8} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="m-3 rounded-xl border border-line bg-page/80 p-3">
          <div className="flex items-center gap-2">
            <Sparkles className="size-3.5 text-warm" />
            <p className="text-[11px] font-medium">Free plan</p>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-soft">
            3 of 3 projects used. Upgrade for unlimited projects.
          </p>
        </div>

        <div className="flex items-center gap-2.5 border-t border-line px-5 py-4">
          <span className="grid size-8 place-items-center rounded-full bg-accent text-[11px] font-semibold text-white">
            AC
          </span>
          <div className="min-w-0 leading-none">
            <p className="truncate text-[12px] font-medium">Ada Chen</p>
            <p className="mt-1 truncate text-[11px] text-soft">ada@acme.co</p>
          </div>
        </div>
      </aside>

      <div className="md:pl-60">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-line bg-page/80 px-5 backdrop-blur-md md:px-8">
          <div className="flex items-center gap-3">
            <span className="grid size-7 place-items-center rounded-md bg-warm text-xs font-semibold text-white md:hidden">
              A
            </span>
            <div>
              <p className="text-[10px] uppercase tracking-[0.14em] text-soft">
                Acme Studio
              </p>
              <p className="text-sm font-medium tracking-tight">
                {pageTitles[pathname] ?? "Workspace"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden rounded-full border border-line bg-surface px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.12em] text-soft sm:inline">
              Demo workspace
            </span>
            <span className="grid size-8 place-items-center rounded-full border border-line bg-surface text-[11px] font-semibold">
              AC
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl px-5 py-8 md:px-8 md:py-10">
          {children}
        </main>

        <TestFooter />
      </div>
    </div>
  );
}
