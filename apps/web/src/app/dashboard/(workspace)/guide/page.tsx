import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  FolderKanban,
  FolderPlus,
  KeyRound,
  ShieldCheck,
} from "lucide-react";
import { CodePanel } from "@/components/app/copy";
import { PageHead } from "@/components/app/ui";
import { demoUrl } from "@/components/marketing/config";
import { getRequestOrigin } from "@/lib/request-origin";
import {
  getProjectForUser,
  listProjectsForUser,
  requireWorkspace,
} from "@/lib/workspace";

export const metadata = {
  title: "Setup guide — Mavcue",
};

const sections = [
  { id: "loop", label: "How it works" },
  { id: "install", label: "Install the runtime" },
  { id: "rules", label: "Completion rules" },
  { id: "visit", label: "A visit, in order" },
  { id: "notes", label: "Notes" },
  { id: "faq", label: "FAQ" },
];

const rules = [
  {
    name: "Next button",
    value: "button",
    when: "The visitor clicks Next.",
    use: "Welcome cards, steps with nothing to point at.",
  },
  {
    name: "Click the target",
    value: "target_click",
    when: "The highlighted element is clicked.",
    use: "Recommended for real actions, even when they navigate.",
  },
  {
    name: "App event",
    value: "event",
    when: "Your app dispatches an onboarding:event.",
    use: "Async work such as saving or connecting.",
  },
  {
    name: "Reach a route",
    value: "route_reached",
    when: "The visitor lands on a path.",
    use: "Multi-page flows and client-side navigation.",
  },
];

const faqs = [
  {
    q: "Do I need a browser extension?",
    a: "No. The picker is part of the runtime you load in your own app. It records the element or section you selected, stays available so you can pick more steps or interact with your app, and never becomes part of the visitor's session.",
  },
  {
    q: "Do I have to change my markup?",
    a: "No. Mavcue stores a ranked list of selectors for the element you picked and walks that list at runtime. Data attributes make it more durable, but they are optional.",
  },
  {
    q: "Why is nothing showing in my app yet?",
    a: "A tour only runs after it has been published and the origin it is running on is on the environment's allow-list. Unpublished drafts are only visible in Preview.",
  },
  {
    q: "Where do the numbers come from?",
    a: "The runtime batches anonymous events from the browser. A blocked beacon loses events, so the funnel is best-effort — it never blocks or breaks a tour.",
  },
  {
    q: "Can I undo a publish?",
    a: "Yes. Every publish is an immutable version. Make an older version live and traffic moves to it on the next request; in-flight runs keep the definition they started with.",
  },
];

export default function GuidePage() {
  return (
    <Suspense fallback={<GuideSkeleton />}>
      <GuideContent />
    </Suspense>
  );
}

