import Link from "next/link";
import { ArrowRight, ArrowUpRight, BookOpen, ShieldCheck } from "lucide-react";
import { CodePanel } from "@/components/app/copy";
import { PageHead } from "@/components/app/ui";
import { demoUrl } from "@/components/marketing/config";

export const metadata = {
  title: "Docs — Mavcue",
};

const sections = [
  { id: "runtime", label: "startRuntime" },
  { id: "launcher", label: "Help launcher" },
  { id: "events", label: "Signals and rules" },
  { id: "delivery", label: "GET flows" },
  { id: "analytics", label: "POST events" },
  { id: "limits", label: "Limits and guarantees" },
];

const options = [
  {
    name: "apiOrigin",
    type: "string",
    required: "yes",
    notes: "Origin of your Mavcue dashboard, e.g. https://app.example.com.",
  },
  {
    name: "projectKey",
    type: "string",
    required: "yes*",
    notes: "Public install key for one environment. Safe in the browser; not a secret.",
  },
  {
    name: "preview",
    type: "{ token: string }",
    required: "no",
    notes: "Draft preview via a short-lived token. Never reports analytics.",
  },
  {
    name: "onEvent",
    type: "(event) => void",
    required: "no",
    notes: "Diagnostic hook. Receives run events (including guide_selected and source), never page content.",
  },
  {
    name: "launcher",
    type: "boolean | { position, label, title }",
    required: "no",
    notes: "Floating Help launcher for published guides. Enabled in live mode by default; false injects nothing.",
  },
  {
    name: "onLauncherEvent",
    type: "(event) => void",
    required: "no",
    notes: "Diagnostic hook for launcher_opened and guide_selected; never receives page content.",
  },
  {
    name: "navigate",
    type: "(path) => void",
    required: "no",
    notes: "Client-side router hook (e.g. Next.js router.push). Cross-route steps then change route without a full reload.",
  },
  {
    name: "prefetch",
    type: "(path) => void",
    required: "no",
    notes: "Preload hook (e.g. Next.js router.prefetch) for the next cross-route step while the current one is open.",
  },
];

const handle = [
  {
    name: "track(name)",
    notes: "Signals an app event. Completes a step whose rule is that event.",
  },
  {
    name: "start(flowId)",
    notes: "Starts one published guide explicitly. A completed or dismissed guide replays as a fresh run; another active tour is never interrupted.",
  },
  {
    name: "resume()",
    notes: "Explicit resume after the visitor paused a run.",
  },
  {
    name: "openLauncher() / closeLauncher()",
    notes: "Opens or closes the injected Help launcher from your own UI.",
  },
  {
    name: "destroy()",
    notes: "Removes overlay, launcher and listeners. Runs stay resumable for 7 days.",
  },
];

const rules = [
  {
    name: "Next button",
    value: "button",
    when: "The visitor clicks Next.",
  },
  {
    name: "Click the target",
    value: "target_click",
    when: "The highlighted element is clicked.",
  },
  {
    name: "App event",
    value: "event",
    when: "Your app signals a matching onboarding:event.",
  },
  {
    name: "Reach a route",
    value: "route_reached",
    when: "The visitor lands on a matching path.",
  },
];

const responses = [
  {
    code: "200",
    meaning: "Published tours for that key and environment.",
  },
  {
    code: "403",
    meaning: "This app address is not allowed for the environment.",
  },
  {
    code: "404",
    meaning: "Unknown project key.",
  },
];

