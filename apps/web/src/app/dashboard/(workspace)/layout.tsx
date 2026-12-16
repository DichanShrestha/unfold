import { Suspense } from "react";
import { AppFrame, RailSkeleton } from "@/components/app/shell";
import { WorkspaceRail } from "@/components/app/rail";

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AppFrame
      rail={
        <Suspense fallback={<RailSkeleton />}>
          <WorkspaceRail />
        </Suspense>
      }
    >
      {children}
    </AppFrame>
  );
}
