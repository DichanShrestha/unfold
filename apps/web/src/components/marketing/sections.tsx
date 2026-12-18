import { Reveal } from "./reveal";
import { demoUrl } from "./config";
import { monthlyPriceLabel, trialLabel } from "@/lib/pricing";

const blocks = [
  {
    title: "Spotlight",
    text: "A tooltip pinned to the real element, placed where it fits.",
    mock: "spotlight",
    badge: "",
  },
  {
    title: "Welcome card",
    text: "A centered first moment when there is nothing to point at yet.",
    mock: "modal",
    badge: "",
  },
  {
    title: "Click the target",
    text: "Completes on a capture-phase click, even when the link navigates.",
    mock: "click",
    badge: "",
  },
  {
    title: "App event",
    text: "Waits for the event your product already dispatches.",
    mock: "event",
    badge: "New",
  },
  {
    title: "Reach a route",
    text: "The step ends when the visitor actually lands on the page.",
    mock: "route",
    badge: "",
  },
  {
    title: "Multi-route journey",
    text: "Steps can live on different pages without a reload.",
    mock: "multi",
    badge: "",
  },
  {
    title: "Pause on back",
    text: "Browser back pauses; nothing replays itself at the visitor.",
    mock: "pause",
    badge: "",
  },
  {
    title: "Rollback",
    text: "Publishing is append-only, so an older version is one click away.",
    mock: "rollback",
    badge: "",
  },
] as const;

function BlockMock({ kind }: { kind: (typeof blocks)[number]["mock"] }) {
  switch (kind) {
    case "spotlight":
      return (
        <div className="mk-mock-app">
          <div className="mk-mock-line" />
          <div className="mk-mock-line is-short" />
          <div style={{ position: "relative", display: "inline-block", marginTop: 6 }}>
            <span className="mk-mock-btn">Create project</span>
            <span className="mk-ring" />
          </div>
          <div className="mk-mock-tip">
            <strong>Start with a project</strong>
            Click the highlighted button.
          </div>
        </div>
      );
    case "modal":
      return (
        <div className="mk-mock-app" style={{ padding: 0, width: "70%", overflow: "hidden" }}>
          <div className="mk-mock-line" style={{ margin: "6px 8px 0", opacity: 0.5 }} />
          <div
            style={{
              margin: 10,
              borderRadius: 8,
              border: "1px solid var(--mk-line)",
              boxShadow: "0 8px 18px rgba(15,15,15,.08)",
              padding: 10,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9 }}>
              <strong style={{ fontWeight: 500 }}>Welcome to Acme</strong>
              <span style={{ color: "rgba(15,15,15,.4)" }}>×</span>
            </div>
            <div className="mk-mock-line" style={{ marginTop: 8 }} />
            <div className="mk-mock-line is-short" />
            <span className="mk-mock-btn" style={{ marginTop: 6 }}>
              Take the tour
            </span>
          </div>
        </div>
      );
    case "click":
      return (
        <div style={{ position: "relative", display: "grid", placeItems: "center", width: "100%", height: "100%" }}>
          <div className="mk-mock-app" style={{ width: "66%" }}>
            <div className="mk-mock-line" />
            <div style={{ position: "relative", display: "inline-block", marginTop: 4 }}>
              <span className="mk-mock-btn">New project</span>
              <span className="mk-ring" />
            </div>
          </div>
          <svg width="30" height="34" viewBox="0 0 24 28" style={{ position: "absolute", right: "24%", bottom: "22%" }} aria-hidden>
            <path d="M3 2l17 12-8 1.5 4.5 8-3 1.5-4.5-8L3 22z" fill="#0f0f0f" stroke="#fff" strokeWidth="1.4" />
          </svg>
        </div>
      );
    case "event":
      return (
        <div style={{ display: "grid", gap: 8, placeItems: "center", width: "100%" }}>
          <div className="mk-code-chip">handle.track(&quot;project_created&quot;)</div>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontSize: 9.5,
              color: "var(--mk-brand)",
              fontFamily: "var(--mk-mono)",
            }}
          >
            <span className="mk-eyebrow-dot" /> step completed
          </div>
        </div>
      );
    case "route":
      return (
        <div style={{ display: "grid", gap: 8, placeItems: "center", width: "100%" }}>
          <div className="mk-path-chip">/settings/integrations</div>
          <div style={{ fontSize: 9.5, color: "rgba(15,15,15,.45)" }}>→ step 3 of 3</div>
        </div>
      );
    case "multi":
      return (
        <div style={{ display: "flex", alignItems: "center", gap: 8, width: "84%" }}>
          {["/", "/projects/new"].map((path, i) => (
            <div key={path} className="mk-mock-app" style={{ flex: 1, padding: 6 }}>
              <div className="mk-mock-line" style={{ height: 4 }} />
              <div className="mk-mock-line is-short" style={{ height: 4 }} />
              <div style={{ fontSize: 7.5, color: "rgba(15,15,15,.4)", marginTop: 4 }}>{path}</div>
              {i === 0 ? <div className="mk-mock-line" style={{ height: 4, marginTop: 4 }} /> : null}
            </div>
          ))}
          <span style={{ color: "var(--mk-brand)", fontSize: 12 }}>→</span>
        </div>
      );
    case "pause":
      return (
        <div style={{ display: "grid", placeItems: "center", gap: 8 }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 7,
              padding: "7px 11px",
              borderRadius: 999,
              background: "#0f0f0f",
              color: "#fff",
              fontSize: 10,
            }}
          >
            <span aria-hidden>❚❚</span> Tour paused
          </div>
          <div style={{ fontSize: 9.5, color: "rgba(15,15,15,.45)" }}>Resume when you are ready</div>
        </div>
      );
    case "rollback":
      return (
        <div style={{ display: "grid", gap: 6, width: "100%", justifyItems: "center" }}>
          <div className="mk-ver-row is-live">
            <span>v2</span>
            <span>live</span>
          </div>
          <div className="mk-ver-row">
            <span>v3</span>
            <span>make live</span>
          </div>
        </div>
      );
  }
}

