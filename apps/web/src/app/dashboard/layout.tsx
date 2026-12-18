import { marketingFontClass } from "@/components/marketing/fonts";
import { RAIL_PREF_SCRIPT } from "@/components/app/rail-preference";
import "@/components/app/app.css";

/**
 * The dashboard shares the landing page's visual world (Switzer, off-white,
 * one indigo accent). Every nested layout supplies its own rail and wraps the
 * page in `AppFrame`; this layout only owns the design-system scope.
 */
export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: RAIL_PREF_SCRIPT }} />
      <div className={`dsh ${marketingFontClass}`}>{children}</div>
    </>
  );
}
