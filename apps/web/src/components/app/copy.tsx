"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";

async function writeToClipboard(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fall through to the textarea approach below.
  }

  try {
    const area = document.createElement("textarea");
    area.value = value;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand("copy");
    document.body.removeChild(area);
    return copied;
  } catch {
    return false;
  }
}

/** A small light copy control used beside keys and origins. */
export function CopyButton({
  value,
  label = "Copy",
  copiedLabel = "Copied",
  className,
}: {
  value: string;
  label?: string;
  copiedLabel?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  async function copy() {
    const ok = await writeToClipboard(value);
    setCopied(ok);

    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1600);
  }

  return (
    <button
      type="button"
      onClick={() => void copy()}
      aria-label={copied ? copiedLabel : `${label}: ${value}`}
      className={[
        "dsh-copy-btn",
        copied ? "is-copied" : "",
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
      {copied ? copiedLabel : label}
    </button>
  );
}

export type CodeTab = {
  id: string;
  label: string;
  code: string;
  filename?: string;
};

/**
 * Dark code panel that matches the landing page's "preview" card. Tabs are
 * client-side only; the snippets themselves are rendered on the server with the
 * workspace's real values.
 */
export function CodePanel({
  tabs,
  heading = "sdk",
  footer,
}: {
  tabs: CodeTab[];
  heading?: string;
  footer?: ReactNode;
}) {
  const [activeId, setActiveId] = useState(tabs[0]?.id ?? "");
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);
  const active = tabs.find((tab) => tab.id === activeId) ?? tabs[0];

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  if (!active) return null;

  async function copy() {
    if (!active) return;
    const ok = await writeToClipboard(active.code);
    setCopied(ok);

    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div className="dsh-panel-dark dsh-code">
      <div className="dsh-panel-bar">
        <span className="dsh-dot" aria-hidden />
        <span className="dsh-dot" aria-hidden />
        <span className="dsh-dot" aria-hidden />
        <span style={{ marginLeft: 4 }}>{heading}</span>
        <button
          type="button"
          onClick={() => void copy()}
          className={`dsh-code-copy${copied ? " dsh-code-copied" : ""}`}
          aria-label={copied ? "Copied snippet" : "Copy snippet"}
        >
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>

      <div className="dsh-code-tabs" role="tablist" aria-label="SDK snippets">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={tab.id === active.id}
            className={`dsh-code-tab${tab.id === active.id ? " is-active" : ""}`}
            onClick={() => {
              setActiveId(tab.id);
              setCopied(false);
            }}
          >
            {tab.label}
          </button>
        ))}
        {active.filename ? (
          <span className="dsh-code-file">{active.filename}</span>
        ) : null}
      </div>

      <pre>
        <code>{active.code}</code>
      </pre>

      {footer ? <div className="dsh-panel-foot">{footer}</div> : null}
    </div>
  );
}
