# Testing the authenticated app locally

## Why this exists

Google refuses OAuth inside embedded and automation browsers ("This browser or
app may not be secure"), so the agent's in-app browser cannot complete sign-in.
Rather than fake auth or weaken the product's Google-only rule (ADR 0007), there
is one local-only seam: a route that signs in a single pre-created account and
sets real Supabase cookies.

## Setup (once)

1. **Supabase → Authentication → Users → Add user.** Use a dedicated address such
   as `dev@example.com`, set a password, and tick **Auto Confirm User**.
2. Add to `apps/web/.env`:

   ```bash
   ALLOW_DEV_AUTH="true"
   DEV_AUTH_EMAIL="dev@example.com"
   DEV_AUTH_PASSWORD="…"
   ```

3. Restart `npm run dev`.

## Use

```bash
curl -i -X POST http://localhost:3000/api/dev/session
# 200 {"ok":true,"userId":"…","email":"dev@example.com"}
```

The response sets the same `sb-<ref>-auth-token` cookies a Google sign-in would,
so `http://localhost:3000/dashboard` is now authenticated in that browser
profile. From the agent's side this is what makes `/onboarding`,
`/dashboard` and project pages drivable in the in-app browser.

## Safety

The route returns `404` unless **all** of these hold:

- `NODE_ENV !== "production"`
- `ALLOW_DEV_AUTH === "true"`
- `DEV_AUTH_EMAIL` and `DEV_AUTH_PASSWORD` are set

It accepts no input, so it can only ever sign in that one account, and it adds
no UI. The product itself still offers Google and only Google. Keep these
variables out of deployed environments; `.env*` is git-ignored.

## Picker checks (Milestone 2)

### Automated

```bash
npm run verify:picker
```

Seeds one account, project and draft flow, then asserts against the real
database: session scope (project, development environment, `First tour`), the
fragment handoff, flow reuse, expiry, single use, refusal for a non-member, and
the ranked selector fallback (`resolveTarget`). It deletes its rows afterwards.

`npm run verify:isolation` still covers the tenant boundary underneath it.

### In a real browser

Run both apps, open a project, and use **Open picker in demo**:

```bash
npm run dev        # dashboard on :3000
npm run dev:demo   # Acme Studio on :3001
```

- Hover: the element is highlighted and the preview shows the best selector
  (`[data-tour="create-project"]` on the demo dashboard).
- Click: the overlay shows `Saving…`, then `Target saved · step N`, and the
  project page's **Draft tour** lists the step with its health label.
- Reusing a consumed link shows "This picker session is invalid, used, or has
  expired." instead of failing silently.
- Opening `http://localhost:3001/` without a session injects nothing.
- Navigating the picker tab to another full-page route (for example
  `/projects/new`) keeps the overlay, because the capability is kept in
  `sessionStorage` until save or close.

For API behaviour, a valid origin gets `200`/`201`, another origin gets `403`
without `Access-Control-Allow-Origin`, an invalid body gets `422`, and a
consumed session gets a readable `404`. These were verified by hand with `curl`;
`verify:picker` covers the same rules at the data layer.

## Later

Replace the dev seam with a proper Playwright login (service-role-created
session or storage-state) when there is an E2E suite.
