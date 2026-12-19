import type { GuideSummary } from "@onboarding/schemas";
import { matchRoute } from "@onboarding/runtime";
import { normalizePath } from "@onboarding/runtime";

/**
 * Context suggestions use the same route rules and normalization as tour
 * delivery. A guide is suggested when any of its steps belongs to the current
 * path; every other guide still appears under "All guides".
 */
export function guideMatchesRoute(
  guide: GuideSummary,
  pathname: string,
): boolean {
  const path = normalizePath(pathname);

  return guide.routes.some((route) => {
    try {
      return matchRoute(path, route);
    } catch {
      return false;
    }
  });
}

export type GuideSuggestions = {
  suggested: GuideSummary[];
  others: GuideSummary[];
  all: GuideSummary[];
};

export function suggestGuidesForRoute(
  guides: readonly GuideSummary[],
  pathname: string,
): GuideSuggestions {
  const suggested: GuideSummary[] = [];
  const others: GuideSummary[] = [];

  for (const guide of guides) {
    if (guideMatchesRoute(guide, pathname)) {
      suggested.push(guide);
    } else {
      others.push(guide);
    }
  }

  return { suggested, others, all: [...suggested, ...others] };
}
