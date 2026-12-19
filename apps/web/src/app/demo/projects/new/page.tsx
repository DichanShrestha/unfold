"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useProjects } from "@/components/demo/project-provider";
import { DemoIcon } from "@/components/demo/demo-shell";

export default function DemoNewProjectPage() {
  const router = useRouter();
  const { addProject } = useProjects();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);

  const trimmedName = name.trim();
  const trimmedDescription = description.trim();

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (trimmedName.length < 2) {
      setError("Give the project a name of at least 2 characters.");
      return;
    }

    addProject({ name, description });
    router.push("/demo");
  }

  return (
    <div className="demo-form-page">
      <Link href="/demo" className="demo-back-link">
        <DemoIcon name="arrow" className="demo-icon" />
        Back to overview
      </Link>

      <h1>Create a project</h1>
      <p className="demo-subtle">
        Projects keep briefs, tasks and integrations in one place. You can
        rename it later.
      </p>

      <div className="demo-form-layout">
        <form
          onSubmit={handleSubmit}
          className="demo-card demo-form"
          data-tour="project-form"
          noValidate
        >
          <div className="demo-field">
            <label htmlFor="project-name">Project name</label>
            <input
              id="project-name"
              name="name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setError(null);
              }}
              placeholder="Spring campaign"
              autoComplete="off"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "project-name-error" : undefined}
              data-tour="project-name-input"
            />
          </div>

          <div className="demo-field">
            <label htmlFor="project-description">
              Description <span>(optional)</span>
            </label>
            <textarea
              id="project-description"
              name="description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="What is this project for?"
              rows={3}
            />
          </div>

          {error ? (
            <p role="alert" id="project-name-error" className="demo-form-error">
              {error}
            </p>
          ) : null}

          <div className="demo-form-actions">
            <Link href="/demo" className="demo-btn demo-btn-ghost">
              Cancel
            </Link>
            <button
              type="submit"
              data-tour="create-project-submit"
              className="demo-btn demo-btn-primary"
            >
              <DemoIcon name="check" className="demo-icon" />
              Create project
            </button>
          </div>
        </form>

        <aside className="demo-preview" aria-label="Project preview">
          <span className="demo-preview-label">Preview</span>
          <p className="demo-preview-hint">
            How it will appear in your project list.
          </p>
          <div className="demo-card">
            <article className="demo-project-row">
              <span
                className="demo-project-icon demo-tone-sage"
                aria-hidden="true"
              >
                {(trimmedName.slice(0, 1) || "U").toUpperCase()}
              </span>
              <div className="demo-project-copy">
                <div>
                  <h3>{trimmedName || "Untitled project"}</h3>
                  <span className="demo-status demo-status-draft">Draft</span>
                </div>
                <p className={trimmedDescription ? "" : "is-empty"}>
                  {trimmedDescription || "No description yet."}
                </p>
              </div>
            </article>
          </div>
        </aside>
      </div>

      <p className="demo-form-note">
        This demo stores projects in localStorage so onboarding flows can be
        replayed from a clean state. Reset it from the footer at any time.
      </p>
    </div>
  );
}