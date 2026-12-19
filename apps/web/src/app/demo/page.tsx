"use client";

import Link from "next/link";
import { useProjects } from "@/components/demo/project-provider";
import { DemoIcon } from "@/components/demo/demo-shell";
import type { ProjectStatus, ProjectTone } from "@/components/demo/demo-data";

const statusClass: Record<ProjectStatus, string> = {
  Live: "demo-status-live",
  "In progress": "demo-status-progress",
  Draft: "demo-status-draft",
};

const toneClass: Record<ProjectTone, string> = {
  sage: "demo-tone-sage",
  clay: "demo-tone-clay",
  sky: "demo-tone-sky",
  plum: "demo-tone-plum",
};

const activity = [
  {
    id: "a1",
    who: "Maya",
    action: "moved the pricing page to review in",
    project: "Website redesign",
    time: "24m",
  },
  {
    id: "a2",
    who: "Jon",
    action: "connected the analytics beta to",
    project: "Q1 launch plan",
    time: "1h",
  },
  {
    id: "a3",
    who: "Ada",
    action: "invited 2 teammates to",
    project: "Acme Studio",
    time: "3h",
  },
  {
    id: "a4",
    who: "Priya",
    action: "added interview notes to",
    project: "Customer interviews",
    time: "Yesterday",
  },
];

const nextUp = [
  { title: "Review pricing page copy", due: "Today" },
  { title: "Share beta invite list", due: "Tomorrow" },
  { title: "Prep launch retro", due: "Friday" },
];

export default function DemoOverviewPage() {
  const { projects } = useProjects();
  const activeProjects = projects.filter(
    (project) => project.status !== "Draft",
  ).length;
  const teammates = projects.reduce(
    (total, project) => total + project.members,
    0,
  );

  return (
    <div className="demo-stack">
      <section className="demo-page-head">
        <div>
          <h1>Good morning, Ada</h1>
          <p className="demo-subtle">
            {projects.length} projects, {activeProjects} moving forward this
            week.
          </p>
        </div>
        <Link
          href="/demo/projects/new"
          data-tour="create-project"
          className="demo-btn demo-btn-primary"
        >
          <DemoIcon name="plus-folder" className="demo-icon" />
          New project
        </Link>
      </section>

      <section className="demo-card demo-stats" aria-label="Workspace stats">
        <Stat
          label="Active projects"
          value={String(activeProjects)}
          hint="In progress or live"
          icon="grid"
        />
        <Stat label="Tasks due" value="5" hint="Next 7 days" icon="check" />
        <Stat
          label="Teammates"
          value={String(teammates)}
          hint="Across all projects"
          icon="users"
        />
      </section>

      <div className="demo-overview-grid">
        <section>
          <div className="demo-list-head">
            <h2>Recent projects</h2>
            <Link href="/demo/projects/new" className="demo-text-link">
              Create project
            </Link>
          </div>

          <div className="demo-card demo-projects" data-tour="project-list">
            {projects.slice(0, 5).map((project) => (
              <article key={project.id} className="demo-project-row">
                <span
                  className={`demo-project-icon ${toneClass[project.tone]}`}
                  aria-hidden="true"
                >
                  {project.name.trim().slice(0, 1).toUpperCase()}
                </span>
                <div className="demo-project-copy">
                  <div>
                    <h3>{project.name}</h3>
                    <span
                      className={`demo-status ${statusClass[project.status]}`}
                    >
                      {project.status}
                    </span>
                  </div>
                  <p>{project.description}</p>
                </div>
                <div className="demo-project-meta">
                  <span>{project.updatedAt}</span>
                  <span>{project.members} members</span>
                </div>
              </article>
            ))}
          </div>

          <div
            className="demo-integration-cta"
            data-tour="dashboard-integrations"
          >
            <div>
              <b>Connect the tools your team already uses</b>
              <p>
                Slack and GitHub are connected. Linear and Figma are ready to
                add.
              </p>
            </div>
            <Link
              href="/demo/settings/integrations"
              className="demo-btn demo-btn-outline"
            >
              Browse integrations
            </Link>
          </div>
        </section>

        <div className="demo-side-stack">
          <InsightCard projectCount={projects.length} />

          <section className="demo-next-card">
            <h2>Next up</h2>
            <ul>
              {nextUp.map((task) => (
                <li key={task.title}>
                  <span className="demo-task-dot" aria-hidden="true" />
                  <div>
                    <p>{task.title}</p>
                    <small className={task.due === "Today" ? "is-today" : ""}>
                      <DemoIcon name="clock" className="demo-icon" />
                      {task.due}
                    </small>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <section className="demo-activity" data-tour="activity-feed">
        <div className="demo-activity-head">
          <h2>Team activity</h2>
          <span>This week</span>
        </div>
        <ul>
          {activity.map((item) => (
            <li key={item.id}>
              <span className="demo-act-avatar" aria-hidden="true">
                {item.who.slice(0, 1)}
              </span>
              <p>
                <b>{item.who}</b> {item.action} <span>{item.project}</span>
              </p>
              <time>{item.time}</time>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function InsightCard({ projectCount }: { projectCount: number }) {
  return (
    <section className="demo-insight" data-tour="delayed-insight">
      <div className="demo-insight-head">
        <DemoIcon name="sparkles" className="demo-icon" />
        <h2>Weekly insight</h2>
      </div>
      <p>
        Every project has an owner and a next step.{" "}
        <b>
          {projectCount} of {projectCount}
        </b>{" "}
        projects are ready for a weekly review.
      </p>
      <div className="demo-progress" aria-hidden="true">
        {Array.from({ length: projectCount }).map((_, index) => (
          <i key={index} />
        ))}
      </div>
    </section>
  );
}

function Stat({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string;
  hint: string;
  icon: "grid" | "check" | "users";
}) {
  return (
    <div className="demo-stat">
      <div className="demo-stat-label">
        <DemoIcon name={icon} className="demo-icon" />
        <span>{label}</span>
      </div>
      <strong>{value}</strong>
      <small>{hint}</small>
    </div>
  );
}