import { Suspense } from "react";
import { AppFrame, RailSkeleton } from "@/components/app/shell";
import { ProjectRail } from "@/components/app/rail";

export default function ProjectLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ projectId: string }>;
}) {
  // The promise is resolved inside the Suspense boundary so the route can
  // still prerender its shell while the project's rail data streams in.
  return (
    <AppFrame
      rail={
        <Suspense fallback={<RailSkeleton />}>
          <ProjectRail params={params} />
        </Suspense>
      }
    >
      {children}
    </AppFrame>
  );
}
