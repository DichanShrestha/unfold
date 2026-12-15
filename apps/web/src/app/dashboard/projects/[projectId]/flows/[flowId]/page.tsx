import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ExternalLink,
  Rocket,
  Save,
  Trash2,
} from "lucide-react";
import { Badge } from "@onboarding/ui/components/badge";
import { Button } from "@onboarding/ui/components/button";
import {
  getProjectForUser,
  listDraftFlowsForProject,
  requireWorkspace,
} from "@/lib/workspace";
import { publishFlow } from "../../actions";
import {
  deleteStep,
  moveStep,
  renameFlow,
  updateStep,
} from "./actions";
import { PreviewButton } from "./preview-button";

export const metadata = {
  title: "Flow — Onboarding Builder",
};

type SearchParams = {
  saved?: string;
  error?: string;
};

type StepMetadata = {
  health?: "stable" | "needs_review" | "fragile";
};

function readMetadata(value: unknown): StepMetadata {
  return typeof value === "object" && value !== null ? (value as StepMetadata) : {};
}

function readPresentation(value: unknown): { showProgress: boolean } {
  const presentation =
    typeof value === "object" && value !== null
      ? (value as { showProgress?: boolean })
      : {};

  return { showProgress: presentation.showProgress !== false };
}

const placements = ["auto", "top", "bottom", "left", "right", "center"];

