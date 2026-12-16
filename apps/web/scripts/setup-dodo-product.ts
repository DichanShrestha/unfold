/**
 * Creates (or checks) the one Dodo Payments product that matches
 * `src/lib/pricing.ts`.
 *
 * The price page, the checkout call and this product all read the same
 * constants, so $29 / month / 14-day trial cannot drift between them. Running
 * the script twice is safe: with `DODO_PAYMENTS_PRODUCT_ID` set it verifies the
 * existing product instead of creating a second one.
 *
 * Run with: npm run billing:setup
 *
 * Required: DODO_PAYMENTS_API_KEY
 * Optional: DODO_PAYMENTS_MODE (test_mode | live_mode, default test_mode)
 *           DODO_PAYMENTS_PRODUCT_ID (verify an existing product)
 */
import "dotenv/config";

import { pricing } from "../src/lib/pricing";

const MODE = process.env.DODO_PAYMENTS_MODE === "live_mode" ? "live_mode" : "test_mode";
const BASE_URL =
  MODE === "live_mode"
    ? "https://live.dodopayments.com"
    : "https://test.dodopayments.com";
const API_KEY = process.env.DODO_PAYMENTS_API_KEY;
const EXISTING_PRODUCT_ID = process.env.DODO_PAYMENTS_PRODUCT_ID;

const price = {
  type: "recurring_price",
  currency: pricing.currency,
  price: pricing.monthlyPriceCents,
  payment_frequency_count: 1,
  payment_frequency_interval: "Month",
  // The subscription period is the total lifetime, not the billing cycle. 20
  // years is Dodo's recommended "until cancelled" value.
  subscription_period_count: 20,
  subscription_period_interval: "Year",
  trial_period_days: pricing.trialDays,
  // This is Dodo's "Start the trial without a card" checkbox. Without it, the
  // hosted checkout asks for a card even though nothing is due today.
  trial_payment_method_optional: true,
  tax_inclusive: false,
} as const;

const product = {
  name: `Mavcue ${pricing.planName}`,
  description: `Every Mavcue feature, ${pricing.monthlyActiveUsers.toLocaleString("en-US")} monthly active users, ${pricing.trialDays}-day free trial, then $${pricing.monthlyPriceCents / 100} a month.`,
  tax_category: "saas",
  price,
};

type ProductResponse = {
  product_id: string;
  name: string;
  price:
    | {
        type: string;
        price?: number;
        currency?: string;
        trial_period_days?: number;
        trial_payment_method_optional?: boolean;
        payment_frequency_count?: number;
        payment_frequency_interval?: string;
      }
    | null;
};

async function api<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${API_KEY}`,
      "content-type": "application/json",
      accept: "application/json",
      ...(init.headers ?? {}),
    },
  });
  const text = await response.text();

  if (!response.ok) {
    console.error(`Dodo ${init.method} ${path} failed (${response.status})`);
    console.error(text);
    process.exit(1);
  }

  return (text ? JSON.parse(text) : {}) as T;
}

function check(label: string, actual: unknown, expected: unknown) {
  const ok = actual === expected;
  console.log(`  ${ok ? "ok " : "!! "} ${label}: ${String(actual)}${ok ? "" : ` (expected ${String(expected)})`}`);
  return ok;
}

async function main() {
  if (!API_KEY) {
    console.error(
      "DODO_PAYMENTS_API_KEY is not set. Create a test-mode key in the Dodo dashboard (Developer → API keys), then:\n\n  DODO_PAYMENTS_API_KEY=... npm run billing:setup\n",
    );
    process.exit(1);
  }

  console.log(`Dodo ${MODE} · ${BASE_URL}\n`);

  if (EXISTING_PRODUCT_ID) {
    const existing = await api<ProductResponse>(
      `/products/${encodeURIComponent(EXISTING_PRODUCT_ID)}`,
      { method: "GET" },
    );

    console.log(`Existing product ${existing.product_id} (${existing.name})`);
    const result = [
      check("name", existing.name, product.name),
      check("price type", existing.price?.type, price.type),
      check("price", existing.price?.price, price.price),
      check("currency", existing.price?.currency, price.currency),
      check("trial days", existing.price?.trial_period_days, price.trial_period_days),
      check(
        "trial without a card",
        existing.price?.trial_payment_method_optional,
        true,
      ),
      check(
        "billing interval",
        existing.price?.payment_frequency_interval,
        price.payment_frequency_interval,
      ),
    ];

    if (result.every(Boolean)) {
      console.log("\nProduct matches src/lib/pricing.ts.");
      return;
    }

    console.log(
      "\nThis product does not match src/lib/pricing.ts. Update the price, trial and the\n\"Start the trial without a card\" checkbox in Dodo → Products, or archive it and\nrerun this script without DODO_PAYMENTS_PRODUCT_ID to create a fresh one.",
    );
    process.exit(1);
  }

  const created = await api<ProductResponse>("/products", {
    method: "POST",
    headers: { "idempotency-key": `mavcue-${pricing.planName}-product` },
    body: JSON.stringify(product),
  });

  console.log(`Created product ${created.product_id}\n`);
  console.log("Add these to apps/web/.env (and to your host):\n");
  console.log(`  DODO_PAYMENTS_API_KEY=${API_KEY}`);
  console.log("  DODO_PAYMENTS_WEBHOOK_KEY=whsec_…");
  console.log(`  DODO_PAYMENTS_PRODUCT_ID=${created.product_id}`);
  console.log(`  DODO_PAYMENTS_MODE=${MODE}`);
  console.log(`
Then in Dodo → Developer → Webhooks add
  https://<your-domain>/api/billing/webhook
and subscribe it to the subscription.* events (at minimum active, renewed,
on_hold, past_due, cancelled, expired). Copy the signing secret into
DODO_PAYMENTS_WEBHOOK_KEY.

For local testing, forward deliveries with the Dodo CLI:
  dodo wh listen`);
}

await main();
