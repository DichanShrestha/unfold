import { integrations } from "@/lib/demo-data";
import { IntegrationCard } from "@/components/integration-card";

const categories = Array.from(
  new Set(integrations.map((integration) => integration.category)),
);

export default function IntegrationsPage() {
  return (
    <div>
      <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-soft">
        Workspace settings
      </p>
      <h1 className="mt-1.5 text-2xl font-semibold tracking-tight">
        Integrations
      </h1>
      <p className="mt-1.5 max-w-lg text-[13px] text-soft">
        Connect the tools your team already works in. Connected services appear
        in project activity and notifications.
      </p>

      <div className="mt-6 space-y-6" data-tour="integration-list">
        {categories.map((category) => (
          <section key={category} aria-labelledby={`category-${category}`}>
            <h2
              id={`category-${category}`}
              className="text-[11px] font-medium uppercase tracking-[0.12em] text-soft"
            >
              {category}
            </h2>
            <div className="mt-2 overflow-hidden rounded-xl border border-line bg-surface">
              {integrations
                .filter((integration) => integration.category === category)
                .map((integration, index) => (
                  <IntegrationCard
                    key={integration.id}
                    integration={integration}
                    divider={index > 0}
                  />
                ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
