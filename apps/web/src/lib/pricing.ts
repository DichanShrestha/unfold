/**
 * Launch pricing, defined once.
 *
 * Every surface that talks about money reads from here: the marketing pricing
 * page, the dashboard billing screen, the monthly-active-user limit and the
 * Dodo Payments product setup script. Changing a number here changes the site
 * and the billing configuration together, which is the only way they stay
 * honest.
 */
export const pricing = {
  /** The only paid plan. There are no add-ons or tiers. */
  planName: "Launch",
  /** Minor units, so the API and the UI cannot disagree. */
  monthlyPriceCents: 2900,
  currency: "USD",
  trialDays: 7,
  /** Unique end users who see a tour in a calendar month, per workspace. */
  monthlyActiveUsers: 5000,
  features: [
    {
      name: "In-app guides",
      detail: "Spotlight tours that run right inside your product.",
    },
    {
      name: "Visual element picker",
      detail: "Click the real element in your app — no browser extension.",
    },
    {
      name: "In-app Help launcher",
      detail: "Published guides appear in a floating Help button, suggested by the current route.",
    },
    {
      name: "Smart step completion",
      detail: "Steps advance on a click, an app event, or a page change.",
    },
    {
      name: "Safe publishing",
      detail: "Edit privately and publish when ready. Visitors only see the version you publish.",
    },
    {
      name: "Instant rollback",
      detail: "Switch back to an older version at any time with one click.",
    },
    {
      name: "Step-by-step results",
      detail: "See who started, finished, or skipped each step, split by automatic, manual and Help-launcher starts.",
    },
  ],
} as const;

export const monthlyPriceLabel = `$${pricing.monthlyPriceCents / 100}`;

export const trialLabel = `${pricing.trialDays}-day free trial`;

export const activeUsersLabel = pricing.monthlyActiveUsers.toLocaleString("en-US");
