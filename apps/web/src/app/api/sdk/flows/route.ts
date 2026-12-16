import { NextResponse } from "next/server";
import {
  deliveryCorsHeaders,
  getDeliveryEnvironment,
  getPublishedFlowsForEnvironment,
  isOriginAllowed,
} from "@/lib/delivery";
import { getDeliveryState } from "@/lib/delivery-gate";

/**
 * The runtime's only endpoint. A public environment key identifies the
 * project; the request origin must be on that environment's allow-list. The
 * response never includes draft steps, keys for other environments, or any
 * data that requires a dashboard session.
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
      { error: "This origin is not allowed to load flows for this environment." },
      { status: 403, headers: deliveryCorsHeaders(null) },
    );
  }

  /**
   * Two things pause delivery, and both answer with an empty list rather than an
   * error so the SDK keeps working on the customer's page:
   *
   * - the workspace has no active plan (a trial that ended without a card, a
   *   paused or finished subscription);
   * - the month has reached the plan's ceiling of distinct people.
   *
   * Visitors already in a tour keep the steps they downloaded either way. The
   * reason travels with the response so a developer sees it in the console
   * instead of guessing.
   */
  const delivery = await getDeliveryState(environment.organizationId);
  const flows = delivery.paused
    ? []
    : await getPublishedFlowsForEnvironment(environment);

  return NextResponse.json(
    {
      projectKey: key,
      environment: environment.kind.toLowerCase(),
      fetchedAt: new Date().toISOString(),
      paused: delivery.paused ? delivery.reason : undefined,
      flows,
    },
    { status: 200, headers: deliveryCorsHeaders(origin) },
  );
}