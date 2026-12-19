"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ProjectProvider, useProjects } from "./project-provider";
import { DemoRuntime } from "./demo-runtime";

function Icon({
  name,
  className,
}: {
  name: "grid" | "plus-folder" | "blocks" | "sparkles" | "rotate" | "check" | "clock" | "users" | "arrow";
  className?: string;
}) {
  const props = {
    className,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  switch (name) {
    case "grid":
      return (
        <svg {...props}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "plus-folder":
      return (
        <svg {...props}>
          <path d="M3 7.5A1.5 1.5 0 0 1 4.5 6H9l2 2h8.5A1.5 1.5 0 0 1 21 9.5v8A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5z" />
          <path d="M12 11v5M9.5 13.5h5" />
        </svg>
      );
    case "blocks":
      return (
        <svg {...props}>
          <rect x="3" y="3" width="8" height="8" rx="2" />
          <rect x="13" y="3" width="8" height="8" rx="2" />
          <rect x="3" y="13" width="8" height="8" rx="2" />
          <path d="M17 13v8M13 17h8" />
        </svg>
      );
    case "sparkles":
      return (
        <svg {...props}>
          <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" />
          <path d="M19 15l.7 1.8 1.8.7-1.8.7L19 20l-.7-1.8-1.8-.7 1.8-.7z" />
        </svg>
      );
    case "rotate":
      return (
        <svg {...props}>
          <path d="M3 12a9 9 0 1 0 3-6.7" />
          <path d="M3 4v5h5" />
        </svg>
      );
    case "check":
      return (
        <svg {...props}>
          <path d="M20 6L9 17l-5-5" />
        </svg>
      );
    case "clock":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case "users":
      return (
        <svg {...props}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "arrow":
      return (
        <svg {...props}>
          <path d="M7 17L17 7M8 7h9v9" />
        </svg>
      );
  }
}

const navItems = [
  { href: "/demo", label: "Overview", icon: "grid" as const, tour: "nav-overview" },
  {
    href: "/demo/projects/new",
    label: "New project",
    icon: "plus-folder" as const,
    tour: "nav-new-project",
  },
  {
    href: "/demo/settings/integrations",
    label: "Integrations",
    icon: "blocks" as const,
    tour: "nav-integrations",
  },
];

const pageTitles: Record<string, string> = {
  "/demo": "Overview",
  "/demo/projects/new": "New project",
  "/demo/settings/integrations": "Integrations",
};

function ShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { resetProjects } = useProjects();

  return (
    <div className="demo-root">
      <aside className="demo-sidebar">
        <Link href="/demo" className="demo-logo">
          <span className="demo-logo-mark">A</span>
          <span>
            <b>Acme</b>
            <small>Studio</small>
          </span>
        </Link>

        <nav className="demo-side-nav" aria-label="Demo workspace">
          {navItems.map((item) => {
            const active =
              item.href === "/demo"
                ? pathname === "/demo"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                data-tour={item.tour}
                aria-current={active ? "page" : undefined}
                className={`demo-nav-link${active ? " is-active" : ""}`}
              >
                <Icon name={item.icon} className="demo-icon" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="demo-plan-card">
          <div className="demo-plan-head">
            <Icon name="sparkles" className="demo-icon" />
            <b>Free plan</b>
          </div>
          <p>3 of 3 projects used. Upgrade for unlimited projects.</p>
        </div>

        <div className="demo-user">
          <span className="demo-avatar">AC</span>
          <span>
            <b>Ada Chen</b>
            <small>ada@acme.co</small>
          </span>
        </div>
      </aside>

      <div className="demo-main">
        <header className="demo-header">
          <div className="demo-header-title">
            <span className="demo-mobile-mark">A</span>
            <span>
              <small>Acme Studio</small>
              <b>{pageTitles[pathname] ?? "Workspace"}</b>
            </span>
          </div>
          <div className="demo-header-right">
            <span className="demo-workspace-pill">Demo workspace</span>
            <span className="demo-avatar demo-avatar-sm">AC</span>
          </div>
        </header>

        <nav className="demo-mobile-nav" aria-label="Demo workspace">
          {navItems.map((item) => (
            <Link key={item.href} href={item.href}>
              {item.label}
            </Link>
          ))}
        </nav>

        <main className="demo-content">{children}</main>

        <footer className="demo-footer">
          <span>Acme demo workspace · used to test onboarding selectors and routes</span>
          <div>
            <Link href="/demo/settings/integrations">Full page reload</Link>
            <button type="button" onClick={resetProjects}>
              <Icon name="rotate" className="demo-icon" />
              Reset demo data
            </button>
          </div>
        </footer>
      </div>

      <DemoRuntime />
    </div>
  );
}

export function DemoShell({ children }: { children: React.ReactNode }) {
  return (
    <ProjectProvider>
      <ShellInner>{children}</ShellInner>
    </ProjectProvider>
  );
}

export { Icon as DemoIcon };
