"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Check } from "lucide-react";
import Link from "next/link";
import { useProjects } from "@/components/project-provider";

export default function NewProjectPage() {
  const router = useRouter();
  const { addProject } = useProjects();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (name.trim().length < 2) {
      setError("Give the project a name of at least 2 characters.");
      return;
    }

    addProject({ name, description });
    router.push("/");
  }

  return (
    <div className="max-w-xl">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-[12px] font-medium text-soft transition-colors hover:text-ink"
      >
        <ArrowLeft className="size-3.5" />
        Back to overview
      </Link>

      <h1 className="mt-4 text-2xl font-semibold tracking-tight">
        Create a project
      </h1>
      <p className="mt-1.5 text-[13px] text-soft">
        Projects keep briefs, tasks and integrations in one place. You can
        rename it later.
      </p>

      <form
        onSubmit={handleSubmit}
        className="mt-6 rounded-xl border border-line bg-surface p-5"
        data-tour="project-form"
      >
        <div className="space-y-4">
          <div>
            <label
              htmlFor="project-name"
              className="text-[12px] font-medium"
            >
              Project name
            </label>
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
              data-tour="project-name-input"
              className="mt-1.5 h-9 w-full rounded-lg border border-line bg-page/50 px-3 text-[13px] outline-none transition-colors placeholder:text-soft/70 focus:border-accent/40 focus:bg-surface focus:ring-3 focus:ring-accent/10"
            />
          </div>

          <div>
            <label
              htmlFor="project-description"
              className="text-[12px] font-medium"
            >
              Description <span className="text-soft">(optional)</span>
            </label>
            <textarea
              id="project-description"
              name="description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="What is this project for?"
              rows={3}
              className="mt-1.5 w-full resize-none rounded-lg border border-line bg-page/50 px-3 py-2 text-[13px] outline-none transition-colors placeholder:text-soft/70 focus:border-accent/40 focus:bg-surface focus:ring-3 focus:ring-accent/10"
            />
          </div>
        </div>

        {error ? (
          <p role="alert" className="mt-4 text-[12px] text-red-600">
            {error}
          </p>
        ) : null}

        <div className="mt-5 flex items-center justify-end gap-2 border-t border-line pt-4">
          <Link
            href="/"
            className="inline-flex h-9 items-center rounded-lg px-3 text-[12px] font-medium text-soft transition-colors hover:text-ink"
          >
            Cancel
          </Link>
          <button
            type="submit"
            data-tour="create-project-submit"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-[12px] font-medium text-white shadow-sm transition-colors hover:bg-accent-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <Check className="size-3.5" />
            Create project
          </button>
        </div>
      </form>

      <p className="mt-4 text-[11px] leading-relaxed text-soft">
        This demo stores projects in localStorage so onboarding flows can be
        replayed from a clean state. Reset it from the footer at any time.
      </p>
    </div>
  );
}
