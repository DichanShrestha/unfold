import { headers } from "next/headers";

/**
 * The absolute origin of the current request, used for OAuth callbacks and for
 * links the picker hands back to the browser.
 */
export async function getRequestOrigin(): Promise<string> {
  const requestHeaders = await headers();
  const host =
    requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const protocol = requestHeaders.get("x-forwarded-proto") ?? "http";

  return `${protocol}://${host ?? "localhost:3000"}`;
}
