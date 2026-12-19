import { NextResponse } from "next/server";
import { getGuideCatalogForEnvironment } from "@/lib/catalog";
import {
  deliveryCorsHeaders,
  getDeliveryEnvironment,
  isOriginAllowed,
} from "@/lib/delivery";

/**
 * The help launcher's catalog. Authorization mirrors flow delivery exactly:
 * a public environment key plus an exact allowed origin, then the same
 * entitlement/usage gate. Only published summary metadata is returned; full
 * step definitions stay on /api/sdk/flows for the runtime.
 */

function keyFrom(request: Request): string {
  return new URL(request.url).searchParams.get("key") ?? "";
}

async function resolve(request: Request) {
  const key = keyFrom(request);
  const origin = request.headers.get("origin");
  const environment = await getDeliveryEnvironment(key);

  return { key, origin, environment };
}

export async function OPTIONS(request: Request) {
  const { origin, environment } = await resolve(request);

  if (!environment || !isOriginAllowed(environment, origin)) {
    return new NextResponse(null, {
      status: 403,
      headers: deliveryCorsHeaders(null),
    });
  }

  return new NextResponse(null, {
    status: 204,
    headers: deliveryCorsHeaders(origin),
  });
}

export async function GET(request: Request) {
  const { key, origin, environment } = await resolve(request);

  if (!environment) {
    return NextResponse.json(
      { error: "Unknown project key." },
      { status: 404, headers: deliveryCorsHeaders(null) },
    );
  }

  if (!isOriginAllowed(environment, origin)) {
    return NextResponse.json(
      {
        error:
          "This origin is not allowed to load guides for this environment.",
      },
      { status: 403, headers: deliveryCorsHeaders(null) },
    );
  }

  const catalog = await getGuideCatalogForEnvironment(environment, key);

  return NextResponse.json(catalog, {
    status: 200,
    headers: deliveryCorsHeaders(origin),
  });
}
