import type { Metadata } from "next";
import Link from "next/link";
import { MarketingTopbar } from "@/components/marketing/chrome";
import { marketingFontClass } from "@/components/marketing/fonts";
import { MarketingNav } from "@/components/marketing/hero";
import { Footer } from "@/components/marketing/sections";
import {
  activeUsersLabel,
  monthlyPriceLabel,
  pricing,
  trialLabel,
} from "@/lib/pricing";
import { siteUrl } from "@/lib/site";
import "@/components/marketing/marketing.css";

const title = "Pricing — Mavcue";
const description = `One plan at ${monthlyPriceLabel}/month after a ${trialLabel}. Every Mavcue feature, ${activeUsersLabel} monthly active users, no card to start.`;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title,
  description,
  applicationName: "Mavcue",
  alternates: { canonical: "/pricing" },
  openGraph: {
    title,
    description,
    url: "/pricing",
    siteName: "Mavcue",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
  },
};

const questions = [
  {
    q: "Do I need a card to start?",
    a: "No. The trial starts without a payment method. If none is added by the end of the trial, the subscription goes on hold instead of charging you, and tours pause until you add one.",
  },
  {
    q: "What counts as a monthly active user?",
    a: `One person who sees a tour during a calendar month, counted once — even if they see ten tours, or the same tour in two environments. The counter resets on the first of each month.`,
  },
  {
    q: "What happens past the limit?",
    a: `New tours stop loading for that workspace until the next month — we never send a surprise invoice. Visitors who are already in a tour keep the tour they started.`,
  },
  {
    q: "Can I cancel?",
    a: "Yes, from the billing page in the dashboard, at any time. You keep access until the end of the period you have already paid for.",
  },
];

export default function PricingPage() {
  return (
    <div className={`mk ${marketingFontClass}`}>
      <MarketingTopbar />
      <MarketingNav />

      <main>
        <section className="mk-section mk-section-tight">
          <div className="mk-wrap">
            <header className="mk-price-head">
              <span className="mk-eyebrow">
                <span className="mk-eyebrow-dot" /> Pricing
              </span>
              <h1 className="mk-price-title">One plan. Everything in it.</h1>
              <p className="mk-lead">
                Every Mavcue feature, one monthly price. Start with a{" "}
                {trialLabel} — no card required.
              </p>
            </header>

            <article className="mk-price-card">
              <div className="mk-price-left">
                <div className="mk-price-plan">
                  <h2>{pricing.planName}</h2>
                  <span className="mk-pill-tag">All features</span>
                </div>

                <p className="mk-price-amount">
                  <b>{monthlyPriceLabel}</b>
                  <span>/ month</span>
                </p>
                <p className="mk-price-after">
                  After your {trialLabel.toLowerCase()}. One workspace, unlimited
                  projects and tours.
                </p>

                <div className="mk-price-actions">
                  <Link href="/login" className="mk-btn mk-btn-dark">
                    Start free trial <span aria-hidden>→</span>
                  </Link>
                </div>
                <p className="mk-price-fine">
                  No card to start. Cancel any time.
                </p>

                <div className="mk-price-quota">
                  <span className="mk-price-quota-label">
                    {activeUsersLabel} monthly active users
                  </span>
                  <p>
                    Counted once per person per month across your workspace. Past
                    the limit, new tours pause until the month resets — no
                    overage charges.
                  </p>
                </div>
              </div>

              <div className="mk-price-right">
                <span className="mk-mono">What is included</span>
                <ul className="mk-price-features">
                  {pricing.features.map((feature) => (
                    <li key={feature.name}>
                      <span className="mk-price-check" aria-hidden>
                        ✓
                      </span>
                      <span>
                        <b>{feature.name}</b>
                        <span className="mk-price-detail">{feature.detail}</span>
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mk-price-fine mk-price-fine-right">
                  Prices in USD. Tax is calculated at checkout. Billing runs on
                  Dodo Payments.
                </p>
              </div>
            </article>
          </div>
        </section>

        <section className="mk-section mk-section-tight">
          <div className="mk-wrap">
            <div className="mk-faq">
              <div>
                <span className="mk-eyebrow">
                  <span className="mk-eyebrow-dot" /> Billing
                </span>
                <h2 className="mk-h2">Before you start.</h2>
              </div>
              <div className="mk-faq-list">
                {questions.map((item) => (
                  <details key={item.q} className="mk-faq-item">
                    <summary>{item.q}</summary>
                    <p>{item.a}</p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
