"use client";

import { RotateCcw } from "lucide-react";
import { useProjects } from "@/components/project-provider";

export function TestFooter() {
  const { resetProjects } = useProjects();

  return (
    <footer className="mx-auto flex w-full max-w-5xl flex-col gap-3 border-t border-line px-5 py-6 text-[11px] text-soft sm:flex-row sm:items-center sm:justify-between md:px-8">
      <span>
        Acme demo workspace · used to test onboarding selectors and routes
      </span>
      <div className="flex items-center gap-4">
        <a
          href="/settings/integrations"
          className="underline decoration-line underline-offset-4 transition-colors hover:text-ink"
        >
          Full page reload
        </a>
        <button
          type="button"
          onClick={resetProjects}
          className="inline-flex items-center gap-1.5 transition-colors hover:text-ink"
        >
          <RotateCcw className="size-3" />
          Reset demo data
        </button>
      </div>
    </footer>
  );
}
