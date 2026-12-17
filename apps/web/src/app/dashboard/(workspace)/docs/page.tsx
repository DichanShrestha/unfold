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
    notes: "Public key of one environment. Safe in a browser; not a secret.",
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
    notes: "Diagnostic hook. Receives run events only, never page content.",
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
    name: "resume()",
    notes: "Explicit resume after the visitor paused a run.",
  },
  {
    name: "destroy()",
    notes: "Removes overlay and listeners. Runs stay resumable for 7 days.",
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
    meaning: "Published flows for that key and environment.",
  },
  {
    code: "403",
    meaning: "Origin is not on the environment allow-list.",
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
        description="The runtime is one function with three methods. Delivery and analytics are two endpoints keyed by a public environment key and an exact origin."
        meta={
          <span className="dsh-meta">
            <span className="dsh-meta-mono">Runtime v0</span>
            <span>No framework dependency</span>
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
              Pick, compose, publish, prove — the whole loop in five minutes.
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
              <span className="dsh-docs-card-label">Demo app</span>
              <span className="dsh-docs-card-title">See a real run</span>
              <span className="dsh-hint">
                The demo already loads the runtime and reports events.
              </span>
              <span className="dsh-link">
                Open demo
                <ArrowUpRight aria-hidden />
              </span>
            </a>
          ) : null}
        </aside>

        <article className="dsh-doc">
          <section id="runtime" className="dsh-doc-section">
            <h2>startRuntime</h2>
            <p>
              Call once per page in a client component, the root of an SPA or
              after a script tag loads. The runtime reads the pathname and the
              DOM only.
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
              footer={<span>Public key · one environment · no secret</span>}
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

          <section id="events" className="dsh-doc-section">
            <h2>Signals and rules</h2>
            <p>
              A step ends on its published rule. Rule-based steps render no Next
              button, so a visitor cannot click past the thing you asked them to
              do.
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
              The only endpoint the runtime reads. It answers with published
              snapshots for the key&apos;s environment; drafts are never served.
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
              footer={<span>GET /api/sdk/flows · CORS by exact origin</span>}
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
              The runtime batches anonymous events and retries with an
              idempotency key. You never call this yourself unless you are
              building your own client.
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
                <b>Keys are public.</b> A key names one project and environment.
                The allow-list of exact origins is what protects delivery.
              </li>
              <li>
                <b>Exact origins.</b> Scheme, host and port must match. A path or
                query in the allow-list is discarded when it is saved.
              </li>
              <li>
                <b>Immutable versions.</b> Publishing appends a snapshot. Rolling
                back moves the live pointer; in-flight runs keep the definition
                they started with.
              </li>
              <li>
                <b>Anonymous by default.</b> Events carry a random id, never an
                email or name. A blocked beacon loses an event instead of
                breaking a tour.
              </li>
              <li>
                <b>Previews are isolated.</b> Draft previews use their own run
                storage and report no analytics, so they cannot inflate a funnel.
              </li>
            </ul>

            <p className="dsh-notice is-brand" style={{ marginTop: 16 }}>
              <ShieldCheck aria-hidden />
              <span>
                Need a key or an origin? Open a project&apos;s Install surface —
                it fills these snippets with the environment you selected.
              </span>
            </p>
          </section>
        </article>
      </div>
    </>
  );
}