export function LogoStrip() {
  const brands = [
    { name: "Next.js", glyph: "▲" },
    { name: "React", glyph: "⚛" },
    { name: "Vue", glyph: "◇" },
    { name: "Svelte", glyph: "§" },
    { name: "Astro", glyph: "✦" },
    { name: "Vanilla JS", glyph: "JS" },
  ];

  return (
    <div className="mk-logos">
      <div className="mk-wrap">
        <p className="mk-logos-label">Works inside the stack you already have</p>
        <div className="mk-logos-row">
          {brands.map((b) => (
            <span key={b.name} className="mk-logo-item">
              <span
                aria-hidden
                style={{
                  display: "grid",
                  placeItems: "center",
                  fontSize: 11,
                  fontWeight: 600,
                  width: 20,
                  height: 20,
                }}
              >
                {b.glyph}
              </span>
              {b.name}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Blocks() {
  return (
    <section id="blocks" className="mk-section">
      <div className="mk-wrap">
        <Reveal>
          <div className="mk-head">
            <div>
              <span className="mk-eyebrow">
                <span className="mk-eyebrow-dot" /> The building blocks
              </span>
              <h2 className="mk-h2">
                Eight blocks. Each one a{" "}
                <span className="mk-accent">finished moment.</span>
              </h2>
            </div>
            <p className="mk-lead">
              A step is never just a bubble. It is a target, a piece of copy, a
              placement, a route and a rule — authored in the editor, validated
              at publish, enforced by the shipped runtime.
            </p>
          </div>
        </Reveal>

        <div className="mk-grid-4">
          {blocks.map((block, index) => (
            <Reveal key={block.title} delay={index * 0.04}>
              <article className="mk-card">
                {block.badge ? <span className="mk-badge">{block.badge}</span> : null}
                <div className="mk-card-mock">
                  <BlockMock kind={block.mock} />
                </div>
                <div className="mk-card-body">
                  <h3>{block.title}</h3>
                  <p>{block.text}</p>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

export function How() {
  return (
    <section id="how" className="mk-section mk-section-tight">
      <div className="mk-wrap">
        <Reveal>
          <div className="mk-head">
            <div>
              <span className="mk-eyebrow">
                <span className="mk-eyebrow-dot" /> How it works
              </span>
              <h2 className="mk-h2">
                Pick it. Publish it.{" "}
                <span className="mk-accent">Watch it run.</span>
              </h2>
            </div>
            <p className="mk-lead">
              No screenshots to retake, no selector strings to babysit. Mavcue
              records a ranked selector for the element you actually clicked and
              keeps working when your markup moves.
            </p>
          </div>
        </Reveal>

        <div className="mk-how">
          <Reveal>
            <div className="mk-how-step">
              <span className="mk-how-num">01</span>
              <h3>Pick the moment</h3>
              <p>
                Open the picker in your app and click the real button or menu —
                or pick its parent section. It stays armed across routes so you
                can save the whole flow in one sitting.
              </p>
            </div>
          </Reveal>
          <Reveal delay={0.06}>
            <div className="mk-how-step">
              <span className="mk-how-num">02</span>
              <h3>Choose how it ends</h3>
              <p>
                A Next button, a click on the target, a named app event or a
                route. Rule-based steps never show a Next button, so nobody can
                click through them.
              </p>
            </div>
          </Reveal>
          <Reveal delay={0.12}>
            <div className="mk-how-step">
              <span className="mk-how-num">03</span>
              <h3>Preview, then publish</h3>
              <p>
                Preview runs the real runtime against the draft. Publishing
                snapshots it into an immutable version you can point live or roll
                back.
              </p>
            </div>
          </Reveal>
        </div>

        <Reveal delay={0.08}>
          <div
            className="mk-panel"
            style={{ marginTop: 40, borderRadius: 20, overflow: "hidden" }}
          >
            <div className="mk-panel-bar">
              <span className="mk-dot" />
              <span className="mk-dot" />
              <span className="mk-dot" />
              <span style={{ marginLeft: 10 }}>preview · draft · analytics off</span>
              <span style={{ marginLeft: "auto" }}>localhost:3001</span>
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 1,
                background: "rgba(255,255,255,.08)",
              }}
            >
              <div style={{ padding: 22, background: "#141414" }}>
                <div className="mk-mono" style={{ color: "rgba(255,255,255,.45)" }}>
                  Step 2 of 3
                </div>
                <div style={{ marginTop: 10, fontSize: 20, fontWeight: 500, letterSpacing: "-.02em" }}>
                  Create it for real
                </div>
                <div style={{ marginTop: 6, fontSize: 13, lineHeight: 1.6, color: "rgba(255,255,255,.6)" }}>
                  This step ends when the app dispatches project_created.
                </div>
                <div
                  className="mk-rule-chip is-brand"
                  style={{ display: "inline-block", marginTop: 16, padding: "7px 10px", fontSize: 10 }}
                >
                  event · project_created
                </div>
                <div
                  style={{
                    marginTop: 18,
                    padding: "10px 12px",
                    borderRadius: 9,
                    background: "rgba(255,255,255,.05)",
                    fontFamily: "var(--mk-mono)",
                    fontSize: 10.5,
                    color: "rgba(255,255,255,.5)",
                  }}
                >
                  ⌁ Waiting for the app event…
                </div>
              </div>
              <div style={{ padding: 22, background: "#141414" }}>
                <div className="mk-mono" style={{ color: "rgba(255,255,255,.45)" }}>
                  Published
                </div>
                <div style={{ marginTop: 10, fontSize: 20, fontWeight: 500, letterSpacing: "-.02em" }}>
                  v2 is live
                </div>
                <div style={{ marginTop: 6, fontSize: 13, lineHeight: 1.6, color: "rgba(255,255,255,.6)" }}>
                  Environment scoped, origin bound, and cacheable for a minute.
                </div>
                <div
                  style={{
                    marginTop: 16,
                    borderRadius: 10,
                    border: "1px solid rgba(255,255,255,.1)",
                    overflow: "hidden",
                    fontSize: 11,
                  }}
                >
                  {[
                    ["Start with a project", "1", "1"],
                    ["Create it for real", "1", "1"],
                    ["See your insight", "1", "1"],
                  ].map((row) => (
                    <div
                      key={row[0]}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 26px 26px",
                        gap: 8,
                        padding: "8px 10px",
                        borderTop: "1px solid rgba(255,255,255,.07)",
                        color: "rgba(255,255,255,.66)",
                      }}
                    >
                      <span>{row[0]}</span>
                      <span style={{ textAlign: "right" }}>{row[1]}</span>
                      <span style={{ textAlign: "right", color: "#c7cbff" }}>{row[2]}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="mk-panel-strip">
              1 started · 1 completed · 100% <span>— from the demo workspace, not a slide.</span>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export function Why() {
  return (
    <section id="why" className="mk-section">
      <div className="mk-wrap">
        <Reveal>
          <div className="mk-head">
            <div>
              <span className="mk-eyebrow">
                <span className="mk-eyebrow-dot" /> Why not the usual tools
              </span>
              <h2 className="mk-h2">
                A screenshot goes stale.{" "}
                <span className="mk-accent">A rule does not.</span>
              </h2>
            </div>
            <p className="mk-lead">
              Help centers explain. Screenshot tools illustrate. Neither can tell
              you whether the person actually created the project, connected the
              integration or reached the page.
            </p>
          </div>
        </Reveal>

        <div className="mk-split">
          <Reveal>
            <div className="mk-split-card">
              <h3>Before Mavcue</h3>
              <ul className="mk-split-list">
                {[
                  "Six annotated screenshots, retaken every release.",
                  "A “Next” button that anyone can click without doing the thing.",
                  "A help article that is right for one version of the UI.",
                  "No idea who finished, only who opened the modal.",
                  "Back button replays the tour from the top.",
                ].map((item) => (
                  <li key={item}>
                    <span className="mk-no" aria-hidden>
                      ✕
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
          <Reveal delay={0.08}>
            <div className="mk-split-card is-good">
              <h3>With Mavcue</h3>
              <ul className="mk-split-list">
                {[
                  "One pick attaches the step to the real element.",
                  "Completion rules: click, event or route — no bypass.",
                  "Selectors survive markup changes with ranked fallbacks.",
                  "Funnels count real completions, scoped to a version.",
                  "Back pauses. Resume is explicit. Nothing replays.",
                ].map((item) => (
                  <li key={item}>
                    <span className="mk-yes" aria-hidden>
                      ✓
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

const caseSteps = [
  {
    title: "Land on the overview",
    text: "Spotlight on the real “New project” button. Completes on a click, not on Next.",
    code: "target_click",
    hint: "Click the highlighted element to continue.",
  },
  {
    title: "Create the first project",
    text: "The step waits for project_created, dispatched by the app after the form saves.",
    code: "event · project_created",
    hint: "Waiting for the app event…",
  },
  {
    title: "Connect an integration",
    text: "The tour follows the visitor across a route change and ends on the destination.",
    code: "route · /settings/integrations",
    hint: "Continue to /settings/integrations to finish.",
  },
];

export function Case() {
  return (
    <section id="case" className="mk-section">
      <div className="mk-wrap">
        <div className="mk-case">
          <div className="mk-case-left">
            <Reveal>
              <div>
                <span className="mk-eyebrow">
                  <span className="mk-eyebrow-dot" /> A tour in full
                </span>
                <blockquote className="mk-quote">
                  “The tour ends when the project exists — not when someone
                  clicks a button that says Next.”
                </blockquote>
                <div className="mk-case-meta">
                  <div>
                    <span>Flow</span>
                    <strong>Activation demo</strong>
                  </div>
                  <div>
                    <span>Steps</span>
                    <strong>3</strong>
                  </div>
                  <div>
                    <span>Funnel</span>
                    <strong>100%</strong>
                  </div>
                </div>
                <p style={{ marginTop: 18, fontSize: 12.5, lineHeight: 1.6, color: "var(--mk-soft)" }}>
                  Recorded in Mavcue&apos;s own demo workspace — Acme Studio — so
                  the numbers come from a real run, not a mock.
                </p>
              </div>
            </Reveal>
          </div>

          <div className="mk-case-steps">
            {caseSteps.map((step, index) => (
              <Reveal key={step.title} delay={index * 0.06}>
                <article className="mk-case-step">
                  <span className="mk-case-step-num">0{index + 1}</span>
                  <div>
                    <h4>{step.title}</h4>
                    <p>{step.text}</p>
                    <div
                      style={{
                        marginTop: 10,
                        display: "flex",
                        gap: 8,
                        alignItems: "center",
                        flexWrap: "wrap",
                      }}
                    >
                      <code>{step.code}</code>
                      <span style={{ fontSize: 11.5, color: "var(--mk-soft)" }}>{step.hint}</span>
                    </div>
                  </div>
                </article>
              </Reveal>
            ))}

            <Reveal delay={0.2}>
              <div className="mk-funnel">
                <div className="mk-funnel-row">
                  <span>Step</span>
                  <span>Seen</span>
                  <span>Done</span>
                </div>
                {[
                  ["Start with a project", "1", "1"],
                  ["Create it for real", "1", "1"],
                  ["See your insight", "1", "1"],
                ].map((row) => (
                  <div key={row[0]} className="mk-funnel-row">
                    <span>{row[0]}</span>
                    <span>{row[1]}</span>
                    <span>{row[2]}</span>
                  </div>
                ))}
              </div>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}

function Tick({ value }: { value: "yes" | "no" | "dash" }) {
  if (value === "dash") {
    return <span style={{ color: "var(--mk-soft)" }}>—</span>;
  }

  return (
    <span className={`mk-compare-col`}>
      <span aria-hidden style={{ color: value === "yes" ? "var(--mk-brand)" : "var(--mk-soft)" }}>
        {value === "yes" ? "✓" : "✕"}
      </span>
      <span className="mk-lbl">{value === "yes" ? "Yes" : "No"}</span>
    </span>
  );
}

const compareRows: Array<[string, "yes" | "no" | "dash", "yes" | "no" | "dash", "yes" | "no" | "dash"]> = [
  ["Runs inside your app", "yes", "no", "no"],
  ["Completes on real actions", "yes", "no", "no"],
  ["Survives reloads and route changes", "yes", "no", "dash"],
  ["Pauses on back, never replays", "yes", "no", "dash"],
  ["Preview the draft before publish", "yes", "no", "dash"],
  ["Roll back a bad publish", "yes", "no", "dash"],
  ["No extension to install", "yes", "yes", "yes"],
  ["Where the data lives", "yes", "no", "no"],
];

export function Compare() {
  return (
    <section className="mk-section mk-section-tight">
      <div className="mk-wrap">
        <Reveal>
          <div className="mk-head">
            <div>
              <span className="mk-eyebrow">
                <span className="mk-eyebrow-dot" /> The honest comparison
              </span>
              <h2 className="mk-h2">
                Why not a screenshot tool{" "}
                <span className="mk-accent">or a help center?</span>
              </h2>
            </div>
            <p className="mk-lead">
              They are good at explaining. Mavcue is good at proving that the
              thing actually happened — inside the product, on the version the
              visitor is running.
            </p>
          </div>
        </Reveal>

        <Reveal delay={0.06}>
          <div className="mk-compare">
            <div className="mk-compare-row">
              <span>Capability</span>
              <span className="mk-compare-col" style={{ justifyContent: "center" }}>
                Mavcue
              </span>
              <span className="mk-compare-col" style={{ justifyContent: "center" }}>
                Screenshot tools
              </span>
              <span className="mk-compare-col" style={{ justifyContent: "center" }}>
                Help centers
              </span>
            </div>
            {compareRows.map(([label, a, b, c]) => (
              <div key={label} className="mk-compare-row is-us">
                <span>
                  <strong>{label}</strong>
                </span>
                <span>
                  <Tick value={a} />
                </span>
                <span>
                  <Tick value={b} />
                </span>
                <span>
                  <Tick value={c} />
                </span>
              </div>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

const envs = [
  {
    name: "Development",
    tag: "Default",
    description: "Local builds and preview URLs. The key you ship with the SDK in development.",
    perks: ["Its own public key", "Exact origin allow-list", "Draft previews"],
    live: false,
  },
  {
    name: "Staging",
    tag: "Team",
    description: "A shared place to rehearse the release before real visitors see it.",
    perks: ["Separate key and origins", "Version history", "Rollback in one click"],
    live: false,
  },
  {
    name: "Production",
    tag: "Live",
    description: "What your visitors actually run. Scoped, cached and origin bound.",
    perks: ["Published snapshots only", "Per-version funnels", "Anonymous by default"],
    live: true,
  },
];

export function Start() {
  return (
    <section id="start" className="mk-section">
      <div className="mk-wrap">
        <Reveal>
          <div style={{ textAlign: "center", maxWidth: 640, marginInline: "auto" }}>
            <span className="mk-eyebrow">
              <span className="mk-eyebrow-dot" /> Start in the right place
            </span>
            <h2 className="mk-h2">Three environments. One flow.</h2>
            <p className="mk-lead" style={{ marginTop: 14 }}>
              Every project gets a development, staging and production key, each
              with its own origin allow-list. Keep the rehearsal out of the
              funnel.
            </p>
          </div>
        </Reveal>

        <div className="mk-envs">
          {envs.map((env, index) => (
            <Reveal key={env.name} delay={index * 0.06}>
              <article className={`mk-env${env.live ? " is-live" : ""}`}>
                <div className="mk-env-top">
                  <h3>{env.name}</h3>
                  <span className="mk-pill-tag">{env.tag}</span>
                </div>
                <div className="mk-env-key">
                  <span>cmxo6q6fb••••••••</span>
                  <span aria-hidden style={{ color: "var(--mk-soft)" }}>
                    copy
                  </span>
                </div>
                <p style={{ fontSize: 13.5, lineHeight: 1.6, color: "var(--mk-muted)" }}>
                  {env.description}
                </p>
                <ul>
                  {env.perks.map((perk) => (
                    <li key={perk}>{perk}</li>
                  ))}
                </ul>
                <div className="mk-env-cta">
                  <a
                    href="/login"
                    className={`mk-btn mk-btn-sm ${env.live ? "mk-btn-dark" : "mk-btn-light"}`}
                  >
                    {env.live ? "Go live" : `Use ${env.name.toLowerCase()}`}
                  </a>
                </div>
              </article>
            </Reveal>
          ))}
        </div>

        <p className="mk-note">
          {trialLabel}, no card required. Then {monthlyPriceLabel} a month, one
          plan, no seat minimum.
        </p>
      </div>
    </section>
  );
}

const faqs = [
  {
    q: "Do I need a browser extension?",
    a: "No. The picker is an SDK you load in your own app for a moment. It records the element you clicked, closes itself, and the extension is never part of the loop.",
  },
  {
    q: "Do I have to rebuild my UI?",
    a: "No. Mavcue finds the real element at runtime with a ranked selector list, so your markup stays yours. Data attributes are a nice-to-have, not a requirement.",
  },
  {
    q: "What counts as completing a step?",
    a: "One of four rules: the Next button, a click on the highlighted target, an app event such as project_created, or reaching a route. Rule-based steps render no Next button at all.",
  },
  {
    q: "What happens when someone presses Back?",
    a: "The tour pauses where it is. It never replays itself at the visitor, and resuming is an explicit action. A downgrade in browser history is not a reason to restart onboarding.",
  },
  {
    q: "Does a tour survive a reload or a route change?",
    a: "Yes. Run state is stored client-side per flow and version, so a full page load resumes the same step. Completed and dismissed flows never restart.",
  },
  {
    q: "Do you collect personal data?",
    a: "Not by default. Visitors are identified by an anonymous client-side id; identify() is opt-in if you want your own user id attached. No email, no traits, nothing automatic.",
  },
  {
    q: "Which frameworks does it work with?",
    a: "Any that render DOM: Next.js, React, Vue, Svelte, Astro, Rails, or plain HTML. The runtime has no React dependency and injects its own inline-styled nodes.",
  },
  {
    q: "How do I undo a bad publish?",
    a: "Publishing appends an immutable version. Rolling back is a pointer change to an older snapshot, so an in-flight run keeps the definition it started with.",
  },
];

export function Faq() {
  return (
    <section id="faq" className="mk-section">
      <div className="mk-wrap">
        <div className="mk-faq">
          <div className="mk-faq-left">
            <Reveal>
              <div>
                <span className="mk-eyebrow">
                  <span className="mk-eyebrow-dot" /> FAQ
                </span>
                <h2 className="mk-h2">Questions, answered.</h2>
                <p className="mk-lead" style={{ marginTop: 14, maxWidth: 320 }}>
                  If something is still unclear, the architecture and risks docs
                  in the repo are the long version.
                </p>
              </div>
            </Reveal>
          </div>

          <div className="mk-faq-list">
            {faqs.map((item) => (
              <details key={item.q} className="mk-faq-item">
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export function FinalCta() {
  return (
    <section className="mk-final">
      <div className="mk-wrap">
        <Reveal>
          <h2>
            Onboard them like{" "}
            <span className="mk-accent">you mean it.</span>
          </h2>
          <p>
            Pick a real element, choose what finishing looks like, and publish a
            tour that can tell the difference.
          </p>
          <div className="mk-hero-cta">
            <a href="/login" className="mk-btn mk-btn-dark">
              Start free <span aria-hidden>→</span>
            </a>
            <a href="#how" className="mk-btn mk-btn-light">
              See how it works
            </a>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="mk-footer">
      <div className="mk-wrap">
        <div className="mk-footer-grid">
          <div>
            <span className="mk-brand" style={{ fontSize: 17 }}>
              <span>Mavcue</span>
            </span>
            <p style={{ marginTop: 10, maxWidth: 260, fontSize: 13, lineHeight: 1.6, color: "var(--mk-muted)" }}>
              Product onboarding that proves activation, built on a runtime you
              can read in an afternoon.
            </p>
          </div>
          <div>
            <h4>Product</h4>
            <ul>
              <li>
                <a href="#blocks">Building blocks</a>
              </li>
              <li>
                <a href="#how">How it works</a>
              </li>
              <li>
                <a href="#start">Environments</a>
              </li>
              <li>
                <a href="/pricing">Pricing</a>
              </li>
              <li>
                <a href="#faq">FAQ</a>
              </li>
            </ul>
          </div>
          <div>
            <h4>Developers</h4>
            <ul>
              <li>
                <a href="/login">Dashboard</a>
              </li>
              {demoUrl ? (
                <li>
                  <a href={demoUrl} target="_blank" rel="noreferrer">
                    Demo app
                  </a>
                </li>
              ) : null}
            </ul>
          </div>
          <div>
            <h4>Docs</h4>
            <ul>
              <li>docs/architecture.md</li>
              <li>docs/testing.md</li>
              <li>docs/risks.md</li>
            </ul>
          </div>
        </div>

        <div className="mk-footer-note">
          <span>© Mavcue. Built with its own runtime.</span>
          <span className="mk-mono">no extension · anonymous by default · versioned</span>
        </div>
      </div>
    </footer>
  );
}
