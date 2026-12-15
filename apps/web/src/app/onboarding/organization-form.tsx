"use client";

import { useActionState, useState } from "react";
import { ArrowRight } from "lucide-react";
import { slugify } from "@/lib/slug";
import { createOrganization } from "./actions";

export function OrganizationForm() {
  const [state, formAction, pending] = useActionState(createOrganization, {});
  const [name, setName] = useState("");

  return (
    <form action={formAction} className="dsh-form" style={{ marginTop: 14 }}>
      <label className="dsh-field">
        <span className="dsh-label">Workspace name</span>
        <input
          id="name"
          name="name"
          autoComplete="organization"
          required
          minLength={2}
          maxLength={60}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Acme"
          className="dsh-input"
        />
        <span className="dsh-hint">
          {name.trim().length > 0 ? (
            <>
              Your project URLs and keys are grouped under{" "}
              <code>{slugify(name)}</code>.
            </>
          ) : (
            "Usually your company name. You can keep it short."
          )}
        </span>
      </label>

      {state.error ? (
        <p role="alert" className="dsh-notice is-danger">
          {state.error}
        </p>
      ) : null}

      <button
        type="submit"
        className="dsh-btn dsh-btn-dark"
        style={{ width: "100%" }}
        disabled={pending}
      >
        {pending ? "Creating workspace…" : "Create workspace"}
        <ArrowRight aria-hidden />
      </button>

      <p className="dsh-auth-foot" style={{ marginTop: 2 }}>
        You become the owner. Members and roles exist in the data model, but
        invitations are not part of this milestone.
      </p>
    </form>
  );
}
