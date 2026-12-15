"use client";

import { useActionState, useState } from "react";
import { Button } from "@onboarding/ui/components/button";
import { Input } from "@onboarding/ui/components/input";
import { Label } from "@onboarding/ui/components/label";
import { slugify } from "@/lib/slug";
import { createOrganization } from "./actions";

export function OrganizationForm() {
  const [state, formAction, pending] = useActionState(createOrganization, {});
  const [name, setName] = useState("");

  return (
    <form action={formAction} className="mt-6 space-y-4">
      <div>
        <Label htmlFor="name">Workspace name</Label>
        <Input
          id="name"
          name="name"
          autoComplete="organization"
          required
          minLength={2}
          maxLength={60}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Acme"
          className="mt-1.5 h-9"
        />
        <p className="mt-1.5 text-[11px] text-muted-foreground">
          {name.trim().length > 0 ? (
            <>
              Project URLs will be grouped under{" "}
              <code className="font-mono text-[11px] text-foreground">
                {slugify(name)}
              </code>
            </>
          ) : (
            "Usually your company name."
          )}
        </p>
      </div>

      {state.error ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2 text-[12px] text-destructive"
        >
          {state.error}
        </p>
      ) : null}

      <Button type="submit" size="lg" className="h-9 w-full" disabled={pending}>
        {pending ? "Creating workspace…" : "Create workspace"}
      </Button>

      <p className="text-[11px] leading-relaxed text-muted-foreground">
        You become the owner. Members and roles exist in the data model, but
        invitations are not part of this milestone.
      </p>
    </form>
  );
}
