"use client";

import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { AlertCircle, Check, Info, LoaderCircle, X } from "lucide-react";

/**
 * Submit buttons with a pending state driven by the surrounding form.
 *
 * Server Actions redirect after they finish, so without this the browser sits
 * on a dead button for the length of the round trip. `useFormStatus` works for
 * plain `<form action={serverAction}>` forms without turning each one into a
 * client component.
 */
export function SubmitButton({
  children,
  icon,
  pendingLabel,
  className,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: ReactNode;
  pendingLabel?: ReactNode;
}) {
  const { pending } = useFormStatus();

  return (
    <button
      {...rest}
      type="submit"
      className={className}
      disabled={pending || disabled}
      aria-busy={pending || undefined}
    >
      {pending ? <LoaderCircle className="dsh-spin" aria-hidden /> : icon}
      {pending ? (pendingLabel ?? children) : children}
    </button>
  );
}

export type ToastTone = "success" | "error" | "info";

const TOAST_ICONS = {
  success: Check,
  error: AlertCircle,
  info: Info,
} as const;

/**
 * Floating feedback for one-shot action results carried in the query string.
 *
 * The URL is cleaned immediately so a refresh does not replay the toast, but
 * the toast stays on screen for a few seconds, can be dismissed, and never
 * pushes the page layout around the way an inline banner does.
 */
export function ActionToast({
  message,
  tone = "success",
  clearKeys = [],
  timeout = 4500,
}: {
  message: string;
  tone?: ToastTone;
  clearKeys?: string[];
  timeout?: number;
}) {
  const [dismissedMessage, setDismissedMessage] = useState<string | null>(null);
  const keys = clearKeys.join(",");

  useEffect(() => {
    const url = new URL(window.location.href);
    let changed = false;

    for (const key of keys ? keys.split(",") : []) {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        changed = true;
      }
    }

    if (changed) {
      window.history.replaceState(
        window.history.state,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    }

    const timer = window.setTimeout(() => {
      setDismissedMessage(message);
    }, timeout);

    return () => window.clearTimeout(timer);
  }, [keys, message, timeout]);

  if (dismissedMessage === message) {
    return null;
  }

  const Icon = TOAST_ICONS[tone];

  return (
    <div className={`dsh-toast is-${tone}`} role={tone === "error" ? "alert" : "status"}>
      <span className="dsh-toast-icon" aria-hidden>
        <Icon />
      </span>
      <span className="dsh-toast-message">{message}</span>
      <button
        type="button"
        className="dsh-toast-close"
        aria-label="Dismiss notification"
        onClick={() => setDismissedMessage(message)}
      >
        <X aria-hidden />
      </button>
    </div>
  );
}
