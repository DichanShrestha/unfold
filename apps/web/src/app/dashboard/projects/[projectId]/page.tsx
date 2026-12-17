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
import { ActionToast, SubmitButton } from "@/components/app/feedback";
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
import { DeleteProjectButton } from "./delete-project";
import { ProjectCrumbs, SetupBar } from "./project-head";

export const metadata = {
  title: "Project overview — Mavcue",
};

type SearchParams = {
  picker?: string;
  env?: string;
  delete?: string;
  t?: string;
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
  const { picker, env, delete: deleteError, t } = await searchParams;
  const { workspace, project, environment, flows } = await loadProject(
    projectId,
    env,
  );
  const canDelete = workspace.role === "OWNER" || workspace.role === "ADMIN";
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
        title={project.name}
        description="Connect your app, pick real elements, and publish tours for your new users. Everything here is scoped to the environment you select."
        meta={
          <span className="dsh-meta">
            <span className="dsh-meta-mono">/{project.slug}</span>
            <span>
              {project.environments.length} environment
              {project.environments.length === 1 ? "" : "s"}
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
                "Not live"
              )}
            </span>
          </span>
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

      {picker === "no_app_origin" ? (
        <ActionToast
          key={`picker-error-${t ?? ""}`}
          message="Add your app's address on Install before opening the picker. It must match your running app exactly, including https:// or http:// and any port."
          tone="error"
          clearKeys={["picker", "t"]}
          timeout={7000}
        />
      ) : null}

      {deleteError ? (
        <ActionToast
          key={`delete-error-${t ?? ""}`}
          message={
            deleteError === "forbidden"
              ? "Only a workspace owner or admin can delete this project."
              : deleteError === "mismatch"
                ? "Type the project name exactly to confirm deletion."
                : "Could not delete this project. Try again."
          }
          tone="error"
          clearKeys={["delete", "t"]}
          timeout={7000}
        />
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
          title="Set up and publish"
          aside="Install, pick, and deliver tours"
        />

        <div className="dsh-grid-projects">
          <Link href={projectPath(project.id, "install")} className="dsh-project">
            <div className="dsh-project-top">
              <span className="dsh-project-title">
                <span className="dsh-project-icon" aria-hidden>
                  <Code2 />
                </span>
                <h2 className="dsh-project-name">Install</h2>
              </span>
              <span className="dsh-card-stat">
                {originCount > 0
                  ? `${originCount} allowed address${originCount === 1 ? "" : "es"}`
                  : "Not connected"}
              </span>
            </div>
            <p className="dsh-surface-desc">
              Copy your install key, allow your app&apos;s address, and add the
              snippet to your app.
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
              <span className="dsh-project-title">
                <span className="dsh-project-icon" aria-hidden>
                  <CirclePlay />
                </span>
                <h2 className="dsh-project-name">Tours</h2>
              </span>
              <span className={`dsh-card-stat${liveFlows > 0 ? " is-live" : ""}`}>
                {liveFlows > 0 ? `${liveFlows} live` : "No live tours"}
              </span>
            </div>
            <p className="dsh-surface-desc">
              {flows.length === 0
                ? "No tours yet. Pick the first element in your app and your draft will appear here."
                : "Pick elements in your app, edit the copy, and publish when the tour is ready."}
            </p>
            <span className="dsh-project-foot">
              <span>
                {flows.length} draft{flows.length === 1 ? "" : "s"} ·{" "}
                {publishedVersions} published
              </span>
              <span className="dsh-project-open">
                Manage tours
                <ArrowRight aria-hidden />
              </span>
            </span>
          </Link>

          <Link href={projectPath(project.id, "delivery")} className="dsh-project">
            <div className="dsh-project-top">
              <span className="dsh-project-title">
                <span className="dsh-project-icon" aria-hidden>
                  <Rocket />
                </span>
                <h2 className="dsh-project-name">Delivery</h2>
              </span>
              <span className="dsh-card-stat">
                {project.environments.length} key
                {project.environments.length === 1 ? "" : "s"}
              </span>
            </div>
            <p className="dsh-surface-desc">
              See which version each environment is serving and which app
              addresses are allowed to load it.
            </p>
            <span className="dsh-project-foot">
              <span>Published versions only</span>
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
          aside="Visitor activity for the selected environment"
        />

        {liveTourList.length === 0 ? (
          <div className="dsh-empty dsh-empty-flat">
            <span className="dsh-empty-mark" aria-hidden>
              <Sparkles />
            </span>
            <h2>No live tours in {ENVIRONMENT_META[environment.kind].label}</h2>
            <p>
              Publish a tour from Tours and visitors will see it on their next
              visit.{" "}
              {environment.kind === "DEVELOPMENT"
                ? "Use the environment picker in the sidebar to check the others."
                : "Use the environment picker in the sidebar to compare."}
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

      <section
        className="dsh-block dsh-danger-zone"
        aria-labelledby="danger-zone-heading"
      >
        <SectionHead id="danger-zone-heading" title="Danger zone" />
        <div className="dsh-danger-card">
          <div>
            <h3>Delete this project</h3>
            <p>
              Permanently remove this project, its environments, keys, drafts,
              published tours, and results. Any live tours stop immediately.
              This cannot be undone.
            </p>
          </div>
          {canDelete ? (
            <DeleteProjectButton
              projectId={project.id}
              projectName={project.name}
            />
          ) : (
            <span className="dsh-hint">
              Only a workspace owner or admin can delete this project.
            </span>
          )}
        </div>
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
