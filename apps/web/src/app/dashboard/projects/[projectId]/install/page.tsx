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
      ? "Address allowed. Published tours can now load on it."
      : origin === "removed"
        ? "Address removed. Tours will no longer load from it."
        : null;
  const originError =
    origin && origin !== "added" && origin !== "removed" ? origin : null;
  const pickerError =
    picker === "no_app_origin"
      ? "Add your app's address below before opening the picker. It must match your running app exactly, including https:// or http:// and any port."
      : null;

  return (
    <>
      <ProjectCrumbs name={project.name} />

      <PageHead
        title="Connect your app"
        description={`Add your app's address, copy the install snippet, and pick your first element. These settings apply to the ${environmentMeta.label.toLowerCase()} environment — switch environments in the sidebar to set up another.`}
        meta={
          <span className="dsh-meta">
            <span>{environmentMeta.label} environment</span>
            <span className={originConfigured ? "dsh-meta-live" : undefined}>
              {originConfigured ? "Address allowed" : "No address yet"}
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
          aside="Key, app address, snippet. Nothing else is required."
        />

        <div className="dsh-connect">
          <div className="dsh-connect-steps">
            <div className={originConfigured ? "dsh-step is-done" : "dsh-step"}>
              <span className="dsh-step-num" aria-hidden>
                {originConfigured ? <Check /> : "01"}
              </span>
              <div className="dsh-step-body">
                <h3>Copy your key and allow your app&apos;s address</h3>
                <p>
                  The key identifies this project and environment. Allowing your
                  app&apos;s address keeps tours limited to your site.
                </p>

                <p className="dsh-label" style={{ marginTop: 12 }}>
                  {environmentMeta.label} install key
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
                  Allowed app addresses
                </p>
                {environment.allowedOrigins.length === 0 ? (
                  <p className="dsh-hint" style={{ marginTop: 4 }}>
                    None yet. Tours will not load until you add the exact address
                    where your app runs, including{" "}
                    <code>https://</code> and any port, such as{" "}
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
                    The picker opens your first allowed address:{" "}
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
                    aria-label="App address to allow"
                    placeholder="https://app.example.com"
                    className="dsh-input"
                  />
                  <SubmitButton
                    className="dsh-btn dsh-btn-light dsh-btn-sm"
                    pendingLabel="Allowing…"
                  >
                    Allow address
                  </SubmitButton>
                </form>
              </div>
            </div>

            <div className="dsh-step">
              <span className="dsh-step-num" aria-hidden>
                02
              </span>
              <div className="dsh-step-body">
                <h3>Install the SDK in your app</h3>
                <p>
                  Install <code>@mavcue/sdk</code> (<code>npm install @mavcue/sdk</code>),
                  paste the component from the code panel into your app, and
                  render <code>&lt;MavcueTour /&gt;</code> once in your root
                  layout. It loads your published tours, adds the floating Help
                  launcher for published guides, and lets the picker open inside
                  your app. Give a tour a short description in the editor to
                  explain it in the launcher.
                </p>
                <p className="dsh-hint">
                  The <b>{environmentMeta.label.toLowerCase()}</b> key is already
                  in the snippet. Switch environments in the sidebar and it
                  follows.
                </p>
              </div>
            </div>

            <div className={hasSteps ? "dsh-step is-done" : "dsh-step"}>
              <span className="dsh-step-num" aria-hidden>
                {hasSteps ? <Check /> : "03"}
              </span>
              <div className="dsh-step-body">
                <h3>Pick elements in your app</h3>
                <p>
                  Opens your app at the first allowed address with a 30-minute
                  picker session. Hover to highlight an element, click to select
                  it, or Alt+click to choose a parent section. You can move
                  between pages, pick several steps, and switch to Interact to
                  open menus or modals. The picker stays active until you close
                  it.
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
                    Install key, safe to share
                  </span>
                </>
              }
            />

            <p className="dsh-hint" style={{ marginTop: 10 }}>
              Your app only receives published tours, and only from allowed
              addresses.{" "}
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
