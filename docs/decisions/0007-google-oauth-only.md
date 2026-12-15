# ADR 0007 — Google OAuth is the only sign-in method

**Status:** Accepted

## Context

Milestone 1 first shipped email + password with Supabase's confirmation email.
That added three problems we do not need:

- The project has `mailer_autoconfirm: false`, so no account can sign in until a
  confirmation link is opened. Automated and manual verification both stall.
- Transactional email becomes our problem (SMTP, deliverability, rate limits).
- Password reset, minimum-length policy and breach checks are all surface area
  for a tool whose first users are our own team.

Google OAuth removes all of it: Supabase handles the consent screen, the account
is verified by Google, and we never see a credential.

## Decision

`/login` offers exactly one action: **Continue with Google**.

- `signInWithGoogle` (Server Action) checks `GET /auth/v1/settings` and refuses
  with a readable message when the Google provider is off, instead of sending
  the user to Supabase's raw JSON error page.
- Otherwise it calls `signInWithOAuth({ provider: "google" })`, which stores the
  PKCE verifier in a cookie and returns the authorize URL.
- `/auth/callback` exchanges the returned `code` for a cookie session via
  `exchangeCodeForSession`, then redirects to `/dashboard`.
- No password is collected, stored, reset, or validated anywhere. No Google
  access or refresh token is persisted in our database.
- Identity is the Google-verified email plus Google's `full_name` metadata,
  mirrored into `users`.

## Consequences

- Zero password UI, zero reset flow, zero email deliverability work.
- The Google provider must be configured in both Google Cloud (OAuth client,
  authorized redirect `https://<ref>.supabase.co/auth/v1/callback`) and Supabase
  (Providers → Google, allowed redirect `/auth/callback`). Until then sign-in
  shows an explicit "not enabled" message.
- Users without a Google account cannot sign in. If that becomes a problem, the
  fix is another provider, not a return to passwords.
- Session lifetimes and CORS belong to Supabase Auth; our code only verifies
  claims and enforces tenancy.
