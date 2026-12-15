import type { Metadata } from "next";
import { marketingFontClass } from "@/components/marketing/fonts";
import { Hero, MarketingNav } from "@/components/marketing/hero";
import {
  Blocks,
  Case,
  Compare,
  Faq,
  FinalCta,
  Footer,
  How,
  LogoStrip,
  Start,
  Why,
} from "@/components/marketing/sections";
import "@/components/marketing/marketing.css";

export const metadata: Metadata = {
  title: "Unfold — onboarding that proves activation",
  description:
    "Unfold is the onboarding builder for product teams. Pick real elements inside your app, publish versioned tours, and end each step on a click, an app event or a route — never on a Next button.",
  applicationName: "Unfold",
  openGraph: {
    title: "Unfold — onboarding that proves activation",
    description:
      "Pick real elements inside your app, publish versioned tours, and end each step on a click, an app event or a route.",
    type: "website",
  },
};

export default function Home() {
  return (
    <div className={`mk ${marketingFontClass}`}>
      <div className="mk-topbar">
        <div className="mk-wrap mk-topbar-inner">
          <span>
            <b>Beta</b> — Unfold is free while the first teams onboard.
          </span>
          <a href="/login">Start free →</a>
        </div>
      </div>

      <MarketingNav />

      <main>
        <Hero />
        <LogoStrip />
        <Blocks />
        <How />
        <Compare />
        <Why />
        <Case />
        <Start />
        <Faq />
        <FinalCta />
      </main>

      <Footer />
    </div>
  );
}
