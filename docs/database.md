# Database setup status

## Current state

| Item | Status |
| --- | --- |
| Supabase project linked (via connection string) | ✅ Reachable |
| Migrations applied to Supabase | ✅ `20261215033804_init`, `20261215034901_m1_accounts_projects`, `20261215041545_m2_picker_sessions`, `20261215060000_m4_analytics_active_version`, `20261215120000_m6_completion_route`, `20261215140000_m7_preview_sessions`, `20261216072613_m8_billing`, `20261217190000_m8_auto_trial` |
| Prisma client generation | ✅ `7.10.1`, output in `apps/web/src/generated/prisma` |
| Health check against live DB | ✅ `GET /api/health` → `200`, 16/16 tables |
| Isolation check (`npm run verify:isolation`) | ✅ Passing against Supabase |
| Supabase CLI linked | ❌ Not installed; schema changes ran through Prisma CLI |
| CI `migrate deploy` | ❌ Not wired yet |

The linked project runs PostgreSQL 17.12. Its connection string uses the
**session pooler** (port 5432) for both migrations and runtime traffic, which is
acceptable for local work but should be split before a serverless deploy.

## Local setup (offline)

```bash
createdb onboarding_builder_dev

cat > apps/web/.env <<'EOF'
DATABASE_URL="postgresql://dichan@localhost:5432/onboarding_builder_dev"
DIRECT_URL="postgresql://dichan@localhost:5432/onboarding_builder_dev"
EOF

npm run db:migrate -- --name init
npm run dev
curl http://localhost:3000/api/health
```

## Supabase setup

1. Copy the connection strings from **Project Settings → Database**:
   - Runtime (`DATABASE_URL`): transaction pooler, port `6543`,
     `?pgbouncer=true&sslmode=require`.
   - Migrations (`DIRECT_URL`): session pooler, port `5432` (or direct when
     IPv6 is available), `sslmode=require`.
2. Copy the **publishable** key (or the legacy anon key) into
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Never use the service-role key.
3. Apply migrations from a machine that can reach the database:
   `npm run db:deploy`.
4. Confirm `GET /api/health` returns `200` with `tables: 12`.
5. Run `npm run verify:isolation` to confirm tenant scoping still holds.
6. Enable the Google provider (the only sign-in method, ADR 0007):
   - Google Cloud Console → OAuth client (Web); authorized redirect URI
     `https://<ref>.supabase.co/auth/v1/callback`.
   - Supabase → Authentication → Providers → Google: paste the Client ID and
     Client secret.
   - Supabase → Authentication → URL Configuration: site URL
     `http://localhost:3000`, redirect allow-list
     `http://localhost:3000/auth/callback`.
   - Verify with `curl "$NEXT_PUBLIC_SUPABASE_URL/auth/v1/settings" -H "apikey:
     $KEY"` — it must report `"google":true`. Until then the login button shows
     "Google sign-in is not enabled for this Supabase project" instead of
     bouncing to Supabase's JSON error page.

Until `DIRECT_URL` is set, the Prisma CLI falls back to `DATABASE_URL`, which is
why migrations work today over the session pooler.

## Schema through Milestone 8

- `users` (id = Supabase `sub`) → `memberships` → `organizations`
- `organizations` → `projects` → `environments`; `organizations.trial_ends_at`
  holds the automatic cardless trial started at workspace creation (migration
  `20261217190000_m8_auto_trial`, which backfills existing workspaces from
  their creation date).
- `projects` → `flows` → `flow_steps` (draft) / `flow_versions` (snapshots).
  `flows.description` holds the optional 280-character summary edited in the
  flow editor and copied into snapshots for the Help launcher catalog.
  A step carries its copy, placement, target, navigation and completion rule
  (`completion_type`, `completion_event`, `completion_route`).
- `environments` → `end_users` (anonymous id, optional external id, traits)
- `picker_sessions` → one environment, project, flow and dashboard
  origin, with `expires_at` and `consumed_at` revocation for the short-lived
  multi-step picker capability (migration `20261215041545_m2_picker_sessions`)