export default function FlowPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string; flowId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense fallback={<FlowSkeleton />}>
      <FlowContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function FlowContent({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string; flowId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { projectId, flowId } = await params;
  const { saved, error } = await searchParams;
  const { user } = await requireWorkspace();
  const project = await getProjectForUser(user.id, projectId);

  if (!project) {
    notFound();
  }

  const flows = await listDraftFlowsForProject(user.id, project.id);
  const flow = flows.find((item) => item.id === flowId);

  if (!flow) {
    notFound();
  }

  const live = flow.activeVersion ?? flow.versions[0] ?? null;
  const latest = flow.versions[0] ?? null;
  const newerThanLive =
    latest !== null && live !== null && latest.version > live.version;
  const demoUrl = process.env.NEXT_PUBLIC_DEMO_URL ?? "http://localhost:3001";
  const stepCount = flow.steps.length;

  return (
    <div className="space-y-7">
      <div>
        <Link
          href={`/dashboard/projects/${project.id}`}
          className="inline-flex items-center gap-1.5 text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          {project.name}
        </Link>

        <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              {flow.name}
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
              <Badge variant="outline" className="text-[10px] uppercase tracking-[0.08em]">
                {flow.status.toLowerCase()}
              </Badge>
              {live ? (
                <Badge variant="secondary" className="font-mono text-[10px]">
                  live v{live.version}
                </Badge>
              ) : null}
              <span>
                {stepCount} step{stepCount === 1 ? "" : "s"} in the draft
              </span>
            </div>
            {newerThanLive ? (
              <p className="mt-2 text-[11px] text-muted-foreground">
                v{latest?.version} is published but v{live?.version} is still
                live. Make v{latest?.version} live from the project page, or
                publish the current draft as a new version.
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={demoUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-[11px] font-medium transition-colors hover:bg-muted"
            >
              <ExternalLink className="size-3" />
              Open demo
            </a>
            <PreviewButton
              projectId={project.id}
              flowId={flow.id}
              disabled={stepCount === 0}
            />
            <form action={publishFlow}>
              <input type="hidden" name="projectId" value={project.id} />
              <input type="hidden" name="flowId" value={flow.id} />
              <Button
                type="submit"
                size="sm"
                className="h-8 gap-1.5 px-3 text-[11px]"
                disabled={stepCount === 0}
              >
                <Rocket className="size-3" />
                {live ? "Publish new version" : "Publish"}
              </Button>
            </form>
          </div>
        </div>
      </div>

      {saved === "name" ? (
        <p
          role="status"
          className="rounded-lg border border-emerald-600/20 bg-emerald-50 px-3 py-2 text-[12px] leading-relaxed text-emerald-800"
        >
          Flow name saved.
        </p>
      ) : null}

      {saved && saved !== "name" ? (
        <p
          role="status"
          className="rounded-lg border border-emerald-600/20 bg-emerald-50 px-3 py-2 text-[12px] leading-relaxed text-emerald-800"
        >
          {saved === "order"
            ? "Step order saved."
            : saved === "deleted"
              ? "Step deleted. Publish a new version to update the live tour."
              : "Step saved. Publish a new version to update the live tour."}
        </p>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2 text-[12px] leading-relaxed text-destructive"
        >
          {error}
        </p>
      ) : null}

      <section className="rounded-xl border border-border/80 bg-card px-4 py-3">
        <h2 className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
          Flow name
        </h2>
        <form action={renameFlow} className="mt-2 flex gap-2">
          <input type="hidden" name="projectId" value={project.id} />
          <input type="hidden" name="flowId" value={flow.id} />
          <input type="hidden" name="expectedName" value={flow.name} />
          <input
            name="name"
            defaultValue={flow.name}
            maxLength={80}
            required
            aria-label="Flow name"
            className="h-8 min-w-0 flex-1 rounded-md border border-border bg-background px-2.5 text-[12px] outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
          />
          <Button type="submit" variant="outline" size="sm" className="h-8 px-2.5 text-[11px]">
            Save
          </Button>
        </form>
      </section>

      <section>
        <div className="flex items-end justify-between gap-3 border-b border-border pb-2">
          <h2 className="text-sm font-semibold tracking-tight">Steps</h2>
          <span className="text-[11px] text-muted-foreground">
            {stepCount === 0
              ? "No steps yet"
              : "Editing the draft never changes a published version"}
          </span>
        </div>

        {stepCount === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-border bg-muted/20 px-5 py-6 text-[12px] leading-relaxed text-muted-foreground">
            There are no steps yet. Use{" "}
            <span className="font-medium text-foreground">Open picker in demo</span>{" "}
            on the project page to capture the first element.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {flow.steps.map((step, index) => {
              const metadata = readMetadata(step.targetMetadata);
              const { showProgress } = readPresentation(step.presentation);
              const isFirst = index === 0;
              const isLast = index === stepCount - 1;

              return (
                <article
                  key={step.id}
                  id={`step-${step.id}`}
                  className="overflow-hidden rounded-xl border border-border/80 bg-card"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-4 py-2.5">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="grid size-6 shrink-0 place-items-center rounded-md border border-border bg-muted/40 font-mono text-[10px]">
                        {index + 1}
                      </span>
                      <h3 className="truncate text-[13px] font-medium">
                        {step.title ?? "Untitled step"}
                      </h3>
                      <code className="font-mono text-[10px] text-muted-foreground">
                        {step.routePattern}
                      </code>
                      {metadata.health ? (
                        <Badge
                          variant="outline"
                          className="text-[9px] uppercase tracking-[0.08em]"
                        >
                          {metadata.health.replace("_", " ")}
                        </Badge>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-1">
                      <form action={moveStep}>
                        <input type="hidden" name="projectId" value={project.id} />
                        <input type="hidden" name="flowId" value={flow.id} />
                        <input type="hidden" name="stepId" value={step.id} />
                        <input
                          type="hidden"
                          name="expectedUpdatedAt"
                          value={step.updatedAt.toISOString()}
                        />
                        <input type="hidden" name="direction" value="up" />
                        <button
                          type="submit"
                          disabled={isFirst}
                          aria-label="Move step up"
                          className="grid size-7 place-items-center rounded-md border border-border text-muted-foreground transition-colors hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
                        >
                          <ArrowUp className="size-3.5" />
                        </button>
                      </form>
                      <form action={moveStep}>
                        <input type="hidden" name="projectId" value={project.id} />
                        <input type="hidden" name="flowId" value={flow.id} />
                        <input type="hidden" name="stepId" value={step.id} />
                        <input
                          type="hidden"
                          name="expectedUpdatedAt"
                          value={step.updatedAt.toISOString()}
                        />
                        <input type="hidden" name="direction" value="down" />
                        <button
                          type="submit"
                          disabled={isLast}
                          aria-label="Move step down"
                          className="grid size-7 place-items-center rounded-md border border-border text-muted-foreground transition-colors hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
                        >
                          <ArrowDown className="size-3.5" />
                        </button>
                      </form>
                    </div>
                  </div>

                  <form action={updateStep} className="space-y-2.5 px-4 py-3">
                    <input type="hidden" name="projectId" value={project.id} />
                    <input type="hidden" name="flowId" value={flow.id} />
                    <input type="hidden" name="stepId" value={step.id} />
                    <input
                      type="hidden"
                      name="expectedUpdatedAt"
                      value={step.updatedAt.toISOString()}
                    />

                    <label className="block">
                      <span className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                        Title
                      </span>
                      <input
                        name="title"
                        defaultValue={step.title ?? ""}
                        maxLength={120}
                        placeholder={flow.name}
                        className="mt-1 h-8 w-full rounded-md border border-border bg-background px-2.5 text-[12px] outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
                      />
                    </label>

                    <label className="block">
                      <span className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                        Body
                      </span>
                      <textarea
                        name="body"
                        defaultValue={step.body ?? ""}
                        maxLength={600}
                        rows={2}
                        placeholder="Explain what to do in this step."
                        className="mt-1 w-full resize-y rounded-md border border-border bg-background px-2.5 py-2 text-[12px] leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
                      />
                    </label>

                    <div className="flex flex-wrap items-end gap-3">
                      <label className="block">
                        <span className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                          Placement
                        </span>
                        <select
                          name="placement"
                          defaultValue={step.placement}
                          className="mt-1 h-8 rounded-md border border-border bg-background px-2 text-[12px] outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
                        >
                          {placements.map((placement) => (
                            <option key={placement} value={placement}>
                              {placement}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="flex h-8 items-center gap-1.5 text-[11px] text-muted-foreground">
                        <input
                          type="checkbox"
                          name="showProgress"
                          defaultChecked={showProgress}
                          className="size-3.5 accent-foreground"
                        />
                        Show progress
                      </label>

                      <Button
                        type="submit"
                        size="sm"
                        className="ml-auto h-8 gap-1.5 px-2.5 text-[11px]"
                      >
                        <Save className="size-3.5" />
                        Save step
                      </Button>
                    </div>

                    <div className="grid gap-2.5 rounded-lg border border-border/70 bg-muted/20 p-2.5 sm:grid-cols-3">
                      <label className="block">
                        <span className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                          Completes on
                        </span>
                        <select
                          name="completionType"
                          defaultValue={step.completionType}
                          className="mt-1 h-8 w-full rounded-md border border-border bg-background px-2 text-[12px] outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
                        >
                          <option value="button">Next button</option>
                          <option value="target_click">Click the target</option>
                          <option value="event">App event</option>
                          <option value="route_reached">Reach a route</option>
                        </select>
                      </label>

                      <label className="block">
                        <span className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                          Event name
                        </span>
                        <input
                          name="completionEvent"
                          defaultValue={step.completionEvent ?? ""}
                          maxLength={120}
                          placeholder="project_created"
                          className="mt-1 h-8 w-full rounded-md border border-border bg-background px-2.5 font-mono text-[11px] outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
                        />
                      </label>

                      <label className="block">
                        <span className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                          Completion route
                        </span>
                        <input
                          name="completionRoute"
                          defaultValue={step.completionRoute ?? ""}
                          maxLength={2048}
                          placeholder="/projects/new"
                          className="mt-1 h-8 w-full rounded-md border border-border bg-background px-2.5 font-mono text-[11px] outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
                        />
                      </label>

                      <p className="text-[10.5px] leading-relaxed text-muted-foreground sm:col-span-3">
                        <span className="font-medium text-foreground">
                          Next button
                        </span>{" "}
                        waits for the visitor;{" "}
                        <span className="font-medium text-foreground">
                          click the target
                        </span>{" "}
                        completes when the highlighted element is clicked;{" "}
                        <span className="font-medium text-foreground">
                          app event
                        </span>{" "}
                        completes when the host dispatches the event name;{" "}
                        <span className="font-medium text-foreground">
                          reach a route
                        </span>{" "}
                        completes when the visitor lands on the completion
                        path.
                      </p>
                    </div>
                  </form>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 bg-muted/20 px-4 py-2">
                    <code className="min-w-0 truncate font-mono text-[10px] text-muted-foreground">
                      {step.targetSelector ?? "No selector"}
                    </code>
                    <span className="text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                      {step.type === "welcome_modal"
                        ? "Welcome modal"
                        : "Spotlight"}
                      {" · "}
                      {step.completionType === "button"
                        ? "Next button"
                        : step.completionType === "target_click"
                          ? "Target click"
                          : step.completionType === "event"
                            ? `Event ${step.completionEvent}`
                            : `Reach ${step.completionRoute}`}
                    </span>
                  </div>

                  <details className="group border-t border-border/70">
                    <summary className="flex cursor-pointer items-center gap-1.5 px-4 py-2 text-[10px] text-muted-foreground transition-colors hover:text-destructive">
                      <Trash2 className="size-3" />
                      Delete step
                    </summary>
                    <form
                      action={deleteStep}
                      className="flex flex-wrap items-center gap-2 border-t border-border/50 bg-destructive/5 px-4 py-2.5"
                    >
                      <input type="hidden" name="projectId" value={project.id} />
                      <input type="hidden" name="flowId" value={flow.id} />
                      <input type="hidden" name="stepId" value={step.id} />
                      <input
                        type="hidden"
                        name="expectedUpdatedAt"
                        value={step.updatedAt.toISOString()}
                      />
                      <p className="text-[11px] text-muted-foreground">
                        Removes step {index + 1} from the draft. Published
                        versions keep their snapshot.
                      </p>
                      <Button
                        type="submit"
                        variant="destructive"
                        size="sm"
                        className="ml-auto h-7 px-2 text-[11px]"
                      >
                        Delete
                      </Button>
                    </form>
                  </details>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function FlowSkeleton() {
  return (
    <div className="space-y-7" aria-hidden>
      <div className="h-4 w-28 animate-pulse rounded bg-muted" />
      <div className="h-9 w-64 animate-pulse rounded bg-muted" />
      <div className="h-24 animate-pulse rounded-xl bg-muted/60" />
      <div className="h-40 animate-pulse rounded-xl bg-muted/60" />
      <div className="h-40 animate-pulse rounded-xl bg-muted/60" />
    </div>
  );
}
