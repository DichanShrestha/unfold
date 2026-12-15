"use client";

import Link from "next/link";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  BookOpen,
  FolderKanban,
  type LucideIcon,
} from "lucide-react";
import { demoUrl } from "@/components/marketing/config";

const items: Array<{
  href: string;
  label: string;
  icon: LucideIcon;
  prefixes: string[];
}> = [
  {
    href: "/dashboard",
    label: "Projects",
    icon: FolderKanban,
    prefixes: ["/dashboard/projects"],
  },
  {
    href: "/dashboard/guide",
    label: "Guide",
    icon: BookOpen,
    prefixes: ["/dashboard/guide"],
  },
];

export function AppNavFallback() {
  return <NavLinks />;
}

export function AppNav() {
  return (
    <Suspense fallback={<AppNavFallback />}>
      <ActiveNav />
    </Suspense>
  );
}

function ActiveNav() {
  return <NavLinks pathname={usePathname()} />;
}

function NavLinks({ pathname }: { pathname?: string }) {
  return (
    <nav className="dsh-rail-nav" aria-label="Workspace">
      <p className="dsh-rail-label">Workspace</p>
      {items.map((item) => {
        const active =
          pathname === item.href ||
          item.prefixes.some((prefix) => pathname?.startsWith(prefix));
        const Icon = item.icon;

        return (
          <Link
            key={item.href}
            href={item.href}
            className="dsh-rail-link"
            aria-current={active ? "page" : undefined}
          >
            <Icon aria-hidden />
            {item.label}
          </Link>
        );
      })}

      <p className="dsh-rail-label">Resources</p>
      <a href={demoUrl} target="_blank" rel="noreferrer" className="dsh-rail-link">
        <ArrowUpRight aria-hidden />
        Demo app
        <span className="dsh-rail-ext">↗</span>
      </a>
    </nav>
  );
}
