# 0015 — One plan, billed by Dodo Payments, with a card-optional trial

**Status:** Accepted

## Context

Mavcue is leaving beta and needs a real price. The brief is one paid plan:
$29 a month after a 14-day free trial, every feature included, no tiers, no
add-ons. A limit is needed so a single workspace cannot run unbounded traffic
through a $29 plan, and the number has to appear on the pricing page rather
than in a contract.

The repository had no billing code, tables or environment variables. The
pricing page must not promise something the checkout does not do, and the trial
should not require a card if the payment provider allows it.

The trial starts automatically when the first workspace is created after a
sign-up: waiting for a checkout click left new workspaces paused by the
delivery gate, and asking for a card before the product could be tried broke
the promise on the pricing page. The workspace gets one 14-day trial, tracked
server-side on `organizations.trial_ends_at`; adding a payment method later
hands the remaining days to Dodo instead of starting a fresh trial.

## Decision

### The price is one constant

`apps/web/src/lib/pricing.ts` holds the plan name, the amount in minor units,
the currency, the trial length, the monthly active-user limit and the feature
list. The pricing page, the dashboard billing page, the checkout call and the
Dodo setup script all read it. A price change is one edit, not a search across
copy and configuration.

### Dodo Payments is the merchant of record

- Checkout is a hosted Dodo session created server-side
  (`POST /checkouts`) with `subscription_data.trial_period_days` set to the
  days left on the workspace trial (or `0` once it has ended), so a session
  cannot disagree with the page that sent the buyer there or grant a second
  trial.
- The product itself is created by `npm run billing:setup`
  (`scripts/setup-dodo-product.ts`) with the same price, a monthly billing
  cycle, and `trial_payment_method_optional: true`. That flag is Dodo's "Start
  the trial without a card" checkbox; the checkout API cannot set it per
  session.
- Managing or cancelling a subscription goes to Dodo's customer portal. This
  app never renders a card field and never stores payment details.
- Missing configuration is a supported state. No Dodo variable is read at
  build time; a build without keys succeeds, the pricing page still renders,
  and the dashboard shows the plan with the start button disabled and a
  sentence explaining why.

### Local state is a mirror, never a source of truth

Three tables:

- `billing_customers` — one Dodo customer per organization.
- `subscriptions` — one row per organization: status, price, currency, trial
  end, current period end, cancellation flag. A resubscribe replaces the row.
- `billing_events` — the webhook id (primary key), type and workspace, for
  idempotency and for spotting a missed delivery.

Only two things write a subscription:

1. A webhook whose Standard Webhooks signature verifies against the raw body,
   whose timestamp is within five minutes, and whose Dodo customer is already
   linked to a workspace. A metadata `organization_id` hint is checked against
   that customer, never trusted on its own.
2. The checkout return path, which fetches the subscription Dodo names in the
   URL and re-checks that its customer belongs to the signed-in workspace
   before mirroring it. This closes the gap between redirect and webhook.

The webhook id is recorded after the state change succeeds, so a retry of a
failed delivery is still processed; concurrent duplicates converge on the same
upsert.

### Delivery needs a plan, and the included limit is enforced

A workspace serves tours while its automatic cardless workspace trial is still
running, or while its Dodo subscription is `active` (a trial included) or
`past_due` because Dodo is still retrying that charge. Once a subscription row
exists it is authoritative, except that a `pending` checkout keeps an unexpired
workspace trial alive. Everything else answers `GET /api/sdk/flows` with
`flows: []`: an ended trial without a payment method, `on_hold`, a paused
subscription, a cancellation that has taken effect, a payment Dodo gave up on.
The response carries `paused: "billing"` so the SDK console explains the empty
list instead of looking broken, and the dashboard says "Tours are paused" with
the action that fixes it.

One deliberate exception: in an environment where Dodo is not configured at
all, delivery is allowed. There is no way to buy the plan there, so refusing
would take a self-hosted or misconfigured deployment offline with no path back
through the UI. The trade-off is that a production deploy that forgets its
Dodo variables gives the product away — louder than a broken checkout, and
caught by the pricing page and billing page both saying "not configured".

The plan also includes 5,000 monthly active users: distinct anonymous visitors
with at least one tour event in the calendar month, across every environment in
the workspace. `GET /api/sdk/flows` answers with `flows: []` and
`paused: "usage"` once the count reaches the limit, so new tours stop loading
until the month resets. Visitors already in a tour keep the steps they
downloaded either way. There is no overage charge.

The count is one indexed `COUNT(DISTINCT anonymous_id)` over `flow_events`,
cached for a minute per workspace, so a page load does not pay for it every
time. The plan check is a single indexed row and shares the same one-minute
cache, cleared whenever a verified webhook or the checkout-return sync writes a
subscription, so a purchase takes effect on the next request.

## Consequences

- The site, the checkout, the product and the gate share one definition of the
  price, trial and limit.
- An existing beta workspace loses delivery the moment this ships, because it
  has no subscription. That is the intended teeth, and the fix is one click:
  the billing page offers the cardless trial. It is worth announcing before the
  deploy rather than after.
- Delivery fails closed on billing state, so a webhook delay of more than a
  minute after a purchase shows the buyer an empty tour list briefly. The
  checkout return path syncs and clears the cache, so in practice the gap is
  only on webhook-only flows (renewal, portal changes).
- The ceiling is coarse: a tour that starts in the same minute the limit is
  crossed may still run, and the counter is derived from best-effort analytics.
  Neither number is a metered bill.
- Live deployment needs `DODO_PAYMENTS_API_KEY`, `DODO_PAYMENTS_PRODUCT_ID`,
  `DODO_PAYMENTS_WEBHOOK_KEY` and `DODO_PAYMENTS_MODE`, plus a webhook endpoint
  subscribed to `subscription.*`. The UI degrades to "not configured" without
  them.
- Plan changes, proration, invoices inside the dashboard, annual billing and
  per-workspace trial-abuse prevention are out of scope. Dodo's own "Prevent
  Trial Misuse" setting can be enabled in the dashboard without code.
