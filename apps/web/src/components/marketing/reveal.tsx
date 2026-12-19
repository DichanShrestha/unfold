import type { ReactNode } from "react";

/**
 * Layout wrapper for marketing sections.
 *
 * Content stays visible without JavaScript or before hydration; the only
 * entrance motion on the page lives in the hero, where it is part of the idea.
 */
export function Reveal({
  children,
  className,
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}) {
  return <div className={className}>{children}</div>;
}
