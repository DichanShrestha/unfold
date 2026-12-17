"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Trash2, X } from "lucide-react";
import { SubmitButton } from "@/components/app/feedback";
import { deleteProject } from "./actions";

const focusable =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function DeleteProjectButton({
  projectId,
  projectName,
}: {
  projectId: string;
  projectName: string;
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
        className="dsh-btn dsh-btn-danger"
        onClick={() => setOpen(true)}
      >
        <Trash2 aria-hidden />
        Delete project
      </button>

      {open ? (
        <DeleteProjectDialog
          projectId={projectId}
          projectName={projectName}
          onClose={close}
        />
      ) : null}
    </>
  );
}

function DeleteProjectDialog({
  projectId,
  projectName,
  onClose,
}: {
  projectId: string;
  projectName: string;
  onClose: () => void;
}) {
  const [confirmation, setConfirmation] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const matches =
    confirmation.trim().toLowerCase() === projectName.trim().toLowerCase();

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    inputRef.current?.focus();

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

  return (
    <div
      className="dsh-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-project-modal-title"
      aria-describedby="delete-project-modal-desc"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="dsh-modal" ref={dialogRef}>
        <div className="dsh-modal-head">
          <div>
            <span className="dsh-danger-mark" aria-hidden>
              <AlertTriangle />
            </span>
            <h2 id="delete-project-modal-title" className="dsh-modal-title">
              Delete project
            </h2>
            <p id="delete-project-modal-desc" className="dsh-modal-desc">
              This permanently deletes <strong>{projectName}</strong> and all of
              its environments, install keys, drafts, published tours, and
              results. Live tours stop immediately. This cannot be undone.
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

        <form
          action={deleteProject}
          className="dsh-modal-body"
          onSubmit={(event) => {
            if (!matches) {
              event.preventDefault();
            }
          }}
        >
          <input type="hidden" name="projectId" value={projectId} />
          <div className="dsh-form">
            <div>
              <label className="dsh-label" htmlFor="delete-project-confirm">
                Type {projectName} to confirm
              </label>
              <input
                ref={inputRef}
                id="delete-project-confirm"
                name="confirm"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                className="dsh-input"
                style={{ marginTop: 8 }}
                autoComplete="off"
                aria-describedby="delete-project-hint"
              />
              <p className="dsh-hint" id="delete-project-hint">
                This cannot be undone. Tours in this project stop for visitors
                right away.
              </p>
            </div>
          </div>

          <div className="dsh-modal-foot">
            <button
              type="button"
              onClick={onClose}
              className="dsh-btn dsh-btn-light dsh-btn-sm"
            >
              Cancel
            </button>
            <SubmitButton
              className="dsh-btn dsh-btn-danger dsh-btn-sm"
              icon={<Trash2 aria-hidden />}
              pendingLabel="Deleting…"
              disabled={!matches}
            >
              Delete project
            </SubmitButton>
          </div>
        </form>
      </div>
    </div>
  );
}
