import { Badge } from "@onboarding/ui/components/badge";
import { buttonVariants } from "@onboarding/ui/lib/button-variants";
import { StatusPanel } from "@/components/status-panel";
import { cn } from "@onboarding/ui/lib/utils";

const surfaces = [
  {
    index: "01",
    title: "Control plane",
    path: "apps/web",
    badge: "Configured",
    description:
      "Next.js App Router, Tailwind 4, shadcn/ui and Prisma against Supabase Postgres. Auth, projects and publishing land here.",
  },
  {
    index: "02",
    title: "Authoring surface",
    path: "packages/picker",
    badge: "Scaffolded",
    description:
      "An SDK-only element picker. It runs inside the customer's app, highlights real elements and returns a validated selector. No browser extension.",
  },
  {
    index: "03",
    title: "Runtime",
    path: "packages/runtime",
    badge: "Scaffolded",
    description:
      "A framework-independent SDK for same-origin multi-route journeys, spotlight rendering and a narrow analytics event stream.",
  },
] as const;

const deferred = [
  "Chrome extension",
  "Billing",
  "AI generation",
  "Session replay",
  "Surveys",
  "A/B testing",
  "Cross-domain flows",
] as const;

export default function Home() {
  const demoUrl = process.env.NEXT_PUBLIC_DEMO_URL ?? "http://localhost:3001";

  return (
    <div className="relative flex min-h-full flex-1 flex-col overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-20 bg-[radial-gradient(ellipse_70%_50%_at_50%_-10%,color-mix(in_oklch,var(--primary)_11%,transparent),transparent_70%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 opacity-40 [background-image:radial-gradient(var(--border)_1px,transparent_1px)] [background-size:24px_24px] [mask-image:linear-gradient(to_bottom,black,transparent_72%)]"
      />

      <header className="border-b border-border/60 bg-background/60 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <div className="flex items-center gap-2.5">
            <span className="relative grid size-8 place-items-center rounded-[10px] bg-primary text-primary-foreground shadow-sm">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden
                className="size-4"
              >
                <circle cx="12" cy="12" r="3.25" fill="currentColor" />
                <path
                  d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <span className="text-[15px] font-semibold tracking-tight">
              Onboarding Builder
            </span>
            <Badge variant="outline" className="ml-1 hidden sm:inline-flex">
              Milestone 1
            </Badge>
          </div>

          <div className="flex items-center gap-5">
            <a
              href={demoUrl}
              target="_blank"
              rel="noreferrer"
              className="hidden text-sm font-medium text-muted-foreground transition-colors hover:text-foreground sm:inline"
            >
              Demo app <span aria-hidden>↗</span>
            </a>
            <a
              href="/login"
              className={cn(buttonVariants({ size: "sm" }), "h-8 px-3")}
            >
              Sign in
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pt-16 pb-20 sm:px-8 lg:pt-24">
        <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
              <span className="inline-block size-1.5 rounded-full bg-primary" />
              Milestone 1 · Accounts and projects
            </div>

            <h1 className="mt-5 max-w-xl text-balance text-4xl font-semibold leading-[1.05] tracking-[-0.03em] sm:text-5xl lg:text-[3.35rem]">
              A real foundation for onboarding that feels designed.
            </h1>

            <p className="mt-6 max-w-lg text-pretty text-[15px] leading-7 text-muted-foreground sm:text-base">
              Sign in, create a workspace, and get development, staging and
              production keys for every project. Everything below describes what
              is actually running — no mock metrics, no placeholder features.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                href="/login"
                className={cn(buttonVariants({ size: "lg" }), "h-10 px-4")}
              >
                Sign in
              </a>
              <a
                href={demoUrl}
                target="_blank"
                rel="noreferrer"
                className={cn(
                  buttonVariants({ variant: "outline", size: "lg" }),
                  "h-10 px-4",
                )}
              >
                Open the demo app
                <span aria-hidden className="ml-1.5 text-muted-foreground">
                  ↗
                </span>
              </a>
            </div>

            <dl className="mt-10 grid max-w-md grid-cols-3 gap-6 border-t border-border/70 pt-6">
              <div>
                <dt className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                  Apps
                </dt>
                <dd className="mt-1 font-mono text-sm">2</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                  Shared packages
                </dt>
                <dd className="mt-1 font-mono text-sm">4</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                  Flow schema
                </dt>
                <dd className="mt-1 font-mono text-sm">v1</dd>
              </div>
            </dl>
          </div>

          <StatusPanel />
        </div>

        <section className="mt-20 lg:mt-28" aria-labelledby="surfaces-heading">
          <div className="flex items-end justify-between gap-6 border-b border-border/70 pb-4">
            <h2
              id="surfaces-heading"
              className="text-sm font-medium tracking-tight"
            >
              Three surfaces, one product
            </h2>
            <span className="font-mono text-[11px] text-muted-foreground">
              apps/ + packages/
            </span>
          </div>

          <div className="grid gap-px overflow-hidden rounded-xl border border-border/70 bg-border/70 md:grid-cols-3">
            {surfaces.map((surface) => (
              <article
                key={surface.path}
                className="group flex flex-col bg-card/80 p-6 transition-colors hover:bg-card"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {surface.index}
                  </span>
                  <Badge
                    variant={surface.badge === "Configured" ? "secondary" : "outline"}
                  >
                    {surface.badge}
                  </Badge>
                </div>
                <h3 className="mt-5 text-base font-medium tracking-tight">
                  {surface.title}
                </h3>
                <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                  {surface.path}
                </p>
                <p className="mt-4 text-[13px] leading-relaxed text-muted-foreground">
                  {surface.description}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-12 rounded-xl border border-dashed border-border bg-muted/30 p-6 sm:p-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-sm">
              <h2 className="text-sm font-medium">Deliberately not built yet</h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
                Scope is held until the picker, multi-route runtime and
                publishing path are proven. These are deferred, not forgotten.
              </p>
            </div>
            <ul className="flex flex-wrap gap-2 sm:max-w-md sm:justify-end">
              {deferred.map((item) => (
                <li
                  key={item}
                  className="rounded-full border border-border bg-background px-2.5 py-1 text-[11px] text-muted-foreground"
                >
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className="border-t border-border/60">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-5 py-6 text-[11px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <span>Milestone 1 · Accounts and projects</span>
          <div className="flex flex-wrap gap-x-5 gap-y-1 font-mono">
            <span>docs/architecture.md</span>
            <span>docs/roadmap.md</span>
            <span>docs/risks.md</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
