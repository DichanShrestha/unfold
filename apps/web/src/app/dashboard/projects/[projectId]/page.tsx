import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Check,
  Crosshair,
  ExternalLink,
  History,
  KeyRound,
  Pencil,
  Rocket,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { CodePanel } from "@/components/app/copy";
import { CopyButton } from "@/components/app/copy";
import { PageHead, ProgressBar, SectionHead } from "@/components/app/ui";
import {
  getProjectForUser,
  listDraftFlowsForProject,
  requireWorkspace,
} from "@/lib/workspace";
import { getFlowAnalyticsForProject } from "@/lib/analytics";
import { getRequestOrigin } from "@/lib/request-origin";
import {
  activateFlowVersion,
  addAllowedOrigin,
  publishFlow,
  removeAllowedOrigin,
  startPickerSession,
} from "./actions";

export const metadata = {
  title: "Project setup — Unfold",
};

const environmentLabels = {
  DEVELOPMENT: {
    label: "Development",
    description: "Local builds, preview URLs and the picker.",
  },
  STAGING: {
    label: "Staging",
    description: "A shared rehearsal against production-like data.",
  },
  PRODUCTION: {
    label: "Production",
    description: "Live traffic from your real visitors.",
  },
} as const;

type SearchParams = {
  picker?: string;
  published?: string;
  publish?: string;
  origin?: string;
  activated?: string;
  activate?: string;
  env?: string;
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
  const { picker, published, publish, origin, activated, activate, env } =
    await searchParams;
  const { user } = await requireWorkspace();
  const project = await getProjectForUser(user.id, projectId);

  if (!project) {
    notFound();
  }

  const environment =
    project.environments.find((item) => item.id === env) ??
    project.environments[0];

  if (!environment) {
    notFound();
  }

  const flows = await listDraftFlowsForProject(user.id, project.id);
  const analytics = await getFlowAnalyticsForProject(
    user.id,
    project.id,
    environment.id,
  );
  const statsByFlow = new Map(analytics.map((item) => [item.flowId, item]));
  const stepCount = flows.reduce((total, flow) => total + flow.steps.length, 0);
  const apiOrigin = await getRequestOrigin();
  const demoUrl = process.env.NEXT_PUBLIC_DEMO_URL ?? "http://localhost:3001";

  const originConfigured = project.environments.some(
    (item) => item.allowedOrigins.length > 0,
  );
  const hasSteps = stepCount > 0;
  const publishedVersions = flows.reduce(
    (total, flow) => total + flow.versions.length,
    0,
  );
  const hasPublished = publishedVersions > 0;
  const liveFlows = flows.filter((flow) => flow.activeVersion).length;
  const hasLive = liveFlows > 0;

  const checks = [
    { key: "origin", label: "Origin allowed", done: originConfigured },
    { key: "steps", label: "First step picked", done: hasSteps },
    { key: "published", label: "Published", done: hasPublished },
    { key: "live", label: "Tour is live", done: hasLive },
  ] as const;
  const doneCount = checks.filter((item) => item.done).length;
  const nextCheck = checks.find((item) => !item.done)?.key ?? null;

  const environmentMeta = environmentLabels[environment.kind];

  const reactSnippet = `"use client";

import { useEffect } from "react";
import { startRuntime } from "@onboarding/runtime";

export function UnfoldTour() {
  useEffect(() => {
    const tour = startRuntime({
      apiOrigin: "${apiOrigin}",
      projectKey: "${environment.publicKey}",
    });

    return () => tour.destroy();
  }, []);

  return null;
}`;

  const vanillaSnippet = `import { startRuntime } from "@onboarding/runtime";

const tour = startRuntime({
  apiOrigin: "${apiOrigin}",
  projectKey: "${environment.publicKey}",
});

// When the app finishes a real action:
tour.track("project_created");`;

  const eventSnippet = `// No handle needed — any part of your app can signal Unfold.
window.dispatchEvent(
  new CustomEvent("onboarding:event", {
    detail: { name: "project_created" },
  }),
);`;

  return (
    <>
      <div className="dsh-crumbs">
        <Link href="/dashboard">
          <ArrowLeft aria-hidden style={{ width: 12, height: 12 }} /> Projects
        </Link>
        <span className="dsh-crumb-sep">/</span>
        <span>{project.name}</span>
      </div>

      <PageHead
        kicker={`Project · ${project.organization.name}`}
        title={project.name}
        meta={
          <>
            <span className="dsh-chip is-quiet">/{project.slug}</span>
            <span className="dsh-chip is-quiet">
              {project.environments.length} environments
            </span>
            <span className="dsh-chip is-quiet">
              {stepCount} step{stepCount === 1 ? "" : "s"}
            </span>
            <span className={`dsh-chip${hasLive ? " is-green" : ""}`}>
              {hasLive ? (
                <>
                  <span className="dsh-live-dot" aria-hidden />
                  {liveFlows} live
                </>
              ) : (
                "Not live"
              )}
            </span>
          </>
        }
        actions={
          <>
            <Link href="/dashboard/guide" className="dsh-btn dsh-btn-light">
              Setup guide
              <ArrowRight aria-hidden />
            </Link>
            <form action={startPickerSession}>
              <input type="hidden" name="projectId" value={project.id} />
              <button type="submit" className="dsh-btn dsh-btn-dark">
                <Crosshair aria-hidden />
                Open picker
              </button>
            </form>
          </>
        }
      />

      <div className="dsh-setupbar">
        <div className="dsh-setupbar-copy">
          <span className="dsh-setupbar-title">
            Setup {doneCount}/{checks.length}
          </span>
          <span className="dsh-setupbar-note">
            {doneCount === checks.length
              ? "Everything is in place. Publish a new version or check the funnel."
              : "The highlighted step is next."}
          </span>
        </div>
        <div className="dsh-setupbar-checks" aria-label="Project setup progress">
          {checks.map((check) => (
            <span
              key={check.key}
              className={[
                "dsh-progress-item",
                check.done
                  ? "is-done"
                  : check.key === nextCheck
                    ? "is-next"
                    : "",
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
            </span>
          ))}
        </div>
        <ProgressBar value={(doneCount / checks.length) * 100} />
      </div>

      <nav className="dsh-tabs" aria-label="Project sections">
        <a href="#connect">Setup</a>
        <a href="#tours">Tours</a>
        <a href="#delivery">Delivery</a>
      </nav>

      <div className="dsh-notices">
        {published ? (
          <p role="status" className="dsh-notice is-green">
            <Check aria-hidden />
            <span>
              Published version {published}. Delivery now serves that immutable
              snapshot; later draft edits do not change it until the next
              publish.
            </span>
          </p>
        ) : null}

        {publish ? (
          <p role="alert" className="dsh-notice is-danger">
            <X aria-hidden />
            <span>
              {publish === "missing"
                ? "That flow no longer exists."
                : `Could not publish: ${publish}`}
            </span>
          </p>
        ) : null}

        {activated ? (
          <p role="status" className="dsh-notice is-green">
            <Check aria-hidden />
            <span>
              Version {activated} is live. Delivery switched on the next request;
              newer versions stay available to roll forward.
            </span>
          </p>
        ) : null}

        {activate === "missing" ? (
          <p role="alert" className="dsh-notice is-danger">
            <X aria-hidden />
            <span>That version no longer exists.</span>
          </p>
        ) : null}

        {origin ? (
          <p
            role="status"
            className={[
              "dsh-notice",
              origin === "added" || origin === "removed" ? "" : "is-danger",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            {origin === "added" ? (
              <>
                <Check aria-hidden />
                <span>
                  Origin allowed. The delivery API will serve published flows to
                  it.
                </span>
              </>
            ) : origin === "removed" ? (
              <>
                <ShieldCheck aria-hidden />
                <span>
                  Origin removed. Delivery from it is rejected immediately.
                </span>
              </>
            ) : (
              <>
                <X aria-hidden />
                <span>{origin}</span>
              </>
            )}
          </p>
        ) : null}

        {picker === "demo_unreachable" ? (
          <p role="alert" className="dsh-notice is-danger">
            <X aria-hidden />
            <span>
              The demo app is not responding. Start it with{" "}
              <code>npm run dev:demo</code> (port 3001), then try again.
            </span>
          </p>
        ) : null}
      </div>

      <section id="connect" className="dsh-block" aria-labelledby="connect-heading">
        <SectionHead
          id="connect-heading"
          title="Connect your app"
          count={`${doneCount}/${checks.length} done`}
          aside="Key, origin, runtime. Nothing else is required."
        />

        <div className="dsh-connect">
          <div className="dsh-connect-steps">
            <div className={originConfigured ? "dsh-step is-done" : "dsh-step"}>
              <span className="dsh-step-num" aria-hidden>
                {originConfigured ? <Check /> : "01"}
              </span>
              <div className="dsh-step-body">
                <h3>Copy a key and allow your origin</h3>
                <p>
                  Public keys identify the project and environment. The origin
                  allow-list is what keeps the tour on your site.
                </p>

                <div className="dsh-env-tabs" role="tablist" aria-label="Environment">
                  {project.environments.map((item) => (
                    <Link
                      key={item.id}
                      href={`/dashboard/projects/${project.id}?env=${item.id}#connect`}
                      role="tab"
                      aria-selected={item.id === environment.id}
                      className={`dsh-env-tab${item.id === environment.id ? " is-active" : ""}`}
                    >
                      {environmentLabels[item.kind].label}
                    </Link>
                  ))}
                </div>

                <p className="dsh-hint" style={{ marginTop: 8 }}>
                  {environmentMeta.description}
                </p>

                <p className="dsh-label" style={{ marginTop: 12 }}>
                  {environmentMeta.label} public key
                </p>
                <div className="dsh-key">
                  <KeyRound
                    aria-hidden
                    style={{
                      width: 13,
                      height: 13,
                      flex: "none",
                      color: "var(--d-soft)",
                    }}
                  />
                  <code>{environment.publicKey}</code>
                  <CopyButton value={environment.publicKey} />
                </div>

                <p className="dsh-label" style={{ marginTop: 14 }}>
                  Allowed origins
                </p>
                {environment.allowedOrigins.length === 0 ? (
                  <p className="dsh-hint" style={{ marginTop: 4 }}>
                    None yet. Delivery rejects every origin until one is allowed.
                    Add <code>{demoUrl}</code> to try the demo.
                  </p>
                ) : (
                  <div className="dsh-origins">
                    {environment.allowedOrigins.map((allowed) => (
                      <span key={allowed} className="dsh-origin">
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
                            className="dsh-origin-x"
                            aria-label={`Remove ${allowed}`}
                          >
                            <X aria-hidden />
                          </button>
                        </form>
                      </span>
                    ))}
                  </div>
                )}

                <form action={addAllowedOrigin} className="dsh-origin-form">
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
                    aria-label="Origin to allow"
                    placeholder="http://localhost:3001"
                    className="dsh-input"
                  />
                  <button
                    type="submit"
                    className="dsh-btn dsh-btn-light dsh-btn-sm"
                  >
                    Allow
                  </button>
                </form>
              </div>
            </div>

            <div className="dsh-step">
              <span className="dsh-step-num" aria-hidden>
                02
              </span>
              <div className="dsh-step-body">
                <h3>Start the runtime in your app</h3>
                <p>
                  Paste the snippet from the code panel into a client component.
                  It fetches published flows, matches the current route and
                  renders the tour.
                </p>
                <p className="dsh-hint">
                  The <b>{environmentMeta.label.toLowerCase()}</b> key is already
                  in the snippet. Switch environments above and it follows.
                </p>
              </div>
            </div>

            <div className={hasSteps ? "dsh-step is-done" : "dsh-step"}>
              <span className="dsh-step-num" aria-hidden>
                {hasSteps ? <Check /> : "03"}
              </span>
              <div className="dsh-step-body">
                <h3>Pick the first real element</h3>
                <p>
                  Opens the demo with a single-use picker session. Hover to
                  highlight, click an element, and its ranked selector is saved
                  to the draft.
                </p>

                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 8,
                    marginTop: 12,
                  }}
                >
                  <form action={startPickerSession}>
                    <input type="hidden" name="projectId" value={project.id} />
                    <button
                      type="submit"
                      className="dsh-btn dsh-btn-brand dsh-btn-sm"
                    >
                      <Crosshair aria-hidden />
                      Open picker in demo
                    </button>
                  </form>
                  <a
                    href={demoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="dsh-btn dsh-btn-light dsh-btn-sm"
                  >
                    <ExternalLink aria-hidden />
                    Open demo
                  </a>
                </div>
              </div>
            </div>
          </div>

          <div className="dsh-connect-code">
            <CodePanel
              heading="sdk · setup"
              tabs={[
                {
                  id: "react",
                  label: "React / Next.js",
                  filename: "unfold-tour.tsx",
                  code: reactSnippet,
                },
                {
                  id: "vanilla",
                  label: "Any framework",
                  filename: "tour.ts",
                  code: vanillaSnippet,
                },
                {
                  id: "events",
                  label: "App events",
                  filename: "after-save.ts",
                  code: eventSnippet,
                },
              ]}
              footer={
                <>
                  <span>
                    {environmentMeta.label} · {project.organization.slug}/
                    {project.slug}
                  </span>
                  <Link
                    href={`/dashboard/projects/${project.id}?env=${environment.id}#connect`}
                    className="dsh-copy-btn"
                    style={{
                      color: "rgba(255,255,255,.7)",
                      background: "rgba(255,255,255,.06)",
                      borderColor: "rgba(255,255,255,.16)",
                    }}
                  >
                    Public key, not a secret
                  </Link>
                </>
              }
            />

            <p className="dsh-hint" style={{ marginTop: 10 }}>
              The runtime only ever receives published snapshots. The origin
              allow-list decides which sites may load them.{" "}
              <Link href="/dashboard/guide#install" className="dsh-link">
                Full guide
                <ArrowRight aria-hidden />
              </Link>
            </p>
          </div>
        </div>
      </section>

      <section id="tours" className="dsh-block" aria-labelledby="tours-heading">
        <SectionHead
          id="tours-heading"
          title="Tours"
          count={
            stepCount === 0
              ? "empty"
              : `${stepCount} step${stepCount === 1 ? "" : "s"}`
          }
          aside="Draft edits never change a published version"
        />

        {flows.length === 0 || stepCount === 0 ? (
          <div className="dsh-empty dsh-empty-flat">
            <span className="dsh-empty-mark" aria-hidden>
              <Sparkles />
            </span>
            <h2>No steps picked yet</h2>
            <p>
              One pick is enough to publish your first tour. Open the picker in
              the demo, click the button a new user should start with, then come
              back here.
            </p>
            <form action={startPickerSession} style={{ marginTop: 16 }}>
              <input type="hidden" name="projectId" value={project.id} />
              <button type="submit" className="dsh-btn dsh-btn-dark">
                <Crosshair aria-hidden />
                Pick the first element
              </button>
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
                      <h3>{flow.name}</h3>
                      {live ? (
                        <span className="dsh-chip is-brand">
                          <span className="dsh-live-dot" aria-hidden />
                          live v{live.version}
                        </span>
                      ) : (
                        <span className="dsh-chip">draft</span>
                      )}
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
                      <form action={publishFlow}>
                        <input
                          type="hidden"
                          name="projectId"
                          value={project.id}
                        />
                        <input type="hidden" name="flowId" value={flow.id} />
                        <button
                          type="submit"
                          className="dsh-btn dsh-btn-dark dsh-btn-xs"
                          disabled={flow.steps.length === 0}
                        >
                          <Rocket aria-hidden />
                          {flow.versions.length > 0
                            ? "Publish new version"
                            : "Publish"}
                        </button>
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

                        return (
                          <li key={step.id} className="dsh-step-row">
                            <span className="dsh-step-index" aria-hidden>
                              {step.position + 1}
                            </span>
                            <code className="dsh-step-selector">
                              {step.targetSelector}
                            </code>
                            <code className="dsh-step-route">
                              {step.routePattern}
                            </code>
                            {metadata.health ? (
                              <span className="dsh-chip is-quiet">
                                {metadata.health.replace("_", " ")}
                              </span>
                            ) : null}
                          </li>
                        );
                      })}
                    </ol>
                  )}

                  {flow.versions.length > 0 ? (
                    <div className="dsh-flow-foot">
                      <span className="dsh-analytics-label">
                        <History aria-hidden />
                        Versions
                      </span>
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
                              <span className="dsh-version-live">live</span>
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
                                <button type="submit" className="dsh-version-btn">
                                  Make live
                                </button>
                              </form>
                            )}
                          </span>
                        );
                      })}
                      {flow.versions.length === 20 ? (
                        <span className="dsh-section-count">latest 20</span>
                      ) : null}
                    </div>
                  ) : null}

                  {live && stats ? (
                    <div className="dsh-analytics">
                      <div className="dsh-analytics-head">
                        <span className="dsh-analytics-label">
                          <Activity aria-hidden />
                          Live funnel v{live.version} ·{" "}
                          {environment.kind.toLowerCase()}
                        </span>
                        <span className="dsh-analytics-nums">
                          {started} started · {completed} completed
                          {started > 0 ? ` · ${completionRate}%` : ""}
                          {stats.runsDismissed > 0
                            ? ` · ${stats.runsDismissed} dismissed`
                            : ""}
                        </span>
                      </div>

                      <div className="dsh-env-chips">
                        {project.environments.map((item) => (
                          <Link
                            key={item.id}
                            href={`/dashboard/projects/${project.id}?env=${item.id}#flow-${flow.id}`}
                            className={`dsh-env-chip${item.id === environment.id ? " is-active" : ""}`}
                          >
                            {environmentLabels[item.kind].label}
                          </Link>
                        ))}
                      </div>

                      {started === 0 ? (
                        <p className="dsh-analytics-note">
                          No runtime events yet for{" "}
                          {environment.kind.toLowerCase()}. Published steps
                          report here the first time a visitor sees the live
                          version.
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
                            Distinct runs per step, scoped to this version and
                            environment. A blocked beacon can lose an event, so
                            zero does not prove nobody visited.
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

      <section
        id="delivery"
        className="dsh-block"
        aria-labelledby="delivery-heading"
      >
        <SectionHead
          id="delivery-heading"
          title="Delivery and keys"
          aside="Each environment has its own key and origin list"
        />

        <div className="dsh-envrows">
          {project.environments.map((item) => {
            const meta = environmentLabels[item.kind];

            return (
              <div key={item.id} className="dsh-envrow">
                <div className="dsh-envrow-meta">
                  <span className="dsh-row-name">{meta.label}</span>
                  <span className="dsh-row-sub">{meta.description}</span>
                </div>

                <div className="dsh-envrow-body">
                  <div className="dsh-key">
                    <code>{item.publicKey}</code>
                    <CopyButton value={item.publicKey} />
                  </div>

                  <div className="dsh-origins" style={{ marginTop: 0 }}>
                    {item.allowedOrigins.length === 0 ? (
                      <span className="dsh-chip is-quiet">
                        <ShieldCheck aria-hidden />
                        No origins
                      </span>
                    ) : (
                      item.allowedOrigins.map((allowed) => (
                        <span key={allowed} className="dsh-chip is-green">
                          <Check aria-hidden />
                          {new URL(allowed).host}
                        </span>
                      ))
                    )}
                  </div>
                </div>

                <div className="dsh-envrow-action">
                  <Link
                    href={`/dashboard/projects/${project.id}?env=${item.id}#connect`}
                    className="dsh-btn dsh-btn-light dsh-btn-xs"
                  >
                    Manage
                  </Link>
                </div>
              </div>
            );
          })}
        </div>

        <ul className="dsh-facts">
          <li>
            <b>Public, not secret.</b> The key identifies a project and
            environment; the origin allow-list is what protects delivery.
          </li>
          <li>
            <b>Append-only history.</b> Each publish stores an immutable
            version. <b>Make live</b> only moves the pointer, so rollback never
            rewrites an in-flight run.
          </li>
          <li>
            <b>Published only.</b> <code>GET /api/sdk/flows?key=…</code> serves
            valid snapshots — draft steps are never delivered.
          </li>
        </ul>
      </section>
    </>
  );
}

function ProjectSkeleton() {
  return (
    <div aria-hidden>
      <span className="dsh-skel" style={{ display: "block", width: 180, height: 11 }} />
      <span
        className="dsh-skel"
        style={{ display: "block", width: 300, height: 26, marginTop: 18 }}
      />
      <span
        className="dsh-skel"
        style={{ display: "block", width: 420, height: 11, marginTop: 14 }}
      />
      <div className="dsh-connect">
        <div className="dsh-card" style={{ height: 420 }} />
        <div className="dsh-card" style={{ height: 420 }} />
      </div>
    </div>
  );
}
