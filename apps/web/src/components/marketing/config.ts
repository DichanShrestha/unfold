/**
 * Release facts reused by the landing page copy.
 *
 * The SDK version matches `packages/sdk/package.json`; bump both together when
 * a new package is published.
 */
export const sdkVersion = "0.3.1";

/**
 * Link to the local demo app (apps/demo). It only exists in development:
 * a production deployment never shows or links to localhost.
 */
export const demoUrl =
  process.env.NODE_ENV === "production" ? null : "http://localhost:3001";
