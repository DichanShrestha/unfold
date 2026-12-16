import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Check, X } from "lucide-react";
import { ProgressBar } from "@/components/app/ui";
import { projectPath } from "./project-data";

export function ProjectCrumbs({ name }: { name: string }) {
  return (
    <div className="dsh-crumbs">
      <Link href="/dashboard">
        <ArrowLeft aria-hidden style={{ width: 12, height: 12 }} /> Projects
      </Link>
      <span className="dsh-crumb-sep">/</span>
      <span>{name}</span>
    </div>
  );
}

type Check = {
  key: string;
  label: string;
  done: boolean;
  section: string;
};

/**
 * The four setup gates. Each remains a link so the bar doubles as a way to
 * jump to the surface that unblocks it.
 */
export function SetupBar({
  projectId,
  checks,
  doneCount,
  nextCheck,
}: {
  projectId: string;
  checks: readonly Check[];
  doneCount: number;
  nextCheck: Check | null;
}) {
  return (
    <div className="dsh-setup">
      <div className="dsh-setup-head">
        <span className="dsh-setup-title">
          Setup {doneCount}/{checks.length}
        </span>
        <span className="dsh-setup-note">
          {doneCount === checks.length
            ? "Everything is in place. Publish a new version or check the funnel."
            : nextCheck
              ? `Next: ${nextCheck.label.toLowerCase()}.`
              : "The highlighted step is next."}
        </span>
        <span className="dsh-setup-meter">
          <ProgressBar value={(doneCount / checks.length) * 100} />
        </span>
      </div>
      <div className="dsh-setup-checks" aria-label="Project setup progress">
        {checks.map((check) => (
          <Link
            key={check.key}
            href={projectPath(projectId, check.section)}
            className={[
              "dsh-setup-check",
              check.done ? "is-done" : "",
              !check.done && nextCheck?.key === check.key ? "is-next" : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            {check.done ? (
              <Check aria-hidden />
            ) : (
              <span
                style={{
                  width: 5,
                  height: 5,
                  borderRadius: 999,
                  background: "currentColor",
                  opacity: 0.6,
                }}
                aria-hidden
              />
            )}
            {check.label}
          </Link>
        ))}
      </div>
    </div>
  );
}

/** The green/red notices for one-shot action results in the query string. */
export function ActionNotice({
  tone,
  children,
}: {
  tone: "green" | "danger";
  children: ReactNode;
}) {
  return (
    <p
      role={tone === "green" ? "status" : "alert"}
      className={`dsh-notice${tone === "green" ? " is-green" : " is-danger"}`}
    >
      {tone === "green" ? <Check aria-hidden /> : <X aria-hidden />}
      <span>{children}</span>
    </p>
  );
}
