import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, Waypoints } from "lucide-react";
import { listProjectsForUser, requireWorkspace } from "@/lib/workspace";
import { ActionToast } from "@/components/app/feedback";
import { PageHead, SectionHead } from "@/components/app/ui";
import { NewProjectTrigger } from "./create-project-form";
import { ProjectsTable } from "./projects-table";

export const metadata = {
  title: "Projects — Mavcue",
};

type SearchParams = {
  deleted?: string;
  t?: string;
};

export default function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}

const createdAtFormat = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

async function DashboardContent({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { user } = await requireWorkspace();
  const { deleted, t } = await searchParams;
  const projects = await listProjectsForUser(user.id);
  const environmentCount = projects.reduce(
    (total, project) => total + project.environmentCount,
    0,
  );
  const totalFlows = projects.reduce(
    (total, project) => total + project.flowCount,
    0,
  );
  const liveFlows = projects.reduce(
    (total, project) => total + project.liveFlowCount,
    0,
  );

  const rows = projects.map((project) => ({
    id: project.id,
    name: project.name,
    slug: project.slug,
    environmentCount: project.environmentCount,
    flowCount: project.flowCount,
    liveFlowCount: project.liveFlowCount,
    createdAtLabel: createdAtFormat.format(project.createdAt),
  }));

  return (
    <>
      {deleted ? (
        <ActionToast
          key={`deleted-${t ?? ""}`}
          message={`Deleted project “${deleted.slice(0, 80)}”.`}
          tone="success"
          clearKeys={["deleted", "t"]}
        />
      ) : null}

      <PageHead
        title="Projects"
        description="Projects organize your tours, environments, and install keys. Open one to keep building, or create a new project."
        actions={
          <>
            <Link href="/dashboard/guide" className="dsh-btn dsh-btn-light">
              Setup guide
              <ArrowRight aria-hidden />
            </Link>
            <NewProjectTrigger />
          </>
        }
      />

      <dl className="dsh-statrow">
        <div className="dsh-stat">
          <dt>Projects</dt>
          <dd>{projects.length}</dd>
        </div>
        <div className="dsh-stat">
          <dt>Environments</dt>
          <dd>{environmentCount}</dd>
        </div>
        <div className="dsh-stat">
          <dt>Live tours</dt>
          <dd>{liveFlows}</dd>
          <span className="dsh-stat-note">
            {totalFlows} tour{totalFlows === 1 ? "" : "s"} total
          </span>
        </div>
      </dl>

      <section aria-labelledby="projects-heading">
        <SectionHead
          id="projects-heading"
          title="All projects"
          count={`${projects.length}`}
          aside={projects.length === 0 ? "Nothing here yet" : "Newest first"}
        />

        {projects.length === 0 ? (
          <EmptyProjects />
        ) : (
          <ProjectsTable projects={rows} />
        )}
      </section>
    </>
  );
}

function EmptyProjects() {
  return (
    <div className="dsh-empty dsh-empty-flat" style={{ marginTop: 14 }}>
      <span className="dsh-empty-mark" aria-hidden>
        <Waypoints />
      </span>
      <h2>No projects yet</h2>
      <p>
        Create your first project to organize tours for a product. You&apos;ll
        get development, staging, and production environments, plus a snippet
        to install in your app.
      </p>
      <NewProjectTrigger label="Create your first project" />
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div aria-hidden>
      <div className="dsh-page-head">
        <div style={{ flex: 1 }}>
          <span
            className="dsh-skel"
            style={{ display: "block", width: 200, height: 24 }}
          />
          <span
            className="dsh-skel"
            style={{ display: "block", width: 420, height: 12, marginTop: 12 }}
          />
        </div>
      </div>
      <div className="dsh-statrow">
        {[0, 1, 2].map((index) => (
          <div key={index} className="dsh-stat" style={{ height: 84 }} />
        ))}
      </div>
      <div className="dsh-card" style={{ height: 220, marginTop: 28 }} />
    </div>
  );
}
