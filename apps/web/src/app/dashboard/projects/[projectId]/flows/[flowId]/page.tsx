import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Crosshair,
  ExternalLink,
  History,
  Rocket,
  Save,
} from "lucide-react";
import { ActionToast, SubmitButton } from "@/components/app/feedback";
import { PageHead, SectionHead } from "@/components/app/ui";
import { getAppOrigin, getPreferredAppOrigin } from "@/lib/picker";
import { stepTitleForMetadata, targetLabelForMetadata } from "@/lib/step-target";
import {
  getProjectForUser,
  listDraftFlowsForProject,
  requireWorkspace,
} from "@/lib/workspace";
import { publishFlow, startPickerSession } from "../../actions";
import { saveFlowDetails } from "./actions";
import { FlowStepsEditor, type EditorStep } from "./flow-steps-editor";
import { PreviewButton } from "./preview-button";

export const metadata = {
  title: "Tour — Mavcue",
};

type SearchParams = {
  saved?: string;
  error?: string;
  t?: string;
};

type StepMetadata = {
  health?: "stable" | "needs_review" | "fragile";
};

function readMetadata(value: unknown): StepMetadata {
  return typeof value === "object" && value !== null ? (value as StepMetadata) : {};
}

function readShowProgress(value: unknown): boolean {
  const presentation =
    typeof value === "object" && value !== null
      ? (value as { showProgress?: boolean })
      : {};

  return presentation.showProgress !== false;
}

