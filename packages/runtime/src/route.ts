import type { RouteRule } from "@onboarding/schemas";

/** A string is glob-matched against the normalized pathname; an object picks its own match rule. */
export type RouteExclusion = string | RouteRule;

/**
 * Route matching is a runtime concern, not a routing-framework concern. The
 * runtime only ever compares `location.pathname`, which keeps it usable in
 * Next.js, React Router, SvelteKit or a server-rendered app.
 */
export function matchRoute(pathname: string, rule: RouteRule): boolean {
  const path = normalizePath(pathname);

  switch (rule.match) {
    case "exact":
      return path === normalizePath(rule.pattern);
    case "prefix":
      return matchesPrefix(path, normalizePath(rule.pattern));
    case "glob":
      return matchesGlob(path, rule.pattern);
    default: {
      const exhaustive: never = rule.match;
      throw new Error(`Unsupported route match: ${String(exhaustive)}`);
    }
  }
}

export function normalizePath(pathname: string): string {
  const withoutOrigin = pathname.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]+/i, "");
  const withoutQuery = withoutOrigin.split(/[?#]/)[0] ?? "/";
  const withLeadingSlash = withoutQuery.startsWith("/")
    ? withoutQuery
    : `/${withoutQuery}`;

  if (withLeadingSlash.length > 1 && withLeadingSlash.endsWith("/")) {
    return withLeadingSlash.slice(0, -1);
  }

  return withLeadingSlash;
}

/**
 * Resolves the optional `excludeRoutes` option. Plain strings use the same
 * small glob grammar as route targets (`*` within a segment, `**` across
 * segments), so `"/"`, `"/login"` and `"/blog/**"` behave as expected.
 */
export function routeExclusionRule(rule: RouteExclusion): RouteRule {
  if (typeof rule === "string") {
    return { pattern: normalizePath(rule), match: "glob" };
  }

  return rule;
}

export function isRouteExcluded(
  pathname: string,
  excludeRoutes?: readonly RouteExclusion[],
): boolean {
  if (!excludeRoutes || excludeRoutes.length === 0) {
    return false;
  }

  const path = normalizePath(pathname);
  return excludeRoutes.some((rule) => matchRoute(path, routeExclusionRule(rule)));
}

function matchesPrefix(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

/**
 * Minimal glob support: `*` matches within one segment, `**` matches across
 * segments. This is deliberately small so behaviour is predictable and can be
 * identical in the dashboard preview and the runtime.
 */
function matchesGlob(path: string, pattern: string): boolean {
  const segments = path.split("/");
  const patternSegments = pattern.split("/");

  let pathIndex = 0;

  for (
    let patternIndex = 0;
    patternIndex < patternSegments.length;
    patternIndex += 1
  ) {
    const segment = patternSegments[patternIndex];

    if (segment === undefined) {
      return false;
    }

    if (segment === "**") {
      const isLast = patternIndex === patternSegments.length - 1;
      if (isLast) {
        return true;
      }
      const remaining = patternSegments.slice(patternIndex + 1);
      return segments
        .slice(pathIndex)
        .some((_, offset) =>
          matchesGlob(
            segments.slice(pathIndex + offset).join("/"),
            remaining.join("/"),
          ),
        );
    }

    const pathSegment = segments[pathIndex];

    if (pathSegment === undefined || !matchesSegment(pathSegment, segment)) {
      return false;
    }

    pathIndex += 1;
  }

  return pathIndex === segments.length;
}

function matchesSegment(value: string, pattern: string): boolean {
  if (pattern === "*") {
    return value.length > 0;
  }

  if (!pattern.includes("*")) {
    return value === pattern;
  }

  const escaped = pattern
    .split("*")
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");

  return new RegExp(`^${escaped}$`).test(value);
}
