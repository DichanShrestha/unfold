"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { FolderPlus, LoaderCircle, X } from "lucide-react";
import { slugify } from "@/lib/slug";
import { createProject } from "./actions";

const focusable =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function NewProjectTrigger({
  label = "New project",
  variant = "dark",
}: {
  label?: string;
  variant?: "dark" | "brand";
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        window.requestAnimationFrame(() => triggerRef.current?.focus());
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function close() {
    setOpen(false);
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        className={`dsh-btn ${variant === "brand" ? "dsh-btn-brand" : "dsh-btn-dark"}`}
      >
        <FolderPlus aria-hidden />
        {label}
      </button>

      {open ? <CreateProjectModal onClose={close} /> : null}
    </>
  );
}

function CreateProjectModal({ onClose }: { onClose: () => void }) {
  const [state, formAction, pending] = useActionState(createProject, {});
  const [name, setName] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);

  // Keep keyboard focus inside the dialog and stop the page behind it.
  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Tab") {
        return;
      }

      const nodes = Array.from(
        dialog?.querySelectorAll<HTMLElement>(focusable) ?? [],
      ).filter((node) => node.offsetParent !== null);

      if (nodes.length === 0) {
        return;
      }

      const first = nodes[0];
      const last = nodes.at(-1);

      if (!first || !last) {
        return;
      }

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    dialog.addEventListener("keydown", onKeyDown);

    return () => {
      dialog.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  const preview = slugify(name.trim() || "project-name");

  return (
    <div
      className="dsh-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-project-modal-title"
      aria-describedby="new-project-modal-desc"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="dsh-modal" ref={dialogRef}>
        <div className="dsh-modal-head">
          <div>
            <h2 id="new-project-modal-title" className="dsh-modal-title">
              Create project
            </h2>
            <p id="new-project-modal-desc" className="dsh-modal-desc">
              Each project includes Development, Staging, and Production
              environments, each with its own install key.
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
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Marketing site or Web app"
                className="dsh-input"
                style={{ marginTop: 8 }}
                autoComplete="off"
                aria-describedby="project-slug-preview"
              />
              <p className="dsh-hint" id="project-slug-preview">
                Your setup page will open with the install snippet ready for{" "}
                <code className="dsh-inline-code">/{preview}</code>.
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
              {pending ? (
                <LoaderCircle className="dsh-spin" aria-hidden />
              ) : (
                <FolderPlus aria-hidden />
              )}
              {pending ? "Creating…" : "Create project"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