async function GuideContent() {
  const { user } = await requireWorkspace();
  const projects = await listProjectsForUser(user.id);
  const first = projects[0]
    ? await getProjectForUser(user.id, projects[0].id)
    : null;
  const environment =
    first?.environments.find((item) => item.kind === "DEVELOPMENT") ??
    first?.environments[0] ??
    null;
  const apiOrigin = await getRequestOrigin();

  const projectKey = environment?.publicKey ?? "YOUR_PUBLIC_KEY";
  const projectName = first?.name ?? "your project";
  const hasProject = Boolean(first && environment);

  const reactSnippet = `"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { install } from "@mavcue/sdk";

export function MavcueTour() {
  const router = useRouter();

  useEffect(() => {
    const tour = install({
      apiOrigin: "${apiOrigin}",
      projectKey: "${projectKey}",
      navigate: (path) => router.push(path),
      prefetch: (path) => router.prefetch(path),
    });

    return () => tour.destroy();
  }, [router]);

  return null;
}`;

  const vanillaSnippet = `import { install } from "@mavcue/sdk";

const tour = install({
  apiOrigin: "${apiOrigin}",
  projectKey: "${projectKey}",
});

// When your app finishes a real action:
window.dispatchEvent(
  new CustomEvent("onboarding:event", {
    detail: { name: "project_created" },
  }),
);

// Clean up when the page unmounts:
tour.destroy();`;

  const eventSnippet = `// No handle needed — any part of your app can signal Mavcue.
window.dispatchEvent(
  new CustomEvent("onboarding:event", {
    detail: { name: "project_created" },
  }),
);

// If you use startRuntime directly, its handle has the same track method.`;

  const originCount = first
    ? first.environments.reduce(
      (total, item) => total + item.allowedOrigins.length,
      0,
    )
    : 0;

  return (
    <>
      <PageHead
        title="Setup guide"
        description="Load one small runtime, pick real elements, publish an immutable version. This is the whole product."
        meta={
          <span className="dsh-meta">
            <span>5 min read</span>
            <span>Runtime · private beta</span>
          </span>
        }
      />

      <div className="dsh-docs">
        <aside className="dsh-docs-aside">
          <nav className="dsh-toc" aria-label="On this page">
            <p>On this page</p>
            {sections.map((section, index) => (
              <a key={section.id} href={`#${section.id}`}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                {section.label}
              </a>
            ))}
          </nav>

          <div className="dsh-docs-card">
            <p className="dsh-docs-card-label">Your setup</p>

            {first ? (
              <>
                <p className="dsh-docs-card-title">{first.name}</p>
                <p className="dsh-row-slug">
                  {first.organization.slug}/{first.slug}
                </p>

                <div className="dsh-env-chips">
                  <span
                    className={`dsh-chip${originCount > 0 ? " is-green" : " is-amber"}`}
                  >
                    <ShieldCheck aria-hidden />
                    {originCount > 0
                      ? `${originCount} origin${originCount === 1 ? "" : "s"}`
                      : "No origins"}
                  </span>
                  <span className="dsh-chip is-quiet">
                    <FolderKanban aria-hidden />
                    {first.environments.length} envs
                  </span>
                </div>

                <Link
                  href={`/dashboard/projects/${first.id}`}
                  className="dsh-btn dsh-btn-dark dsh-btn-sm"
                  style={{ width: "100%", marginTop: 14 }}
                >
                  Open project
                  <ArrowRight aria-hidden />
                </Link>
              </>
            ) : (
              <>
                <p className="dsh-docs-card-title">No project yet</p>
                <p className="dsh-hint">
                  Create one to get three environments, real keys and a setup
                  page that fills these snippets in.
                </p>
                <Link
                  href="/dashboard#new-project"
                  className="dsh-btn dsh-btn-dark dsh-btn-sm"
                  style={{ width: "100%", marginTop: 12 }}
                >
                  <FolderPlus aria-hidden />
                  Create a project
                </Link>
              </>
            )}
          </div>

          {demoUrl ? (
            <a
              href={demoUrl}
              target="_blank"
              rel="noreferrer"
              className="dsh-docs-card dsh-docs-demo"
            >
              <span className="dsh-docs-card-label">Demo app</span>
              <span className="dsh-docs-card-title">Try a real tour</span>
              <span className="dsh-hint">
                Acme Studio already has the runtime wired up.
              </span>
              <span className="dsh-link">
                Open demo
                <ArrowUpRight aria-hidden />
              </span>
            </a>
          ) : null}
        </aside>

        <article className="dsh-doc">
          <section id="loop" className="dsh-doc-section">
            <h2>How it works</h2>
            <p>
              A step is a target, a piece of copy, a placement, a route and a
              rule. Author it here, validated at publish, enforced by the runtime
              in your app.
            </p>

            <div className="dsh-flowline">
              {[
                ["Pick", "Click a real element or parent section in your app. A ranked selector is saved to the draft, and you can pick multiple steps across routes."],
                ["Compose", "Write the copy, choose the placement and set the completion rule."],
                ["Publish", "Freeze the draft into an immutable version. Delivery serves the live one."],
                ["Prove", "Per-step views, completions and skips arrive from the real runtime."],
              ].map(([title, body], index) => (
                <div key={title} className="dsh-flowline-item">
                  <span className="dsh-flowline-num">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <h3>{title}</h3>
                  <p>{body}</p>
                </div>
              ))}
            </div>
          </section>

          <section id="install" className="dsh-doc-section">
            <h2>Install the runtime</h2>
            <p>
              Install <code>@mavcue/sdk</code> (<code>npm install @mavcue/sdk</code>),
              paste the component into your app, and render{" "}
              <code>&lt;MavcueTour /&gt;</code> once in your root layout
              (<code>app/layout.tsx</code> in Next.js). It only reads the
              pathname and the DOM.
            </p>

            {hasProject ? (
              <p className="dsh-notice is-brand" style={{ marginTop: 14 }}>
                <ShieldCheck aria-hidden />
                <span>
                  These snippets already use the development key for{" "}
                  <b>{projectName}</b>. Public keys are safe in a browser.
                </span>
              </p>
            ) : (
              <p className="dsh-notice" style={{ marginTop: 14 }}>
                <KeyRound aria-hidden />
                <span>
                  This is a placeholder key. Create a project and the snippets
                  fill in with your real development key.
                </span>
              </p>
            )}

            <CodePanel
              heading="your app"
              tabs={[
                {
                  id: "react",
                  label: "React / Next.js",
                  filename: "mavcue-tour.tsx",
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
                <span>
                  @mavcue/sdk · public key, not a secret · one call per page
                </span>
              }
            />

            <p className="dsh-hint" style={{ marginTop: 12 }}>
              Need every option and response shape?{" "}
              <Link href="/dashboard/docs" className="dsh-link">
                SDK reference
                <ArrowRight aria-hidden />
              </Link>
            </p>

            <p style={{ marginTop: 14 }}>
              {hasProject ? (
                <Link
                  href={`/dashboard/projects/${first?.id}/install`}
                  className="dsh-link"
                >
                  Open {projectName} setup
                  <ArrowRight aria-hidden />
                </Link>
              ) : (
                <Link href="/dashboard#new-project" className="dsh-link">
                  Create your first project
                  <ArrowRight aria-hidden />
                </Link>
              )}
            </p>
          </section>

          <section id="rules" className="dsh-doc-section">
            <h2>Completion rules</h2>
            <p>
              One rule per step. Rule-based steps render no Next button, so a
              visitor cannot click past the thing you asked them to do.
            </p>

            <div className="dsh-table-wrap" style={{ marginTop: 14 }}>
              <table className="dsh-data is-compact">
                <thead>
                  <tr>
                    <th>Rule</th>
                    <th>Ends when</th>
                    <th>Use it for</th>
                    <th>Value</th>
                  </tr>
                </thead>
                <tbody>
                  {rules.map((rule) => (
                    <tr key={rule.value}>
                      <td>
                        <span className="dsh-row-name">{rule.name}</span>
                      </td>
                      <td>{rule.when}</td>
                      <td>{rule.use}</td>
                      <td>
                        <code className="dsh-row-slug">{rule.value}</code>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="dsh-hint" style={{ marginTop: 12 }}>
              Send an event in one line:{" "}
              <code>
                window.dispatchEvent(new CustomEvent(&quot;onboarding:event&quot;,
                &#123; detail: &#123; name: &quot;project_created&quot; &#125;
                &#125;))
              </code>
            </p>
          </section>

          <section id="visit" className="dsh-doc-section">
            <h2>A visit, in order</h2>
            <ol className="dsh-timeline">
              <li className="dsh-timeline-item">
                <h3>The runtime asks for published flows</h3>
                <p>
                  It calls <code>GET /api/sdk/flows</code> with the environment
                  key. The API answers only origins on that environment&apos;s
                  allow-list.
                </p>
              </li>
              <li className="dsh-timeline-item">
                <h3>A matching route is found</h3>
                <p>
                  The flow whose step lives on the current path starts. Completed
                  or dismissed flows never start again for that visitor.
                </p>
              </li>
              <li className="dsh-timeline-item">
                <h3>The target is resolved</h3>
                <p>
                  The ranked selector list is walked until a real element
                  matches. If nothing matches, the visitor sees a readable card
                  with Skip and Close instead of a broken overlay.
                </p>
              </li>
              <li className="dsh-timeline-item">
                <h3>The rule is enforced</h3>
                <p>
                  The step advances only on its click, event or route. Browser
                  back pauses the run; resuming never replays a completed step.
                </p>
              </li>
              <li className="dsh-timeline-item">
                <h3>Anonymous events are batched</h3>
                <p>
                  Views, completions, skips and missing targets are queued and
                  sent in batches. No email or identity is attached by default.
                </p>
              </li>
            </ol>
          </section>

          <section id="notes" className="dsh-doc-section">
            <h2>Notes</h2>
            <ul className="dsh-facts">
              <li>
                <b>Exact origins.</b> Delivery, events and the picker accept
                only the exact scheme, host and port you allow. Add the origin
                your app actually runs on, for example{" "}
                <code>https://app.example.com</code> in production.
              </li>
              <li>
                <b>Versions, not edits.</b> Draft edits never change a live tour.
                Publishing appends a snapshot; rolling back moves the live
                pointer.
              </li>
              <li>
                <b>Best-effort analytics.</b> A blocked beacon loses an event
                rather than breaking the tour. Numbers are signal, not a billing
                record.
              </li>
            </ul>
          </section>

          <section id="faq" className="dsh-doc-section">
            <h2>FAQ</h2>
            <div className="dsh-faq">
              {faqs.map((item) => (
                <details key={item.q}>
                  <summary>{item.q}</summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </section>
        </article>
      </div>
    </>
  );
}

function GuideSkeleton() {
  return (
    <div aria-hidden>
      <span className="dsh-skel" style={{ display: "block", width: 80, height: 9 }} />
      <span
        className="dsh-skel"
        style={{ display: "block", width: 320, height: 26, marginTop: 12 }}
      />
      <span
        className="dsh-skel"
        style={{ display: "block", width: 520, height: 11, marginTop: 12 }}
      />
      <div className="dsh-docs">
        <div className="dsh-card" style={{ height: 260 }} />
        <div>
          <div className="dsh-card" style={{ height: 220 }} />
          <div className="dsh-card" style={{ height: 420, marginTop: 16 }} />
        </div>
      </div>
    </div>
  );
}
