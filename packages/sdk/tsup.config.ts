import { defineConfig } from "tsup";

/**
 * One package, two module formats, one declaration file.
 *
 * `@onboarding/runtime`, `@onboarding/picker` and `@onboarding/schemas` are
 * bundled in: they are private workspace packages that only exist inside this
 * repository, so a customer must never see an import for them.
 *
 * `zod` is deliberately left external. It validates the payloads the dashboard
 * sends, and bundling it would add roughly 93 KB gzipped to every page that
 * loads a tour. As a normal dependency npm installs it alongside this package,
 * so a customer still only runs one install command.
 */
export default defineConfig({
  entry: { index: "src/index.ts" },
  format: ["esm", "cjs"],
  external: ["zod"],
  // The declaration files must not mention the private workspace packages
  // either: a customer installs one package, so their TypeScript has no
  // `@onboarding/runtime` to resolve. Rolling those types into this file keeps
  // `import { install } from "@mavcue/sdk"` typed out of the box.
  dts: {
    resolve: [
      "@onboarding/runtime",
      "@onboarding/picker",
      "@onboarding/launcher",
      "@onboarding/schemas",
    ],
  },
  sourcemap: true,
  clean: true,
  minify: true,
  splitting: false,
  treeshake: true,
  target: "es2020",
  outExtension({ format }) {
    return { js: format === "cjs" ? ".cjs" : ".js" };
  },
});
