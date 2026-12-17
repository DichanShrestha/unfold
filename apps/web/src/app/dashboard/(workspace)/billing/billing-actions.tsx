"use client";

import { useActionState } from "react";
import { ArrowRight, ExternalLink } from "lucide-react";
import { openBillingPortal, startTrial } from "./actions";

/**
 * The only interactive part of billing: two buttons that hand off to Dodo's
 * hosted pages. Errors come back from the server action, so a missing key or a
 * member without permission reads as a sentence instead of a stack trace.
 */

export function BillingActions({
  mode,
  label,
  disabled,
  disabledNote,
}: {
  mode: "start" | "portal";
  label: string;
  disabled: boolean;
  disabledNote?: string;
}) {
  const action = mode === "start" ? startTrial : openBillingPortal;
  const [state, formAction, pending] = useActionState(action, {});
  const Icon = mode === "start" ? ArrowRight : ExternalLink;

  return (
    <div className="dsh-billing-actions">
      <form action={formAction}>
        <button
          type="submit"
          className={`dsh-btn ${mode === "start" ? "dsh-btn-dark" : "dsh-btn-light"}`}
          disabled={disabled || pending}
        >
          {pending
            ? mode === "start"
              ? "Opening checkout…"
              : "Opening billing…"
            : label}
          <Icon aria-hidden />
        </button>
      </form>
      {disabled && disabledNote ? (
        <p className="dsh-billing-note">{disabledNote}</p>
      ) : null}
      {state.error ? (
        <p className="dsh-billing-error" role="alert">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}
