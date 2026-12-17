"use server";

import { redirect } from "next/navigation";
import {
  BillingError,
  createCheckoutUrl,
  createPortalUrl,
  getBillingState,
  trialDaysRemaining,
} from "@/lib/billing";
import { pricing } from "@/lib/pricing";
import type { BillingFormState } from "@/lib/form-state";
import { getRequestOrigin } from "@/lib/request-origin";
import { requireWorkspace } from "@/lib/workspace";

/**
 * Two actions, both ending in a redirect to Dodo: start a trial and open the
 * customer portal. Cards, invoices and dunning stay on Dodo's hosted pages, so
 * this app never touches payment details.
 */

const OPEN_STATUSES = new Set([
  "PENDING",
  "ACTIVE",
  "ON_HOLD",
  "PAUSED",
  "PAST_DUE",
]);

function canManageBilling(role: "OWNER" | "ADMIN" | "MEMBER"): boolean {
  return role === "OWNER" || role === "ADMIN";
}

export async function startTrial(): Promise<BillingFormState> {
  const { user, workspace } = await requireWorkspace();

  if (!canManageBilling(workspace.role)) {
    return { error: "Only a workspace owner or admin can start billing." };
  }

  const state = await getBillingState(workspace.organization.id);

  if (state.subscription && OPEN_STATUSES.has(state.subscription.status)) {
    return {
      error:
        "This workspace already has a subscription. Use Manage billing to change it.",
    };
  }

  const origin = await getRequestOrigin();
  // The workspace trial already started at signup, so checkout only carries
  // the days still left. An ended trial charges immediately; a cancelled
  // subscription never mints a second free trial.
  const trialDays = state.trialEndsAt
    ? trialDaysRemaining(state.trialEndsAt)
    : state.subscription
      ? 0
      : pricing.trialDays;

  let checkoutUrl: string;

  try {
    checkoutUrl = await createCheckoutUrl({
      organizationId: workspace.organization.id,
      email: user.email,
      name: workspace.organization.name,
      origin,
      trialDays,
    });
  } catch (error) {
    if (error instanceof BillingError && error.reason === "not_configured") {
      return { error: "Billing is not configured in this environment." };
    }

    console.error("Could not start a checkout session", error);
    return {
      error: "Could not reach the payment provider. Nothing was charged.",
    };
  }

  redirect(checkoutUrl);
}

export async function openBillingPortal(): Promise<BillingFormState> {
  const { workspace } = await requireWorkspace();

  if (!canManageBilling(workspace.role)) {
    return { error: "Only a workspace owner or admin can manage billing." };
  }

  let portalUrl: string;

  try {
    portalUrl = await createPortalUrl(workspace.organization.id);
  } catch (error) {
    if (error instanceof BillingError) {
      return {
        error:
          error.reason === "not_configured"
            ? "Billing is not configured in this environment."
            : "This workspace has no billing account yet. Start a trial first.",
      };
    }

    console.error("Could not open the customer portal", error);
    return { error: "Could not open the billing portal. Try again." };
  }

  redirect(portalUrl);
}
