import { Suspense } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Crosshair,
  History,
  Pencil,
  Rocket,
  Sparkles,
} from "lucide-react";
import { ActionToast, SubmitButton } from "@/components/app/feedback";
import { PageHead, SectionHead } from "@/components/app/ui";
import { activateFlowVersion, publishFlow, startPickerSession } from "../actions";
import {
  ENVIRONMENT_META,
  getProjectAnalytics,
  getSetupChecks,
  loadProject,
  projectPath,
} from "../project-data";
import { stepTitleForMetadata, targetLabelForMetadata } from "@/lib/step-target";
import { ProjectCrumbs } from "../project-head";

function healthLabel(health: string): string {
  switch (health) {
    case "stable":
      return "Target found";
    case "fragile":
      return "Fragile target";
    default:
      return "Check target";
  }
}

export const metadata = {
  title: "Tours — Mavcue",
};

type SearchParams = {
  env?: string;
  published?: string;
  publish?: string;
  activated?: string;
  activate?: string;
  t?: string;
};

export default function ProjectToursPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense fallback={<ToursSkeleton />}>
      <Tours params={params} searchParams={searchParams} />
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

async function Tours({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { projectId } = await params;
  const { env, published, publish, activated, activate, t } =
    await searchParams;
  const { project, environment, flows } = await loadProject(projectId, env);
  const analytics = await getProjectAnalytics(project.id, environment.id);
  const statsByFlow = new Map(analytics.map((item) => [item.flowId, item]));
  const { stepCount, liveFlows } = getSetupChecks(project, flows);
  const environmentMeta = ENVIRONMENT_META[environment.kind];
  const publishedMessage = published
    ? `Version ${published} is live. Visitors see it on their next visit.`
    : null;
  const publishError = publish
    ? publish === "missing"
      ? "That tour no longer exists."
      : `Could not publish: ${publish}`
    : null;
  const activatedMessage = activated
    ? `Version ${activated} is now live. Visitors see it on their next visit.`
    : null;
  const activateError =
    activate === "missing" ? "That version no longer exists." : null;

  return (
    <>
      <ProjectCrumbs name={project.name} />

      <PageHead
        title="Tours"
        description="Write and publish tours, then see how they perform in the selected environment. Draft edits never change what visitors see until you publish."
        meta={
          <span className="dsh-meta">
            <span>{environmentMeta.label} environment</span>
            <span>
              {flows.length} tour{flows.length === 1 ? "" : "s"}
            </span>
            <span>
              {stepCount} step{stepCount === 1 ? "" : "s"}
            </span>
            <span className={liveFlows > 0 ? "dsh-meta-live" : undefined}>
              {liveFlows > 0 ? (
                <>
                  <span className="dsh-live-dot" aria-hidden />
                  {liveFlows} live
                </>
              ) : (
                "Nothing live"
              )}
            </span>
          </span>
        }
        actions={
          <>
            <Link href={projectPath(project.id, "install")} className="dsh-btn dsh-btn-light">
              Install
              <ArrowRight aria-hidden />
            </Link>
            <form action={startPickerSession}>
              <input type="hidden" name="projectId" value={project.id} />
              <input type="hidden" name="env" value={environment.id} />
              <SubmitButton
                className="dsh-btn dsh-btn-dark"
                icon={<Crosshair aria-hidden />}
                pendingLabel="Opening…"
              >
                Open picker
              </SubmitButton>
            </form>
          </>
        }
      />

      {publishedMessage ? (
        <ActionToast
          key={`published-${published}-${t ?? ""}`}
          message={publishedMessage}
          tone="success"
          clearKeys={["published", "t"]}
        />
      ) : null}
      {publishError ? (
        <ActionToast
          key={`publish-${publish}-${t ?? ""}`}
          message={publishError}
          tone="error"
          clearKeys={["publish", "t"]}
          timeout={7000}
        />
      ) : null}
      {activatedMessage ? (
        <ActionToast
          key={`activated-${activated}-${t ?? ""}`}
          message={activatedMessage}
          tone="success"
          clearKeys={["activated", "t"]}
        />
      ) : null}
      {activateError ? (
        <ActionToast
          key={`activate-${activate}-${t ?? ""}`}
          message={activateError}
          tone="error"
          clearKeys={["activate", "t"]}
          timeout={7000}
        />
      ) : null}

      <section className="dsh-block" aria-labelledby="tours-heading">
        <SectionHead
          id="tours-heading"
          title="Draft tours"
          count={
            stepCount === 0
              ? "empty"
              : `${stepCount} step${stepCount === 1 ? "" : "s"}`
          }
          aside={`${environmentMeta.label} · published tours appear in the in-app Help launcher`}
        />

        {flows.length === 0 || stepCount === 0 ? (
          <div className="dsh-empty dsh-empty-flat">
            <span className="dsh-empty-mark" aria-hidden>
              <Sparkles />
            </span>
            <h2>No steps picked yet</h2>
            <p>
              One pick is enough to publish your first tour. Open the picker in
              your app, click the element a new user should start with, then
              come back here.
            </p>
            <form action={startPickerSession} style={{ marginTop: 16 }}>
              <input type="hidden" name="projectId" value={project.id} />
              <input type="hidden" name="env" value={environment.id} />
              <SubmitButton
                className="dsh-btn dsh-btn-dark"
                icon={<Crosshair aria-hidden />}
                pendingLabel="Opening…"
              >
                Pick the first element
              </SubmitButton>
            </form>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {flows.map((flow) => {
              const live = flow.activeVersion ?? flow.versions[0] ?? null;
              const stats = statsByFlow.get(flow.id) ?? null;
              const started = stats?.runsStarted ?? 0;
              const completed = stats?.runsCompleted ?? 0;
              const completionRate =
                started > 0 ? Math.round((completed / started) * 100) : 0;

              return (
                <article
                  key={flow.id}
                  id={`flow-${flow.id}`}
                  className="dsh-flow"
                >
                  <div className="dsh-flow-head">
                    <div className="dsh-flow-title">
                      <h2>{flow.name}</h2>
                      {live ? (
                        <span className="dsh-chip is-brand">
                          <span className="dsh-live-dot" aria-hidden />
                          Live · v{live.version}
                        </span>
                      ) : (
                        <span className="dsh-chip">Draft</span>
                      )}
                      {live ? (
                        <span
                          className="dsh-chip is-quiet"
                          title="Published guides appear in the in-app Help launcher for this environment."
                        >
                          In Help launcher
                        </span>
                      ) : null}
                      {flow.hasDraftChanges ? (
                        <span className="dsh-chip is-amber">
                          Unpublished changes
                        </span>
                      ) : null}
                      <span className="dsh-section-count">
                        {flow.steps.length} step
                        {flow.steps.length === 1 ? "" : "s"}
                      </span>
                    </div>

                    <div className="dsh-flow-actions">
                      <Link
                        href={`/dashboard/projects/${project.id}/flows/${flow.id}`}
                        className="dsh-btn dsh-btn-light dsh-btn-xs"
                      >
                        <Pencil aria-hidden />
                        Edit steps
                      </Link>
                      <form action={startPickerSession}>
                        <input
                          type="hidden"
                          name="projectId"
                          value={project.id}
                        />
                        <input
                          type="hidden"
                          name="env"
                          value={environment.id}
                        />
                        <input type="hidden" name="flowId" value={flow.id} />
                        <SubmitButton
                          className="dsh-btn dsh-btn-light dsh-btn-xs"
                          icon={<Crosshair aria-hidden />}
                          pendingLabel="Opening…"
                        >
                          Add steps
                        </SubmitButton>
                      </form>
                      <form action={publishFlow}>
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
                        <input type="hidden" name="flowId" value={flow.id} />
                        <SubmitButton
                          className="dsh-btn dsh-btn-dark dsh-btn-xs"
                          disabled={flow.steps.length === 0}
                          icon={<Rocket aria-hidden />}
                          pendingLabel="Publishing…"
                        >
                          {flow.versions.length > 0
                            ? "Publish update"
                            : "Publish"}
                        </SubmitButton>
                      </form>
                    </div>
                  </div>

                  {flow.steps.length === 0 ? (
                    <p className="dsh-hint" style={{ padding: "12px 16px" }}>
                      No steps yet.
                    </p>
                  ) : (
                    <ol className="dsh-steps">
                      {flow.steps.map((step) => {
                        const metadata = readMetadata(step.targetMetadata);
                        const label = targetLabelForMetadata(
                          step.targetMetadata,
                        );
                        const title =
                          step.label?.trim() ||
                          step.title?.trim() ||
                          stepTitleForMetadata(step.targetMetadata) ||
                          `Step ${step.position + 1}`;

                        return (
                          <li key={step.id} className="dsh-step-row">
                            <span className="dsh-step-index" aria-hidden>
                              {step.position + 1}
                            </span>
                            <div className="dsh-step-main">
                              <p className="dsh-step-title">{title}</p>
                              {label ? (
                                <p className="dsh-step-target">{label}</p>
                              ) : null}
                              {step.body?.trim() ? (
                                <p className="dsh-step-body">{step.body}</p>
                              ) : (
                                <p className="dsh-step-body is-empty">
                                  No message yet
                                </p>
                              )}
                            </div>
                            <div className="dsh-step-meta">
                              <code className="dsh-step-route">
                                {step.routePattern}
                              </code>
                              {metadata.health ? (
                                <span className="dsh-chip is-quiet">
                                  {healthLabel(metadata.health)}
                                </span>
                              ) : null}
                              {step.targetSelector ? (
                                <details className="dsh-step-tech">
                                  <summary>Element details</summary>
                                  <code className="dsh-step-selector">
                                    {step.targetSelector}
                                  </code>
                                </details>
                              ) : null}
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}

                  {flow.versions.length > 0 ? (
                    <details className="dsh-versions">
                      <summary>
                        <History aria-hidden />
                        <span>Version history</span>
                        <span className="dsh-section-count">
                          {flow.versions.length}
                        </span>
                      </summary>
                      <div className="dsh-versions-body">
                        {flow.versions.map((version) => {
                          const isLive = live?.version === version.version;

                          return (
                            <span
                              key={version.version}
                              className={`dsh-version${isLive ? " is-live" : ""}`}
                            >
                              v{version.version}
                              <span className="dsh-version-date">
                                {version.publishedAt.toISOString().slice(0, 10)}
                              </span>
                              {isLive ? (
                                <span className="dsh-version-live">Live</span>
                              ) : (
                                <form action={activateFlowVersion}>
                                  <input
                                    type="hidden"
                                    name="projectId"
                                    value={project.id}
                                  />
                                  <input
                                    type="hidden"
                                    name="flowId"
                                    value={flow.id}
                                  />
                                  <input
                                    type="hidden"
                                    name="version"
                                    value={version.version}
                                  />
                                  <SubmitButton
                                    className="dsh-version-btn"
                                    pendingLabel="Making live…"
                                  >
                                    Make live
                                  </SubmitButton>
                                </form>
                              )}
                            </span>
                          );
                        })}
                        {flow.versions.length === 20 ? (
                          <span className="dsh-section-count">latest 20</span>
                        ) : null}
                      </div>
                    </details>
                  ) : null}

                  {live && stats ? (
                    <div className="dsh-analytics">
                      <div className="dsh-analytics-head">
                        <span className="dsh-analytics-label">
                          <Activity aria-hidden />
                          Live results · v{live.version} ·{" "}
                          {environmentMeta.label}
                        </span>
                        <span className="dsh-analytics-nums">
                          {started} started · {completed} completed
                          {started > 0 ? ` · ${completionRate}%` : ""}
                          {stats.runsDismissed > 0
                            ? ` · ${stats.runsDismissed} dismissed`
                            : ""}
                          {started > 0
                            ? ` · ${stats.runsStartedAutomatic} auto · ${stats.runsStartedManual} manual · ${stats.runsStartedLauncher} Help`
                            : ""}
                        </span>
                      </div>

                      {started === 0 ? (
                        <p className="dsh-analytics-note">
                          No visits recorded yet in{" "}
                          {environmentMeta.label}. Results appear here after
                          visitors see the live tour.
                        </p>
                      ) : (
                        <>
                          <table className="dsh-table">
                            <thead>
                              <tr>
                                <th>Step</th>
                                <th>Viewed</th>
                                <th>Completed</th>
                                <th>Skipped</th>
                                <th>Missing</th>
                              </tr>
                            </thead>
                            <tbody>
                              {stats.steps.map((step) => (
                                <tr key={step.stepId}>
                                  <td>{step.title}</td>
                                  <td className="num">{step.viewed}</td>
                                  <td className="num">{step.completed}</td>
                                  <td className="num">{step.skipped}</td>
                                  <td className="num">{step.missing}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          <p className="dsh-analytics-note">
                            Counted once per visitor for each step. Starts are
                            split by route match (auto), explicit{" "}
                            <code>start()</code> (manual), and the Help launcher.
                            A blocked network request can miss a result.
                          </p>
                        </>
                      )}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}

function ToursSkeleton() {
  return (
    <div aria-hidden>
      <span
        className="dsh-skel"
        style={{ display: "block", width: 180, height: 11 }}
      />
      <span
        className="dsh-skel"
        style={{ display: "block", width: 300, height: 26, marginTop: 18 }}
      />
      <div className="dsh-card" style={{ height: 220, marginTop: 26 }} />
      <div className="dsh-card" style={{ height: 220, marginTop: 12 }} />
    </div>
  );
}
