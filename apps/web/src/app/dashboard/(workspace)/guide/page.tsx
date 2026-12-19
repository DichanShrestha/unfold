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
  { id: "install", label: "Install the SDK" },
  { id: "launcher", label: "Help launcher" },
  { id: "rules", label: "Completion rules" },
  { id: "visit", label: "Visitor experience" },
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
    use: "Multi-page tours and client-side navigation.",
  },
];

const faqs = [
  {
    q: "Do I need a browser extension?",
    a: "No. The picker is built into the code you install in your own app. You open it from Mavcue, click elements in your app, and close it when you're done. Visitors never see it.",
  },
  {
    q: "Do I have to change my markup?",
    a: "No. Mavcue saves several ways to find the element you picked and tries them in order. Adding a data attribute makes it more reliable, but it is optional.",
  },
  {
    q: "Why is nothing showing in my app yet?",
    a: "A tour appears after you publish it, the address your app runs on is allowed, and a visitor opens the page where the tour starts. Once published it also appears in the floating Help launcher, so visitors can start it themselves from any page. Unpublished edits only appear in Preview.",
  },
  {
    q: "Where do the numbers come from?",
    a: "Mavcue collects anonymous views, completions, and skips from the browser in batches. A blocked network request can miss one, so the numbers are best-effort and never interrupt a tour.",
  },
  {
    q: "Can I undo a publish?",
    a: "Yes. Every publish is kept as its own version. Make an older version live and visitors receive it on their next visit. Anyone already in the tour finishes the version they started.",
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
      // Published guides appear in the floating Help launcher by default.
      // Use launcher: false to disable it, or { position, label, title } to style it.
      navigate: (path) => router.push(path),
      prefetch: (path) => router.prefetch(path),
    });

    // Start a guide from your own UI too: await tour.start(flowId);
    return () => tour.destroy();
  }, [router]);

  return null;
}`;

  const vanillaSnippet = `import { install } from "@mavcue/sdk";

