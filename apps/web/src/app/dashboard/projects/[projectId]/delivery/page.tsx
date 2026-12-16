import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, Check, ShieldCheck } from "lucide-react";
import { CopyButton } from "@/components/app/copy";
import { PageHead, SectionHead } from "@/components/app/ui";
import { ENVIRONMENT_META, loadProject, projectPath } from "../project-data";
import { ProjectCrumbs } from "../project-head";

export const metadata = {
  title: "Delivery — Unfold",
};

type SearchParams = { env?: string };

export default function ProjectDeliveryPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense fallback={<DeliverySkeleton />}>
      <Delivery params={params} searchParams={searchParams} />
    </Suspense>
  );
}

function hostOf(origin: string): string {
  try {
    return new URL(origin).host;
  } catch {
    return origin;
  }
}

async function Delivery({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { projectId } = await params;
  const { env } = await searchParams;
  const { project } = await loadProject(projectId, env);
  const totalOrigins = project.environments.reduce(
    (total, item) => total + item.allowedOrigins.length,
    0,
  );

  return (
    <>
      <ProjectCrumbs name={project.name} />

      <PageHead
        kicker="Delivery"
        title="Delivery and keys"
        description="Each environment has its own key and origin list. A published version is what delivery serves — drafts are never sent to a browser."
        meta={
          <>
            <span className="dsh-chip is-quiet">
              {project.environments.length} environment
              {project.environments.length === 1 ? "" : "s"}
            </span>
            <span className={`dsh-chip${totalOrigins > 0 ? " is-green" : " is-quiet"}`}>
              <ShieldCheck aria-hidden />
              {totalOrigins} allowed origin{totalOrigins === 1 ? "" : "s"}
            </span>
            <span className="dsh-chip is-quiet">GET /api/sdk/flows</span>
          </>
        }
        actions={
          <Link href={projectPath(project.id, "install")} className="dsh-btn dsh-btn-dark">
            Install a key
            <ArrowRight aria-hidden />
          </Link>
        }
      />

      <section className="dsh-block" aria-labelledby="delivery-heading">
        <SectionHead
          id="delivery-heading"
          title="Environments"
          aside="Manage opens that environment in Install"
        />

        <div className="dsh-envrows">
          {project.environments.map((item) => {
            const meta = ENVIRONMENT_META[item.kind];

            return (
              <div key={item.id} className="dsh-envrow">
                <div className="dsh-envrow-meta">
                  <span className="dsh-row-name">{meta.label}</span>
                  <span className="dsh-row-sub">{meta.description}</span>
                </div>

                <div className="dsh-envrow-body">
                  <div className="dsh-key">
                    <code>{item.publicKey}</code>
                    <CopyButton value={item.publicKey} />
                  </div>

                  <div className="dsh-origins" style={{ marginTop: 0 }}>
                    {item.allowedOrigins.length === 0 ? (
                      <span className="dsh-chip is-quiet">
                        <ShieldCheck aria-hidden />
                        No origins
                      </span>
                    ) : (
                      item.allowedOrigins.map((allowed) => (
                        <span key={allowed} className="dsh-chip is-green">
                          <Check aria-hidden />
                          {hostOf(allowed)}
                        </span>
                      ))
                    )}
                  </div>
                </div>

                <div className="dsh-envrow-action">
                  <Link
                    href={`${projectPath(project.id, "install")}?env=${item.id}`}
                    className="dsh-btn dsh-btn-light dsh-btn-xs"
                  >
                    Manage
                  </Link>
                </div>
              </div>
            );
          })}
        </div>

        <ul className="dsh-facts">
          <li>
            <b>Public, not secret.</b> The key identifies a project and
            environment; the origin allow-list is what protects delivery.
          </li>
          <li>
            <b>Append-only history.</b> Each publish stores an immutable
            version. <b>Make live</b> only moves the pointer, so rollback never
            rewrites an in-flight run.
          </li>
          <li>
            <b>Published only.</b> <code>GET /api/sdk/flows?key=…</code> serves
            valid snapshots — draft steps are never delivered.
          </li>
          <li>
            <b>Cacheable.</b> Delivery responses are safe to cache per key; a
            publish changes the active version, not the API shape.
          </li>
        </ul>
      </section>
    </>
  );
}

function DeliverySkeleton() {
  return (
    <div aria-hidden>
      <span
        className="dsh-skel"
        style={{ display: "block", width: 180, height: 11 }}
      />
      <span
        className="dsh-skel"
        style={{ display: "block", width: 300, height: 26, marginTop: 18 }}
      />
      <div className="dsh-card" style={{ height: 220, marginTop: 26 }} />
    </div>
  );
}
