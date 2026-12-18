"use client";

import Link from "next/link";
import { Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  BookOpen,
  CirclePlay,
  Code2,
  CreditCard,
  FileText,
  FolderKanban,
  Globe,
  LayoutDashboard,
  Rocket,
  type LucideIcon,
} from "lucide-react";

/**
 * The rail navigation. Sections are built by the server (workspace scope or
 * project scope) and passed down as plain data; only the active state needs
 * the browser, so this stays a client component.
 */

export type RailIcon =
  | "projects"
  | "overview"
  | "install"
  | "tours"
  | "delivery"
  | "guide"
  | "docs"
  | "demo"
  | "billing";

export type RailItem = {
  label: string;
  href: string;
  icon: RailIcon;
  /**
   * Paths that keep this item highlighted. An entry ending in `/*` matches the
   * directory it names and anything below it; everything else must match
   * exactly. Defaults to the item's own href.
   */
  match?: string[];
  external?: boolean;
};

export type RailSection = {
  label: string;
  items: RailItem[];
};

const icons: Record<RailIcon, LucideIcon> = {
  projects: FolderKanban,
  overview: LayoutDashboard,
  install: Code2,
  tours: CirclePlay,
  delivery: Rocket,
  guide: BookOpen,
  docs: FileText,
  demo: Globe,
  billing: CreditCard,
};

function isActive(pathname: string, item: RailItem): boolean {
  const patterns = item.match ?? [item.href];

  return patterns.some((pattern) => {
    if (pattern.endsWith("/*")) {
      const base = pattern.slice(0, -1); // keep the trailing slash
      return pathname === base.slice(0, -1) || pathname.startsWith(base);
    }

    return pathname === pattern;
  });
}

export function RailNav({
  sections,
  label,
}: {
  sections: RailSection[];
  label: string;
}) {
  return (
    <Suspense fallback={<RailNavList sections={sections} label={label} />}>
      <ActiveRailNav sections={sections} label={label} />
    </Suspense>
  );
}

function ActiveRailNav({
  sections,
  label,
}: {
  sections: RailSection[];
  label: string;
}) {
  return (
    <RailNavList
      sections={sections}
      label={label}
      pathname={usePathname()}
      env={useSearchParams().get("env")}
    />
  );
}

function RailNavList({
  sections,
  label,
  pathname,
  env,
}: {
  sections: RailSection[];
  label: string;
  pathname?: string;
  env?: string | null;
}) {
  return (
    <nav className="dsh-rail-nav" aria-label={label}>
      {sections.map((section) => (
        <div className="dsh-rail-group" key={section.label}>
          <p className="dsh-rail-label">{section.label}</p>
          {section.items.map((item) => {
            const Icon = icons[item.icon];
            const active =
              pathname !== undefined && !item.external && isActive(pathname, item);
            // Keep the chosen environment while moving between project pages.
            const href =
              env && item.href.startsWith("/dashboard/projects/")
                ? `${item.href}?env=${encodeURIComponent(env)}`
                : item.href;

            if (item.external) {
              return (
                <a
                  key={item.href}
                  href={item.href}
                  target="_blank"
                  rel="noreferrer"
                  className="dsh-rail-link"
                  aria-label={item.label}
                  title={`${item.label} (opens in a new tab)`}
                >
                  <Icon aria-hidden />
                  <span className="dsh-rail-link-label">{item.label}</span>
                  <span className="dsh-rail-ext" aria-hidden>
                    ↗
                  </span>
                </a>
              );
            }

            return (
              <Link
                key={item.href}
                href={href}
                className="dsh-rail-link"
                aria-current={active ? "page" : undefined}
                aria-label={item.label}
                title={item.label}
              >
                <Icon aria-hidden />
                <span className="dsh-rail-link-label">{item.label}</span>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
