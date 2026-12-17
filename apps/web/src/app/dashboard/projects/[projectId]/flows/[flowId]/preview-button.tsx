"use client";

import { useState, useTransition } from "react";
import { LoaderCircle, Play } from "lucide-react";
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
    <span
      style={{
        display: "inline-flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 8,
      }}
    >
      <button
        type="button"
        className="dsh-btn dsh-btn-light"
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
        {pending ? (
          <LoaderCircle className="dsh-spin" aria-hidden />
        ) : (
          <Play aria-hidden />
        )}
        {pending ? "Opening…" : "Preview draft"}
      </button>
      {error ? (
        <span
          role="alert"
          style={{ fontSize: 11.5, lineHeight: 1.5, color: "var(--d-danger)" }}
        >
          {error}
        </span>
      ) : null}
    </span>
  );
}
