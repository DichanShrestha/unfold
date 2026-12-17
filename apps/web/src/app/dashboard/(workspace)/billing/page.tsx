import { Suspense } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Users } from "lucide-react";
import { PageHead, ProgressBar, SectionHead } from "@/components/app/ui";
import {
  getBillingState,
  isDeliveryEntitled,
  syncSubscription,
  type BillingSubscription,
} from "@/lib/billing";
import {
  activeUsersLabel,
  monthlyPriceLabel,
  pricing,
  trialLabel,
} from "@/lib/pricing";
import { getMonthlyUsage } from "@/lib/usage";
import { requireWorkspace } from "@/lib/workspace";
import { BillingActions } from "./billing-actions";

export const metadata = {
  title: "Billing — Mavcue",
};

type SearchParams = {
  checkout?: string;
  subscription_id?: string;
};

export default function BillingPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense fallback={<BillingSkeleton />}>
      <Billing searchParams={searchParams} />
    </Suspense>
  );
}

const DAY_MS = 24 * 60 * 60 * 1000;

const dateFormat = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

function formatDate(date: Date): string {
  return dateFormat.format(date);
}

type PlanTone = "quiet" | "brand" | "green" | "amber" | "danger";

type PlanStatus = {
  label: string;
  tone: PlanTone;
  detail: string;
  action: "start" | "portal";
  actionLabel: string;
};

/**
 * One function from subscription state to the words on the page, so every
 * status Dodo can report has a sentence that says what happens next.
 */
function planStatus(
  subscription: BillingSubscription | null,
  trialEndsAt: Date | null,
  now: Date,
): PlanStatus {
  if (!subscription) {
    if (trialEndsAt) {
      const trialActive = trialEndsAt.getTime() > now.getTime();

      if (trialActive) {
        const days = Math.max(
          1,
          Math.ceil((trialEndsAt.getTime() - now.getTime()) / DAY_MS),
        );

        return {
          label: "Trial",
          tone: "brand",
          detail: `${days} day${days === 1 ? "" : "s"} left. Your ${trialLabel} started automatically with no card. Add a payment method before ${formatDate(trialEndsAt)} to keep tours running.`,
          action: "start",
          actionLabel: "Add payment method",
        };
      }

      return {
        label: "Trial ended",
        tone: "amber",
        detail: `Your ${trialLabel} ended on ${formatDate(trialEndsAt)}. Add a payment method to keep tours running — nothing has been deleted.`,
        action: "start",
        actionLabel: "Add payment method",
      };
    }

    return {
      label: "Not started",
      tone: "quiet",
      detail: `Start with a ${trialLabel}, no card required. After it, ${monthlyPriceLabel} a month, cancel any time.`,
      action: "start",
      actionLabel: "Start 14-day trial",
    };
  }

  const trialActive =
    subscription.trialEndsAt !== null &&
    subscription.trialEndsAt.getTime() > now.getTime();

  switch (subscription.status) {
    case "ACTIVE": {
      if (trialActive) {
        const days = Math.max(
          1,
          Math.ceil(
            (subscription.trialEndsAt!.getTime() - now.getTime()) / DAY_MS,
          ),
        );

        return {
          label: "Trial",
          tone: "brand",
          detail: `${days} day${days === 1 ? "" : "s"} left. First charge on ${formatDate(subscription.trialEndsAt!)} at ${monthlyPriceLabel}/month — cancel before then and nothing is charged.`,
          action: "portal",
          actionLabel: "Manage billing",
        };
      }

      if (subscription.cancelAtPeriodEnd && subscription.currentPeriodEndsAt) {
        return {
          label: "Ending",
          tone: "amber",
          detail: `Cancels on ${formatDate(subscription.currentPeriodEndsAt)}. You keep access until then.`,
          action: "portal",
          actionLabel: "Manage billing",
        };
      }

      return {
        label: "Active",
        tone: "green",
        detail: subscription.currentPeriodEndsAt
          ? `Renews on ${formatDate(subscription.currentPeriodEndsAt)} at ${monthlyPriceLabel}/month.`
          : `Active at ${monthlyPriceLabel}/month.`,
        action: "portal",
        actionLabel: "Manage billing",
      };
    }

    case "ON_HOLD":
      return {
        label: "On hold",
        tone: "amber",
        detail:
          "The trial ended without a payment method, so billing paused instead of charging you. Add one to reactivate the plan.",
        action: "portal",
        actionLabel: "Add payment method",
      };

    case "PAST_DUE":
      return {
        label: "Past due",
        tone: "danger",
        detail:
          "A renewal payment failed. Update the payment method to keep the plan — nothing else changes.",
        action: "portal",
        actionLabel: "Update payment method",
      };

    case "PENDING":
      return {
        label: "Starting",
        tone: "amber",
        detail:
          "Checkout is still confirming. This page updates as soon as Dodo reports the subscription.",
        action: "portal",
        actionLabel: "Open billing",
      };

    case "PAUSED":
      return {
        label: "Paused",
        tone: "amber",
        detail: "The subscription is paused. Nothing is charged while it is.",
        action: "portal",
        actionLabel: "Manage billing",
      };

    case "CANCELLED":
      return {
        label: "Cancelled",
        tone: "quiet",
        detail: subscription.cancelledAt
          ? `Cancelled on ${formatDate(subscription.cancelledAt)}. Start again whenever you need to.`
          : "Cancelled. Start again whenever you need to.",
        action: "start",
        actionLabel: "Start again",
      };

    case "EXPIRED":
    case "FAILED":
      return {
        label: subscription.status === "EXPIRED" ? "Expired" : "Failed",
        tone: "danger",
        detail:
          "This subscription is no longer running. Starting again creates a new one.",
        action: "start",
        actionLabel: "Start again",
      };
  }
}