const tour = install({
  apiOrigin: "${apiOrigin}",
  projectKey: "${projectKey}",
  // Published guides appear in the floating Help launcher by default.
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
        description="Install Mavcue, pick elements from your real app, and publish when the tour is ready."
        meta={
          <span className="dsh-meta">
            <span>5 min read</span>
            <span>Works with any web framework</span>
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
                      ? `${originCount} allowed address${originCount === 1 ? "" : "es"}`
                      : "No address allowed"}
                  </span>
                  <span className="dsh-chip is-quiet">
                    <FolderKanban aria-hidden />
                    {first.environments.length} environment
                    {first.environments.length === 1 ? "" : "s"}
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
                  Create one to get your three environments, real install keys,
                  and a setup page that fills these snippets in.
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
              <span className="dsh-docs-card-label">Example app</span>
              <span className="dsh-docs-card-title">See a tour in action</span>
              <span className="dsh-hint">
                The Acme Studio sample app already has Mavcue installed.
              </span>
              <span className="dsh-link">
                Open example
                <ArrowUpRight aria-hidden />
              </span>
            </a>
          ) : null}
        </aside>

        <article className="dsh-doc">
          <section id="loop" className="dsh-doc-section">
            <h2>How it works</h2>
            <p>
              A tour is a series of short steps. Each step points at one element
              in your app and shows a title and message. Build it here, publish
              it, and visitors see it inside your app.
            </p>

            <div className="dsh-flowline">
              {[
                ["Pick", "Open your app in the picker and click the element you want to explain. Add as many steps as you need, across pages."],
                ["Compose", "Write the title and message, choose where the tooltip sits, and decide what moves the visitor on."],
                ["Publish", "Publishing makes the draft live. Later edits stay private until you publish again."],
                ["Measure", "See how many visitors view and finish each step in Tours."],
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
            <h2>Install the SDK</h2>
            <p>
              Install <code>@mavcue/sdk</code> (<code>npm install @mavcue/sdk</code>),
              paste the component into your app, and render{" "}
              <code>&lt;MavcueTour /&gt;</code> once in your root layout
              (<code>app/layout.tsx</code> in Next.js). It only reads the page
              address and the DOM.
            </p>

            {hasProject ? (
              <p className="dsh-notice is-brand" style={{ marginTop: 14 }}>
                <ShieldCheck aria-hidden />
                <span>
                  These snippets already use the development key for{" "}
                  <b>{projectName}</b>. Install keys are safe to include in your
                  app.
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
                  @mavcue/sdk · install key, safe in the browser · one call per
                  page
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

          <section id="launcher" className="dsh-doc-section">
            <h2>Help launcher</h2>
            <p>
              Every published guide appears automatically in a floating{" "}
              <strong>Help</strong> button inside your app. Visitors open it to
              browse published guides with their title, short description, step
              count and estimated time. Guides for the current page are
              suggested first while every other published guide stays available
              below, and suggestions update as visitors navigate your app.
            </p>
            <p>
              Add or edit a guide&apos;s short description beside its name in
              the flow editor and publish to show it in the launcher. Drafts and
              unpublished versions never appear. Pass{" "}
              <code>launcher: false</code> to{" "}
              <code>install()</code> to disable the button, or configure its
              position and label. For your own buttons, call{" "}
              <code>await tour.start(flowId)</code>.
            </p>
            <p className="dsh-hint" style={{ marginTop: 10 }}>
              Only one tour runs at a time; choosing another guide while one is
              active shows a message instead of interrupting it. A completed or
              dismissed guide can be replayed explicitly as a fresh run. Preview
              and picker tabs never show the launcher. See the{" "}
              <Link href="/dashboard/docs#launcher" className="dsh-link">
                SDK reference
                <ArrowRight aria-hidden />
              </Link>{" "}
              for options and results.
            </p>
          </section>

          <section id="rules" className="dsh-doc-section">
            <h2>Completion rules</h2>
            <p>
              Each step has one rule for moving on. Steps that use something
              other than Next have no Next button, so visitors finish the action
              you asked for.
            </p>

            <div className="dsh-table-wrap" style={{ marginTop: 14 }}>
              <table className="dsh-data is-compact">
                <thead>
                  <tr>
                    <th>Rule</th>
                    <th>Ends when</th>
                    <th>Best for</th>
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
            <h2>What a visitor experiences</h2>
            <ol className="dsh-timeline">
              <li className="dsh-timeline-item">
                <h3>Mavcue loads your published tours</h3>
                <p>
                  When your app starts, it asks for the published tours for this
                  environment. Only allowed app addresses can load them.
                </p>
              </li>
              <li className="dsh-timeline-item">
                <h3>The right tour starts</h3>
                <p>
                  A tour begins on the page where its first step lives, or when
                  the visitor picks a guide from the Help button. A visitor who
                  already finished or dismissed it won&apos;t see it auto-start
                  again.
                </p>
              </li>
              <li className="dsh-timeline-item">
                <h3>The step finds its element</h3>
                <p>
                  Mavcue tries each saved way of finding the element until one
                  matches. If the element has changed, the visitor still gets a
                  readable card with Skip and Close.
                </p>
              </li>
              <li className="dsh-timeline-item">
                <h3>The step moves on</h3>
                <p>
                  The tour advances when the visitor does what the step asks.
                  Browser back pauses the tour, and coming back never replays a
                  completed step.
                </p>
              </li>
              <li className="dsh-timeline-item">
                <h3>Results are counted anonymously</h3>
                <p>
                  Views, completions, skips, and missing elements are sent in
                  batches. No email or name is attached.
                </p>
              </li>
            </ol>
          </section>

          <section id="notes" className="dsh-doc-section">
            <h2>Notes</h2>
            <ul className="dsh-facts">
              <li>
                <b>Allowed addresses.</b> Tours only load on the exact addresses
                you allow, including <code>https://</code> and any port. Add
                each address where your app runs, for example{" "}
                <code>https://app.example.com</code> in production.
              </li>
              <li>
                <b>Publish to update.</b> Editing a draft never changes what
                visitors see. Publishing saves a new version, updates the Help
                launcher catalog, and you can switch back to an older one at any
                time.
              </li>
              <li>
                <b>Numbers are a guide.</b> A blocked network request can miss a
                result. Use the numbers to spot friction, not for billing.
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
