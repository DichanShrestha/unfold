import { NextResponse } from "next/server";
import { GET as catalogGet } from "@/app/api/sdk/catalog/route";
import { GET as flowsGet } from "@/app/api/sdk/flows/route";
import { POST as eventsPost } from "@/app/api/sdk/events/route";
import { POST as launcherEventsPost } from "@/app/api/sdk/launcher-events/route";

/**
 * Same-origin bridge for the Acme Studio demo workspace.
 *
 * The published delivery endpoints require a browser `Origin` header and only
 * accept cross-origin SDK requests, by design. The demo page lives on the same
 * origin as the delivery API, so the public `@mavcue/sdk` runtime talks to this
 * demo-only bridge; it adds the page origin before calling the real handlers.
 * Nothing here changes `/api/sdk/*` or its origin allow-list, and every call is
 * pinned to the single demo project key.
 */

const DEMO_PROJECT_KEY =
  process.env.NEXT_PUBLIC_DEMO_PROJECT_KEY ?? "cmxo6q6fb0004a6bs3rup317b";
const DEMO_FLOW_ID =
  process.env.NEXT_PUBLIC_DEMO_FLOW_ID ?? "cmx0demoflow0001landing";

// The demo bridge always serves the same two read models. Keeping a short
// per-instance cache avoids re-running delivery queries on every route change
// and makes opening the Help launcher after the tour starts feel immediate.
const DEMO_CACHE_TTL_MS = 60_000;
const globalForDemoCache = globalThis as unknown as {
  demoBridgeCache?: Map<string, { expiresAt: number; payload: unknown }>;
};
const demoBridgeCache = (globalForDemoCache.demoBridgeCache ??= new Map());

type Handler = (request: Request) => Promise<Response>;

const routes: Record<string, Partial<Record<"GET" | "POST", Handler>>> = {
  catalog: { GET: catalogGet },
  flows: { GET: flowsGet },
  events: { POST: eventsPost },
  "launcher-events": { POST: launcherEventsPost },
};

export async function GET(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  return forward(request, context);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  return forward(request, context);
}

async function forward(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  const name = path?.length === 1 ? path[0] : "";
  const handler =
    request.method === "GET"
      ? routes[name ?? ""]?.GET
      : request.method === "POST"
        ? routes[name ?? ""]?.POST
        : undefined;

  if (!handler) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  const sourceUrl = new URL(request.url);
  let body: string | undefined;

  if (request.method === "GET") {
    if (sourceUrl.searchParams.get("key") !== DEMO_PROJECT_KEY) {
      return NextResponse.json({ error: "Unknown project key." }, { status: 404 });
    }
  } else {
    body = await request.text();

    try {
      const parsed = JSON.parse(body) as { projectKey?: unknown };
      if (parsed.projectKey !== DEMO_PROJECT_KEY) {
        return NextResponse.json({ error: "Unknown project key." }, { status: 404 });
      }
    } catch {
      return NextResponse.json({ error: "Expected a JSON body." }, { status: 400 });
    }
  }

  const cacheKey =
    request.method === "GET" && (name === "catalog" || name === "flows")
      ? `GET:${name}`
      : null;

  if (cacheKey) {
    const hit = demoBridgeCache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      return NextResponse.json(hit.payload);
    }
  }

  const targetUrl = new URL(sourceUrl.toString());
  targetUrl.pathname = `/api/sdk/${name}`;

  const headers = new Headers(request.headers);
  headers.delete("host");
  headers.delete("content-length");
  headers.set("origin", sourceUrl.origin);

  const forwarded = new Request(targetUrl.toString(), {
    method: request.method,
    headers,
    ...(body !== undefined ? { body } : {}),
  });

  const response = await handler(forwarded);

  // The demo project also holds an older published guide used by the separate
  // demo app. Curate the embedded preview to the one guide this workspace
  // walks through, so the runtime and launcher only ever see a real catalog.
  if (request.method === "GET" && response.ok && name === "catalog") {
    try {
      const catalog = (await response.json()) as {
        guides?: Array<{ flowId?: string }>;
      };
      if (Array.isArray(catalog.guides)) {
        catalog.guides = catalog.guides.filter(
          (guide) => guide.flowId === DEMO_FLOW_ID,
        );
      }
      if (cacheKey) {
        demoBridgeCache.set(cacheKey, {
          expiresAt: Date.now() + DEMO_CACHE_TTL_MS,
          payload: catalog,
        });
      }
      return NextResponse.json(catalog, { status: response.status });
    } catch {
      return new NextResponse("Could not read the catalog.", { status: 502 });
    }
  }

  if (request.method === "GET" && response.ok && name === "flows") {
    try {
      const payload = (await response.json()) as {
        flows?: Array<{ flowId?: string }>;
      };
      if (Array.isArray(payload.flows)) {
        payload.flows = payload.flows.filter(
          (flow) => flow.flowId === DEMO_FLOW_ID,
        );
      }
      if (cacheKey) {
        demoBridgeCache.set(cacheKey, {
          expiresAt: Date.now() + DEMO_CACHE_TTL_MS,
          payload,
        });
      }
      return NextResponse.json(payload, { status: response.status });
    } catch {
      return new NextResponse("Could not read the flows.", { status: 502 });
    }
  }

  return new NextResponse(await response.arrayBuffer(), {
    status: response.status,
    headers: response.headers,
  });
}