const SAVED_MESSAGES: Record<string, string> = {
  name: "Flow name saved.",
  details: "Tour details saved. Publish a new version to update the live tour.",
  order: "Step order saved.",
  deleted: "Step deleted. Publish a new version to update the live tour.",
  all: "All changes saved. Publish a new version to update the live tour.",
  none: "No changes to save.",
};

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
  const { saved, error, t } = await searchParams;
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
  const appOrigin = getPreferredAppOrigin(project.environments);
  const stepCount = flow.steps.length;
  const savedMessage = saved
    ? (SAVED_MESSAGES[saved] ??
      "Step saved. Publish a new version to update the live tour.")
    : null;

  const editorSteps: EditorStep[] = flow.steps.map((step) => ({
    id: step.id,
    position: step.position,
    type: step.type,
    label: step.label ?? "",
    title:
      step.title?.trim() ||
      stepTitleForMetadata(step.targetMetadata) ||
      "",
    body: step.body ?? "",
    placement: step.placement,
    completionType: step.completionType,
    completionEvent: step.completionEvent ?? "",
    completionRoute: step.completionRoute ?? "",
    routePattern: step.routePattern,
    targetSelector: step.targetSelector,
    targetLabel: targetLabelForMetadata(step.targetMetadata),
    health: readMetadata(step.targetMetadata).health,
    showProgress: readShowProgress(step.presentation),
    updatedAt: step.updatedAt.toISOString(),
  }));
  const pickerEnvironment =
    project.environments.find(
      (environment) =>
        environment.kind === "DEVELOPMENT" && getAppOrigin(environment),
    ) ??
    project.environments.find((environment) => getAppOrigin(environment)) ??
    project.environments[0] ??
    null;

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
        title={flow.name}
        description="Edit each step's wording and behavior, then publish when the tour is ready for visitors."
        actions={
          <>
            {appOrigin ? (
              <a
                href={appOrigin}
                target="_blank"
                rel="noreferrer"
                className="dsh-btn dsh-btn-ghost"
              >
                <ExternalLink aria-hidden />
                Open app
              </a>
            ) : null}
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
            {live ? `Live · v${live.version}` : "Draft"}
          </span>
          <span className="dsh-editor-bar-note">
            {stepCount === 0
              ? "No steps yet. Open the picker to add the first one."
              : `${stepCount} step${stepCount === 1 ? "" : "s"} · draft edits stay private until you publish`}
          </span>
        </div>
        <div className="dsh-editor-bar-actions">
          {stepCount > 0 ? (
            <form action={startPickerSession}>
              <input type="hidden" name="projectId" value={project.id} />
              <input type="hidden" name="flowId" value={flow.id} />
              {pickerEnvironment ? (
                <input type="hidden" name="env" value={pickerEnvironment.id} />
              ) : null}
              <SubmitButton
                className="dsh-btn dsh-btn-light dsh-btn-sm"
                icon={<Crosshair aria-hidden />}
                pendingLabel="Opening…"
              >
                Add steps
              </SubmitButton>
            </form>
          ) : null}
          <PreviewButton
            projectId={project.id}
            flowId={flow.id}
            disabled={stepCount === 0}
          />
          <form action={publishFlow}>
            <input type="hidden" name="projectId" value={project.id} />
            <input type="hidden" name="flowId" value={flow.id} />
            <SubmitButton
              className="dsh-btn dsh-btn-dark dsh-btn-sm"
              disabled={stepCount === 0}
              icon={<Rocket aria-hidden />}
              pendingLabel="Publishing…"
            >
              {live ? "Publish update" : "Publish"}
            </SubmitButton>
          </form>
        </div>
      </div>

      <div className="dsh-notices">
        {newerThanLive ? (
          <p className="dsh-notice is-amber">
            <History aria-hidden />
            <span>
              Version {latest?.version} is published, but visitors still see
              version {live?.version}. Make v{latest?.version} live from Tours,
              or publish this draft as a new version.
            </span>
          </p>
        ) : flow.hasDraftChanges && live ? (
          <p className="dsh-notice is-amber">
            <History aria-hidden />
            <span>
              You have unpublished changes. Visitors keep seeing live version{" "}
              {live.version} until you publish.
            </span>
          </p>
        ) : null}
      </div>

      {savedMessage ? (
        <ActionToast
          key={`saved-${saved}-${t ?? ""}`}
          message={savedMessage}
          tone="success"
          clearKeys={["saved", "t"]}
        />
      ) : null}

      {error ? (
        <ActionToast
          key={`error-${error}-${t ?? ""}`}
          message={error}
          tone="error"
          clearKeys={["error", "t"]}
          timeout={7000}
        />
      ) : null}

      <form action={saveFlowDetails} className="dsh-rename">
        <input type="hidden" name="projectId" value={project.id} />
        <input type="hidden" name="flowId" value={flow.id} />
        <input type="hidden" name="expectedName" value={flow.name} />
        <input
          type="hidden"
          name="expectedDescription"
          value={flow.description ?? ""}
        />
        <label className="dsh-field">
          <span className="dsh-label">Tour name</span>
          <input
            name="name"
            defaultValue={flow.name}
            maxLength={80}
            required
            className="dsh-input"
          />
        </label>
        <label className="dsh-field">
          <span className="dsh-label">Short description</span>
          <input
            name="description"
            defaultValue={flow.description ?? ""}
            maxLength={280}
            placeholder="What will this tour help someone do?"
            className="dsh-input"
          />
        </label>
        <SubmitButton
          className="dsh-btn dsh-btn-light"
          icon={<Save aria-hidden />}
          pendingLabel="Saving…"
        >
          Save details
        </SubmitButton>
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
          aside={
            stepCount === 0
              ? undefined
              : "Drag to reorder, then select a step to edit"
          }
        />

        {stepCount === 0 ? (
          <div className="dsh-empty" style={{ padding: "28px 22px" }}>
            <span className="dsh-empty-mark" aria-hidden>
              <Crosshair />
            </span>
            <h2 style={{ fontSize: 20 }}>No steps yet</h2>
            <p>
              Open the picker in your app and click the first element a new
              user should see. It lands here as step one, ready to edit.
            </p>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 8,
                marginTop: 18,
              }}
            >
              <form action={startPickerSession}>
                <input type="hidden" name="projectId" value={project.id} />
                <input type="hidden" name="flowId" value={flow.id} />
                {pickerEnvironment ? (
                  <input
                    type="hidden"
                    name="env"
                    value={pickerEnvironment.id}
                  />
                ) : null}
                <SubmitButton
                  className="dsh-btn dsh-btn-dark"
                  icon={<Crosshair aria-hidden />}
                  pendingLabel="Opening…"
                >
                  Open picker
                </SubmitButton>
              </form>
              <Link
                href={`/dashboard/projects/${project.id}/install`}
                className="dsh-btn dsh-btn-light"
              >
                Open install
              </Link>
            </div>
          </div>
        ) : (
          <FlowStepsEditor
            key={editorSteps
              .map((step) => `${step.id}:${step.updatedAt}`)
              .join("|")}
            projectId={project.id}
            flowId={flow.id}
            steps={editorSteps}
          />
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
