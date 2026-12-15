"use client";

import { useState, useTransition } from "react";
import { Play } from "lucide-react";
import { Button } from "@onboarding/ui/components/button";
import { openPreview } from "./actions";

/**
 * Preview needs a freshly minted capability, so it has to be a POST. The tab is
 * opened synchronously inside the click (before awaiting), otherwise the popup
 * blocker treats it as a script-initiated window; the URL is only assigned once
 * the server has created the session.
 */
export function PreviewButton({
  projectId,
  flowId,
  disabled,
}: {
  projectId: string;
  flowId: string;
  disabled?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <span className="inline-flex items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-8 gap-1.5 px-2.5 text-[11px]"
        disabled={disabled || pending}
        onClick={() => {
          setError(null);

          const tab = window.open("", "_blank");

          startTransition(async () => {
            const result = await openPreview({ projectId, flowId });

            if (!result.ok) {
              tab?.close();
              setError(result.error);
              return;
            }

            if (tab) {
              // `noopener` is applied by opening about:blank and then setting
              // the location; the capability never reaches `window.opener`.
              tab.opener = null;
              tab.location.replace(result.url);
            } else {
              // Popup blocked: fall back to navigating this tab rather than
              // losing the click.
              window.location.assign(result.url);
            }
          });
        }}
      >
        <Play className="size-3" />
        {pending ? "Opening…" : "Preview draft"}
      </Button>
      {error ? (
        <span role="alert" className="text-[11px] text-destructive">
          {error}
        </span>
      ) : null}
    </span>
  );
}
