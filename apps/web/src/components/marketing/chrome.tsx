import Link from "next/link";
import { trialLabel } from "@/lib/pricing";

/** The thin bar above the marketing nav, shared by every public page. */
export function MarketingTopbar() {
  return (
    <div className="mk-topbar">
      <div className="mk-wrap mk-topbar-inner">
        <span>
          <b>Beta</b> — {trialLabel}, no card required.
        </span>
        <Link href="/login">Start free →</Link>
      </div>
    </div>
  );
}
