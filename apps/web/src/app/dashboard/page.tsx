import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  FolderKanban,
  FolderPlus,
  Waypoints,
} from "lucide-react";
import {
  listProjectsForUser,
  requireWorkspace,
  type ProjectSummary,
} from "@/lib/workspace";
import { PageHead, SectionHead } from "@/components/app/ui";
import { CreateProjectForm } from "./create-project-form";

export const metadata = {
  title: "Projects — Unfold",
};

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}

const createdAtFormat = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

async function DashboardContent() {
  const { user, workspace } = await requireWorkspace();
  const projects = await listProjectsForUser(user.id);
  const environmentCount = projects.reduce(
    (total, project) => total + project.environmentCount,
    0,
  );

  return (
    <>
      <PageHead
        kicker={workspace.organization.slug}
        title="Projects"
        description="One project per product surface. Each carries its own environments, public keys and tours."
        actions={
          <>
            <Link href="/dashboard/guide" className="dsh-btn dsh-btn-light">
              Setup guide
              <ArrowRight aria-hidden />
            </Link>
            <a href="#new-project" className="dsh-btn dsh-btn-dark">
              <FolderPlus aria-hidden />
              New project
            </a>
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
          <dt>Workspace</dt>
          <dd className="dsh-stat-word">{workspace.organization.name}</dd>
          <span className="dsh-stat-note">
            {workspace.role.toLowerCase()} · {workspace.organization.slug}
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
          <div className="dsh-table-wrap">
            <table className="dsh-data">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Slug</th>
                  <th>Environments</th>
                  <th className="dsh-col-date">Created</th>
                  <th aria-label="Open" />
                </tr>
              </thead>
              <tbody>
                {projects.map((project) => (
                  <ProjectRow key={project.id} project={project} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section id="new-project" className="dsh-anchor-section" aria-labelledby="new-project-heading">
        <SectionHead
          id="new-project-heading"
          title="New project"
          aside="Three environments and keys are created instantly"
        />
        <CreateProjectForm />
      </section>
    </>
  );
}

function ProjectRow({ project }: { project: ProjectSummary }) {
  return (
    <tr>
      <td>
        <Link href={`/dashboard/projects/${project.id}`} className="dsh-row-project">
          <span className="dsh-row-icon" aria-hidden>
            <FolderKanban />
          </span>
          <span className="dsh-row-name">{project.name}</span>
        </Link>
      </td>
      <td>
        <code className="dsh-row-slug">/{project.slug}</code>
      </td>
      <td>
        <span className="dsh-row-envs">
          {project.environmentCount} env
          {project.environmentCount === 1 ? "" : "s"}
        </span>
      </td>
      <td className="dsh-row-date dsh-col-date">
        {createdAtFormat.format(project.createdAt)}
      </td>
      <td className="dsh-row-action">
        <Link
          href={`/dashboard/projects/${project.id}`}
          className="dsh-btn dsh-btn-light dsh-btn-xs"
          aria-label={`Open ${project.name}`}
        >
          Open
          <ArrowUpRight aria-hidden />
        </Link>
      </td>
    </tr>
  );
}

function EmptyProjects() {
  return (
    <div className="dsh-empty dsh-empty-flat">
      <span className="dsh-empty-mark" aria-hidden>
        <Waypoints />
      </span>
      <h2>No projects yet</h2>
      <p>
        Create a project to get development, staging and production environments
        with public keys, then drop the runtime into your app.
      </p>
      <a href="#new-project" className="dsh-btn dsh-btn-dark">
        <FolderPlus aria-hidden />
        Create your first project
      </a>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div aria-hidden>
      <div className="dsh-page-head">
        <div style={{ flex: 1 }}>
          <span className="dsh-skel" style={{ display: "block", width: 90, height: 9 }} />
          <span
            className="dsh-skel"
            style={{ display: "block", width: 240, height: 26, marginTop: 12 }}
          />
          <span
            className="dsh-skel"
            style={{ display: "block", width: 420, height: 11, marginTop: 12 }}
          />
        </div>
      </div>
      <div className="dsh-statrow">
        {[0, 1, 2].map((index) => (
          <div key={index} className="dsh-stat" style={{ height: 74 }} />
        ))}
      </div>
      <div className="dsh-card" style={{ height: 220, marginTop: 28 }} />
    </div>
  );
}
