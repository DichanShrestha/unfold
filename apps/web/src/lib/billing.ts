import "server-only";

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
  SubscriptionStatus as SubscriptionStatusValues,
  type SubscriptionStatus,
} from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { pricing } from "@/lib/pricing";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The one cardless 14-day trial every workspace starts with at signup. */
export function trialEndsAtFrom(start: Date = new Date()): Date {
  return new Date(start.getTime() + pricing.trialDays * DAY_MS);
}

/** Whole days left in a trial, rounded up, and never negative. */
export function trialDaysRemaining(
  endsAt: Date,
  now: Date = new Date(),
): number {
  return Math.max(0, Math.ceil((endsAt.getTime() - now.getTime()) / DAY_MS));
}

/**
 * Billing talks to Dodo Payments, which owns money, tax and dunning. This
 * module keeps the dashboard-facing mirror of that state and the two calls the
 * dashboard makes: start a checkout, open the customer portal. Everything else
 * arrives through a verified webhook.
 *
 * Nothing here runs at build time: configuration is read lazily so a missing
 * key only disables billing, it never breaks a build.
 */

const DODO_BASE_URLS = {
  test_mode: "https://test.dodopayments.com",
  live_mode: "https://live.dodopayments.com",
} as const;

export type DodoMode = keyof typeof DODO_BASE_URLS;

export type DodoConfig = {
  mode: DodoMode;
  apiKey: string;
  productId: string;
  baseUrl: string;
};

export function getDodoConfig(): DodoConfig | null {
  const apiKey = process.env.DODO_PAYMENTS_API_KEY;
  const productId = process.env.DODO_PAYMENTS_PRODUCT_ID;
  const mode = process.env.DODO_PAYMENTS_MODE === "live_mode" ? "live_mode" : "test_mode";

  if (!apiKey || !productId) {
    return null;
  }

  return { mode, apiKey, productId, baseUrl: DODO_BASE_URLS[mode] };
}

export function isBillingConfigured(): boolean {
  return getDodoConfig() !== null;
}

export class BillingError extends Error {
  constructor(
    message: string,
    readonly reason: "not_configured" | "checkout" | "portal" | "sync",
  ) {
    super(message);
    this.name = "BillingError";
  }
}

