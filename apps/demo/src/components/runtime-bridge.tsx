"use client";

import { useEffect } from "react";

/**
 * Boots the published-flow runtime for the demo workspace. Without a project
 * key nothing is injected, so the workspace behaves exactly like a normal app.
 *
 * The runtime is deliberately disabled while a picker session is active: the
 * picker and the tour must never fight over the same page.
 */
export function RuntimeBridge() {
  const projectKey = process.env.NEXT_PUBLIC_ONBOARDING_KEY;
  const apiOrigin =
    process.env.NEXT_PUBLIC_ONBOARDING_API_ORIGIN ?? "http://localhost:3000";

  useEffect(() => {
    if (!projectKey) {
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
          projectKey,
          apiOrigin,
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
  }, [projectKey, apiOrigin]);

  return null;
}
