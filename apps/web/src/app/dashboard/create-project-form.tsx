"use client";

import { useActionState, useEffect, useState } from "react";
import { FolderPlus, X } from "lucide-react";
import { createProject } from "./actions";

export function NewProjectTrigger({
  label = "New project",
  variant = "dark",
}: {
  label?: string;
  variant?: "dark" | "brand";
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`dsh-btn ${variant === "brand" ? "dsh-btn-brand" : "dsh-btn-dark"}`}
      >
        <FolderPlus aria-hidden />
        {label}
      </button>

      {open ? <CreateProjectModal onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function CreateProjectModal({ onClose }: { onClose: () => void }) {
  const [state, formAction, pending] = useActionState(createProject, {});

  return (
    <div
      className="dsh-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-project-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="dsh-modal">
        <div className="dsh-modal-head">
          <div>
            <h2 id="new-project-modal-title" className="dsh-modal-title">
              Create project
            </h2>
            <p className="dsh-modal-desc">
              Each project gets isolated Development, Staging, and Production
              environments with public keys.
            </p>
          </div>
          <button
            type="button"
            className="dsh-icon-btn"
            onClick={onClose}
            aria-label="Close"
          >
            <X aria-hidden style={{ width: 15, height: 15 }} />
          </button>
        </div>

        <form action={formAction} className="dsh-modal-body">
          <div className="dsh-form">
            <div>
              <label className="dsh-label" htmlFor="project-name">
                Project name
              </label>
              <input
                id="project-name"
                name="name"
                required
                autoFocus
                minLength={2}
                maxLength={80}
                placeholder="e.g. Marketing site or Web app"
                className="dsh-input"
                style={{ marginTop: 8 }}
                autoComplete="off"
              />
              <p className="dsh-hint">
                You&apos;ll land directly on setup with your SDK snippet ready.
              </p>
            </div>

            <div className="dsh-env-chips" style={{ marginTop: 2 }}>
              <span className="dsh-env-chip">Development</span>
              <span className="dsh-env-chip">Staging</span>
              <span className="dsh-env-chip">Production</span>
            </div>

            {state.error ? (
              <p role="alert" className="dsh-notice is-danger">
                {state.error}
              </p>
            ) : null}
          </div>

          <div className="dsh-modal-foot">
            <button
              type="button"
              onClick={onClose}
              className="dsh-btn dsh-btn-light dsh-btn-sm"
              disabled={pending}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="dsh-btn dsh-btn-dark dsh-btn-sm"
              disabled={pending}
            >
              <FolderPlus aria-hidden />
              {pending ? "Creating…" : "Create project"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
