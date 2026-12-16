"use client";

import { useEffect } from "react";

/**
 * Loads the SDK picker only when a picker session is active. Without a session
 * this renders nothing and injects nothing, so a normal customer session is
 * unaffected.
 *
 * The session is remembered in `sessionStorage` so a full-page navigation on
 * the customer's site does not silently end the pick. It expires with the
 * server-side session (30 minutes), survives saved steps, and is cleared only
 * on an explicit close.
 */

const STORAGE_KEY = "onboarding:picker";
const MAX_AGE_MS = 30 * 60 * 1000;

type Handoff = {
  sessionId: string;
  dashboardOrigin: string;
  savedAt: number;
};

function readHandoff(): Handoff | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<Handoff>;

    if (
      typeof parsed.sessionId !== "string" ||
      typeof parsed.dashboardOrigin !== "string" ||
      typeof parsed.savedAt !== "number" ||
      Date.now() - parsed.savedAt > MAX_AGE_MS
    ) {
      window.sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }

    return {
      sessionId: parsed.sessionId,
      dashboardOrigin: parsed.dashboardOrigin,
      savedAt: parsed.savedAt,
    };
  } catch {
    return null;
  }
}

function writeHandoff(handoff: Handoff) {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(handoff));
  } catch {
    // Storage can be blocked; the picker still works for this page.
  }
}

function clearHandoff() {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to clean up.
  }
}

/** Removes the bearer handoff from the address bar without adding history. */
function stripHandoffFromUrl() {
  const query = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));

  for (const key of ["onboarding_picker", "dashboard_origin"]) {
    query.delete(key);
    hash.delete(key);
  }

  const search = query.toString();
  const fragment = hash.toString();

  window.history.replaceState(
    null,
    "",
    `${window.location.pathname}${search ? `?${search}` : ""}${fragment ? `#${fragment}` : ""}`,
  );
}

export function PickerBridge() {
  useEffect(() => {
    // The dashboard hands the session over in the fragment, which browsers do
    // not forward in `Referer` or access logs. The query fallback keeps links
    // made before this change working.
    const hashParams = new URLSearchParams(
      window.location.hash.replace(/^#/, ""),
    );
    const params = hashParams.has("onboarding_picker")
      ? hashParams
      : new URLSearchParams(window.location.search);
    const sessionId = params.get("onboarding_picker");
    const dashboardOriginParam = params.get("dashboard_origin");

    let handoff: Handoff | null = null;

    if (sessionId) {
      handoff = {
        sessionId,
        dashboardOrigin: dashboardOriginParam ?? "http://localhost:3000",
        savedAt: Date.now(),
      };
      writeHandoff(handoff);
      stripHandoffFromUrl();
    } else {
      handoff = readHandoff();
    }

    if (!handoff) {
      return;
    }

    const { sessionId: activeSession, dashboardOrigin } = handoff;
    let handle: { destroy: () => void } | null = null;
    let cancelled = false;

    void import("@onboarding/picker")
      .then(({ startPicker }) => {
        if (cancelled) return;

        handle = startPicker({
          sessionId: activeSession,
          dashboardOrigin,
          onClose: clearHandoff,
        });
      })
      .catch((error: unknown) => {
        console.error("[picker] could not start", error);
      });

    return () => {
      cancelled = true;
      handle?.destroy();
    };
  }, []);

  return null;
}
