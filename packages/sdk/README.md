# @mavcue/sdk

Run Mavcue's published product tours inside your app, let users open the
in-app Help launcher, and let Mavcue's visual picker point at your real
elements.

- One install, no peer dependencies to wire up.
- Framework-agnostic: reads the DOM and `location.pathname`, nothing else.
- A floating Help launcher for published guides, enabled by default in live
  mode, with contextual route suggestions and manual `start(flowId)`.
- ~92 KB of code (~27 KB gzipped) and one `zod` dependency.
- ESM, CommonJS and TypeScript declarations in the same package.
- Nothing is injected until you call it: a page with the SDK imported but not
  started is byte-for-byte unchanged.

## Install

```bash
npm install @mavcue/sdk
```

This package is browser-only. Importing it during server rendering is safe —
every entry point returns a no-op when `window` is missing — but starting it
belongs in an effect, after mount.

## Quick start

### React / Next.js (App Router)

```tsx
"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { install, type RuntimeEvent } from "@mavcue/sdk";

export function Mavcue() {
  const router = useRouter();

  useEffect(() => {
    const handle = install({
      apiOrigin: "https://app.mavcue.com",
      projectKey: process.env.NEXT_PUBLIC_MAVCUE_KEY,
      // Published guides automatically appear in a floating Help launcher.
      // Change it with launcher: { position, label, title } or disable with false.
      // Instant client-side transitions for steps that live on another route.
      navigate: (path) => router.push(path),
      prefetch: (path) => router.prefetch(path),
      onEvent: (event: RuntimeEvent) => {
        console.debug("[mavcue]", event.name, event.flowId, event.source);
      },
    });

    return () => handle.destroy();
  }, [router]);

  return null;
}
```

Render `<Mavcue />` once in your root layout. `install` boots the right thing
for the current URL:

| The URL or session             | What `install` starts                       |
| ------------------------------ | ------------------------------------------- |
| `#onboarding_picker=<id>` handoff | the visual element picker                |
| `#onboarding_preview=<token>`  | the draft, with analytics off               |
| anything else                  | your published tours                        |

The picker handoff is remembered in `sessionStorage`, so route changes and full
page loads in the middle of a picking session do not lose it. A session can save
several steps; the handoff is cleared only when the overlay is explicitly
closed.

In live mode (`mode === "runtime"`), `install` also injects the floating Help
launcher when a `projectKey` is present. Preview and picker modes never inject
it, and no launcher DOM or styles are added when `launcher: false` is passed.
The launcher is rendered in your page (never an iframe), so selecting a guide
can spotlight and scroll your real elements.

### Vanilla JavaScript

```html
<script type="module">
  import { install } from "@mavcue/sdk";

  install({
    apiOrigin: "https://app.mavcue.com",
    projectKey: "pk_live_…",
  });
</script>
```

With a bundler, the CommonJS build works the same way:

```js
const { install } = require("@mavcue/sdk");
```

## Runtime only

If your app already owns the boot decision, skip `install` and drive the
runtime directly:

```ts
import { startRuntime } from "@mavcue/sdk";

const handle = startRuntime({
  apiOrigin: "https://app.mavcue.com",
  projectKey: "pk_live_…",
  onEvent: (event) => console.debug(event),
});

// Later, when the user logs out or the route changes:
handle.destroy();

// A tour paused by browser back/forward continues only when you say so:
handle.resume();

// A step waiting for a host event completes when you report it:
handle.track("project:created");
```

`track` is the same as dispatching an event:

```js
window.dispatchEvent(
  new CustomEvent("onboarding:event", { detail: { name: "project:created" } }),
);
```

## Picker only

The picker is normally launched from the dashboard, which opens your app with
`#onboarding_picker=<id>` and lets `install` take over. To own it yourself:

```ts
import { startPicker } from "@mavcue/sdk";

const picker = startPicker({
  dashboardOrigin: "https://app.mavcue.com",
  sessionId: "…", // from the handoff URL
  onSaved: ({ projectId, stepPosition }) => {
    console.log("step saved", projectId, stepPosition);
  },
  onClose: () => picker.destroy(),
});
```

