import { NextResponse } from "next/server";
import { ingestLauncherEventsSchema } from "@onboarding/schemas";
import { ingestLauncherEvents } from "@/lib/analytics";
import {
  eventsCorsHeaders,
  getDeliveryEnvironment,
  isOriginAllowed,
} from "@/lib/delivery";

/**
 * Launcher-open tracking. Same public-key + exact-origin authorization as flow
 * delivery and runtime events. It is deliberately a separate, tiny stream so an
 * open can never create or inflate a flow run.
 */

const MAX_BODY_BYTES = 16_000;

export async function OPTIONS(request: Request) {
  const origin = request.headers.get("origin");
  const key = new URL(request.url).searchParams.get("key") ?? "";
  const environment = await getDeliveryEnvironment(key);

  if (!environment || !isOriginAllowed(environment, origin)) {
    return new NextResponse(null, {
      status: 403,
      headers: eventsCorsHeaders(null),
    });
  }

  return new NextResponse(null, {
    status: 204,
    headers: eventsCorsHeaders(origin),
  });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  let payload: unknown;

  try {
    const raw = await request.text();

    if (raw.length > MAX_BODY_BYTES) {
      return NextResponse.json(
        { error: "Event batch is too large." },
        { status: 413, headers: eventsCorsHeaders(null) },
      );
    }

    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json(
      { error: "Expected a JSON body." },
      { status: 400, headers: eventsCorsHeaders(null) },
    );
  }

  const parsed = ingestLauncherEventsSchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid launcher event batch." },
      { status: 400, headers: eventsCorsHeaders(null) },
    );
  }

  const environment = await getDeliveryEnvironment(parsed.data.projectKey);

  if (!environment) {
    return NextResponse.json(
      { error: "Unknown project key." },
      { status: 404, headers: eventsCorsHeaders(null) },
    );
  }

  if (!isOriginAllowed(environment, origin)) {
    return NextResponse.json(
      {
        error:
          "This origin is not allowed to report events for this environment.",
      },
      { status: 403, headers: eventsCorsHeaders(null) },
    );
  }

  const result = await ingestLauncherEvents({
    environment,
    events: parsed.data.events,
  });

  return NextResponse.json(result, {
    status: 202,
    headers: eventsCorsHeaders(origin),
  });
}
