"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, FolderKanban, Search } from "lucide-react";

export type ProjectRowItem = {
  id: string;
  name: string;
  slug: string;
  environmentCount: number;
  flowCount: number;
  liveFlowCount: number;
  createdAtLabel: string;
};

export function ProjectsTable({ projects }: { projects: ProjectRowItem[] }) {
  const [query, setQuery] = useState("");
  const trimmed = query.trim().toLowerCase();
  const filtered = trimmed
    ? projects.filter(
        (project) =>
          project.name.toLowerCase().includes(trimmed) ||
          project.slug.toLowerCase().includes(trimmed),
      )
    : projects;

  return (
    <>
      <div className="dsh-toolbar">
        <div className="dsh-search">
          <Search aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search projects…"
            aria-label="Filter projects"
            className="dsh-input"
          />
        </div>
        {trimmed ? (
          <span className="dsh-section-aside">
            {filtered.length} of {projects.length} shown
          </span>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <div className="dsh-empty dsh-empty-flat" style={{ marginTop: 14 }}>
          <h2>No matching projects</h2>
          <p>No projects match &ldquo;{query.trim()}&rdquo;.</p>
          <button
            type="button"
            className="dsh-btn dsh-btn-light dsh-btn-sm"
            onClick={() => setQuery("")}
          >
            Clear filter
          </button>
        </div>
      ) : (
        <div className="dsh-table-wrap is-projects">
          <table className="dsh-data is-projects">
            <thead>
              <tr>
                <th>Project</th>
                <th className="dsh-col-flows">Tours</th>
                <th className="dsh-col-envs">Environments</th>
                <th className="dsh-col-date">Created</th>
                <th className="dsh-col-open" aria-label="Open" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((project) => (
                <tr key={project.id} className="dsh-row">
                  <td className="dsh-cell-project">
                    <Link
                      href={`/dashboard/projects/${project.id}`}
                      className="dsh-row-project"
                    >
                      <span className="dsh-row-icon" aria-hidden>
                        <FolderKanban />
                      </span>
                      <span className="dsh-row-name">{project.name}</span>
                    </Link>
                    <span className="dsh-row-meta">
                      <code>/{project.slug}</code>
                      <span className="dsh-row-meta-extra">
                        <span aria-hidden>·</span>
                        {project.environmentCount} environment
                        {project.environmentCount === 1 ? "" : "s"}
                        <span aria-hidden>·</span>
                        {project.createdAtLabel}
                      </span>
                    </span>
                  </td>
                  <td className="dsh-cell-flows">
                    {project.liveFlowCount > 0 ? (
                      <span className="dsh-chip is-green">
                        <span className="dsh-live-dot" aria-hidden />
                        {project.liveFlowCount} live
                        {project.flowCount > project.liveFlowCount
                          ? ` · ${project.flowCount} total`
                          : ""}
                      </span>
                    ) : project.flowCount > 0 ? (
                      <span className="dsh-chip is-quiet">
                        {project.flowCount} draft tour
                        {project.flowCount === 1 ? "" : "s"}
                      </span>
                    ) : (
                      <span className="dsh-chip is-quiet">No tours yet</span>
                    )}
                  </td>
                  <td className="dsh-cell-envs dsh-col-envs">
                    <span className="dsh-row-envs">
                      {project.environmentCount} environment
                      {project.environmentCount === 1 ? "" : "s"}
                    </span>
                  </td>
                  <td className="dsh-row-date dsh-col-date">
                    {project.createdAtLabel}
                  </td>
                  <td className="dsh-row-action" aria-hidden>
                    <span className="dsh-btn dsh-btn-light dsh-btn-xs">
                      Open
                      <ArrowRight />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
