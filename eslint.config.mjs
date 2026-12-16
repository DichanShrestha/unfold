import { defineConfig, globalIgnores } from "eslint/config";
import nextTs from "eslint-config-next/typescript";

// Root config: shared packages only. Each app owns its Next.js-specific config.
const eslintConfig = defineConfig([
  ...nextTs,
  globalIgnores([
    "**/.next/**",
    "**/out/**",
    "**/build/**",
    "**/dist/**",
    "**/next-env.d.ts",
    "**/src/generated/**",
    "apps/**",
  ]),
]);

export default eslintConfig;
