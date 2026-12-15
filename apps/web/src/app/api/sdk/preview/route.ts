import { NextResponse } from "next/server";
import { getPreviewLookup } from "@/lib/preview";

/**
 * Serves the *draft* of one flow behind a short-lived preview capability.
 *
 * This is deliberately separate from flow delivery: it is never cached, it
 * never serves a published version, and it only answers the origin recorded on
 * the session. A browser that guesses a token from another origin gets 403;
 * an expired token gets 404.
 */

const previewHeaders = (origin: string | null): Record<string, string> => {
  const headers: Record<string, string> = {
    vary: "Origin",
    "cache-control": "no-store",
  };

  if (origin) {
    headers["access-control-allow-origin"] = origin;
    headers["access-control-allow-methods"] = "GET,OPTIONS";
    headers["access-control-allow-headers"] = "content-type";
    headers["access-control-max-age"] = "60";
  }

  return headers;
};

function tokenOf(request: Request): string {
  return new URL(request.url).searchParams.get("token") ?? "";
}

export async function OPTIONS(request: Request) {
  const lookup = await getPreviewLookup(
    tokenOf(request),
    request.headers.get("origin"),
  );

  if (!lookup.ok) {
    return new NextResponse(null, { status: lookup.status, headers: previewHeaders(null) });
  }

  return new NextResponse(null, {
    status: 204,
    headers: previewHeaders(lookup.origin),
  });
}

export async function GET(request: Request) {
  const origin = request.headers.get("origin");
  const lookup = await getPreviewLookup(tokenOf(request), origin);

  if (!lookup.ok) {
    return NextResponse.json(
      {
        error:
          lookup.reason === "origin"
            ? "This origin is not allowed to preview this flow."
            : "That preview link is missing or has expired.",
      },
      { status: lookup.status, headers: previewHeaders(null) },
    );
  }

  if (!lookup.build.ok) {
    return NextResponse.json(
      { error: lookup.build.error },
      { status: 422, headers: previewHeaders(lookup.origin) },
    );
  }

  return NextResponse.json(
    {
      mode: "preview",
      flow: lookup.build.definition,
      nextVersion: lookup.build.definition.version,
      expiresAt: lookup.expiresAt.toISOString(),
    },
    { status: 200, headers: previewHeaders(lookup.origin) },
  );
}
