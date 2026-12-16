import { NextResponse } from "next/server";
import { z } from "zod";
import {
  organizationForCustomer,
  parseDodoSubscription,
  saveSubscription,
  verifyDodoWebhook,
} from "@/lib/billing";
import { getDb } from "@/lib/db";

/**
 * Dodo Payments webhooks, following the Standard Webhooks spec. The signature
 * is checked against the raw bytes before anything is parsed, and the
 * `webhook-id` is recorded only after the state change succeeded, so a retry
 * of a failed delivery is still processed.
 *
 * Money never moves here. This endpoint only mirrors subscription state, which
 * the dashboard reads without calling Dodo.
 */

const eventSchema = z.object({
  type: z.string().min(1),
  // Each resource has its own payload; it is validated per type below.
  data: z.unknown(),
});

export async function POST(request: Request) {
  const secret = process.env.DODO_PAYMENTS_WEBHOOK_KEY;

  if (!secret) {
    return NextResponse.json(
      { error: "Billing webhooks are not configured." },
      { status: 503 },
    );
  }

  const body = await request.text();
  const webhookId = request.headers.get("webhook-id");

  const valid = verifyDodoWebhook({
    id: webhookId,
    timestamp: request.headers.get("webhook-timestamp"),
    signature: request.headers.get("webhook-signature"),
    body,
    secret,
  });

  if (!valid || !webhookId) {
    return NextResponse.json({ error: "Invalid signature." }, { status: 401 });
  }

  let event: z.infer<typeof eventSchema>;

  try {
    event = eventSchema.parse(JSON.parse(body));
  } catch {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  const db = getDb();
  const seen = await db.billingEvent.findUnique({
    where: { id: webhookId },
    select: { id: true },
  });

  if (seen) {
    return NextResponse.json({ received: true, duplicate: true });
  }

  let organizationId: string | null = null;

  if (event.type.startsWith("subscription.")) {
    const subscription = parseDodoSubscription(event.data);

    if (!subscription) {
      // Acknowledged so Dodo stops retrying a payload this app cannot read.
      console.warn(`Unrecognized ${event.type} payload from Dodo.`);
      return NextResponse.json({ received: true, ignored: true });
    }

    organizationId = await organizationForCustomer(
      subscription.customer.customer_id,
      subscription.metadata?.organization_id ?? null,
    );

    if (!organizationId) {
      console.warn(
        `Dodo sent ${event.type} for customer ${subscription.customer.customer_id}, which no workspace owns.`,
      );
      return NextResponse.json({ received: true, ignored: true });
    }

    await saveSubscription(organizationId, subscription);
  }

  try {
    await db.billingEvent.create({
      data: { id: webhookId, type: event.type, organizationId },
    });
  } catch (error) {
    // A concurrent delivery of the same id won the insert. The state change was
    // an idempotent upsert, so both deliveries converged on the same row.
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: unknown }).code === "P2002"
    ) {
      return NextResponse.json({ received: true, duplicate: true });
    }

    throw error;
  }

  return NextResponse.json({ received: true });
}
