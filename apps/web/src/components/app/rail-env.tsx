"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { labelForEnvironment } from "./environments";

/**
 * Environment is URL state (`?env=<environment id>`), so a shared link opens
 * the same environment and every project surface reads the same value.
 */
export function RailEnv({
  environments,
}: {
  environments: Array<{ id: string; kind: string }>;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // The flow editor is about one tour, not one environment.
  if (environments.length === 0 || pathname.includes("/flows/")) {
    return null;
  }

  const requested = searchParams.get("env");
  const activeId = environments.some((environment) => environment.id === requested)
    ? requested
    : environments[0]?.id;

  return (
    <div className="dsh-rail-env">
      <p className="dsh-rail-label">Environment</p>
      <div className="dsh-rail-env-list" role="group" aria-label="Environment">
        {environments.map((environment) => {
          const active = environment.id === activeId;
          const label = labelForEnvironment(environment.kind);

          return (
            <Link
              key={environment.id}
              href={`${pathname}?env=${encodeURIComponent(environment.id)}`}
              className="dsh-rail-env-item"
              aria-current={active ? "true" : undefined}
              aria-label={`${label} environment`}
              title={`${label} environment`}
              scroll={false}
            >
              <span className="dsh-rail-env-long">{label}</span>
              <span className="dsh-rail-env-short" aria-hidden>
                {label.charAt(0)}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
