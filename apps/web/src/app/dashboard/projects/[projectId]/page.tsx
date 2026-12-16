import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CirclePlay,
  Code2,
  Crosshair,
  KeyRound,
  Pencil,
  Rocket,
  Sparkles,
} from "lucide-react";
import { PageHead, SectionHead } from "@/components/app/ui";
import { getRequestOrigin } from "@/lib/request-origin";
import { startPickerSession } from "./actions";
import {
  ENVIRONMENT_META,
  getProjectAnalytics,
  getSetupChecks,
  loadProject,
  projectPath,
} from "./project-data";
import { ActionNotice, ProjectCrumbs, SetupBar } from "./project-head";

export const metadata = {
  title: "Project overview — Unfold",
};

type SearchParams = {
  picker?: string;
  env?: string;
};

export default function ProjectOverviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <Overview params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Overview({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { projectId } = await params;
  const { picker, env } = await searchParams;
  const { project, environment, flows } = await loadProject(projectId, env);
  const analytics = await getProjectAnalytics(project.id, environment.id);
  const statsByFlow = new Map(analytics.map((item) => [item.flowId, item]));
  const apiOrigin = await getRequestOrigin();

  const {
    checks,
    doneCount,
    nextCheck,
    stepCount,
    liveFlows,
    publishedVersions,
  } = getSetupChecks(project, flows);

  const originCount = project.environments.reduce(
    (total, item) => total + item.allowedOrigins.length,
    0,
  );
  const liveTourList = flows.filter((flow) => flow.activeVersion);

  return (
    <>
      <ProjectCrumbs name={project.name} />

      <PageHead
        kicker={`Overview · ${project.organization.name}`}
        title={project.name}
        description="One project is one product surface. Connect it once, then build and publish the tours your new users see."
        meta={
          <>
            <span className="dsh-chip is-quiet">/{project.slug}</span>
            <span className="dsh-chip is-quiet">
              {project.environments.length} environment
              {project.environments.length === 1 ? "" : "s"}
            </span>
            <span className="dsh-chip is-quiet">
              {stepCount} step{stepCount === 1 ? "" : "s"}
            </span>
            <span className={`dsh-chip${liveFlows > 0 ? " is-green" : ""}`}>
              {liveFlows > 0 ? (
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
            <Link href={projectPath(project.id, "install")} className="dsh-btn dsh-btn-light">
              <KeyRound aria-hidden />
              Install
            </Link>
            <form action={startPickerSession}>
              <input type="hidden" name="projectId" value={project.id} />
              <input type="hidden" name="env" value={environment.id} />
              <button type="submit" className="dsh-btn dsh-btn-dark">
                <Crosshair aria-hidden />
                Open picker
              </button>
            </form>
          </>
        }
      />

      {picker === "demo_unreachable" ? (
        <div className="dsh-notices">
          <ActionNotice tone="danger">
            The demo app is not responding. Start it with{" "}
            <code>npm run dev:demo</code> (port 3001), then try again.
          </ActionNotice>
        </div>
      ) : null}

      <SetupBar
        projectId={project.id}
        checks={checks}
        doneCount={doneCount}
        nextCheck={nextCheck}
      />

      <section className="dsh-block" aria-labelledby="surfaces-heading">
        <SectionHead
          id="surfaces-heading"
          title="Surfaces"
          aside="Everything else in this project lives in one of these three"
        />

        <div className="dsh-grid-projects">
          <Link href={projectPath(project.id, "install")} className="dsh-project">
            <div className="dsh-project-top">
              <span className="dsh-project-icon" aria-hidden>
                <Code2 />
              </span>
              <span
                className={`dsh-chip${doneCount > 0 ? " is-green" : " is-quiet"}`}
              >
                {originCount > 0 ? `${originCount} origin${originCount === 1 ? "" : "s"}` : "Not connected"}
              </span>
            </div>
            <h2 className="dsh-project-name">Install</h2>
            <p className="dsh-surface-desc">
              Public key, allowed origins and the snippet that starts the
              runtime in {ENVIRONMENT_META[environment.kind].label.toLowerCase()}.
            </p>
            <span className="dsh-project-foot">
              <span>{apiOrigin.replace(/^https?:\/\//, "")}</span>
              <span className="dsh-project-open">
                Open install
                <ArrowRight aria-hidden />
              </span>
            </span>
          </Link>

          <Link href={projectPath(project.id, "tours")} className="dsh-project">
            <div className="dsh-project-top">
              <span className="dsh-project-icon" aria-hidden>
                <CirclePlay />
              </span>
              <span className={`dsh-chip${liveFlows > 0 ? " is-green" : " is-quiet"}`}>
                {liveFlows > 0 ? `${liveFlows} live` : "No live tours"}
              </span>
            </div>
            <h2 className="dsh-project-name">Tours</h2>
            <p className="dsh-surface-desc">
              {flows.length === 0
                ? "No tours yet. Pick the first element in the demo and the draft appears here."
                : `${flows.length} tour${flows.length === 1 ? "" : "s"} · ${stepCount} step${stepCount === 1 ? "" : "s"} · ${publishedVersions} version${publishedVersions === 1 ? "" : "s"} published.`}
            </p>
            <span className="dsh-project-foot">
              <span>Draft → publish → live</span>
              <span className="dsh-project-open">
                Manage tours
                <ArrowRight aria-hidden />
              </span>
            </span>
          </Link>

          <Link href={projectPath(project.id, "delivery")} className="dsh-project">
            <div className="dsh-project-top">
              <span className="dsh-project-icon" aria-hidden>
                <Rocket />
              </span>
              <span className="dsh-chip is-quiet">
                {project.environments.length} key
                {project.environments.length === 1 ? "" : "s"}
              </span>
            </div>
            <h2 className="dsh-project-name">Delivery</h2>
            <p className="dsh-surface-desc">
              What each environment serves, which origins may load it and how
              rollback moves the live pointer without rewriting a version.
            </p>
            <span className="dsh-project-foot">
              <span>Published snapshots only</span>
              <span className="dsh-project-open">
                Open delivery
                <ArrowRight aria-hidden />
              </span>
            </span>
          </Link>
        </div>
      </section>

      <section className="dsh-block" aria-labelledby="live-heading">
        <SectionHead
          id="live-heading"
          title="Live tours"
          count={`${ENVIRONMENT_META[environment.kind].label} · ${liveTourList.length}`}
          aside="Numbers come from the runtime, per environment"
        />

        {liveTourList.length === 0 ? (
          <div className="dsh-empty dsh-empty-flat">
            <span className="dsh-empty-mark" aria-hidden>
              <Sparkles />
            </span>
            <h2>Nothing is live in {ENVIRONMENT_META[environment.kind].label}</h2>
            <p>
              Publish a tour from Tours and the next delivery request picks it
              up. {environment.kind === "DEVELOPMENT" ? "Switch environment in the rail to check the others." : "Use the environment selector in the rail to compare."}
            </p>
            <Link
              href={projectPath(project.id, "tours")}
              className="dsh-btn dsh-btn-dark"
              style={{ marginTop: 16 }}
            >
              <CirclePlay aria-hidden />
              Go to tours
            </Link>
          </div>
        ) : (
          <div className="dsh-table-wrap" style={{ marginTop: 14 }}>
            <table className="dsh-data">
              <thead>
                <tr>
                  <th>Tour</th>
                  <th>Version</th>
                  <th className="dsh-col-optional">Started</th>
                  <th className="dsh-col-optional">Completed</th>
                  <th className="dsh-col-optional">Completion</th>
                  <th aria-label="Edit" />
                </tr>
              </thead>
              <tbody>
                {liveTourList.map((flow) => {
                  const stats = statsByFlow.get(flow.id);
                  const started = stats?.runsStarted ?? 0;
                  const completed = stats?.runsCompleted ?? 0;
                  const rate =
                    started > 0 ? Math.round((completed / started) * 100) : 0;

                  return (
                    <tr key={flow.id}>
                      <td>
                        <span className="dsh-row-name">{flow.name}</span>
                        <span className="dsh-tour-meta">
                          {started} started · {completed} completed
                          {started > 0 ? ` · ${rate}%` : ""}
                        </span>
                      </td>
                      <td>
                        <span className="dsh-chip is-brand">
                          <span className="dsh-live-dot" aria-hidden />v
                          {flow.activeVersion?.version}
                        </span>
                      </td>
                      <td className="dsh-col-optional">{started}</td>
                      <td className="dsh-col-optional">{completed}</td>
                      <td className="dsh-col-optional">
                        {started > 0 ? `${rate}%` : "—"}
                      </td>
                      <td>
                        <Link
                          href={`/dashboard/projects/${project.id}/flows/${flow.id}`}
                          className="dsh-btn dsh-btn-light dsh-btn-xs"
                        >
                          <Pencil aria-hidden />
                          Edit
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function OverviewSkeleton() {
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
      <span
        className="dsh-skel"
        style={{ display: "block", width: 420, height: 11, marginTop: 14 }}
      />
      <div className="dsh-grid-projects">
        <div className="dsh-card" style={{ height: 200 }} />
        <div className="dsh-card" style={{ height: 200 }} />
        <div className="dsh-card" style={{ height: 200 }} />
      </div>
    </div>
  );
}
