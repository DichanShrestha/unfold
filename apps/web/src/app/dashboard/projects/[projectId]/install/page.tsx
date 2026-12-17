import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Crosshair,
  ExternalLink,
  KeyRound,
  X,
} from "lucide-react";
import { CodePanel, CopyButton } from "@/components/app/copy";
import { ActionToast, SubmitButton } from "@/components/app/feedback";
import { PageHead, SectionHead } from "@/components/app/ui";
import { getAppOrigin } from "@/lib/picker";
import { getRequestOrigin } from "@/lib/request-origin";
import { addAllowedOrigin, removeAllowedOrigin, startPickerSession } from "../actions";
import {
  ENVIRONMENT_META,
  getSetupChecks,
  loadProject,
  projectPath,
  runtimeSnippets,
} from "../project-data";
import { ProjectCrumbs } from "../project-head";

export const metadata = {
  title: "Install — Mavcue",
};

type SearchParams = {
  env?: string;
  origin?: string;
  picker?: string;
  t?: string;
};

export default function ProjectInstallPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense fallback={<InstallSkeleton />}>
      <Install params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Install({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { projectId } = await params;
  const { env, origin, picker, t } = await searchParams;
  const { project, environment, flows } = await loadProject(projectId, env);
  const apiOrigin = await getRequestOrigin();
  const appOrigin = getAppOrigin(environment);
  const environmentMeta = ENVIRONMENT_META[environment.kind];
  const { originConfigured, hasSteps } = getSetupChecks(project, flows);
  const snippets = runtimeSnippets(apiOrigin, environment.publicKey);
  const originMessage =
    origin === "added"
      ? "Origin allowed. The delivery API will serve published tours to it."
      : origin === "removed"
        ? "Origin removed. Delivery from it is rejected immediately."
        : null;
  const originError =
    origin && origin !== "added" && origin !== "removed" ? origin : null;
  const pickerError =
    picker === "no_app_origin"
      ? "Add your app's origin above before opening the picker. The origin is where the picker opens and must match the app running the SDK exactly, including scheme and port."
      : null;

  return (
    <>
      <ProjectCrumbs name={project.name} />

      <PageHead
        title="Connect your app"
        description={`Paste one snippet and allow your origin. Everything here is scoped to the ${environmentMeta.label.toLowerCase()} environment — switch environment in the rail to install another.`}
        meta={
          <span className="dsh-meta">
            <span>{environmentMeta.label} environment</span>
            <span className={originConfigured ? "dsh-meta-live" : undefined}>
              {originConfigured ? "origin allowed" : "no origin yet"}
            </span>
            <span>{environmentMeta.description}</span>
          </span>
        }
        actions={
          <>
            <Link href={projectPath(project.id, "tours")} className="dsh-btn dsh-btn-light">
              Tours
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

      {originMessage ? (
        <ActionToast
          key={`origin-${origin}-${t ?? ""}`}
          message={originMessage}
          tone="success"
          clearKeys={["origin", "t"]}
        />
      ) : null}
      {originError ? (
        <ActionToast
          key={`origin-error-${origin}-${t ?? ""}`}
          message={originError}
          tone="error"
          clearKeys={["origin", "t"]}
          timeout={7000}
        />
      ) : null}
      {pickerError ? (
        <ActionToast
          key={`picker-error-${t ?? ""}`}
          message={pickerError}
          tone="error"
          clearKeys={["picker", "t"]}
          timeout={7000}
        />
      ) : null}

      <section className="dsh-block" aria-labelledby="connect-heading">
        <SectionHead
          id="connect-heading"
          title="Three steps"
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
                    Add the exact origin your app runs on, such as{" "}
                    <code>https://app.example.com</code>.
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
                          <SubmitButton
                            className="dsh-origin-x"
                            aria-label={`Remove ${allowed}`}
                            icon={<X aria-hidden />}
                          />
                        </form>
                      </span>
                    ))}
                  </div>
                )}

                {environment.allowedOrigins.length > 0 ? (
                  <p className="dsh-hint" style={{ marginTop: 6 }}>
                    Open picker uses the first allowed origin:{" "}
                    <code>{environment.allowedOrigins[0]}</code>
                  </p>
                ) : null}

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
                    placeholder="https://app.example.com"
                    className="dsh-input"
                  />
                  <SubmitButton
                    className="dsh-btn dsh-btn-light dsh-btn-sm"
                    pendingLabel="Allowing…"
                  >
                    Allow
                  </SubmitButton>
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
                  Install <code>@mavcue/sdk</code> (<code>npm install @mavcue/sdk</code>),
                  paste the component from the code panel into your app, and
                  render <code>&lt;MavcueTour /&gt;</code> once in your root
                  layout. It fetches published tours, matches the current route,
                  renders the tour and accepts picker handoffs.
                </p>
                <p className="dsh-hint">
                  The <b>{environmentMeta.label.toLowerCase()}</b> key is already
                  in the snippet. Switch environments in the rail and it follows.
                </p>
              </div>
            </div>

            <div className={hasSteps ? "dsh-step is-done" : "dsh-step"}>
              <span className="dsh-step-num" aria-hidden>
                {hasSteps ? <Check /> : "03"}
              </span>
              <div className="dsh-step-body">
                <h3>Pick real elements in your app</h3>
                <p>
                  Opens your app at the first allowed origin with a 30-minute
                  picker session. Hover to highlight, click to select (or
                  Alt+click a parent section), then save the step. Navigate
                  routes, pick another element, or switch to Interact to open
                  menus and modals. The picker stays armed until you close it.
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
                    <input type="hidden" name="env" value={environment.id} />
                    <SubmitButton
                      className="dsh-btn dsh-btn-brand dsh-btn-sm"
                      icon={<Crosshair aria-hidden />}
                      pendingLabel="Opening…"
                    >
                      Open picker
                    </SubmitButton>
                  </form>
                  {appOrigin ? (
                    <a
                      href={appOrigin}
                      target="_blank"
                      rel="noreferrer"
                      className="dsh-btn dsh-btn-light dsh-btn-sm"
                    >
                      <ExternalLink aria-hidden />
                      Open app
                    </a>
                  ) : null}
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
                  filename: "mavcue-tour.tsx",
                  code: snippets.react,
                },
                {
                  id: "vanilla",
                  label: "Any framework",
                  filename: "tour.ts",
                  code: snippets.vanilla,
                },
                {
                  id: "events",
                  label: "App events",
                  filename: "after-save.ts",
                  code: snippets.events,
                },
              ]}
              footer={
                <>
                  <span>
                    {environmentMeta.label} · {project.organization.slug}/
                    {project.slug}
                  </span>
                  <span
                    className="dsh-copy-btn"
                    style={{
                      color: "rgba(255,255,255,.7)",
                      background: "rgba(255,255,255,.06)",
                      borderColor: "rgba(255,255,255,.16)",
                    }}
                  >
                    Public key, not a secret
                  </span>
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
    </>
  );
}

function InstallSkeleton() {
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
      <div className="dsh-connect" style={{ marginTop: 26 }}>
        <div className="dsh-card" style={{ height: 420 }} />
        <div className="dsh-card" style={{ height: 420 }} />
      </div>
    </div>
  );
}