export default function DocsPage() {
  return (
    <>
      <PageHead
        title="SDK and API reference"
        description="Install Mavcue with one function, load published tours, and send app events. Everything uses your install key and allowed app addresses."
        meta={
          <span className="dsh-meta">
            <span>Works with any framework</span>
            <span>Current SDK</span>
          </span>
        }
        actions={
          <Link href="/dashboard/guide" className="dsh-btn dsh-btn-dark">
            <BookOpen aria-hidden />
            Setup guide
          </Link>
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

          <Link
            href="/dashboard/guide"
            className="dsh-docs-card dsh-docs-demo"
          >
            <span className="dsh-docs-card-label">New here</span>
            <span className="dsh-docs-card-title">Read the setup guide</span>
            <span className="dsh-hint">
              Install, pick, publish, and see results in about five minutes.
            </span>
            <span className="dsh-link">
              Open guide
              <ArrowRight aria-hidden />
            </span>
          </Link>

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
          <section id="runtime" className="dsh-doc-section">
            <h2>startRuntime</h2>
            <p>
              Call once per page in a client component, the root of an SPA, or
              after a script tag loads. Mavcue only reads the page address and
              the DOM.
            </p>

            <CodePanel
              heading="runtime"
              tabs={[
                {
                  id: "install",
                  label: "Install",
                  filename: "tour.ts",
                  code: `import { startRuntime } from "@mavcue/sdk";

const tour = startRuntime({
  apiOrigin: "https://app.example.com",
  projectKey: "YOUR_PUBLIC_KEY",
});

tour.track("project_created");
tour.destroy();`,
                },
                {
                  id: "react",
                  label: "React",
                  filename: "mavcue-tour.tsx",
                  code: `"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { startRuntime } from "@mavcue/sdk";

export function MavcueTour() {
  const router = useRouter();

  useEffect(() => {
    const tour = startRuntime({
      apiOrigin: "https://app.example.com",
      projectKey: "YOUR_PUBLIC_KEY",
      navigate: (path) => router.push(path),
      prefetch: (path) => router.prefetch(path),
    });

    return () => tour.destroy();
  }, [router]);

  return null;
}`,
                },
              ]}
              footer={<span>Install key · one environment · safe in the browser</span>}
            />

            <div className="dsh-doc-options">
              {options.map((option) => (
                <div key={option.name} className="dsh-doc-option">
                  <div className="dsh-doc-option-head">
                    <code>{option.name}</code>
                    <span className="dsh-chip is-quiet">{option.type}</span>
                    {option.required === "yes" ? (
                      <span className="dsh-chip">required</span>
                    ) : null}
                  </div>
                  <p>{option.notes}</p>
                </div>
              ))}
            </div>
            <p className="dsh-hint" style={{ marginTop: 10 }}>
              * Required unless <code>preview</code> is set. The handle&apos;s
              methods:
            </p>

            <ul className="dsh-facts">
              {handle.map((item) => (
                <li key={item.name}>
                  <b>
                    <code>{item.name}</code>
                  </b>{" "}
                  {item.notes}
                </li>
              ))}
            </ul>
          </section>

          <section id="launcher" className="dsh-doc-section">
            <h2>Help launcher</h2>
            <p>
              <code>install()</code> adds a floating Help button to live pages
              by default. Visitors open it to see published guides with a short
              description, step count and estimated time. Guides match the
              current page first, and all other published guides stay available
              below. Selecting one closes the panel and starts the real tour in
              your app.
            </p>
            <p className="dsh-hint" style={{ marginTop: 10 }}>
              Preview and picker tabs never inject the launcher. Pass{" "}
              <code>launcher: false</code> to disable it, or{" "}
              <code>launcher: &#123; position, label, title &#125;</code> to
              change the corner, button text or panel heading.
            </p>

            <CodePanel
              heading="install + manual start"
              tabs={[
                {
                  id: "react",
                  label: "React / Next.js",
                  filename: "mavcue-tour.tsx",
                  code: `"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { install } from "@mavcue/sdk";

export function MavcueTour() {
  const router = useRouter();

  useEffect(() => {
    const tour = install({
      apiOrigin: "https://app.example.com",
      projectKey: "YOUR_PUBLIC_KEY",
      navigate: (path) => router.push(path),
      prefetch: (path) => router.prefetch(path),
    });

    // Optional: start a published guide from your own button.
    // await tour.start(flowId);
    return () => tour.destroy();
  }, [router]);

  return null;
}`,
                },
                {
                  id: "vanilla",
                  label: "Any framework",
                  filename: "tour.ts",
                  code: `import { install } from "@mavcue/sdk";

const tour = install({
  apiOrigin: "https://app.example.com",
  projectKey: "YOUR_PUBLIC_KEY",
  launcher: { position: "bottom-left", label: "Help" },
});

// Explicit starts return a result instead of throwing:
const result = await tour.start(flowId);
if (!result.ok) console.debug("guide not started:", result.reason);
// "not_found" | "unavailable" | "incompatible" | "busy" | "wrong_route" | "preview_mode"`,
                },
              ]}
              footer={<span>Published guides only · one active tour at a time · never injected in preview or picker tabs</span>}
            />

            <ul className="dsh-facts" style={{ marginTop: 14 }}>
              <li>
                <b>One tour at a time.</b> Starting a different guide while a
                tour is active returns <code>busy</code>; the running tour is
                never silently interrupted.
              </li>
              <li>
                <b>Replay is explicit.</b> A completed or dismissed guide never
                restarts automatically. Choosing it again creates a fresh run
                with its own events while preserving earlier analytics.
              </li>
              <li>
                <b>Rendered in your page.</b> The launcher is real DOM, not an
                iframe, with <code>mvl-</code>-isolated styles, keyboard
                navigation and safe-area-aware positioning. Route suggestions
                update as your app navigates.
              </li>
            </ul>
          </section>

          <section id="events" className="dsh-doc-section">
            <h2>Signals and rules</h2>
            <p>
              A step ends on its published rule. Steps that use something other
              than Next have no Next button, so visitors finish the action you
              asked for.
            </p>

            <div className="dsh-table-wrap" style={{ marginTop: 14 }}>
              <table className="dsh-data is-compact">
                <thead>
                  <tr>
                    <th>Rule</th>
                    <th>Ends when</th>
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
                      <td>
                        <code className="dsh-row-slug">{rule.value}</code>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <CodePanel
              heading="app events"
              tabs={[
                {
                  id: "handle",
                  label: "With the handle",
                  filename: "after-save.ts",
                  code: `// The handle returned by startRuntime.
tour.track("project_created");`,
                },
                {
                  id: "event",
                  label: "Without the handle",
                  filename: "after-save.ts",
                  code: `// Anywhere in your app, no shared import.
window.dispatchEvent(
  new CustomEvent("onboarding:event", {
    detail: { name: "project_created" },
  }),
);`,
                },
              ]}
              footer={<span>Event names are plain strings · case sensitive</span>}
            />

            <p className="dsh-hint" style={{ marginTop: 10 }}>
              Browser back and forward pause a run. They never replay a finished
              step, and a completed or dismissed tour never starts again for that
              visitor.
            </p>
          </section>

          <section id="delivery" className="dsh-doc-section">
            <h2>GET flows</h2>
            <p>
              The endpoint Mavcue loads when your app starts. It returns the
              published tours for the key&apos;s environment; drafts are never
              served. The Help launcher reads a separate lightweight catalog at{" "}
              <code>GET /api/sdk/catalog?key=…</code> with the same key, exact
              address and entitlement checks. It returns only guide summaries
              (title, optional description, step count, suggested routes and
              estimated duration), never step bodies, selectors or target
              metadata, and reflects publish/unpublish on the next read.
            </p>

            <CodePanel
              heading="delivery"
              tabs={[
                {
                  id: "request",
                  label: "Request",
                  filename: "curl",
                  code: `curl "https://app.example.com/api/sdk/flows?key=YOUR_PUBLIC_KEY" \\
  -H "Origin: https://your-site.example"`,
                },
                {
                  id: "response",
                  label: "200 response",
                  filename: "flows.json",
                  code: `{
  "projectKey": "YOUR_PUBLIC_KEY",
  "environment": "production",
  "fetchedAt": "2026-01-01T00:00:00.000Z",
  "flows": [
    {
      "id": "flow_123",
      "version": 4,
      "activationEvent": null,
      "steps": [
        {
          "id": "step_1",
          "routePattern": "/projects/new",
          "targetSelector": "[data-tour=\\"create-project\\"]",
          "completion": { "type": "target_click" }
        }
      ]
    }
  ]
}`,
                },
              ]}
              footer={<span>GET /api/sdk/flows · allowed app addresses only</span>}
            />

            <div className="dsh-table-wrap" style={{ marginTop: 14 }}>
              <table className="dsh-data is-compact">
                <thead>
                  <tr>
                    <th>Status</th>
                    <th>Meaning</th>
                  </tr>
                </thead>
                <tbody>
                  {responses.map((item) => (
                    <tr key={item.code}>
                      <td>
                        <code className="dsh-row-slug">{item.code}</code>
                      </td>
                      <td>{item.meaning}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section id="analytics" className="dsh-doc-section">
            <h2>POST events</h2>
            <p>
              Mavcue batches anonymous events and retries safely. You never call
              this yourself unless you are building your own client. Starts
              carry <code>source</code> (<code>automatic</code>,{" "}
              <code>manual</code> or <code>launcher</code>) so the dashboard can
              separate automatic, manual and Help-launcher traffic. Launcher
              opens are reported separately to{" "}
              <code>POST /api/sdk/launcher-events</code> so opening Help never
              inflates a tour funnel.
            </p>

            <CodePanel
              heading="analytics"
              tabs={[
                {
                  id: "batch",
                  label: "Batch",
                  filename: "events.json",
                  code: `{
  "projectKey": "YOUR_PUBLIC_KEY",
  "events": [
    {
      "eventKey": "evt_abc123",
      "name": "step_viewed",
      "runId": "run_1",
      "flowId": "flow_123",
      "flowVersion": 4,
      "stepId": "step_1",
      "anonymousId": "anon_9f2",
      "route": "/projects/new",
      "source": "automatic",
      "occurredAt": "2026-01-01T00:00:00.000Z"
    }
  ]
}`,
                },
                {
                  id: "result",
                  label: "200 response",
                  filename: "result.json",
                  code: `{
  "accepted": 1,
  "duplicates": 0,
  "rejected": 0
}`,
                },
              ]}
              footer={<span>POST /api/sdk/events · max 50 events per batch</span>}
            />
          </section>

          <section id="limits" className="dsh-doc-section">
            <h2>Limits and guarantees</h2>
            <ul className="dsh-facts">
              <li>
                <b>Keys are safe to share.</b> A key names one project and
                environment. Your list of allowed app addresses controls where
                tours can load.
              </li>
              <li>
                <b>Exact addresses.</b> Scheme, host, and port must match. A path
                or query in an allowed address is discarded when it is saved.
              </li>
              <li>
                <b>Published versions never change.</b> Publishing saves a new
                version. Rolling back switches the live version; visitors
                already in a tour finish the one they started.
              </li>
              <li>
                <b>Anonymous by default.</b> Events carry a random id, never an
                email or name. A blocked request can miss an event without
                interrupting a tour.
              </li>
              <li>
                <b>Previews stay separate.</b> Draft previews never report
                results, so testing cannot inflate your numbers.
              </li>
              <li>
                <b>Launcher uses the catalog.</b> Only published guides appear
                in Help, and its catalog response carries summary metadata only.
                Unpublishing a guide removes it from the next catalog read.
              </li>
            </ul>

            <p className="dsh-notice is-brand" style={{ marginTop: 16 }}>
              <ShieldCheck aria-hidden />
              <span>
                Need a key or an allowed address? Open a project&apos;s Install
                page and it will fill these snippets with the environment you
                selected.
              </span>
            </p>
          </section>
        </article>
      </div>
    </>
  );
}
