import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Crosshair, KeyRound, ShieldCheck } from "lucide-react";
import { Badge } from "@onboarding/ui/components/badge";
import { Button } from "@onboarding/ui/components/button";
import { CopyButton } from "@/components/copy-button";
import {
  requireWorkspace,
  getProjectForUser,
  listDraftFlowsForProject,
} from "@/lib/workspace";
import { startPickerSession } from "./actions";

export const metadata = {
  title: "Project — Onboarding Builder",
};

const environmentLabels = {
  DEVELOPMENT: {
    label: "Development",
    description: "Local builds and preview URLs.",
  },
  STAGING: {
    label: "Staging",
    description: "Pre-release checks against production-like data.",
  },
  PRODUCTION: {
    label: "Production",
    description: "Live traffic from your customers.",
  },
} as const;

export default function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ picker?: string }>;
}) {
  return (
    <Suspense fallback={<ProjectSkeleton />}>
      <ProjectContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

type StepMetadata = {
  health?: "stable" | "needs_review" | "fragile";
  candidates?: Array<{ selector: string }>;
};

function readMetadata(value: unknown): StepMetadata {
  return typeof value === "object" && value !== null
    ? (value as StepMetadata)
    : {};
}

async function ProjectContent({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ picker?: string }>;
}) {
  const { projectId } = await params;
  const { picker } = await searchParams;
  const { user } = await requireWorkspace();
  const project = await getProjectForUser(user.id, projectId);

  if (!project) {
    notFound();
  }

  const flows = await listDraftFlowsForProject(user.id, project.id);
  const steps = flows.flatMap((flow) =>
    flow.steps.map((step) => ({ ...step, flowName: flow.name })),
  );

  return (
    <div className="space-y-8">
      <div>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          All projects
        </Link>

        <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">
              {project.name}
            </h1>
            <p className="mt-1 font-mono text-[12px] text-muted-foreground">
              {project.organization.slug}/{project.slug}
            </p>
          </div>
          <Badge variant="secondary">{project.environments.length} environments</Badge>
        </div>
      </div>

      <section
        aria-labelledby="picker-heading"
        className="rounded-xl border border-border/80 bg-card p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-lg">
            <h2
              id="picker-heading"
              className="flex items-center gap-2 text-sm font-semibold tracking-tight"
            >
              <Crosshair className="size-4 text-muted-foreground" />
              Pick an element
            </h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">
              Opens the demo app with a single-use picker session. Hover to
              highlight, click an element, and its ranked selector is saved to
              the draft tour. No browser extension is involved.
            </p>
          </div>

          <form action={startPickerSession}>
            <input type="hidden" name="projectId" value={project.id} />
            <Button type="submit" size="lg" className="h-9">
              Open picker in demo
            </Button>
          </form>
        </div>

        {picker === "demo_unreachable" ? (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2 text-[12px] leading-relaxed text-destructive"
          >
            The demo app is not responding. Start it with{" "}
            <code className="rounded bg-destructive/10 px-1 py-0.5 font-mono text-[11px]">
              npm run dev:demo
            </code>{" "}
            (port 3001), then try again.
          </p>
        ) : null}

        <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
          The session expires after 30 minutes and accepts one selection.
        </p>
      </section>

      <section aria-labelledby="environments-heading">
        <div className="flex items-end justify-between gap-4 border-b border-border/70 pb-3">
          <h2
            id="environments-heading"
            className="text-sm font-semibold tracking-tight"
          >
            Environments
          </h2>
          <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <KeyRound className="size-3" />
            Public keys — safe to ship in a browser
          </span>
        </div>

        <div className="mt-3 grid gap-3 lg:grid-cols-3">
          {project.environments.map((environment) => {
            const meta = environmentLabels[environment.kind];

            return (
              <article
                key={environment.id}
                className="flex flex-col rounded-xl border border-border/80 bg-card p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[13px] font-medium">{meta.label}</h3>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {environment.kind.toLowerCase()}
                  </Badge>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                  {meta.description}
                </p>

                <div className="mt-4 rounded-lg border border-border bg-muted/30 p-2.5">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                    Public key
                  </p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <code className="min-w-0 flex-1 truncate font-mono text-[11px]">
                      {environment.publicKey}
                    </code>
                    <CopyButton value={environment.publicKey} label="Copy" />
                  </div>
                </div>

                <div className="mt-3">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                    Allowed origins
                  </p>
                  {environment.allowedOrigins.length === 0 ? (
                    <p className="mt-1 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
                      <ShieldCheck className="mt-0.5 size-3 shrink-0" />
                      None configured. The delivery API will reject requests from
                      unknown origins until these are set.
                    </p>
                  ) : (
                    <ul className="mt-1 space-y-0.5">
                      {environment.allowedOrigins.map((origin) => (
                        <li
                          key={origin}
                          className="truncate font-mono text-[11px] text-muted-foreground"
                        >
                          {origin}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="draft-heading">
        <div className="flex items-end justify-between gap-4 border-b border-border/70 pb-3">
          <h2
            id="draft-heading"
            className="text-sm font-semibold tracking-tight"
          >
            Draft tour
          </h2>
          <span className="text-[11px] text-muted-foreground">
            {steps.length === 0
              ? "No steps yet"
              : `${steps.length} step${steps.length === 1 ? "" : "s"}`}
          </span>
        </div>

        {steps.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-border bg-muted/20 px-5 py-6 text-[12px] leading-relaxed text-muted-foreground">
            Pick an element in the demo app to create the first step. Published
            flows and the runtime that renders them come later.
          </p>
        ) : (
          <ol className="mt-3 overflow-hidden rounded-xl border border-border/80 bg-card">
            {steps.map((step, index) => {
              const metadata = readMetadata(step.targetMetadata);

              return (
                <li
                  key={step.id}
                  className={
                    index > 0
                      ? "flex flex-wrap items-center gap-3 border-t border-border/70 px-4 py-3"
                      : "flex flex-wrap items-center gap-3 px-4 py-3"
                  }
                >
                  <span className="grid size-6 shrink-0 place-items-center rounded-md border border-border bg-muted/40 font-mono text-[10px]">
                    {step.position + 1}
                  </span>
                  <code className="min-w-0 flex-1 truncate font-mono text-[11px]">
                    {step.targetSelector}
                  </code>
                  <code className="font-mono text-[11px] text-muted-foreground">
                    {step.routePattern}
                  </code>
                  {metadata.health ? (
                    <Badge
                      variant="outline"
                      className="text-[10px] uppercase tracking-[0.08em]"
                    >
                      {metadata.health.replace("_", " ")}
                    </Badge>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <section className="rounded-xl border border-dashed border-border bg-muted/20 p-5">
        <h2 className="text-sm font-semibold tracking-tight">
          What these keys are for
        </h2>
        <p className="mt-1.5 max-w-2xl text-[12px] leading-relaxed text-muted-foreground">
          The runtime SDK will identify a project and its environment with the
          public key. The picker already runs inside the demo app through a
          single-use session; the delivery API and published-flow runtime are
          the next milestone.
        </p>
        <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
          The draft tour above is edited by the picker. Publishing, reordering
          and editing steps, rotating keys and restricting origins are not part
          of this milestone.
        </p>
      </section>
    </div>
  );
}

function ProjectSkeleton() {
  return (
    <div className="space-y-8" aria-hidden>
      <div>
        <div className="h-4 w-24 animate-pulse rounded bg-muted" />
        <div className="mt-4 h-8 w-64 animate-pulse rounded bg-muted" />
        <div className="mt-2 h-4 w-40 animate-pulse rounded bg-muted" />
      </div>
      <div className="grid gap-3 lg:grid-cols-3">
        <div className="h-56 animate-pulse rounded-xl bg-muted/60" />
        <div className="h-56 animate-pulse rounded-xl bg-muted/60" />
        <div className="h-56 animate-pulse rounded-xl bg-muted/60" />
      </div>
    </div>
  );
}
