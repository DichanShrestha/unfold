"use client";

import * as React from "react";
import { seedProjects, type DemoProject } from "@/lib/demo-data";

const STORAGE_KEY = "acme.workspace.projects.v1";

type NewProjectInput = {
  name: string;
  description: string;
};

type ProjectContextValue = {
  projects: DemoProject[];
  addProject: (input: NewProjectInput) => DemoProject;
  resetProjects: () => void;
};

const ProjectContext = React.createContext<ProjectContextValue | null>(null);

export function ProjectProvider({ children }: { children: React.ReactNode }) {
  const [projects, setProjects] = React.useState<DemoProject[]>(seedProjects);
  const [hydrated, setHydrated] = React.useState(false);

  React.useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as DemoProject[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Hydration-safe by construction: the server renders the seed list,
          // and the stored demo data is only adopted after mount.
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setProjects(parsed);
        }
      }
    } catch {
      // A broken demo store should never break the app.
    }
    setHydrated(true);
  }, []);

  React.useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
    } catch {
      // Storage may be unavailable in private mode.
    }
  }, [projects, hydrated]);

  const addProject = React.useCallback((input: NewProjectInput) => {
    const project: DemoProject = {
      id: `prj_${crypto.randomUUID()}`,
      name: input.name.trim(),
      description: input.description.trim() || "No description yet.",
      status: "In progress",
      members: 1,
      updatedAt: "Just now",
      tone: "plum",
    };

    setProjects((current) => [project, ...current]);

    // A real host-app moment, exposed to onboarding flows whose steps
    // complete on an event instead of a Next button.
    window.dispatchEvent(
      new CustomEvent("onboarding:event", {
        detail: { name: "project_created" },
      }),
    );

    return project;
  }, []);

  const resetProjects = React.useCallback(() => {
    window.localStorage.removeItem(STORAGE_KEY);
    setProjects(seedProjects);
  }, []);

  const value = React.useMemo(
    () => ({ projects, addProject, resetProjects }),
    [projects, addProject, resetProjects],
  );

  return (
    <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>
  );
}

export function useProjects() {
  const context = React.useContext(ProjectContext);
  if (!context) {
    throw new Error("useProjects must be used inside ProjectProvider.");
  }
  return context;
}
