import Image from "next/image";
import Link from "next/link";
import { sdkVersion } from "./config";
import { monthlyPriceLabel, trialLabel } from "@/lib/pricing";

/* ---------------------------------------------------------------- logos */

export function LogoStrip() {
  const stacks = ["Next.js", "React", "Vue", "Svelte", "Astro", "Plain HTML"];

  return (
    <div className="mk-logos">
      <div className="mk-wrap">
        <p className="mk-logos-label">Works with the stack you already have</p>
        <div className="mk-logos-row">
          {stacks.map((name) => (
            <span key={name} className="mk-logo-item">
              {name}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- stories */

function Shot({
  src,
  alt,
  width,
  height,
  sizes,
  caption,
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
  sizes: string;
  caption?: string;
}) {
  return (
    <figure className="mk-shot">
      <div className="mk-shot-frame">
        <Image
          src={src}
          alt={alt}
          width={width}
          height={height}
          sizes={sizes}
          quality={82}
        />
      </div>
      {caption ? <figcaption>{caption}</figcaption> : null}
    </figure>
  );
}

const ruleShots = [
  {
    code: "target_click",
    name: "Click",
    src: "/marketing/tour-step.jpg",
    width: 1200,
    height: 703,
    alt: "Mavcue guide step highlighting the New project button inside the Acme Studio workspace",
    caption:
      "A spotlight pinned to the real element. The step ends on a capture-phase click, even when the button navigates.",
  },
  {
    code: "event · project_created",
    name: "App event",
    src: "/marketing/tour-event.jpg",
    width: 1200,
    height: 703,
    alt: "Mavcue guide step on the Create a project form waiting for the project_created app event",
    caption:
      "The form saves for real and the app dispatches project_created. Until that happens, the step stays open.",
  },
  {
    code: "route · /settings/integrations",
    name: "Route",
    src: "/marketing/tour-route.jpg",
    width: 1200,
    height: 703,
    alt: "Mavcue guide step highlighting the Integrations card and waiting for the integrations route",
    caption:
      "The tour follows the visitor across routes and finishes only when the integrations page is reached.",
  },
];

export function Stories() {
  return (
    <section id="features" className="mk-section mk-stories">
      <div className="mk-wrap">
        <div className="mk-head">
          <div>
            <span className="mk-eyebrow">
              <span className="mk-eyebrow-dot" /> Inside the product
            </span>
            <h2 className="mk-h2">
              Author on the real page.{" "}
              <span className="mk-accent">Prove the work happened.</span>
            </h2>
          </div>
          <p className="mk-lead">
            Mavcue turns your product into a guided tour, then checks the action
            instead of trusting a Next button. Three parts, one runtime.
          </p>
        </div>

        <article className="mk-story">
          <div className="mk-story-copy">
            <span className="mk-story-kicker">
              <b>01</b> Author
            </span>
            <h3 className="mk-story-title">
              Pick the real element. Keep your UI.
            </h3>
            <p className="mk-story-text">
              Open the picker inside your app and click the real button, field or
              page section. Mavcue records a ranked selector, writes the step,
              and keeps every word editable in the same flow editor. No
              screenshots to retake when your layout moves.
            </p>
            <ul className="mk-story-list">
              <li>
                No browser extension — the picker is part of the SDK you already
                load.
              </li>
              <li>
                Ranked selectors keep working when your markup changes.
              </li>
              <li>
                Draft edits stay private until you publish a version.
              </li>
            </ul>
          </div>
          <div className="mk-story-visual">
            <Shot
              src="/marketing/tour-editor.jpg"
              width={1800}
              height={1200}
              sizes="(max-width: 900px) 100vw, 620px"
              alt="Mavcue flow editor showing the Activation tour, its three steps and the selected step copy"
              caption="The flow editor: visitor order on the left, the selected step's title, message and publish controls on the right."
            />
          </div>
        </article>

        <article className="mk-story mk-story-wide">
          <div className="mk-story-wide-head">
            <div className="mk-story-copy">
              <span className="mk-story-kicker">
                <b>02</b> Prove
              </span>
              <h3 className="mk-story-title">
                A step ends when the work actually happens.
              </h3>
            </div>
            <p className="mk-story-text">
              Each step picks one completion rule. Rule-based steps render no
              Next button, so nobody can click through onboarding. Mavcue
              listens for the real action — and keeps listening across route
              changes and full page loads.
            </p>
          </div>

          <div className="mk-shots">
            {ruleShots.map((shot) => (
              <figure key={shot.code} className="mk-rule">
                <div className="mk-rule-head">
                  <span className="mk-rule-name">{shot.name}</span>
                  <code>{shot.code}</code>
                </div>
                <div className="mk-shot-frame">
                  <Image
                    src={shot.src}
                    alt={shot.alt}
                    width={shot.width}
                    height={shot.height}
                    sizes="(max-width: 760px) 100vw, (max-width: 1080px) 50vw, 350px"
                    quality={82}
                  />
                </div>
                <figcaption className="mk-rule-caption">
                  {shot.caption}
                </figcaption>
              </figure>
            ))}
          </div>
        </article>

        <article className="mk-story is-flip">
          <div className="mk-story-copy">
            <span className="mk-story-kicker">
              <b>03</b> Run &amp; learn
            </span>
            <h3 className="mk-story-title">
              Help where they are. Proof of what they finished.
            </h3>
            <p className="mk-story-text">
              Published guides appear in a floating Help launcher, suggested by
              the route the visitor is on. Every publish is an immutable
              version, rollback is one click, and results are counted per step
              and per version that served it.
            </p>
            <ul className="mk-story-list">
              <li>Route-aware Help launcher with guides that open in place.</li>
              <li>Append-only versions and instant rollback.</li>
              <li>
                Per-version funnels split by automatic, manual and Help starts.
              </li>
            </ul>
          </div>
          <div className="mk-story-visual">
            <Shot
              src="/marketing/help-launcher.jpg"
              width={1800}
              height={1054}
              sizes="(max-width: 900px) 100vw, 620px"
              alt="The Mavcue Help launcher open inside the Acme Studio demo workspace, suggesting the Activation tour for this page"
              caption="The live Help launcher on /demo: one guide suggested for this route, the rest of the catalog one click away."
            />
          </div>
        </article>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------- compare */

type TickValue = "yes" | "no" | "dash";

function Tick({ value }: { value: TickValue }) {
  if (value === "dash") {
    return <span style={{ color: "var(--mk-soft)" }}>—</span>;
  }

  return (
    <span className="mk-compare-col">
      <span
        aria-hidden
        style={{ color: value === "yes" ? "var(--mk-brand)" : "var(--mk-soft)" }}
      >
        {value === "yes" ? "✓" : "✕"}
      </span>
      <span className="mk-lbl">{value === "yes" ? "Yes" : "No"}</span>
    </span>
  );
}

const compareRows: Array<[string, TickValue, TickValue, TickValue]> = [
  ["Runs inside your app", "yes", "no", "no"],
  ["Completes on real actions", "yes", "no", "no"],
  ["Survives reloads and route changes", "yes", "no", "dash"],
  ["Pauses on back, never replays", "yes", "no", "dash"],
  ["Preview the draft before publish", "yes", "no", "dash"],
  ["Per-version completion funnels", "yes", "no", "no"],
];

export function Compare() {
  return (
    <section id="compare" className="mk-section mk-section-tight">
      <div className="mk-wrap">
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
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- proof */

export function Proof() {
  return (
    <section id="proof" className="mk-section mk-proof-section">
      <div className="mk-wrap">
        <div className="mk-proof">
          <div className="mk-proof-copy">
            <span className="mk-eyebrow">
              <span className="mk-eyebrow-dot" /> Built in-house
            </span>
            <h2 className="mk-h2">
              We run Mavcue&rsquo;s onboarding{" "}
              <span className="mk-accent">with Mavcue.</span>
            </h2>
            <p className="mk-lead">
              The tour in the preview above is the real{" "}
              <strong>Activation tour</strong> from our own{" "}
              <strong>Marketing Site</strong> project. It is edited in the same
              dashboard, published as an immutable version, and served in that
              preview on <code>@mavcue/sdk</code> {sdkVersion} — the same
              delivery API and runtime a customer runs.
            </p>

            <blockquote className="mk-founder-quote">
              &ldquo;If onboarding is our pitch, our own product should be the
              first proof. Every guide we ship — including the one you can click
              through above — is built, published and measured in Mavcue.&rdquo;
            </blockquote>

            <div className="mk-founder">
              <Image
                src="/me.jpg"
                alt="Dichan Shrestha"
                width={38}
                height={38}
                className="mk-founder-avatar"
              />
              <span className="mk-founder-meta">
                <b>Dichan Shrestha</b>
                <span>Founder, Mavcue</span>
              </span>
            </div>

            <div className="mk-proof-actions">
              <a href="#demo" className="mk-btn mk-btn-light">
                Replay the live preview
              </a>
              <Link href="/login" className="mk-btn mk-btn-dark">
                Start free <span aria-hidden>→</span>
              </Link>
            </div>
          </div>

          <div className="mk-proof-visual">
            <Shot
              src="/marketing/proof-project.jpg"
              width={1800}
              height={750}
              sizes="(max-width: 1024px) 100vw, 620px"
              alt="The Marketing Site project in the Mavcue dashboard, setup complete with three live tours"
              caption="Our Marketing Site project in the dashboard: setup complete, three guides live."
            />
            <div className="mk-proof-facts">
              <div>
                <span>Guides live</span>
                <b>3</b>
              </div>
              <div>
                <span>Steps in this tour</span>
                <b>3</b>
              </div>
              <div>
                <span>Runtime</span>
                <b>@mavcue/sdk {sdkVersion}</b>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ faq */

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
    q: "How do people start a tour?",
    a: "Three ways: automatically when a matching published guide is eligible, explicitly with handle.start(flowId), or from the in-app Help launcher. The launcher suggests guides by the current route, and manual or Help starts are attributed separately in analytics.",
  },
  {
    q: "Can someone replay a guide?",
    a: "Yes. A completed or dismissed guide can be started again as a fresh run with fresh events. Manual start never interrupts another guide that is already on screen.",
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
            <div>
              <span className="mk-eyebrow">
                <span className="mk-eyebrow-dot" /> FAQ
              </span>
              <h2 className="mk-h2">Questions, answered.</h2>
              <p className="mk-lead" style={{ marginTop: 14, maxWidth: 320 }}>
                The SDK reference inside the dashboard covers every option and
                endpoint.
              </p>
            </div>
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
        <h2>
          Onboard them like{" "}
          <span className="mk-accent">you mean it.</span>
        </h2>
        <p>
          Pick a real element, choose what finishing looks like, and publish a
          tour that can tell the difference.
        </p>
        <div className="mk-hero-cta">
          <Link href="/login" className="mk-btn mk-btn-dark">
            Start free <span aria-hidden>→</span>
          </Link>
          <a href="#demo" className="mk-btn mk-btn-light">
            Try the live demo
          </a>
        </div>
        <p className="mk-note">
          {trialLabel}, no card required. Then {monthlyPriceLabel} a month, one
          plan, no seat minimum.
        </p>
      </div>
    </section>
  );
}

/* --------------------------------------------------------------- footer */

const docLinks = [
  {
    label: "SDK reference",
    href: "https://github.com/DichanShrestha/unfold/blob/main/packages/sdk/README.md",
  },
  {
    label: "Architecture",
    href: "https://github.com/DichanShrestha/unfold/blob/main/docs/architecture.md",
  },
  {
    label: "Testing",
    href: "https://github.com/DichanShrestha/unfold/blob/main/docs/testing.md",
  },
  {
    label: "Risks & decisions",
    href: "https://github.com/DichanShrestha/unfold/blob/main/docs/risks.md",
  },
];

export function Footer() {
  return (
    <footer className="mk-footer">
      <div className="mk-wrap">
        <div className="mk-footer-grid">
          <div>
            <span className="mk-brand" style={{ fontSize: 17 }}>
              <span>Mavcue</span>
            </span>
            <p
              style={{
                marginTop: 10,
                maxWidth: 260,
                fontSize: 13,
                lineHeight: 1.6,
                color: "var(--mk-muted)",
              }}
            >
              Product onboarding that proves activation, built on a runtime you
              can read in an afternoon.
            </p>
          </div>
          <div>
            <h3>Product</h3>
            <ul>
              <li>
                <Link href="/#demo">Live demo</Link>
              </li>
              <li>
                <Link href="/#features">Features</Link>
              </li>
              <li>
                <Link href="/#proof">Built in-house</Link>
              </li>
              <li>
                <Link href="/#compare">Compare</Link>
              </li>
              <li>
                <Link href="/pricing">Pricing</Link>
              </li>
              <li>
                <Link href="/#faq">FAQ</Link>
              </li>
            </ul>
          </div>
          <div>
            <h3>Developers</h3>
            <ul>
              <li>
                <Link href="/login">Dashboard</Link>
              </li>
              <li>
                <Link href="/#demo">Live demo</Link>
              </li>
              <li>
                <a
                  href="https://github.com/DichanShrestha/unfold"
                  target="_blank"
                  rel="noreferrer"
                >
                  GitHub
                </a>
              </li>
            </ul>
          </div>
          <div>
            <h3>Docs</h3>
            <ul>
              {docLinks.map((link) => (
                <li key={link.label}>
                  <a href={link.href} target="_blank" rel="noreferrer">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mk-footer-note">
          <span>© Mavcue. Built with its own runtime.</span>
          <span className="mk-mono">
            no extension · anonymous by default · versioned
          </span>
        </div>
      </div>
    </footer>
  );
}
