import { Suspense } from "react";
import Link from "next/link";
import { ArrowUpRight, FolderKanban } from "lucide-react";
import { Badge } from "@onboarding/ui/components/badge";
import { listProjectsForUser, requireWorkspace } from "@/lib/workspace";
import { CreateProjectForm } from "./create-project-form";

export const metadata = {
  title: "Projects — Onboarding Builder",
};

export default function DashboardPage() {
  return (
    <div className="space-y-8">
      <Suspense fallback={<DashboardHeaderSkeleton />}>
        <DashboardHeader />
      </Suspense>

      <Suspense fallback={<ProjectsSkeleton />}>
        <Projects />
      </Suspense>
    </div>
  );
}

async function DashboardHeader() {
  const { workspace } = await requireWorkspace();

  return (
    <div>
      <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
        {workspace.organization.slug}
      </p>
      <h1 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-[28px]">
        {workspace.organization.name}
      </h1>
      <p className="mt-1.5 text-[13px] text-muted-foreground">
        Projects, environments and onboarding flows for this workspace.
      </p>
    </div>
  );
}

async function Projects() {
  const { user, workspace } = await requireWorkspace();
  const projects = await listProjectsForUser(user.id);

  return (
    <div className="space-y-6">
      <section aria-labelledby="projects-heading">
        <div className="flex items-center justify-between gap-4">
          <h2
            id="projects-heading"
            className="text-sm font-semibold tracking-tight"
          >
            Projects
            <span className="ml-2 font-mono text-[11px] font-normal text-muted-foreground">
              {projects.length}
            </span>
          </h2>
          <span className="text-[11px] text-muted-foreground">
            Your role: {workspace.role.toLowerCase()}
          </span>
        </div>

        {projects.length === 0 ? (
          <div className="mt-3 rounded-xl border border-dashed border-border bg-muted/20 px-5 py-10 text-center">
            <FolderKanban className="mx-auto size-5 text-muted-foreground" />
            <p className="mt-3 text-[13px] font-medium">No projects yet</p>
            <p className="mx-auto mt-1 max-w-xs text-[12px] leading-relaxed text-muted-foreground">
              Create one to get the three environment keys the SDK will use.
            </p>
          </div>
        ) : (
          <ul className="mt-3 overflow-hidden rounded-xl border border-border/80 bg-card">
            {projects.map((project, index) => (
              <li key={project.id}>
                <Link
                  href={`/dashboard/projects/${project.id}`}
                  className={
                    index > 0
                      ? "flex items-center gap-4 border-t border-border/70 px-4 py-3.5 transition-colors hover:bg-muted/40"
                      : "flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-muted/40"
                  }
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-border bg-muted/40">
                    <FolderKanban className="size-3.5 text-muted-foreground" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-[13px] font-medium">
                        {project.name}
                      </p>
                      <Badge variant="outline">
                        {project.environmentCount} env
                        {project.environmentCount === 1 ? "" : "s"}
                      </Badge>
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                      /{project.slug}
                    </p>
                  </div>
                  <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="new-project-heading">
        <h2
          id="new-project-heading"
          className="mb-3 text-sm font-semibold tracking-tight"
        >
          Create a project
        </h2>
        <CreateProjectForm />
      </section>
    </div>
  );
}

function DashboardHeaderSkeleton() {
  return (
    <div aria-hidden>
      <div className="h-3 w-24 animate-pulse rounded bg-muted" />
      <div className="mt-3 h-8 w-56 animate-pulse rounded bg-muted" />
      <div className="mt-3 h-4 w-80 animate-pulse rounded bg-muted" />
    </div>
  );
}

function ProjectsSkeleton() {
  return (
    <div className="space-y-6" aria-hidden>
      <div className="h-6 w-32 animate-pulse rounded bg-muted" />
      <div className="h-24 animate-pulse rounded-xl bg-muted/60" />
      <div className="h-24 animate-pulse rounded-xl bg-muted/60" />
    </div>
  );
}
