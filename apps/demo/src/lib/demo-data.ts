export type ProjectStatus = "Live" | "In progress" | "Draft";
export type ProjectTone = "sage" | "clay" | "sky" | "plum";

export type DemoProject = {
  id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  members: number;
  updatedAt: string;
  tone: ProjectTone;
};

export const seedProjects: DemoProject[] = [
  {
    id: "prj_website_redesign",
    name: "Website redesign",
    description: "New marketing site and pricing page.",
    status: "Live",
    members: 4,
    updatedAt: "2 hours ago",
    tone: "sage",
  },
  {
    id: "prj_q1_launch",
    name: "Q1 launch plan",
    description: "Coordinating the analytics beta release.",
    status: "In progress",
    members: 3,
    updatedAt: "Yesterday",
    tone: "clay",
  },
  {
    id: "prj_interviews",
    name: "Customer interviews",
    description: "Notes and synthesis from February calls.",
    status: "Draft",
    members: 2,
    updatedAt: "3 days ago",
    tone: "sky",
  },
];

export const toneClasses: Record<
  ProjectTone,
  { dot: string; surface: string }
> = {
  sage: { dot: "bg-emerald-500", surface: "bg-emerald-50" },
  clay: { dot: "bg-orange-500", surface: "bg-orange-50" },
  sky: { dot: "bg-sky-500", surface: "bg-sky-50" },
  plum: { dot: "bg-fuchsia-500", surface: "bg-fuchsia-50" },
};

export const integrations = [
  {
    id: "slack",
    name: "Slack",
    description: "Post project updates to a channel your team already watches.",
    category: "Communication",
    connected: true,
  },
  {
    id: "linear",
    name: "Linear",
    description: "Sync project tasks with your engineering issue tracker.",
    category: "Engineering",
    connected: false,
  },
  {
    id: "github",
    name: "GitHub",
    description: "Link pull requests and releases to projects.",
    category: "Engineering",
    connected: true,
  },
  {
    id: "figma",
    name: "Figma",
    description: "Attach design files and previews to project briefs.",
    category: "Design",
    connected: false,
  },
  {
    id: "stripe",
    name: "Stripe",
    description: "Connect revenue data to launch and growth projects.",
    category: "Finance",
    connected: false,
  },
] as const;
