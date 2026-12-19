import { trialLabel } from "@/lib/pricing";

/** The thin bar above the marketing nav, shared by every public page. */
export function MarketingTopbar() {
  return (
    <div className="mk-topbar">
      <div className="mk-wrap mk-topbar-inner">
        <span>{trialLabel}, no card required.</span>
        <span className="mk-topbar-note">One plan · every feature included</span>
      </div>
    </div>
  );
}
