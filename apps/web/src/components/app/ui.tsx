import type { ReactNode } from "react";

/** Small mono label used above every dashboard heading. */
export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <span className="dsh-eyebrow">
      <span className="dsh-eyebrow-dot" aria-hidden />
      {children}
    </span>
  );
}

/** Compact header at the top of every workspace page. */
export function PageHead({
  kicker,
  title,
  description,
  meta,
  actions,
}: {
  kicker?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="dsh-page-head">
      <div className="dsh-page-head-copy">
        {kicker ? <span className="dsh-page-kicker">{kicker}</span> : null}
        <h1 className="dsh-page-title">{title}</h1>
        {description ? <p className="dsh-page-desc">{description}</p> : null}
        {meta ? <div className="dsh-page-meta">{meta}</div> : null}
      </div>
      {actions ? <div className="dsh-page-actions">{actions}</div> : null}
    </header>
  );
}

/** The rule-backed section header used across the dashboard. */
export function SectionHead({
  title,
  count,
  aside,
  action,
  id,
}: {
  title: ReactNode;
  count?: ReactNode;
  aside?: ReactNode;
  action?: ReactNode;
  id?: string;
}) {
  return (
    <div className="dsh-section-head">
      <div className="dsh-section-title" id={id}>
        {title}
        {count === undefined ? null : (
          <span className="dsh-section-count">{count}</span>
        )}
      </div>
      {aside ? <span className="dsh-section-aside">{aside}</span> : null}
      {action}
    </div>
  );
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <div
      className="dsh-progress-bar"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
    >
      <span style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}