async function dodoRequest<T>(
  config: DodoConfig,
  path: string,
  init: { method: "GET" | "POST"; body?: unknown; idempotencyKey?: string },
): Promise<T> {
  const response = await fetch(`${config.baseUrl}${path}`, {
    method: init.method,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
    headers: {
      authorization: `Bearer ${config.apiKey}`,
      "content-type": "application/json",
      accept: "application/json",
      ...(init.idempotencyKey
        ? { "idempotency-key": init.idempotencyKey }
        : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });

  const text = await response.text();

  if (!response.ok) {
    // The body can hold customer data, so it is logged, never returned to the
    // browser.
    console.error(`Dodo ${init.method} ${path} failed`, response.status, text);
    throw new Error(`Dodo request failed with ${response.status}.`);
  }

  return (text ? JSON.parse(text) : {}) as T;
}

/* ------------------------------------------------------------------ state */

export type BillingSubscription = {
  status: SubscriptionStatus;
  dodoSubscriptionId: string;
  priceCents: number;
  currency: string;
  trialEndsAt: Date | null;
  currentPeriodEndsAt: Date | null;
  cancelAtPeriodEnd: boolean;
  cancelledAt: Date | null;
};

export type BillingState = {
  configured: boolean;
  customerId: string | null;
  subscription: BillingSubscription | null;
  /** The workspace's automatic cardless trial, whether or not it has ended. */
  trialEndsAt: Date | null;
};

/** What the dashboard needs; one query pair, no API call. */
export async function getBillingState(
  organizationId: string,
): Promise<BillingState> {
  const db = getDb();
  const [customer, subscription, organization] = await Promise.all([
    db.billingCustomer.findUnique({
      where: { organizationId },
      select: { dodoCustomerId: true },
    }),
    db.subscription.findUnique({
      where: { organizationId },
      select: {
        status: true,
        dodoSubscriptionId: true,
        priceCents: true,
        currency: true,
        trialEndsAt: true,
        currentPeriodEndsAt: true,
        cancelAtPeriodEnd: true,
        cancelledAt: true,
      },
    }),
    db.organization.findUnique({
      where: { id: organizationId },
      select: { trialEndsAt: true },
    }),
  ]);

  return {
    configured: isBillingConfigured(),
    customerId: customer?.dodoCustomerId ?? null,
    subscription: subscription ?? null,
    trialEndsAt: organization?.trialEndsAt ?? null,
  };
}

/* --------------------------------------------------------- delivery gate */

/**
 * The plan is what makes delivery legitimate, so a workspace serves tours only
 * while Dodo reports the subscription as active — which includes the free
 * trial — or past due, because Dodo is still retrying that charge. Everything
 * else stops delivery: a trial that ended without a card, a paused
 * subscription, a cancellation that has taken effect, a failed payment Dodo
 * gave up on.
 *
 * The one exception is an environment where Dodo is not configured at all.
 * There is no way to buy the plan there, so refusing delivery would take the
 * product offline with no path back through the UI. Those deployments serve
 * tours and say "billing is not configured" instead.
 */
const DELIVERING_STATUSES: ReadonlySet<SubscriptionStatus> = new Set([
  SubscriptionStatusValues.ACTIVE,
  SubscriptionStatusValues.PAST_DUE,
]);

const ENTITLEMENT_TTL_MS = 60 * 1000;

const entitlementCache = new Map<
  string,
  { checkedAt: number; allowed: boolean }
>();

export async function isDeliveryEntitled(
  organizationId: string,
): Promise<boolean> {
  if (!isBillingConfigured()) {
    return true;
  }

  const cached = entitlementCache.get(organizationId);

  if (cached && Date.now() - cached.checkedAt < ENTITLEMENT_TTL_MS) {
    return cached.allowed;
  }

  const db = getDb();
  const [subscription, organization] = await Promise.all([
    db.subscription.findUnique({
      where: { organizationId },
      select: { status: true },
    }),
    db.organization.findUnique({
      where: { id: organizationId },
      select: { trialEndsAt: true },
    }),
  ]);
  const trialActive = Boolean(
    organization?.trialEndsAt &&
      organization.trialEndsAt.getTime() > Date.now(),
  );
  // The automatic trial is the entitlement until Dodo reports a subscription.
  // A pending checkout keeps the trial alive; every other Dodo state is
  // authoritative once the row exists.
  const allowed = subscription
    ? DELIVERING_STATUSES.has(subscription.status) ||
      (subscription.status === SubscriptionStatusValues.PENDING &&
        trialActive)
    : trialActive;

  entitlementCache.set(organizationId, { checkedAt: Date.now(), allowed });

  return allowed;
}

/**
 * Called after a verified write so a new subscription takes effect on the next
 * delivery request instead of up to a minute later.
 */
export function forgetDeliveryEntitlement(organizationId: string): void {
  entitlementCache.delete(organizationId);
}

/* --------------------------------------------------------------- checkout */

async function ensureCustomer(
  config: DodoConfig,
  input: { organizationId: string; email: string; name: string },
): Promise<string> {
  const db = getDb();
  const existing = await db.billingCustomer.findUnique({
    where: { organizationId: input.organizationId },
    select: { dodoCustomerId: true },
  });

  if (existing) {
    return existing.dodoCustomerId;
  }

  const created = await dodoRequest<{ customer_id: string }>(
    config,
    "/customers",
    {
      method: "POST",
      idempotencyKey: `customer-${input.organizationId}`,
      body: {
        email: input.email,
        name: input.name,
        metadata: { organization_id: input.organizationId },
      },
    },
  );

  try {
    await db.billingCustomer.create({
      data: {
        organizationId: input.organizationId,
        dodoCustomerId: created.customer_id,
        email: input.email,
      },
    });
  } catch (error) {
    // Two tabs can start checkout at once. The first row wins; the second
    // request reuses it instead of failing the button.
    if (!isUniqueViolation(error)) {
      throw error;
    }

    const winner = await db.billingCustomer.findUnique({
      where: { organizationId: input.organizationId },
      select: { dodoCustomerId: true },
    });

    if (!winner) {
      throw error;
    }

    return winner.dodoCustomerId;
  }

  return created.customer_id;
}

export async function createCheckoutUrl(input: {
  organizationId: string;
  email: string;
  name: string;
  origin: string;
  /**
   * Days of trial left before Dodo should charge. Defaults to the plan trial;
   * 0 means charge immediately (for an already-ended workspace trial).
   */
  trialDays?: number;
}): Promise<string> {
  const config = getDodoConfig();

  if (!config) {
    throw new BillingError("Billing is not configured.", "not_configured");
  }

  const customerId = await ensureCustomer(config, input);
  const returnUrl = `${input.origin}/dashboard/billing?checkout=return`;
  const trialDays = Math.max(
    0,
    Math.floor(input.trialDays ?? pricing.trialDays),
  );

  const session = await dodoRequest<{ checkout_url: string | null }>(
    config,
    "/checkouts",
    {
      method: "POST",
      idempotencyKey: `checkout-${input.organizationId}-${randomUUID()}`,
      body: {
        product_cart: [{ product_id: config.productId, quantity: 1 }],
        customer: { customer_id: customerId },
        // The workspace trial starts at signup, so checkout carries only the
        // days still left. 0 charges today once the workspace trial has ended.
        subscription_data: { trial_period_days: trialDays },
        return_url: returnUrl,
        cancel_url: `${input.origin}/dashboard/billing?checkout=cancelled`,
        metadata: { organization_id: input.organizationId },
        customization: { theme: "light", force_language: "en" },
      },
    },
  );

  if (!session.checkout_url) {
    throw new BillingError("Dodo did not return a checkout URL.", "checkout");
  }

  return session.checkout_url;
}

export async function createPortalUrl(organizationId: string): Promise<string> {
  const config = getDodoConfig();

  if (!config) {
    throw new BillingError("Billing is not configured.", "not_configured");
  }

  const db = getDb();
  const customer = await db.billingCustomer.findUnique({
    where: { organizationId },
    select: { dodoCustomerId: true },
  });

  if (!customer) {
    throw new BillingError("This workspace has no billing customer yet.", "portal");
  }

  const session = await dodoRequest<{ link: string }>(
    config,
    `/customers/${customer.dodoCustomerId}/customer-portal/session`,
    { method: "POST", body: {} },
  );

  return session.link;
}

/* ------------------------------------------------------------- webhooks */

const dodoSubscriptionSchema = z.object({
  subscription_id: z.string().min(1),
  product_id: z.string().min(1),
  status: z.string().min(1),
  recurring_pre_tax_amount: z.number().int().nonnegative(),
  currency: z.string().min(3).max(3).optional(),
  created_at: z.string().min(1),
  next_billing_date: z.string().nullable().optional(),
  trial_period_days: z.number().int().nonnegative().optional(),
  cancel_at_next_billing_date: z.boolean().optional(),
  cancelled_at: z.string().nullable().optional(),
  customer: z.object({
    customer_id: z.string().min(1),
    email: z.string().optional(),
  }),
  metadata: z.record(z.string(), z.string()).nullish(),
});

export type DodoSubscriptionPayload = z.infer<typeof dodoSubscriptionSchema>;

export function parseDodoSubscription(
  value: unknown,
): DodoSubscriptionPayload | null {
  const parsed = dodoSubscriptionSchema.safeParse(value);

  return parsed.success ? parsed.data : null;
}

/** Dodo's status vocabulary, mapped onto the enum the dashboard switches on. */
const STATUS_BY_DODO_NAME: Record<string, SubscriptionStatus> = {
  pending: SubscriptionStatusValues.PENDING,
  active: SubscriptionStatusValues.ACTIVE,
  on_hold: SubscriptionStatusValues.ON_HOLD,
  paused: SubscriptionStatusValues.PAUSED,
  past_due: SubscriptionStatusValues.PAST_DUE,
  cancelled: SubscriptionStatusValues.CANCELLED,
  failed: SubscriptionStatusValues.FAILED,
  expired: SubscriptionStatusValues.EXPIRED,
};

/**
 * The Dodo customer is the identity we trust. A metadata hint only selects the
 * workspace to check against it, so a forged hint cannot attach somebody
 * else's subscription.
 */
export async function organizationForCustomer(
  dodoCustomerId: string,
  organizationHint?: string | null,
): Promise<string | null> {
  const db = getDb();
  const customer = await db.billingCustomer.findUnique({
    where: { dodoCustomerId },
    select: { organizationId: true },
  });

  if (!customer) {
    return null;
  }

  if (organizationHint && customer.organizationId !== organizationHint) {
    return null;
  }

  return customer.organizationId;
}

export async function saveSubscription(
  organizationId: string,
  subscription: DodoSubscriptionPayload,
): Promise<void> {
  const status = STATUS_BY_DODO_NAME[subscription.status.toLowerCase()];

  if (!status) {
    console.warn(`Unhandled Dodo subscription status: ${subscription.status}`);
    return;
  }

  const createdAt = new Date(subscription.created_at);
  const trialEndsAt =
    subscription.trial_period_days && subscription.trial_period_days > 0
      ? new Date(createdAt.getTime() + subscription.trial_period_days * DAY_MS)
      : null;
  const currentPeriodEndsAt = subscription.next_billing_date
    ? new Date(subscription.next_billing_date)
    : null;
  const cancelledAt = subscription.cancelled_at
    ? new Date(subscription.cancelled_at)
    : null;

  const values = {
    dodoSubscriptionId: subscription.subscription_id,
    dodoProductId: subscription.product_id,
    status,
    priceCents: subscription.recurring_pre_tax_amount,
    currency: (subscription.currency ?? "USD").toUpperCase(),
    trialEndsAt,
    currentPeriodEndsAt,
    cancelAtPeriodEnd: subscription.cancel_at_next_billing_date ?? false,
    cancelledAt,
  };

  const db = getDb();

  try {
    await db.subscription.upsert({
      where: { organizationId },
      create: { organizationId, ...values },
      update: values,
    });
    forgetDeliveryEntitlement(organizationId);
  } catch (error) {
    // A subscription id already attached to a different workspace must never be
    // stolen by an upsert; drop the event instead.
    if (isUniqueViolation(error)) {
      console.warn(
        `Subscription ${subscription.subscription_id} is already linked to another workspace.`,
      );
      return;
    }

    throw error;
  }
}

/**
 * Used on the checkout return path: fetch the subscription Dodo just created
 * and mirror it, as long as it belongs to this workspace's customer. This makes
 * the dashboard correct even when the webhook is delayed.
 */
export async function syncSubscription(
  subscriptionId: string,
  organizationId: string,
): Promise<void> {
  const config = getDodoConfig();

  if (!config || !subscriptionId) {
    return;
  }

  const payload = await dodoRequest<unknown>(
    config,
    `/subscriptions/${encodeURIComponent(subscriptionId)}`,
    { method: "GET" },
  );
  const subscription = parseDodoSubscription(payload);

  if (!subscription) {
    throw new BillingError("Unexpected subscription payload.", "sync");
  }

  const owner = await organizationForCustomer(
    subscription.customer.customer_id,
    organizationId,
  );

  if (owner !== organizationId) {
    throw new BillingError(
      "That subscription belongs to another workspace.",
      "sync",
    );
  }

  await saveSubscription(organizationId, subscription);
}

/* ------------------------------------------------------ webhook signature */

/**
 * Standard Webhooks: HMAC-SHA256 over `{id}.{timestamp}.{body}`, base64, with a
 * `whsec_`-prefixed secret whose remainder is base64. Several space-separated
 * `v1,<signature>` values are allowed, so a rotation overlap verifies.
 */
export function verifyDodoWebhook(input: {
  id: string | null;
  timestamp: string | null;
  signature: string | null;
  body: string;
  secret: string;
}): boolean {
  const { id, timestamp, signature, body, secret } = input;

  if (!id || !timestamp || !signature) {
    return false;
  }

  const seconds = Number(timestamp);

  if (!Number.isFinite(seconds) || Math.abs(Date.now() / 1000 - seconds) > 300) {
    return false;
  }

  const key = secret.startsWith("whsec_")
    ? Buffer.from(secret.slice("whsec_".length), "base64")
    : Buffer.from(secret, "utf8");
  const expected = createHmac("sha256", key)
    .update(`${id}.${timestamp}.${body}`)
    .digest();

  return signature.split(" ").some((entry) => {
    const [version, value] = entry.split(",");

    if (version !== "v1" || !value) {
      return false;
    }

    const received = Buffer.from(value, "base64");

    return (
      received.length === expected.length &&
      timingSafeEqual(received, expected)
    );
  });
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}
