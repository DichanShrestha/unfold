# ADR 0008 — Picker sessions are fragment capabilities, not postMessage

**Status:** Accepted (Milestone 2)

## Context

ADR 0002 decided that the dashboard opens the customer's app and the picker
reports back over `postMessage`. While building the M2 slice we found three
problems with that transport:

1. `postMessage` only reaches `window.opener` when the app is opened as a popup.
   The dashboard currently redirects the whole tab (same tab, no popup
   blockers, works on mobile), so there is no opener to talk to.
2. Validating "the dashboard" from the customer page means trusting a window
   reference we may not have, and every message needs origin + schema checks on
   both ends anyway.
3. A session id in the query string is a bearer token, and query strings leak
   through `Referer` headers and server access logs of the customer's app.

## Decision

The session id is a **capability** handed to the customer app, and the app calls
the dashboard's picker API directly:

- `POST /dashboard/projects/[id]` (Server Action) mints a `PickerSession` row:
  random `id`, one environment, one draft flow, the demo origin, the dashboard
  origin, and a 30-minute expiry.
- The browser is redirected to
  `<demo>/#onboarding_picker=<id>&dashboard_origin=<origin>`. The fragment is
  never sent in `Referer` or access logs; the app reads it client-side.
- `GET /api/picker/sessions/:id` validates the session and returns its scope
  (project name, environment, draft flow). `POST …/selection` stores one
  selection on the draft flow and consumes the session in the same transaction.
- CORS is granted only to the exact demo origin recorded at creation, with
  `credentials: "omit"` — the session id is the only credential. The dashboard
  cookie is never exposed to the customer origin.
- An unknown, used, or expired session returns `404` with the request origin
  reflected so the picker can show a readable message; a *valid* session used
  from another origin still gets an opaque `403`.
- The demo remembers the capability in `sessionStorage` for the same 30 minutes,
  so a full-page navigation on the customer site resumes the pick. It is cleared
  on save or explicit close.

## Consequences

- No `window.opener`, no popup window, and no postMessage origin dance.
- The token travels in the fragment, so third-party assets and logs do not see
  it. It is still visible in the customer's own history and devtools.
- The picker writes nothing to the dashboard database itself; only the
  dashboard's authenticated API does.
- A stale capability in `sessionStorage` can only produce a `404`, never a
  write, and expires with the server row.
