"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  FolderKanban,
  ListTodo,
  Plus,
  Users,
} from "lucide-react";
import { useProjects } from "@/components/project-provider";
import { DelayedInsight } from "@/components/delayed-insight";
import { toneClasses, type ProjectStatus } from "@/lib/demo-data";
import { cx } from "@/lib/cx";

const statusStyles: Record<ProjectStatus, string> = {
  Live: "bg-emerald-50 text-emerald-700 ring-emerald-600/15",
  "In progress": "bg-amber-50 text-amber-700 ring-amber-600/15",
  Draft: "bg-zinc-100 text-zinc-600 ring-zinc-500/15",
};

const activity = [
  {
    id: "a1",
    who: "Maya",
    action: "moved the pricing page to review",
    project: "Website redesign",
    time: "24m",
  },
  {
    id: "a2",
    who: "Jon",
    action: "connected the analytics beta",
    project: "Q1 launch plan",
    time: "1h",
  },
  {
    id: "a3",
    who: "Ada",
    action: "invited 2 teammates",
    project: "Acme Studio",
    time: "3h",
  },
  {
    id: "a4",
    who: "Priya",
    action: "added interview notes",
    project: "Customer interviews",
    time: "Yesterday",
  },
] as const;

export default function DashboardPage() {
  const { projects } = useProjects();
  const activeProjects = projects.filter(
    (project) => project.status !== "Draft",
  ).length;
  const teammates = projects.reduce(
    (total, project) => total + project.members,
    0,
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-soft">
            Your workspace at a glance
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-[28px]">
            Good morning, Ada
          </h1>
          <p className="mt-1.5 text-[13px] text-soft">
            {projects.length} projects · {activeProjects} moving forward
          </p>
        </div>

        <Link
          href="/projects/new"
          data-tour="create-project"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-[13px] font-medium text-white shadow-sm transition-colors hover:bg-accent-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <Plus className="size-4" />
          New project
        </Link>
      </div>

      <section className="grid gap-3 sm:grid-cols-3" aria-label="Workspace stats">
        <Stat
          icon={<FolderKanban className="size-4" />}
          label="Active projects"
          value={activeProjects}
          hint="In progress or live"
        />
        <Stat
          icon={<ListTodo className="size-4" />}
          label="Tasks due"
          value={5}
          hint="Next 7 days"
        />
        <Stat
          icon={<Users className="size-4" />}
          label="Teammates"
          value={teammates}
          hint="Across all projects"
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
        <section aria-labelledby="projects-heading">
          <div className="flex items-center justify-between gap-4">
            <h2
              id="projects-heading"
              className="text-sm font-semibold tracking-tight"
            >
              Recent projects
            </h2>
            <Link
              href="/projects/new"
              className="text-[12px] font-medium text-accent transition-colors hover:text-accent-strong"
            >
              Create project
            </Link>
          </div>

          <div
            className="mt-3 overflow-hidden rounded-xl border border-line bg-surface"
            data-tour="project-list"
          >
            {projects.slice(0, 5).map((project, index) => (
              <article
                key={project.id}
                className={cx(
                  "group flex items-start gap-3 px-4 py-4 transition-colors hover:bg-page/60",
                  index > 0 && "border-t border-line",
                )}
              >
                <span
                  aria-hidden
                  className={cx(
                    "mt-1 grid size-9 shrink-0 place-items-center rounded-lg",
                    toneClasses[project.tone].surface,
                  )}
                >
                  <span
                    className={cx(
                      "size-2.5 rounded-full",
                      toneClasses[project.tone].dot,
                    )}
                  />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[13px] font-medium">{project.name}</h3>
                    <span
                      className={cx(
                        "rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ring-inset",
                        statusStyles[project.status],
                      )}
                    >
                      {project.status}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-[12px] text-soft">
                    {project.description}
                  </p>
                </div>

                <div className="hidden shrink-0 text-right sm:block">
                  <p className="text-[11px] text-soft">{project.updatedAt}</p>
                  <p className="mt-1 text-[11px] text-soft">
                    {project.members} members
                  </p>
                </div>
              </article>
            ))}
          </div>

          <div
            className="mt-4 flex flex-col gap-4 rounded-xl border border-line bg-accent-soft/60 p-4 sm:flex-row sm:items-center sm:justify-between"
            data-tour="dashboard-integrations"
          >
            <div>
              <p className="text-[13px] font-medium">
                Connect the tools your team already uses
              </p>
              <p className="mt-1 text-[12px] text-soft">
                Slack and GitHub are connected. Linear and Figma are ready to add.
              </p>
            </div>
            <a
              href="/settings/integrations"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-accent/20 bg-surface px-3 py-1.5 text-[12px] font-medium text-accent-strong transition-colors hover:bg-white"
            >
              Browse integrations
              <ArrowUpRight className="size-3.5" />
            </a>
          </div>
        </section>

        <div className="space-y-4">
          <DelayedInsight projectCount={projects.length} />

          <section
            className="rounded-xl border border-line bg-surface p-4"
            aria-labelledby="next-heading"
          >
            <h2 id="next-heading" className="text-sm font-semibold tracking-tight">
              Next up
            </h2>
            <ul className="mt-3 space-y-3">
              {[
                { title: "Review pricing page copy", due: "Today" },
                { title: "Share beta invite list", due: "Tomorrow" },
                { title: "Prep launch retro", due: "Friday" },
              ].map((task) => (
                <li key={task.title} className="flex items-start gap-2.5">
                  <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border border-line">
                    <span className="size-1.5 rounded-full bg-line" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[12px] leading-snug">{task.title}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-soft">
                      <Clock3 className="size-3" />
                      {task.due}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <section
        className="rounded-xl border border-line bg-surface"
        aria-labelledby="activity-heading"
        data-tour="activity-feed"
      >
        <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
          <h2
            id="activity-heading"
            className="text-sm font-semibold tracking-tight"
          >
            Team activity
          </h2>
          <span className="text-[11px] text-soft">This week</span>
        </div>
        <ul className="divide-y divide-line">
          {activity.map((item) => (
            <li key={item.id} className="flex items-center gap-3 px-4 py-3">
              <CheckCircle2 className="size-4 shrink-0 text-accent/70" />
              <p className="min-w-0 flex-1 truncate text-[12px]">
                <span className="font-medium">{item.who}</span>{" "}
                <span className="text-soft">{item.action}</span>{" "}
                <span className="text-soft">· {item.project}</span>
              </p>
              <span className="shrink-0 text-[11px] text-soft">{item.time}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  hint: string;
}) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <div className="flex items-center gap-2 text-soft">
        {icon}
        <span className="text-[11px] font-medium uppercase tracking-[0.1em]">
          {label}
        </span>
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight">{value}</p>
      <p className="mt-0.5 text-[11px] text-soft">{hint}</p>
    </div>
  );
}
