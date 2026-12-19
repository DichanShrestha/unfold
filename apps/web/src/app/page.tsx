import type { Metadata } from "next";
import { MarketingTopbar } from "@/components/marketing/chrome";
import { DemoPreview } from "@/components/marketing/demo-preview";
import { marketingFontClass } from "@/components/marketing/fonts";
import { Hero, MarketingNav } from "@/components/marketing/hero";
import {
  Compare,
  Faq,
  FinalCta,
  Footer,
  LogoStrip,
  Proof,
  Stories,
} from "@/components/marketing/sections";
import { siteUrl } from "@/lib/site";
import "@/components/marketing/marketing.css";

const title = "Mavcue — onboarding that proves activation";
const description =
  "Mavcue turns your real product into a guided tour. Pick elements inside your app, complete steps on a click, app event or route, and publish versioned guides with an in-app Help launcher.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title,
  description,
  applicationName: "Mavcue",
  alternates: { canonical: "/" },
  openGraph: {
    title,
    description,
    url: "/",
    siteName: "Mavcue",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
  },
};

export default function Home() {
  const demoHost = new URL(siteUrl).host;

  return (
    <div className={`mk ${marketingFontClass}`}>
      <MarketingTopbar />
      <MarketingNav />

      <main>
        <Hero />
        <DemoPreview host={demoHost} />
        <LogoStrip />
        <Stories />
        <Compare />
        <Proof />
        <Faq />
        <FinalCta />
      </main>

      <Footer />
    </div>
  );
}
