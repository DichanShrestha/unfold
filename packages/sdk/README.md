# @mavcue/sdk

Run Mavcue's published product tours inside your app, and let Mavcue's visual
picker point at your real elements.

- One install, no peer dependencies to wire up.
- Framework-agnostic: reads the DOM and `location.pathname`, nothing else.
- ~56 KB of code (18 KB gzipped) and one `zod` dependency.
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
      // Instant client-side transitions for steps that live on another route.
      navigate: (path) => router.push(path),
      prefetch: (path) => router.prefetch(path),
      onEvent: (event: RuntimeEvent) => {
        console.debug("[mavcue]", event.name, event.flowId);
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

## Options

| Option      | Type                                | Required | Notes |
| ----------- | ----------------------------------- | -------- | ----- |
| `apiOrigin` | `string`                            | yes      | Origin of your Mavcue dashboard. No trailing slash. |
| `projectKey`| `string`                            | yes\*    | Public environment key. Identifies the environment; it is not a secret and grants no write access. |
| `preview`   | `boolean`                           | no       | Adopt `#onboarding_preview` links. Default `true`. |
| `picker`    | `boolean`                           | no       | Adopt `#onboarding_picker` handoffs. Default `true`. |
| `onEvent`   | `(event: RuntimeEvent) => void`     | no       | Diagnostic hook: `flow_started`, `step_viewed`, `step_completed`, `step_skipped`, `flow_completed`, `flow_dismissed`, `flow_paused`, `flow_resumed`, `target_missing`. Never receives page content. |
| `navigate`  | `(path: string) => void \| Promise<void>` | no | Client-side router hook (for example Next.js `router.push`). Cross-route steps then transition without a full reload. |
| `prefetch`  | `(path: string) => void`            | no       | Preload hook (for example Next.js `router.prefetch`). Called for the next cross-route step while the current step is open. |
| `onPreview` | `(token: string \| null) => void`   | no       | Called once with the preview token, so you can render a "draft preview" banner. |
| `onPicker`  | `(outcome: "saved" \| "closed") => void` | no  | Called after each saved step (`"saved"`) and when the picker is closed (`"closed"`). |

\* `projectKey` may be omitted when the page carries a preview token.

`install` returns a handle:

```ts
const handle = install({ … });

handle.mode;          // "runtime" | "preview" | "picker" | "idle"
handle.previewToken;  // string | null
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

Both are deliberate states, not errors: the runtime stays quiet on the page.

## Content Security Policy

The SDK injects DOM nodes, inline positioning styles and one scoped `<style>`
element (`#mavcue-runtime-styles`) that is removed when the runtime is
destroyed. A strict `style-src` therefore needs `'unsafe-inline'` (or a hash
that you update with each SDK release); no CSS is loaded from the network and
no `<script>` is injected. Network access to your dashboard origin is also
required:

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
