import { guideCatalogResponseSchema, type GuideSummary } from "@onboarding/schemas";

/**
 * Fetches the launcher's display-only catalog. It reads the same public key,
 * origin allow-list and entitlement gate as flow delivery, so a catalog request
 * can never reveal unpublished, cross-environment or cross-project guides.
 */
export type GuideCatalogState =
  | { status: "ready"; guides: GuideSummary[]; paused: "billing" | "usage" | null }
  | { status: "error"; message: string; guides: GuideSummary[] };

export class CatalogFetchError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
    this.name = "CatalogFetchError";
  }
}

export async function fetchGuideCatalog(input: {
  apiOrigin: string;
  projectKey: string;
  signal?: AbortSignal;
}): Promise<GuideCatalogState> {
  const endpoint = new URL("/api/sdk/catalog", input.apiOrigin);
  endpoint.searchParams.set("key", input.projectKey);

  try {
    const response = await fetch(endpoint, {
      credentials: "omit",
      ...(input.signal ? { signal: input.signal } : {}),
    });

    if (!response.ok) {
      throw new CatalogFetchError(
        response.status === 403
          ? "This app's address is not allowed to load guides."
          : response.status === 404
            ? "This guide catalog is not available."
            : "Could not load guides.",
        response.status,
      );
    }

    const parsed = guideCatalogResponseSchema.safeParse(await response.json());

    if (!parsed.success) {
      throw new CatalogFetchError("The guide catalog was not valid.", 200);
    }

    return {
      status: "ready",
      guides: parsed.data.guides,
      paused: parsed.data.paused ?? null,
    };
  } catch (error) {
    if (input.signal?.aborted) {
      throw error;
    }

    return {
      status: "error",
      message:
        error instanceof CatalogFetchError
          ? error.message
          : "Could not load guides. Check your connection.",
      guides: [],
    };
  }
}