The session id is a short-lived bearer capability (30 minutes). It is only
valid from the app origin recorded when the dashboard created it, and it can
append multiple steps while active. Inside the overlay, use **Pick** to select
elements or parent sections, **Interact** to click through to your app, the
route box/**Reload**/**Back** to move around, and **Save step**/**Pick another**
to keep building the draft. **Close** ends the session.

## Preview only

```ts
import { startRuntime } from "@mavcue/sdk";

startRuntime({
  apiOrigin: "https://app.mavcue.com",
  preview: { token: "…" }, // from #onboarding_preview=<token>
});
```

A preview fetches the draft, never reports analytics, and keeps its resume
state separate from a real run, so previewing cannot complete a live tour. The
token is moved to `sessionStorage` for the tab and removed from the address bar,
so reloads keep previewing without leaving the capability in a shareable URL.

## In-app help launcher and manual starts

The launcher is a compact, keyboard-accessible floating **Help** button with a
panel headed **"What would you like help with?"**. It fetches the lightweight
guide catalog from `/api/sdk/catalog` and renders published guides in the
customer's current environment. Each entry shows the tour's title, short
description (if set in the dashboard editor), step count and estimated
duration. It uses suggestions first, then the rest of the catalog:

- Guides whose published step routes match the current path appear under
  **Suggested for this page**; unmatched guides stay available under **More
  guides** / **All guides**.
- Route matching reuses the published route rules (`exact`, `prefix`, `glob`)
  and normalization, and supports guides with steps on multiple routes.
- Suggestions update on client-side navigation while the panel is open (DOM
  mutations, the Navigation API, `popstate` and a light polling fallback).
- A route with no matching guide still shows the full catalog with a clear
  note. Selecting a guide closes the panel before the tour renders.
- Escape closes the panel and returns focus to the Help button; Tab is trapped
  inside the open panel; arrow keys move through guide buttons.

### Launcher configuration

```ts
install({
  apiOrigin: "https://app.mavcue.com",
  projectKey: "pk_live_…",
  launcher: {
    position: "bottom-left", // "bottom-right" (default) | "bottom-left" | "top-right" | "top-left"
    label: "Help",           // button text; default "Help"
    title: "What would you like help with?", // panel heading
  },
  onLauncherEvent: (event) => {
    // "launcher_opened" | "guide_selected"
    console.debug("[mavcue launcher]", event);
  },
});
```

Pass `launcher: false` to inject nothing. The launcher uses isolated
`mvl-`-prefixed classes and its own style element (`#mavcue-launcher-styles`),
a high `z-index` and safe-area-aware fixed positioning so it does not collide
with customer CSS or the runtime's step cards. On narrow screens the panel
becomes a full-width sheet that fits inside the viewport and respects
`prefers-reduced-motion`.

### Starting a guide manually

```ts
const handle = install({
  apiOrigin: "https://app.mavcue.com",
  projectKey: "pk_live_…",
});

const result = await handle.start(flowId);

if (result.ok) {
  // replayed: a fresh run was created after completion/dismissal
  // resumed: an in-progress run was resumed
  // alreadyRunning: this guide was already on screen
} else {
  switch (result.reason) {
    case "busy":
      // another guide is on screen: result.activeFlowId says which
      break;
    case "not_found":
      // missing, unpublished, or not delivered to this environment
      break;
    case "unavailable":
      // delivery is paused (billing or monthly usage limit)
      break;
    case "incompatible":
      // published definition uses a newer schema than this runtime
      break;
    case "wrong_route":
      // first step uses a dynamic route that cannot be navigated to safely
      break;
    case "preview_mode":
      // a preview tab cannot start a published guide
      break;
    case "not_ready":
    case "destroyed":
      break;
  }
}

handle.openLauncher();
handle.closeLauncher();
```

`start(flowId)` only accepts guides that this environment's delivery has
loaded, so a forged id from another project or an unpublished draft returns
`not_found`. Multi-route guides drive the host `navigate` hook (or fall back to
a full navigation) to reach their first step.

**Arbitration and replay rules:**

- Only one guide runs at a time. Starting a different guide while a tour is
  active or paused returns `{ ok: false, reason: "busy", activeFlowId }`; an
  active tour is never silently interrupted. Starting the same guide resumes
  it or reports `alreadyRunning`.
- Automatic starts are unchanged for eligible routes, except that they are
  paused while the launcher panel is open so route changes cannot pop a tour
  behind the help menu.
- A completed or dismissed guide never auto-restarts. Explicitly selecting it
  through the launcher or `start(flowId)` replays it as a **fresh run** with a
  new `runId` and fresh `flow_started` / step events, while all earlier
  analytics remain intact.
- Replaying does not create an automatic-start loop: after the fresh run
  completes or is dismissed, reloading the page still shows nothing.

### Catalog endpoint

The launcher reads `GET /api/sdk/catalog?key=<publicKey>` (exact allowed
`Origin` required, same CORS and entitlement/usage gate as flow delivery). It
returns only `flowId`, published `title`, optional `description`, `version`,
`stepCount`, deduplicated `routes`, `estimatedMinutes` and `publishedAt` —
never step bodies, selectors, candidates or target metadata. Drafts and
unpublished versions are excluded, and the response reflects publish and
unpublish immediately. When delivery is paused (`paused: "billing"` or
`"usage"`) the catalog returns an empty list with that reason.

### Analytics attribution

Runtime events now carry an optional `source: "automatic" | "manual" |
"launcher"` on `flow_started` and on the run's other queued events. Launcher
selections also emit `guide_selected` on the run, and opening the launcher is
counted separately (outside the flow funnel) via `/api/sdk/launcher-events`.
The dashboard funnel shows starts split by **auto**, **manual** and **Help**
(launcher) while preserving the existing started/completed/dismissed counts and
all pre-existing analytics contracts. Older SDKs that omit `source` continue
to validate and are treated as automatic.

## Options

| Option      | Type                                | Required | Notes |
| ----------- | ----------------------------------- | -------- | ----- |
| `apiOrigin` | `string`                            | yes      | Origin of your Mavcue dashboard. No trailing slash. |
| `projectKey`| `string`                            | yes\*    | Public environment key. Identifies the environment; it is not a secret and grants no write access. |
| `preview`   | `boolean`                           | no       | Adopt `#onboarding_preview` links. Default `true`. |
| `picker`    | `boolean`                           | no       | Adopt `#onboarding_picker` handoffs. Default `true`. |
| `launcher`  | `boolean \| LauncherConfig`         | no       | Enabled by default in live mode. `false` injects nothing; object sets `position`, `label`, `title`. |
| `onLauncherEvent` | `(event: LauncherEvent) => void` | no    | Diagnostic hook for `launcher_opened` and `guide_selected`; never receives page content. |
| `onEvent`   | `(event: RuntimeEvent) => void`     | no       | Diagnostic hook: `flow_started`, `guide_selected`, `step_viewed`, `step_completed`, `step_skipped`, `flow_completed`, `flow_dismissed`, `flow_paused`, `flow_resumed`, `target_missing`; events carry `source` when known. Never receives page content. |
| `navigate`  | `(path: string) => void \| Promise<void>` | no | Client-side router hook (for example Next.js `router.push`). Cross-route steps then transition without a full reload. |
| `prefetch`  | `(path: string) => void`            | no       | Preload hook (for example Next.js `router.prefetch`). Called for the next cross-route step while the current step is open. |
| `onPreview` | `(token: string \| null) => void`   | no       | Called once with the preview token, so you can render a "draft preview" banner. |
| `onPicker`  | `(outcome: "saved" \| "closed") => void` | no  | Called after each saved step (`"saved"`) and when the picker is closed (`"closed"`). |
| `excludeRoutes` | `Array<string \| { pattern: string; match: "exact" \| "prefix" \| "glob" }>` | no | Routes where Mavcue stays completely absent. Strings are glob-matched against the pathname (`"/"`, `"/login"`, `"/blog/**"`); rule objects use the same `exact` / `prefix` / `glob` matching as route targets. |

\* `projectKey` may be omitted when the page carries a preview token.

### Keeping Mavcue off public routes

Most apps only want guides and the Help launcher in their signed-in product, not
on marketing, login or legal pages. Pass `excludeRoutes` to keep Mavcue
completely absent there:

```ts
install({
  apiOrigin: "https://app.mavcue.com",
  projectKey: "pk_live_…",
  excludeRoutes: [
    "/",
    "/login",
    "/blog/**",
    { pattern: "/legal", match: "prefix" },
  ],
});
```

While the current pathname matches an exclusion:

- the runtime does not fetch `/api/sdk/flows` and cannot start guides
  automatically or through `start(flowId)` (which returns
  `{ ok: false, reason: "excluded_route" }`);
- the Help launcher is not mounted, does not fetch `/api/sdk/catalog` and
  `openLauncher()` does nothing;
- any active tour step or paused pill is removed. If a tour was active when the
  user entered an excluded route, it is paused and can be resumed after leaving
  it.

The SDK watches client-side navigation (DOM mutations, the Navigation API,
`popstate` and a light polling fallback) while excluded, so entering an allowed
route restores the runtime and launcher, and routing back to an excluded page
hides them again. No fetches are made for excluded routes; flow/catalog loading
starts only after landing on an allowed route. Pass the same `excludeRoutes`
array to `startRuntime` when you drive the runtime directly.

`install` returns a handle:

```ts
const handle = install({ … });

handle.mode;          // "runtime" | "preview" | "picker" | "idle"
handle.previewToken;  // string | null
handle.start(flowId); // Promise<StartTourResult>; start/replay one published guide
handle.openLauncher();
handle.closeLauncher();
handle.destroy();     // removes everything it injected
```

Calling `install` twice destroys the previous instance first, so a React Strict
Mode double-effect cannot run two tours.

## Delivery rules your app will see

The SDK asks your dashboard for flows on load, and the answer depends on the
workspace plan:

- An empty list with `paused: "billing"` means the workspace has no active
  plan. The SDK logs `delivery is paused: this workspace has no active plan`.
- An empty list with `paused: "usage"` means the month's active-user limit was
  reached. Tours resume on the first of the next month.
- A visitor already in a tour keeps the steps they downloaded; nothing is torn
  down mid-tour.
- The launcher catalog follows the same rules: it returns an empty catalog
  with `paused` and a readable explanation instead of rendering an inline error.

Both are deliberate states, not errors: the runtime stays quiet on the page.

## Content Security Policy

The SDK injects DOM nodes, inline positioning styles and scoped `<style>`
elements (`#mavcue-runtime-styles` for the tour runtime and
`#mavcue-launcher-styles` for the Help launcher) that are removed when the
runtime or launcher is destroyed. A strict `style-src` therefore needs
`'unsafe-inline'` (or a hash that you update with each SDK release); no CSS is
loaded from the network and no `<script>` is injected. Network access to your
dashboard origin is also required:

```
connect-src https://app.mavcue.com
```

If you serve the dashboard from a different origin in staging, add that one
too. No scripts are loaded from the network: the SDK ships everything it runs.

## What the tour looks like

Every runtime instance uses the same small set of `mvc-`-prefixed classes:
a white rounded card with the flow name as an eyebrow, a `Step N of M` badge,
a slim progress bar and a focused title/body, plus Back/Next or the completion
hint. Each step's presentation settings control the look:

| Setting | Values | Default | Effect |
| --- | --- | --- | --- |
| `backdrop` | `none`, `soft`, `strong` | `soft` | Spotlight/scrim dimming around the target |
| `showArrow` | boolean | `true` | Arrow from the card toward the target |
| `showProgress` | boolean | `true` | Progress bar and `Step N of M` badge |
| `dismissible` | boolean | `true` | Close button and Escape-to-dismiss |
| `primaryActionLabel` / `secondaryActionLabel` | string | — | Override the Next/Finish or Back label |

Centered cards (welcome, missing target) use the same card styling and
backdrop variants. A paused run shows a small bottom-left pill with **Resume**,
and draft previews add a `Preview` badge. All animations respect
`prefers-reduced-motion`. The injected stylesheet is removed when
`handle.destroy()` runs.

## Browser support

Evergreen Chrome, Edge, Firefox and Safari (2022+). The package targets ES2020
and uses `ResizeObserver`, `MutationObserver`, `fetch` and `sessionStorage` —
all baseline in those browsers. `sessionStorage` access is wrapped, so private
mode or an embedded webview degrades to per-page-load sessions instead of
throwing.

## Troubleshooting

**No tours appear.** Check the browser console: the SDK names the reason
(`delivery is paused: …`, `install() needs a projectKey`, an origin mismatch) and
the request to `/api/sdk/flows` shows `403` when your origin is not on the
environment's allow-list. Add the exact origin, including scheme and port.

**A tour does not start on a route.** Steps match on the route you published
them for (`/`, `/projects/new`). The runtime watches DOM/navigation changes (with a
polling fallback), so client-side navigation is picked up, but a step will not
appear on a page it was not published for.

**No Help button appears.** The launcher is enabled by default only for a live
`install` with a `projectKey`; check that `launcher: false` was not passed,
that the current pathname is not matched by `excludeRoutes`, and that the
integration runs in `"runtime"` mode (preview and picker tabs never inject
it). If the button appears but the panel is empty, check
`/api/sdk/catalog` in the network tab: a `403` means the exact origin is not in
the environment allow-list, and an empty catalog may mean nothing is published
or delivery is paused for billing/usage.

**The launcher suggests the wrong guides.** Suggestions use the routes on
published steps. Edit a guide's step routes and publish a new version; the
catalog updates on the next open. Guides still appear under the full catalog
when no route matches.

**Back/forward pauses the tour.** That is intentional (ADR 0006): the run
resumes only via `handle.resume()` or the on-page Resume button, so a user is
never dragged through a tour they backed out of.

**`Cannot find module 'zod'`.** Your package manager skipped dependencies —
reinstall `@mavcue/sdk` with its dependencies (`npm install` without
`--no-optional`, or `npm ci`).

## Versioning

Semantic versioning. `install`'s options only ever grow; a removed or
re-typed option is a major version. The dashboard's delivery contract is
validated at runtime, so an older SDK keeps working when the dashboard adds
fields.

## License

MIT — see `LICENSE`. The license covers the `@mavcue/sdk` package only.
Mavcue's dashboard, backend and hosted services remain proprietary.
