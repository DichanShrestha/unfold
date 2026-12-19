"use client";

import { useState } from "react";
import { demoIntegrations, type DemoIntegration } from "@/components/demo/demo-data";
import { DemoIcon } from "@/components/demo/demo-shell";

const categories = Array.from(new Set(demoIntegrations.map((item) => item.category)));

function IntegrationRow({
  integration,
  divider,
}: {
  integration: DemoIntegration;
  divider: boolean;
}) {
  const [connected, setConnected] = useState(integration.connected);

  return (
    <div
      className={`demo-integration-row${divider ? " has-divider" : ""}`}
      data-tour={`integration-${integration.id}`}
    >
      <span className="demo-integration-icon" aria-hidden="true">
        {integration.name.slice(0, 1)}
      </span>
      <div className="demo-integration-copy">
        <b>{integration.name}</b>
        <p>{integration.description}</p>
      </div>
      <button
        type="button"
        aria-pressed={connected}
        aria-label={`${connected ? "Disconnect" : "Connect"} ${integration.name}`}
        onClick={() => setConnected((current) => !current)}
        data-tour={`integration-toggle-${integration.id}`}
        className={`demo-btn demo-btn-sm${connected ? " demo-btn-connected" : " demo-btn-primary"}`}
      >
        {connected ? (
          <>
            <DemoIcon name="check" className="demo-icon" />
            Connected
          </>
        ) : (
          "Connect"
        )}
      </button>
    </div>
  );
}

export default function DemoIntegrationsPage() {
  return (
    <div className="demo-integrations-page">
      <p className="demo-kicker">Workspace settings</p>
      <h1>Integrations</h1>
      <p className="demo-subtle">
        Connect the tools your team already works in. Connected services appear
        in project activity and notifications.
      </p>

      <div className="demo-integration-groups" data-tour="integration-list">
        {categories.map((category) => (
          <section key={category} aria-labelledby={`category-${category}`}>
            <h2 id={`category-${category}`}>{category}</h2>
            <div className="demo-card">
              {demoIntegrations
                .filter((item) => item.category === category)
                .map((integration, index) => (
                  <IntegrationRow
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