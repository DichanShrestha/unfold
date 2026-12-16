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
  trialDays: 14,
  /** Unique end users who see a tour in a calendar month, per workspace. */
  monthlyActiveUsers: 5000,
  features: [
    {
      name: "In-app guides",
      detail: "Spotlight steps that run inside your own product, not a modal tour.",
    },
    {
      name: "Visual element picker",
      detail: "Click the real button in your app. Ranked selectors, no extension.",
    },
    {
      name: "Click, event and route triggers",
      detail: "A step ends on a target click, an app event or a route — never a Next button.",
    },
    {
      name: "Versioned publishing",
      detail: "Every publish is an immutable snapshot that in-flight runs keep.",
    },
    {
      name: "Rollback",
      detail: "Make an older version live in one click. No draft rewriting.",
    },
    {
      name: "Analytics",
      detail: "Per-step funnel, completion and drop-off for every published version.",
    },
  ],
} as const;

export const monthlyPriceLabel = `$${pricing.monthlyPriceCents / 100}`;

export const trialLabel = `${pricing.trialDays}-day free trial`;

export const activeUsersLabel = pricing.monthlyActiveUsers.toLocaleString("en-US");
