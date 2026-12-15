import { NextResponse } from "next/server";
import { ingestRuntimeEventsSchema } from "@onboarding/schemas";
import { ingestRuntimeEvents } from "@/lib/analytics";
import {
  eventsCorsHeaders,
  getDeliveryEnvironment,
  isOriginAllowed,
} from "@/lib/delivery";

/**
 * Runtime event ingestion. Same authorization as flow delivery: a public
 * environment key plus an exact allowed origin. Events are anonymous and
 * idempotent; the response says how many were new, duplicates, or rejected.
 */

const MAX_BODY_BYTES = 64_000;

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

  const parsed = ingestRuntimeEventsSchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid event batch." },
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
      { error: "This origin is not allowed to report events for this environment." },
      { status: 403, headers: eventsCorsHeaders(null) },
    );
  }

  const outcome = await ingestRuntimeEvents({
    environment,
    events: parsed.data.events,
  });

  if (!outcome.ok) {
    return NextResponse.json(
      { error: outcome.error },
      { status: outcome.status, headers: eventsCorsHeaders(origin) },
    );
  }

  return NextResponse.json(outcome.result, {
    status: 202,
    headers: eventsCorsHeaders(origin),
  });
}
