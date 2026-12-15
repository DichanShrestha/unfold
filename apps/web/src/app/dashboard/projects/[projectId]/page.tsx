import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Crosshair,
  KeyRound,
  Rocket,
  ShieldCheck,
  X,
} from "lucide-react";
import { Badge } from "@onboarding/ui/components/badge";
import { Button } from "@onboarding/ui/components/button";
import { CopyButton } from "@/components/copy-button";
import {
  requireWorkspace,
  getProjectForUser,
  listDraftFlowsForProject,
} from "@/lib/workspace";
import {
  addAllowedOrigin,
  publishFlow,
  removeAllowedOrigin,
  startPickerSession,
} from "./actions";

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

type SearchParams = {
  picker?: string;
  published?: string;
  publish?: string;
  origin?: string;
};

export default function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<SearchParams>;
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
  searchParams: Promise<SearchParams>;
}) {
  const { projectId } = await params;
  const { picker, published, publish, origin } = await searchParams;
  const { user } = await requireWorkspace();
  const project = await getProjectForUser(user.id, projectId);

  if (!project) {
    notFound();
  }

  const flows = await listDraftFlowsForProject(user.id, project.id);
  const stepCount = flows.reduce((total, flow) => total + flow.steps.length, 0);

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

      {published ? (
        <p
          role="status"
          className="rounded-lg border border-emerald-600/20 bg-emerald-50 px-3 py-2 text-[12px] leading-relaxed text-emerald-800"
        >
          Published version {published}. The delivery API now serves this
          immutable snapshot; later draft edits do not change it until you
          publish again.
        </p>
      ) : null}

      {publish ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2 text-[12px] leading-relaxed text-destructive"
        >
          {publish === "missing"
            ? "That flow no longer exists."
            : `Could not publish: ${publish}`}
        </p>
      ) : null}

      {origin ? (
        <p
          role="status"
          className={
            origin === "added" || origin === "removed"
              ? "rounded-lg border border-border bg-muted/30 px-3 py-2 text-[12px] leading-relaxed text-muted-foreground"
              : "rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2 text-[12px] leading-relaxed text-destructive"
          }
        >
          {origin === "added"
            ? "Origin allowed. The delivery API will serve flows to it."
            : origin === "removed"
              ? "Origin removed. Delivery from it is rejected immediately."
              : origin}
        </p>
      ) : null}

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
            Delivery and origins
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
                      None configured. The delivery API rejects requests from
                      every origin until one is allowed.
                    </p>
                  ) : (
                    <ul className="mt-1.5 flex flex-wrap gap-1.5">
                      {environment.allowedOrigins.map((allowed) => (
                        <li key={allowed}>
                          <span className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/30 py-1 pl-2 pr-1 font-mono text-[10px]">
                            {allowed}
                            <form action={removeAllowedOrigin}>
                              <input
                                type="hidden"
                                name="projectId"
                                value={project.id}
                              />
                              <input
                                type="hidden"
                                name="environmentId"
                                value={environment.id}
                              />
                              <input type="hidden" name="origin" value={allowed} />
                              <button
                                type="submit"
                                className="grid size-4 place-items-center rounded text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                                aria-label={`Remove ${allowed}`}
                              >
                                <X className="size-3" />
                              </button>
                            </form>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <form action={addAllowedOrigin} className="mt-2 flex gap-1.5">
                    <input type="hidden" name="projectId" value={project.id} />
                    <input
                      type="hidden"
                      name="environmentId"
                      value={environment.id}
                    />
                    <input
                      name="origin"
                      type="url"
                      required
                      placeholder="http://localhost:3001"
                      className="h-7 min-w-0 flex-1 rounded-md border border-border bg-background px-2 font-mono text-[11px] outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
                    />
                    <Button type="submit" variant="outline" size="sm" className="h-7 px-2 text-[11px]">
                      Allow
                    </Button>
                  </form>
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
            {stepCount === 0
              ? "No steps yet"
              : `${stepCount} step${stepCount === 1 ? "" : "s"}`}
          </span>
        </div>

        {flows.length === 0 || stepCount === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-border bg-muted/20 px-5 py-6 text-[12px] leading-relaxed text-muted-foreground">
            Pick an element in the demo app to create the first step, then
            publish the flow to serve it to the runtime.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {flows.map((flow) => (
              <article
                key={flow.id}
                className="overflow-hidden rounded-xl border border-border/80 bg-card"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[13px] font-medium">{flow.name}</h3>
                    {flow.latestVersion ? (
                      <Badge variant="secondary" className="font-mono text-[10px]">
                        live v{flow.latestVersion.version}
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px] uppercase tracking-[0.08em]">
                        draft
                      </Badge>
                    )}
                    <span className="text-[11px] text-muted-foreground">
                      {flow.steps.length} step{flow.steps.length === 1 ? "" : "s"}
                    </span>
                  </div>

                  <form action={publishFlow}>
                    <input type="hidden" name="projectId" value={project.id} />
                    <input type="hidden" name="flowId" value={flow.id} />
                    <Button
                      type="submit"
                      size="sm"
                      className="h-7 gap-1.5 px-2.5 text-[11px]"
                      disabled={flow.steps.length === 0}
                    >
                      <Rocket className="size-3" />
                      {flow.latestVersion ? "Publish new version" : "Publish"}
                    </Button>
                  </form>
                </div>

                {flow.steps.length === 0 ? (
                  <p className="px-4 py-3 text-[12px] text-muted-foreground">
                    No steps yet.
                  </p>
                ) : (
                  <ol>
                    {flow.steps.map((step, index) => {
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
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-dashed border-border bg-muted/20 p-5">
        <h2 className="text-sm font-semibold tracking-tight">
          What these keys are for
        </h2>
        <p className="mt-1.5 max-w-2xl text-[12px] leading-relaxed text-muted-foreground">
          The runtime SDK identifies a project and its environment with the
          public key. It fetches published snapshots from{" "}
          <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">
            GET /api/sdk/flows?key=…
          </code>
          , and the API only answers origins listed above. Nothing about the
          draft — unpublished steps included — is delivered.
        </p>
        <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
          Publishing is append-only: each publish stores a new immutable
          version. Reordering and editing steps, rotating keys and per-step
          copy controls are later milestones.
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
