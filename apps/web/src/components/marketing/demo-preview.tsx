"use client";

import { useRef, useState } from "react";

/**
 * The live demo, embedded straight on the landing page after the hero.
 *
 * The iframe is the real `/demo` workspace running the published guide on
 * `@mavcue/sdk`; the two buttons only post messages into that frame, so the
 * landing page never re-implements the runtime.
 */
export function DemoPreview({ host }: { host: string }) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState(false);

  function send(action: "replay" | "open-help") {
    const frame = frameRef.current;

    if (!frame?.contentWindow) {
      return;
    }

    frame.contentWindow.postMessage(
      { type: "mavcue-demo", action },
      window.location.origin,
    );
  }

  return (
    <section
      id="demo"
      className="mk-section mk-section-demo"
      aria-labelledby="mk-demo-title"
    >
      <div className="mk-wrap">
        <div className="mk-head">
          <div>
            <span className="mk-eyebrow">
              <span className="mk-eyebrow-dot" /> Live preview
            </span>
            <h2 id="mk-demo-title" className="mk-h2">
              Try a real Mavcue guide.{" "}
              <span className="mk-accent">Right here.</span>
            </h2>
          </div>
          <p className="mk-lead">
            This is the actual workspace, not a video: open New project, save the
            form, and land on Integrations. Every step advances on the real
            action, powered by the same SDK you install in your app.
          </p>
        </div>

        <div className="mk-demo-frame">
          <div className="mk-demo-bar">
            <span className="mk-demo-dots" aria-hidden>
              <i />
              <i />
              <i />
            </span>
            <span className="mk-demo-url">
              <span className="mk-demo-lock" aria-hidden>
                ●
              </span>
              {host}/demo
            </span>
            <div className="mk-demo-actions">
              <button
                type="button"
                className="mk-demo-btn"
                onClick={() => send("replay")}
                disabled={!loaded}
              >
                <span aria-hidden>↺</span> Replay guide
              </button>
              <button
                type="button"
                className="mk-demo-btn mk-demo-btn-strong"
                onClick={() => send("open-help")}
                disabled={!loaded}
              >
                <span aria-hidden>?</span> Open Help
              </button>
            </div>
          </div>

          <div className="mk-demo-viewport">
            <iframe
              ref={frameRef}
              src="/demo?embed=1"
              title="Mavcue live demo — Acme Studio workspace"
              loading="lazy"
              onLoad={() => setLoaded(true)}
            />
            {!loaded ? (
              <div className="mk-demo-loading" aria-hidden>
                Loading the live workspace…
              </div>
            ) : null}
          </div>

          <div className="mk-demo-foot">
            <span className="mk-demo-live">
              <i aria-hidden /> Live runtime, not a recording
            </span>
            <ol className="mk-demo-steps">
              <li>
                <b>01</b> Click New project
              </li>
              <li>
                <b>02</b> Save the form
              </li>
              <li>
                <b>03</b> Reach Integrations
              </li>
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