- `preview_sessions` → one project and draft flow, the demo origin that may
  read it, and a 15-minute `expires_at`. Unlike picker sessions it is reusable
  and has no `consumed_at`; it grants no write and never creates a version
  (migration `20261215140000_m7_preview_sessions`). `expires_at` is indexed for
  a future retention sweep.
- `flow_versions` → append-only published snapshots. The delivery API reads the
  flow's active snapshot (`flows.active_version_id`), falling back to the
  newest valid row; drafts never reach a customer.
- `environments.allowed_origins` → exact browser origins allowed to load that
  environment's flows (edited from the project page).
- `flow_runs` → one row per visit, keyed by the client-generated run id, with
  environment/project/flow/version, anonymous id, status, current step,
  `start_source` (`automatic` default, `manual`, `launcher` from migration
  `20261219090000_m10_run_start_source`), `started_at`, `last_seen_at`,
  `completed_at`.
- `flow_events` → the event stream. `event_key` is unique, so retries are
  idempotent; each row carries flow/version, optional step, route, name,
  anonymous id, and `occurred_at`/`received_at`. Launcher selections appear as
  `guide_selected` on the run; runtime events may carry a source in metadata.
- `launcher_events` → launcher-open telemetry from
  `POST /api/sdk/launcher-events`: environment/project, name, optional route,
  `occurred_at`, `received_at`, unique `event_key` (migration
  `20261219100000_m11_launcher_events`). No flow or run id, so opens never
  inflate the flow funnel.
- `billing_customers` → one Dodo customer per organization, unique on both
  `organization_id` and `dodo_customer_id` (migration
  `20261216072613_m8_billing`).
- `subscriptions` → one row per organization with the Dodo subscription id,
  product id, status (`PENDING` … `EXPIRED`), price in minor units, currency,
  trial end, current period end and the cancellation flag. Dodo is the source
  of truth once a row exists; rows are written by webhook or checkout-return
  sync only. The workspace's automatic cardless trial lives on
  `organizations.trial_ends_at` instead of this table.
- `billing_events` → webhook id (primary key), type and workspace, written
  after the state change succeeds so a failed delivery can be retried. This is
  the audit trail that lets `subscriptions` stay one row per workspace.

Milestone 5 added no migration: the builder edits existing `flows` and
`flow_steps` columns, and `flow_versions` stays append-only.

Migration `20261215120000_m6_completion_route` adds the nullable
`flow_steps.completion_route` column used by `route_reached` steps. The rule is
copied into new snapshots; existing versions keep the definition they were
published with, so nothing is rewritten.

Migration `20261215140000_m7_preview_sessions` adds `preview_sessions` with
foreign keys to `projects` and `flows` (cascade on delete, like the rest of the
authoring tree). It is authoring metadata: delivery never reads it.

Migration `20261216072613_m8_billing` adds the `SubscriptionStatus` enum and
the three billing tables, all cascading from `organizations`. No card data is
stored, and deleting a workspace removes its billing mirror (the Dodo customer
is left for the merchant to archive).

Migration `20261215060000_m4_analytics_active_version` added
`flows.active_version_id` (unique, `ON DELETE SET NULL`), `flow_runs`,
`flow_events`, their indexes, and a backfill that points every already-published
flow at its newest snapshot. Milestone 4 added no other schema change; ingestion
reuses `end_users` for the anonymous visitor's `last_seen_at`.

`end_users` is unique on `[environment_id, anonymous_id]` and
`[environment_id, external_id]`, so the same opaque external id can exist in two
environments without colliding.

Not modelled yet, by design: audience/segment targeting, per-run version
pinning, a retention/rollup policy for `flow_runs`, `flow_events` and
`preview_sessions`, theming, invoices and plan history. Each is added by the
milestone that needs it.

Deleting an organization cascades through projects, flows, environments, runs
and events, so the verification scripts can clean up seeded data with one
delete.

## Notes

- Prisma 7 does not auto-load `.env`; `prisma.config.ts` imports
  `dotenv/config`.
- `migrate dev` no longer runs `generate`, so `predev`, `prebuild` and
  `pretypecheck` do it.
- The app creates its Prisma client lazily with `@prisma/adapter-pg`, which
  keeps `next build` independent of a live database.
