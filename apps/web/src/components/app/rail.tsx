import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, LogOut } from "lucide-react";
import { MavcueMark } from "@/components/marketing/brand";
import { demoUrl } from "@/components/marketing/config";
import { getProjectForUser } from "@/lib/tenancy";
import { requireWorkspace } from "@/lib/workspace";
import { signOut } from "@/app/(auth)/actions";
import { labelForEnvironment } from "./environments";
import { RailNav, type RailSection } from "./nav";
import { RailEnv } from "./rail-env";

/**
 * Both rails are server components: the workspace rail owns account and
 * workspace identity, the project rail swaps that identity for a project and
 * its environments. The frame around them (drawer, mobile bar) is client-only.
 */

const resources: RailSection = {
  label: "Resources",
  items: [
    {
      label: "Setup guide",
      href: "/dashboard/guide",
      icon: "guide",
    },
    {
      label: "Docs",
      href: "/dashboard/docs",
      icon: "docs",
    },
    ...(demoUrl
      ? [
          {
            label: "Example app",
            href: demoUrl,
            icon: "demo" as const,
            external: true,
          },
        ]
      : []),
  ],
};

const workspaceSections: RailSection[] = [
  {
    label: "Build",
    items: [
      {
        label: "Projects",
        href: "/dashboard",
        icon: "projects",
        match: ["/dashboard", "/dashboard/projects/*"],
      },
    ],
  },
  {
    label: "Account",
    items: [
      {
        label: "Billing",
        href: "/dashboard/billing",
        icon: "billing",
      },
    ],
  },
  resources,
];

export async function WorkspaceRail() {
  const { user, workspace } = await requireWorkspace();

  return (
    <aside className="dsh-rail" id="dsh-sidebar">
      <div className="dsh-rail-top">
        <RailBrand />
      </div>
      <RailWorkspace
        name={workspace.organization.name}
        slug={workspace.organization.slug}
        role={workspace.role}
      />
      <RailNav sections={workspaceSections} label="Workspace" />
      <RailAccount email={user.email} />
    </aside>
  );
}

export async function ProjectRail({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  const { user } = await requireWorkspace();
  const project = await getProjectForUser(user.id, projectId);

  if (!project) {
    notFound();
  }

  const base = `/dashboard/projects/${project.id}`;
  const sections: RailSection[] = [
    {
      label: "Project",
      items: [
        {
          label: "Overview",
          href: base,
          icon: "overview",
          match: [base],
        },
        {
          label: "Install",
          href: `${base}/install`,
          icon: "install",
        },
        {
          label: "Tours",
          href: `${base}/tours`,
          icon: "tours",
          // The flow editor belongs to Tours, not to its own destination.
          match: [`${base}/tours`, `${base}/flows/*`],
        },
        {
          label: "Delivery",
          href: `${base}/delivery`,
          icon: "delivery",
        },
      ],
    },
    resources,
  ];

  return (
    <aside className="dsh-rail" id="dsh-sidebar">
      <div className="dsh-rail-top">
        <RailBrand />
      </div>
      <Link
        href="/dashboard"
        className="dsh-rail-back"
        aria-label="All projects"
        title="All projects"
      >
        <ArrowLeft aria-hidden />
        <span className="dsh-rail-back-label">All projects</span>
      </Link>
      <div
        className="dsh-rail-project"
        title={project.name}
        aria-label={`Project: ${project.name}`}
      >
        <span className="dsh-rail-project-mark" aria-hidden>
          {project.name.slice(0, 2).toUpperCase()}
        </span>
        <span className="dsh-rail-project-copy">
          <span className="dsh-rail-project-name" title={project.name}>
            {project.name}
          </span>
          <span className="dsh-rail-project-slug">/{project.slug}</span>
        </span>
      </div>
      <Suspense fallback={<RailEnvFallback environments={project.environments} />}>
        <RailEnv
          environments={project.environments.map(({ id, kind }) => ({ id, kind }))}
        />
      </Suspense>
      <RailNav sections={sections} label="Project" />
      <RailAccount email={user.email} />
    </aside>
  );
}

function RailBrand() {
  return (
    <Link href="/dashboard" className="dsh-rail-brand" aria-label="Mavcue dashboard">
      <MavcueMark className="dsh-brand-mark" />
      <span className="dsh-rail-brand-name">Mavcue</span>
    </Link>
  );
}

function RailWorkspace({
  name,
  slug,
  role,
}: {
  name: string;
  slug: string;
  role: string;
}) {
  return (
    <div className="dsh-ws" title={name} aria-label={name}>
      <span className="dsh-ws-mark" aria-hidden>
        {name.slice(0, 2).toUpperCase()}
      </span>
      <span className="dsh-ws-copy">
        <span className="dsh-ws-name" title={name}>
          {name}
        </span>
        <span className="dsh-ws-slug">
          {slug} · {role.toLowerCase()}
        </span>
      </span>
    </div>
  );
}

function RailAccount({ email }: { email: string | null }) {
  return (
    <div className="dsh-rail-foot">
      <div className="dsh-account">
        <span className="dsh-avatar" aria-hidden>
          {(email ?? "?").slice(0, 1).toUpperCase()}
        </span>
        <span className="dsh-account-copy">
          <span className="dsh-account-email" title={email ?? undefined}>
            {email ?? "Signed in"}
          </span>
        </span>
        <form action={signOut}>
          <button
            type="submit"
            className="dsh-signout"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut aria-hidden />
          </button>
        </form>
      </div>
    </div>
  );
}

function RailEnvFallback({
  environments,
}: {
  environments: Array<{ id: string; kind: string }>;
}) {
  if (environments.length === 0) {
    return null;
  }

  return (
    <div className="dsh-rail-env" aria-hidden>
      <p className="dsh-rail-label">Environment</p>
      <div className="dsh-rail-env-list">
        {environments.map((environment) => (
          <span key={environment.id} className="dsh-rail-env-item">
            {labelForEnvironment(environment.kind)}
          </span>
        ))}
      </div>
    </div>
  );
}
