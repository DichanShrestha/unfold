import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ExternalLink,
  History,
  Rocket,
  Save,
  Trash2,
} from "lucide-react";
import { PageHead, SectionHead } from "@/components/app/ui";
import {
  getProjectForUser,
  listDraftFlowsForProject,
  requireWorkspace,
} from "@/lib/workspace";
import { publishFlow } from "../../actions";
import { deleteStep, moveStep, renameFlow, updateStep } from "./actions";
import { PreviewButton } from "./preview-button";

export const metadata = {
  title: "Flow — Unfold",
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

function completionLabel(
  type: string | null,
  event: string | null,
  route: string | null,
): string {
  switch (type) {
    case "target_click":
      return "Target click";
    case "event":
      return `Event ${event ?? "—"}`;
    case "route_reached":
      return `Reach ${route ?? "—"}`;
    default:
      return "Next button";
  }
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
    <>
      <div className="dsh-crumbs">
        <Link href="/dashboard">
          <ArrowLeft aria-hidden style={{ width: 12, height: 12 }} /> Projects
        </Link>
        <span className="dsh-crumb-sep">/</span>
        <Link href={`/dashboard/projects/${project.id}`}>{project.name}</Link>
        <span className="dsh-crumb-sep">/</span>
        <Link href={`/dashboard/projects/${project.id}/tours`}>Tours</Link>
        <span className="dsh-crumb-sep">/</span>
        <span>{flow.name}</span>
      </div>

      <PageHead
        kicker="Tours · flow editor"
        title={flow.name}
        meta={
          <>
            <span
              className={`dsh-chip${live ? " is-brand" : ""}`}
            >
              {live ? <span className="dsh-live-dot" aria-hidden /> : null}
              {live ? `live v${live.version}` : flow.status.toLowerCase()}
            </span>
            <span className="dsh-chip is-quiet">
              {stepCount} step{stepCount === 1 ? "" : "s"} in draft
            </span>
            {flow.versions.length > 0 ? (
              <span className="dsh-chip is-quiet">
                {flow.versions.length} published
              </span>
            ) : null}
          </>
        }
        actions={
          <>
            <a
              href={demoUrl}
              target="_blank"
              rel="noreferrer"
              className="dsh-btn dsh-btn-ghost"
            >
              <ExternalLink aria-hidden />
              Open demo
            </a>
            <Link
              href={`/dashboard/projects/${project.id}/tours`}
              className="dsh-btn dsh-btn-light"
            >
              All tours
              <ArrowRight aria-hidden />
            </Link>
          </>
        }
      />

      <div className="dsh-editor-bar">
        <div className="dsh-editor-bar-copy">
          <span className={`dsh-chip${live ? " is-brand" : ""}`}>
            {live ? <span className="dsh-live-dot" aria-hidden /> : null}
            {live ? `live v${live.version}` : "draft"}
          </span>
          <span className="dsh-editor-bar-note">
            {stepCount === 0
              ? "No steps yet — preview and publish unlock after the first pick."
              : `${stepCount} step${stepCount === 1 ? "" : "s"} · draft edits never change the live version`}
          </span>
        </div>
        <div className="dsh-editor-bar-actions">
          <PreviewButton
            projectId={project.id}
            flowId={flow.id}
            disabled={stepCount === 0}
          />
          <form action={publishFlow}>
            <input type="hidden" name="projectId" value={project.id} />
            <input type="hidden" name="flowId" value={flow.id} />
            <button
              type="submit"
              className="dsh-btn dsh-btn-dark dsh-btn-sm"
              disabled={stepCount === 0}
            >
              <Rocket aria-hidden />
              {live ? "Publish new version" : "Publish"}
            </button>
          </form>
        </div>
      </div>

      <div className="dsh-notices">
        {newerThanLive ? (
          <p className="dsh-notice is-amber">
            <History aria-hidden />
            <span>
              v{latest?.version} is published but v{live?.version} is still live.
              Make v{latest?.version} live from Tours, or publish the current draft as
              a new version.
            </span>
          </p>
        ) : null}

        {saved === "name" ? (
          <p role="status" className="dsh-notice is-green">
            <Check aria-hidden />
            <span>Flow name saved.</span>
          </p>
        ) : null}

        {saved && saved !== "name" ? (
          <p role="status" className="dsh-notice is-green">
            <Check aria-hidden />
            <span>
              {saved === "order"
                ? "Step order saved."
                : saved === "deleted"
                  ? "Step deleted. Publish a new version to update the live tour."
                  : "Step saved. Publish a new version to update the live tour."}
            </span>
          </p>
        ) : null}

        {error ? (
          <p role="alert" className="dsh-notice is-danger">
            {error}
          </p>
        ) : null}
      </div>

      <form action={renameFlow} className="dsh-rename">
        <input type="hidden" name="projectId" value={project.id} />
        <input type="hidden" name="flowId" value={flow.id} />
        <input type="hidden" name="expectedName" value={flow.name} />
        <label className="dsh-field">
          <span className="dsh-label">Flow name</span>
          <input
            name="name"
            defaultValue={flow.name}
            maxLength={80}
            required
            className="dsh-input"
          />
        </label>
        <button type="submit" className="dsh-btn dsh-btn-light">
          <Save aria-hidden />
          Save name
        </button>
      </form>

      <section className="dsh-section" aria-labelledby="steps-heading">
        <SectionHead
          id="steps-heading"
          title="Steps"
          count={
            stepCount === 0
              ? "none yet"
              : `${stepCount} step${stepCount === 1 ? "" : "s"}`
          }
          aside="Reorder with the arrows — positions apply to the draft"
        />

        {stepCount === 0 ? (
          <div className="dsh-empty" style={{ padding: "28px 22px" }}>
            <span className="dsh-empty-mark" aria-hidden>
              <Rocket />
            </span>
            <h2 style={{ fontSize: 20 }}>There are no steps yet.</h2>
            <p>
              Open the picker and click the first element a new user should
              see. It lands here as step one, ready to edit.
            </p>
            <Link
              href={`/dashboard/projects/${project.id}/install`}
              className="dsh-btn dsh-btn-dark"
              style={{ marginTop: 18 }}
            >
              Back to install
            </Link>
          </div>
        ) : (
          <div className="dsh-editor">
            {flow.steps.map((step, index) => {
              const metadata = readMetadata(step.targetMetadata);
              const { showProgress } = readPresentation(step.presentation);
              const isFirst = index === 0;
              const isLast = index === stepCount - 1;

              return (
                <article
                  key={step.id}
                  id={`step-${step.id}`}
                  className="dsh-editor-step"
                >
                  <div className="dsh-editor-head">
                    <div className="dsh-editor-head-main">
                      <span className="dsh-editor-index" aria-hidden>
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <h3>{step.title ?? "Untitled step"}</h3>
                      <code className="dsh-editor-route">{step.routePattern}</code>
                      {metadata.health ? (
                        <span className="dsh-chip is-quiet">
                          {metadata.health.replace("_", " ")}
                        </span>
                      ) : null}
                    </div>

                    <div className="dsh-editor-actions">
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
                          className="dsh-icon-btn"
                        >
                          <ArrowUp aria-hidden />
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
                          className="dsh-icon-btn"
                        >
                          <ArrowDown aria-hidden />
                        </button>
                      </form>
                    </div>
                  </div>

                  <form action={updateStep} className="dsh-editor-body">
                    <input type="hidden" name="projectId" value={project.id} />
                    <input type="hidden" name="flowId" value={flow.id} />
                    <input type="hidden" name="stepId" value={step.id} />
                    <input
                      type="hidden"
                      name="expectedUpdatedAt"
                      value={step.updatedAt.toISOString()}
                    />

                    <label className="dsh-field">
                      <span className="dsh-label">Title</span>
                      <input
                        name="title"
                        defaultValue={step.title ?? ""}
                        maxLength={120}
                        placeholder={flow.name}
                        className="dsh-input"
                      />
                    </label>

                    <label className="dsh-field">
                      <span className="dsh-label">Body</span>
                      <textarea
                        name="body"
                        defaultValue={step.body ?? ""}
                        maxLength={600}
                        rows={2}
                        placeholder="Explain what to do in this step."
                        className="dsh-textarea"
                      />
                    </label>

                    <div className="dsh-editor-row">
                      <label className="dsh-field">
                        <span className="dsh-label">Placement</span>
                        <select
                          name="placement"
                          defaultValue={step.placement}
                          className="dsh-select"
                        >
                          {placements.map((placement) => (
                            <option key={placement} value={placement}>
                              {placement}
                            </option>
                          ))}
                        </select>
                      </label>

                      <div className="dsh-editor-save">
                        <label className="dsh-check" style={{ marginRight: "auto" }}>
                          <input
                            type="checkbox"
                            name="showProgress"
                            defaultChecked={showProgress}
                          />
                          Show progress
                        </label>
                        <button
                          type="submit"
                          className="dsh-btn dsh-btn-dark dsh-btn-sm"
                        >
                          <Save aria-hidden />
                          Save step
                        </button>
                      </div>
                    </div>

                    <div className="dsh-rules">
                      <label className="dsh-field">
                        <span className="dsh-label">Completes on</span>
                        <select
                          name="completionType"
                          defaultValue={step.completionType}
                          className="dsh-select"
                        >
                          <option value="button">Next button</option>
                          <option value="target_click">Click the target</option>
                          <option value="event">App event</option>
                          <option value="route_reached">Reach a route</option>
                        </select>
                      </label>

                      <label className="dsh-field">
                        <span className="dsh-label">Event name</span>
                        <input
                          name="completionEvent"
                          defaultValue={step.completionEvent ?? ""}
                          maxLength={120}
                          placeholder="project_created"
                          className="dsh-input dsh-input-mono"
                        />
                      </label>

                      <label className="dsh-field">
                        <span className="dsh-label">Completion route</span>
                        <input
                          name="completionRoute"
                          defaultValue={step.completionRoute ?? ""}
                          maxLength={2048}
                          placeholder="/projects/new"
                          className="dsh-input dsh-input-mono"
                        />
                      </label>

                      <p className="dsh-rules-note">
                        <b>Next button</b> waits for the visitor.{" "}
                        <b>Click the target</b> completes when the highlighted
                        element is clicked. <b>App event</b> completes when the
                        host dispatches the event name. <b>Reach a route</b>{" "}
                        completes when the visitor lands on the completion path.
                      </p>
                    </div>
                  </form>

                  <div className="dsh-editor-foot">
                    <code className="dsh-editor-selector">
                      {step.targetSelector ?? "No selector"}
                    </code>
                    <span className="dsh-editor-meta">
                      {step.type === "welcome_modal"
                        ? "Welcome modal"
                        : "Spotlight"}
                      {" · "}
                      {completionLabel(
                        step.completionType,
                        step.completionEvent,
                        step.completionRoute,
                      )}
                    </span>
                  </div>

                  <details className="dsh-editor-delete">
                    <summary>
                      <Trash2 aria-hidden />
                      Delete step
                    </summary>
                    <form action={deleteStep}>
                      <input type="hidden" name="projectId" value={project.id} />
                      <input type="hidden" name="flowId" value={flow.id} />
                      <input type="hidden" name="stepId" value={step.id} />
                      <input
                        type="hidden"
                        name="expectedUpdatedAt"
                        value={step.updatedAt.toISOString()}
                      />
                      <p>
                        Removes step {index + 1} from the draft. Published
                        versions keep their snapshot.
                      </p>
                      <button
                        type="submit"
                        className="dsh-btn dsh-btn-danger dsh-btn-xs"
                      >
                        Delete
                      </button>
                    </form>
                  </details>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}

function FlowSkeleton() {
  return (
    <div aria-hidden>
      <span className="dsh-skel" style={{ display: "block", width: 200, height: 11 }} />
      <span
        className="dsh-skel"
        style={{ display: "block", width: 320, height: 38, marginTop: 18 }}
      />
      <span
        className="dsh-skel"
        style={{ display: "block", width: 460, height: 12, marginTop: 14 }}
      />
      <div className="dsh-editor" style={{ marginTop: 34 }}>
        {[0, 1, 2].map((index) => (
          <div key={index} className="dsh-card" style={{ height: 210 }} />
        ))}
      </div>
    </div>
  );
}
