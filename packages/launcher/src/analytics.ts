/**
 * Launcher-open analytics. Fire-and-forget: an ad blocker, offline browser or
 * older backend must never stop the Help panel from opening.
 */
export function reportLauncherOpened(input: {
  apiOrigin: string;
  projectKey: string;
  route: string;
}): void {
  try {
    const endpoint = new URL("/api/sdk/launcher-events", input.apiOrigin);
    endpoint.searchParams.set("key", input.projectKey);
    const eventKey =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? `launcher-opened:${crypto.randomUUID()}`
        : `launcher-opened:${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

    void fetch(endpoint, {
      method: "POST",
      credentials: "omit",
      keepalive: true,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        projectKey: input.projectKey,
        events: [
          {
            eventKey,
            name: "launcher_opened",
            route: input.route,
            occurredAt: new Date().toISOString(),
          },
        ],
      }),
    }).catch(() => {
      // Telemetry is best-effort.
    });
  } catch {
    // Telemetry is best-effort.
  }
}
