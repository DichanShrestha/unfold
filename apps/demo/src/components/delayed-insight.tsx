"use client";

import { useEffect, useState } from "react";
import { Lightbulb } from "lucide-react";

/**
 * Renders its real content only after a short delay. This exists so the
 * onboarding runtime can be tested against an element that appears after
 * hydration, instead of a synchronous static node.
 */
export function DelayedInsight({ projectCount }: { projectCount: number }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 900);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <section
      aria-labelledby="insight-heading"
      data-tour={ready ? "delayed-insight" : undefined}
      className="rounded-xl border border-line bg-surface p-4"
    >
      <div className="flex items-center gap-2">
        <Lightbulb className="size-4 text-warm" />
        <h2 id="insight-heading" className="text-sm font-semibold tracking-tight">
          Weekly insight
        </h2>
      </div>

      {ready ? (
        <div className="mt-3">
          <p className="text-[12px] leading-relaxed text-soft">
            Every project has an owner and a next step.{" "}
            <span className="font-medium text-ink">
              {projectCount} of {projectCount}
            </span>{" "}
            projects are ready for a weekly review.
          </p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-page">
            <div className="h-full w-full rounded-full bg-accent/70" />
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-2" aria-hidden>
          <div className="h-3 w-full animate-pulse rounded bg-page" />
          <div className="h-3 w-4/5 animate-pulse rounded bg-page" />
          <div className="h-1.5 w-full animate-pulse rounded-full bg-page" />
        </div>
      )}
    </section>
  );
}
