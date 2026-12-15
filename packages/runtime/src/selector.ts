import type { SelectorCandidate } from "@onboarding/schemas";

/**
 * Selector ranking is shared by the picker (what to store) and the runtime
 * (which fallback to try next). Keeping it here as pure data-in/data-out code
 * means the same order is used in both places.
 *
 * Lower-ranked strategies are only tried when a higher-ranked selector stops
 * resolving, so a customer's `data-onboard` attribute always wins over a
 * positional path.
 */
export const STRATEGY_PRIORITY: Record<
  SelectorCandidate["strategy"],
  number
> = {
  product_attribute: 60,
  test_attribute: 50,
  id: 40,
  semantic: 30,
  class: 10,
  positional: 0,
};

export type RankedCandidate = {
  candidate: SelectorCandidate;
  /** Unique selectors are always preferred over ambiguous ones. */
  usable: boolean;
  rank: number;
};

export function rankCandidates(
  candidates: readonly SelectorCandidate[],
): RankedCandidate[] {
  return candidates
    .map((candidate) => ({
      candidate,
      usable: candidate.unique,
      rank: candidate.score + STRATEGY_PRIORITY[candidate.strategy],
    }))
    .sort((a, b) => {
      if (a.usable !== b.usable) {
        return a.usable ? -1 : 1;
      }
      return b.rank - a.rank;
    });
}

/**
 * The selector the runtime should try first, or `null` when no candidate was
 * unique at capture time.
 */
export function selectPreferredCandidate(
  candidates: readonly SelectorCandidate[],
): SelectorCandidate | null {
  const [best] = rankCandidates(candidates);
  return best?.usable ? best.candidate : null;
}

export type ResolvedTarget<TElement> = {
  element: TElement;
  candidate: SelectorCandidate;
  /** True when the preferred selector failed and a lower-ranked one matched. */
  usedFallback: boolean;
};

/**
 * Walks the ranked candidates until one resolves. The scope is any object with
 * `querySelector` (a `Document` in the browser), which keeps this usable from
 * both the runtime and a headless verification script.
 *
 * A selector that the browser rejects is skipped rather than thrown: a broken
 * candidate must not stop the remaining ones from being tried.
 */
export function resolveTarget<TElement>(
  scope: { querySelector: (selector: string) => TElement | null },
  candidates: readonly SelectorCandidate[],
): ResolvedTarget<TElement> | null {
  let tried = 0;

  for (const { candidate } of rankCandidates(candidates)) {
    let element: TElement | null = null;

    try {
      element = scope.querySelector(candidate.selector);
    } catch {
      // Fall through: an invalid selector still counts as a failed attempt.
    }

    if (element) {
      return { element, candidate, usedFallback: tried > 0 };
    }

    tried += 1;
  }

  return null;
}
