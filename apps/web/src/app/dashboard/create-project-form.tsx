"use client";

import { useActionState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@onboarding/ui/components/button";
import { Input } from "@onboarding/ui/components/input";
import { Label } from "@onboarding/ui/components/label";
import { createProject } from "./actions";

export function CreateProjectForm() {
  const [state, formAction, pending] = useActionState(createProject, {});

  return (
    <form
      action={formAction}
      className="rounded-xl border border-border/80 bg-card p-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Label htmlFor="project-name">New project</Label>
          <Input
            id="project-name"
            name="name"
            required
            minLength={2}
            maxLength={80}
            placeholder="Marketing site"
            className="mt-1.5 h-9"
          />
        </div>
        <Button
          type="submit"
          size="lg"
          className="h-9 shrink-0"
          disabled={pending}
        >
          <Plus className="size-4" />
          {pending ? "Creating…" : "Create project"}
        </Button>
      </div>

      {state.error ? (
        <p role="alert" className="mt-3 text-[12px] text-destructive">
          {state.error}
        </p>
      ) : null}

      <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
        Each project gets development, staging and production environments with
        their own public keys.
      </p>
    </form>
  );
}
