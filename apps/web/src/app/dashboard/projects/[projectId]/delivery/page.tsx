import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, Check, ShieldCheck } from "lucide-react";
import { CopyButton } from "@/components/app/copy";
import { PageHead, SectionHead } from "@/components/app/ui";
import { ENVIRONMENT_META, loadProject, projectPath } from "../project-data";
import { ProjectCrumbs } from "../project-head";

export const metadata = {
  title: "Delivery — Mavcue",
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
        title="Delivery and keys"
        description="Each environment has its own install key and allowed app addresses. Visitors only receive the version you have published — drafts stay private."
        meta={
          <span className="dsh-meta">
            <span>
              {project.environments.length} environment
              {project.environments.length === 1 ? "" : "s"}
            </span>
            <span className={totalOrigins > 0 ? "dsh-meta-live" : undefined}>
              {totalOrigins} allowed address
              {totalOrigins === 1 ? "" : "es"}
            </span>
            <span>Published versions only</span>
          </span>
        }
        actions={
          <Link href={projectPath(project.id, "install")} className="dsh-btn dsh-btn-dark">
            Open install
            <ArrowRight aria-hidden />
          </Link>
        }
      />

      <section className="dsh-block" aria-labelledby="delivery-heading">
        <SectionHead
          id="delivery-heading"
          title="Environments"
          aside="Open Manage to edit an environment's setup"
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
                        No allowed addresses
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
            <b>Keys are safe to share.</b> A key identifies a project and
            environment. Allowed app addresses decide where tours can load.
          </li>
          <li>
            <b>Rollback is instant.</b> Every publish is saved. Making an older
            version live switches visitors back on their next visit.
          </li>
          <li>
            <b>Drafts stay private.</b> Visitors only receive a version you have
            published. Edits never change a live tour by accident.
          </li>
          <li>
            <b>Same key, stable response.</b> Published tours are safe to cache,
            so they load quickly without changing what visitors see.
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