const toneClass: Record<PlanTone, string> = {
  quiet: "is-quiet",
  brand: "is-brand",
  green: "is-green",
  amber: "is-amber",
  danger: "is-danger",
};

async function Billing({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { checkout, subscription_id } = await searchParams;
  const { workspace } = await requireWorkspace();

  // The webhook is the source of truth, but it can land after the redirect.
  // Fetching the subscription it names makes the first view correct; ownership
  // is re-checked against this workspace's Dodo customer before writing.
  let syncFailed = false;

  if (checkout === "return" && subscription_id) {
    try {
      await syncSubscription(subscription_id, workspace.organization.id);
    } catch (error) {
      syncFailed = true;
      console.error("Could not confirm the subscription after checkout", error);
    }
  }

  const [state, usage, entitled] = await Promise.all([
    getBillingState(workspace.organization.id),
    getMonthlyUsage(workspace.organization.id),
    isDeliveryEntitled(workspace.organization.id),
  ]);

  const status = planStatus(state.subscription, state.trialEndsAt, new Date());
  const canManage = workspace.role === "OWNER" || workspace.role === "ADMIN";
  const checkoutBlocked = !state.configured;

  return (
    <>
      <PageHead
        title="Billing"
        description="One plan, one price, every workspace feature included. Payment, tax and receipts are handled by Dodo Payments."
        meta={
          <span className="dsh-meta">
            <span>{pricing.planName} plan</span>
            <span>{activeUsersLabel} monthly active users</span>
            <span className="dsh-meta-mono">Dodo Payments</span>
          </span>
        }
      />

      {checkout === "return" && !syncFailed && state.subscription ? (
        <p className="dsh-billing-notice is-green" role="status">
          Checkout complete. Your plan details below are up to date.
        </p>
      ) : null}

      {checkout === "return" && !syncFailed && !state.subscription ? (
        <p className="dsh-billing-notice is-quiet" role="status">
          Checkout returned without a subscription. If you completed a purchase,
          it will appear here as soon as Dodo confirms it.
        </p>
      ) : null}

      {checkout === "return" && syncFailed ? (
        <p className="dsh-billing-notice is-amber" role="status">
          Checkout returned, but the subscription has not reached us yet. It will
          appear here as soon as Dodo confirms it — refresh in a minute.
        </p>
      ) : null}

      {checkout === "cancelled" ? (
        <p className="dsh-billing-notice is-quiet" role="status">
          Checkout was cancelled. Nothing was charged.
        </p>
      ) : null}

      {!entitled ? (
        <p className="dsh-billing-notice is-amber" role="status">
          {state.trialEndsAt && !state.subscription
            ? `Tours are paused. Your ${trialLabel} has ended, so visitors are shown no tours until you add a payment method. Nothing is deleted: projects, flows, published versions and analytics are all still here.`
            : "Tours are paused. This workspace has no active plan, so visitors are shown no tours until one is started. Nothing is deleted: projects, flows, published versions and analytics are all still here."}
        </p>
      ) : null}

      <div className="dsh-billing-grid">
        <section className="dsh-card dsh-billing-card" aria-labelledby="plan-heading">
          <div className="dsh-billing-card-head">
            <span className="dsh-billing-label">Plan</span>
            <span className={`dsh-chip ${toneClass[status.tone]}`}>
              {status.label}
            </span>
          </div>

          <h2 className="dsh-billing-plan" id="plan-heading">
            {pricing.planName}
          </h2>

          <p className="dsh-billing-price">
            <b>{monthlyPriceLabel}</b>
            <span>/ month</span>
          </p>

          <p className="dsh-billing-detail">{status.detail}</p>

          <BillingActions
            mode={status.action}
            label={status.actionLabel}
            disabled={!canManage || (status.action === "start" && checkoutBlocked)}
            disabledNote={
              !canManage
                ? "Only a workspace owner or admin can change billing."
                : checkoutBlocked
                  ? "Billing is not configured in this environment yet."
                  : undefined
            }
          />

          <ul className="dsh-facts dsh-billing-facts">
            <li>
              <b>{trialLabel}.</b> Starts automatically when your workspace is
              created. No card required — add one any time before it ends to
              keep tours running.
            </li>
            <li>
              <b>Cards stay on Dodo.</b> Mavcue stores the subscription status,
              never payment details.
            </li>
            <li>
              <b>Tax is calculated at checkout</b> for your billing country.
            </li>
          </ul>
        </section>

        <section
          className="dsh-card dsh-billing-card"
          aria-labelledby="usage-heading"
        >
          <div className="dsh-billing-card-head">
            <span className="dsh-billing-label">This month</span>
            {usage.overLimit ? (
              <span className="dsh-chip is-amber">Paused</span>
            ) : (
              <span className="dsh-chip is-quiet">
                <Users aria-hidden />
                Active users
              </span>
            )}
          </div>

          <p className="dsh-billing-figure">
            <b>{usage.count.toLocaleString("en-US")}</b>
            <span>/ {usage.limit.toLocaleString("en-US")}</span>
          </p>

          <ProgressBar value={usage.percent} />

          <p className="dsh-billing-detail">
            {usage.overLimit
              ? `The limit is reached. New tours pause until ${formatDate(usage.resetsAt)}; visitors already in a tour keep it. Nothing is charged as overage.`
              : `People who saw a tour in ${usage.label}, counted once each. The counter resets on ${formatDate(usage.resetsAt)}.`}
          </p>

          <p className="dsh-billing-note">
            One person counts once, even across projects. Environments are not
            counted separately.
          </p>
        </section>
      </div>

      <section className="dsh-block" aria-labelledby="included-heading">
        <SectionHead
          id="included-heading"
          title="Included in the plan"
          aside="No add-ons, no seats to buy"
        />

        <div className="dsh-card dsh-billing-included">
          <ul className="dsh-billing-features">
            {pricing.features.map((feature) => (
              <li key={feature.name}>
                <span className="dsh-billing-check" aria-hidden>
                  <Check />
                </span>
                <span>
                  <b>{feature.name}</b>
                  <span className="dsh-billing-feature-detail">
                    {feature.detail}
                  </span>
                </span>
              </li>
            ))}
          </ul>

          <div className="dsh-billing-footer">
            <p>
              Questions about a bill? Reply to any receipt from Dodo Payments.
            </p>
            <Link href="/pricing" className="dsh-link">
              See the public pricing page
              <ArrowUpRight aria-hidden />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

function BillingSkeleton() {
  return (
    <div aria-hidden>
      <div className="dsh-page-head">
        <div style={{ flex: 1 }}>
          <span
            className="dsh-skel"
            style={{ display: "block", width: 180, height: 26 }}
          />
          <span
            className="dsh-skel"
            style={{ display: "block", width: 430, height: 12, marginTop: 12 }}
          />
        </div>
      </div>
      <div className="dsh-billing-grid" style={{ marginTop: 26 }}>
        <div className="dsh-card" style={{ height: 300 }} />
        <div className="dsh-card" style={{ height: 300 }} />
      </div>
    </div>
  );
}
