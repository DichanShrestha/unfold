"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const PREVIEW_KEY = "onboarding:preview";
const PREVIEW_HASH_KEY = "onboarding_preview";

/**
 * Boots the published-flow runtime for the demo workspace. Without a project
 * key nothing is injected, so the workspace behaves exactly like a normal app.
 *
 * The runtime is deliberately disabled while a picker or preview session is
 * active: the picker, a preview and the live tour must never fight over the
 * same page.
 *
 * A preview arrives as `#onboarding_preview=<token>`. The token is moved to
 * sessionStorage so client-side navigation and reloads keep previewing, and a
 * banner makes it obvious that this is a draft, not the published tour.
 */
export function RuntimeBridge() {
  const router = useRouter();
  const projectKey = process.env.NEXT_PUBLIC_ONBOARDING_KEY;
  const apiOrigin =
    process.env.NEXT_PUBLIC_ONBOARDING_API_ORIGIN ?? "http://localhost:3000";
  const [preview, setPreview] = useState<{ token: string | null } | null>(null);
  const previewToken = preview?.token ?? null;

  useEffect(() => {
    let token: string | null = null;
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const fromHash = hash.get(PREVIEW_HASH_KEY);

    try {
      if (fromHash) {
        window.sessionStorage.setItem(PREVIEW_KEY, fromHash);
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}${window.location.search}`,
        );
        token = fromHash;
      } else {
        token = window.sessionStorage.getItem(PREVIEW_KEY);
      }
    } catch {
      // Storage can be blocked; the hash still works for this page load.
      token = fromHash;
    }

    // Adopting the capability after mount keeps server and client output
    // identical, which is why this is a state update in an effect. `null` means
    // "not resolved yet", so the runtime below never starts a *live* tour in a
    // preview tab before the token is known.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPreview({ token });
  }, []);

  useEffect(() => {
    if (!preview) {
      return;
    }

    if (!apiOrigin) {
      return;
    }

    if (!previewToken && !projectKey) {
      return;
    }

    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));

    if (hash.has("onboarding_picker")) {
      return;
    }

    try {
      if (window.sessionStorage.getItem("onboarding:picker")) {
        return;
      }
    } catch {
      // Storage can be blocked; without a picker session this is fine.
    }

    let handle: { destroy: () => void } | null = null;
    let cancelled = false;

    void import("@onboarding/runtime")
      .then(({ startRuntime }) => {
        if (cancelled) return;

        handle = startRuntime({
          apiOrigin,
          ...(previewToken
            ? { preview: { token: previewToken } }
            : { projectKey }),
          navigate: (path) => router.push(path),
          prefetch: (path) => router.prefetch(path),
          onEvent: (event) => {
            console.debug("[onboarding]", event);
          },
        });
      })
      .catch((error: unknown) => {
        console.error("[onboarding] could not start the runtime", error);
      });

    return () => {
      cancelled = true;
      handle?.destroy();
    };
  }, [projectKey, apiOrigin, preview, previewToken, router]);

  if (!previewToken) {
    return null;
  }

  return (
    <div
      role="status"
      className="fixed bottom-4 right-4 z-40 flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-xl border border-amber-600/25 bg-amber-50 px-3.5 py-2 text-[11px] text-amber-900 shadow-lg"
    >
      <span>
        <span className="font-semibold uppercase tracking-[0.08em]">
          Preview
        </span>{" "}
        · draft, not the published tour. Analytics are off.
      </span>
      <button
        type="button"
        onClick={() => {
          try {
            window.sessionStorage.removeItem(PREVIEW_KEY);
          } catch {
            // Nothing to clear.
          }
          window.location.reload();
        }}
        className="shrink-0 rounded-md border border-amber-700/25 bg-white px-2 py-1 font-medium transition-colors hover:bg-amber-100"
      >
        Exit
      </button>
    </div>
  );
}
