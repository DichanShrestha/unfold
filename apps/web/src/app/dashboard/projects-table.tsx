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
            placeholder="Filter projects by name or slug…"
            aria-label="Filter projects"
            className="dsh-input"
          />
        </div>
        <span className="dsh-section-aside">
          {filtered.length === projects.length
            ? `${projects.length} total`
            : `${filtered.length} of ${projects.length} shown`}
        </span>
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
        <div className="dsh-table-wrap">
          <table className="dsh-data">
            <thead>
              <tr>
                <th>Project</th>
                <th>Slug</th>
                <th>Flows</th>
                <th>Environments</th>
                <th className="dsh-col-date">Created</th>
                <th aria-label="Open" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((project) => (
                <tr key={project.id}>
                  <td>
                    <Link
                      href={`/dashboard/projects/${project.id}`}
                      className="dsh-row-project"
                    >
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
                    {project.liveFlowCount > 0 ? (
                      <span className="dsh-chip is-green">
                        <span className="dsh-live-dot" aria-hidden />
                        {project.liveFlowCount} live · {project.flowCount} total
                      </span>
                    ) : project.flowCount > 0 ? (
                      <span className="dsh-chip is-quiet">
                        {project.flowCount} draft
                        {project.flowCount === 1 ? "" : "s"}
                      </span>
                    ) : (
                      <span className="dsh-chip is-quiet">No flows</span>
                    )}
                  </td>
                  <td>
                    <span className="dsh-row-envs">
                      {project.environmentCount} env
                      {project.environmentCount === 1 ? "" : "s"}
                    </span>
                  </td>
                  <td className="dsh-row-date dsh-col-date">
                    {project.createdAtLabel}
                  </td>
                  <td className="dsh-row-action">
                    <Link
                      href={`/dashboard/projects/${project.id}`}
                      className="dsh-btn dsh-btn-light dsh-btn-xs"
                      aria-label={`Open ${project.name}`}
                    >
                      Open
                      <ArrowRight aria-hidden />
                    </Link>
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
