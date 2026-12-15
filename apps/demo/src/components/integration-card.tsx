"use client";

import { useState } from "react";
import { Check, Plus } from "lucide-react";
import { cx } from "@/lib/cx";

type Integration = {
  id: string;
  name: string;
  description: string;
  category: string;
  connected: boolean;
};

export function IntegrationCard({
  integration,
  divider,
}: {
  integration: Integration;
  divider: boolean;
}) {
  const [connected, setConnected] = useState(integration.connected);

  return (
    <div
      className={cx(
        "flex items-center gap-3 px-4 py-3.5",
        divider && "border-t border-line",
      )}
      data-tour={`integration-${integration.id}`}
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-line bg-page text-[12px] font-semibold text-soft">
        {integration.name.slice(0, 1)}
      </span>

      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium">{integration.name}</p>
        <p className="mt-0.5 truncate text-[12px] text-soft">
          {integration.description}
        </p>
      </div>

      <button
        type="button"
        onClick={() => setConnected((current) => !current)}
        aria-pressed={connected}
        data-tour={`integration-toggle-${integration.id}`}
        className={cx(
          "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
          connected
            ? "border border-line bg-page text-soft hover:text-ink"
            : "bg-accent text-white shadow-sm hover:bg-accent-strong",
        )}
      >
        {connected ? (
          <>
            <Check className="size-3.5" />
            Connected
          </>
        ) : (
          <>
            <Plus className="size-3.5" />
            Connect
          </>
        )}
      </button>
    </div>
  );
}
