"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { install, type InstallHandle } from "@mavcue/sdk";

const DEMO_PROJECT_KEY =
  process.env.NEXT_PUBLIC_DEMO_PROJECT_KEY ?? "cmxo6q6fb0004a6bs3rup317b";
const DEMO_FLOW_ID =
  process.env.NEXT_PUBLIC_DEMO_FLOW_ID ?? "cmx0demoflow0001landing";

/**
 * A stable, non-resolving origin for the SDK's URL builder. Requests to it are
 * rewritten to the same-origin `/api/demo-sdk` bridge before they leave the
 * browser, so the public SDK still makes cross-origin-shaped requests.
 */
const DEMO_API_ORIGIN = "https://demo-api.mavcue.local";

let catalogPrefetch: Promise<unknown> | null = null;

function prefetchCatalog(fetcher: typeof fetch) {
  if (catalogPrefetch) return;
  catalogPrefetch = fetcher(
    `/api/demo-sdk/catalog?key=${encodeURIComponent(DEMO_PROJECT_KEY)}`,
  )
    .then((response) => response.json())
    .catch(() => {
      catalogPrefetch = null;
    });
}

type DemoMessage = {
  type?: string;
  action?: string;
};

/**
 * Boots the real published-tour runtime and Help launcher for the embedded
 * Acme workspace. Same code path a customer uses: one `install()` call.
 */
export function DemoRuntime() {
  const router = useRouter();
  const handleRef = useRef<InstallHandle | null>(null);

  useEffect(() => {
    const embedded = new URLSearchParams(window.location.search).has("embed");
    if (embedded) {
      document.querySelector(".demo-root")?.classList.add("is-embedded");
    }
    const nativeFetch = window.fetch.bind(window);
    const nativeBeacon = navigator.sendBeacon?.bind(navigator);

    const toBridge = (rawUrl: string) => {
      const prefix = `${DEMO_API_ORIGIN}/api/sdk/`;
      return rawUrl.startsWith(prefix)
        ? `${window.location.origin}/api/demo-sdk/${rawUrl.slice(prefix.length)}`
        : null;
    };

    window.fetch = ((input, init) => {
      const rawUrl =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.href
            : input.url;
      const rewritten = toBridge(rawUrl);
      return nativeFetch(rewritten ?? input, init);
    }) as typeof window.fetch;

    if (nativeBeacon) {
      navigator.sendBeacon = ((url: string | URL, data?: BodyInit | null) => {
        const rewritten = toBridge(
          typeof url === "string" ? url : url.toString(),
        );
        if (rewritten) {
          void nativeFetch(rewritten, {
            method: "POST",
            body: data ?? null,
            credentials: "omit",
            keepalive: true,
          }).catch(() => {});
          return true;
        }
        return nativeBeacon(url, data);
      }) as typeof navigator.sendBeacon;
    }

    prefetchCatalog(nativeFetch);

    let handle: InstallHandle | null = null;

    try {
      handle = install({
        apiOrigin: DEMO_API_ORIGIN,
        projectKey: DEMO_PROJECT_KEY,
        launcher: {
          position: "bottom-right",
          label: "Help",
          title: "What would you like help with?",
        },
        navigate: (path) => router.push(path),
        prefetch: (path) => router.prefetch(path),
        allowInFrame: embedded,
        onEvent: (event) => {
          if (process.env.NODE_ENV !== "production") {
            console.debug("[mavcue demo]", event);
          }
        },
      });
      handleRef.current = handle;
    } catch (error) {
      console.error("[mavcue demo] could not start the SDK", error);
    }

    function onMessage(event: MessageEvent<DemoMessage>) {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type !== "mavcue-demo") return;

      if (event.data.action === "replay") {
        // A fresh replay clears this guide's stored run and returns the
        // workspace to step one. Starting an active run again would otherwise
        // be a no-op inside the runtime.
        try {
          window.localStorage.removeItem(
            `onboarding:run:${DEMO_PROJECT_KEY}:${DEMO_FLOW_ID}`,
          );
        } catch {
          // Storage can be unavailable; the reload still restarts the tour.
        }
        // Hard navigation is deliberate: the whole guide lives inside the
        // workspace and replaying it must remount the SDK runtime from step 1.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/demo?embed=1");
        return;
      }

      if (event.data.action === "open-help") {
        handleRef.current?.openLauncher();
      }
    }

    window.addEventListener("message", onMessage);

    // In the landing-page preview, make the first step appear even for a
    // returning visitor whose earlier demo run was completed or dismissed.
    const ensureTour = window.setTimeout(() => {
      if (!embedded) return;
      if (document.querySelector(".mvc-card")) return;
      void handleRef.current?.start(DEMO_FLOW_ID);
    }, 1200);

    return () => {
      window.clearTimeout(ensureTour);
      window.removeEventListener("message", onMessage);
      handle?.destroy();
      document.querySelector(".demo-root")?.classList.remove("is-embedded");
      if (handleRef.current === handle) {
        handleRef.current = null;
      }
      window.fetch = nativeFetch;
      if (nativeBeacon) {
        navigator.sendBeacon = nativeBeacon;
      }
    };
  }, [router]);

  return null;
}
