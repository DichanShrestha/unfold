"use client";

import { useActionState } from "react";
import { FolderPlus } from "lucide-react";
import { createProject } from "./actions";

export function CreateProjectForm() {
  const [state, formAction, pending] = useActionState(createProject, {});

  return (
    <form action={formAction} className="dsh-card dsh-new">
      <div className="dsh-new-copy">
        <h2 className="dsh-h3">Name your project</h2>
        <p className="dsh-hint">
          One product surface per project. You can add more at any time — each
          stays isolated.
        </p>
        <div className="dsh-env-chips">
          <span className="dsh-env-chip">Development</span>
          <span className="dsh-env-chip">Staging</span>
          <span className="dsh-env-chip">Production</span>
        </div>
      </div>

      <div className="dsh-new-form">
        <label className="dsh-label" htmlFor="project-name">
          Project name
        </label>
        <div className="dsh-form-row">
          <input
            id="project-name"
            name="name"
            required
            minLength={2}
            maxLength={80}
            placeholder="Marketing site"
            className="dsh-input"
            autoComplete="off"
          />
          <button
            type="submit"
            className="dsh-btn dsh-btn-dark"
            disabled={pending}
          >
            <FolderPlus aria-hidden />
            {pending ? "Creating…" : "Create"}
          </button>
        </div>

        {state.error ? (
          <p role="alert" className="dsh-notice is-danger">
            {state.error}
          </p>
        ) : null}

        <p className="dsh-hint">
          You&apos;ll land on setup with the SDK snippet already filled in.
        </p>
      </div>
    </form>
  );
}
