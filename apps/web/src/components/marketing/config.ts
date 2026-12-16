/**
 * Link to the local demo app (apps/demo). It only exists in development:
 * a production deployment never shows or links to localhost.
 */
export const demoUrl =
  process.env.NODE_ENV === "production" ? null : "http://localhost:3001";
