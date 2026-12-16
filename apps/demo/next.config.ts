import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@onboarding/runtime",
    "@onboarding/picker",
    "@onboarding/schemas",
  ],
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
