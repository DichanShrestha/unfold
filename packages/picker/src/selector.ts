import type {
  SelectorCandidate,
  SelectorHealth,
  SelectorStrategy,
} from "@onboarding/schemas";
import { RECOMMENDED_TARGET_ATTRIBUTES } from "@onboarding/schemas";

/**
 * @onboarding/picker
 *
 * Milestone 0: the framework-independent scoring rules for generated
 * selectors. The in-app overlay (hover highlight, click capture, postMessage
 * bridge) is implemented in the picker milestone — see docs/roadmap.md.
 *
 * There is no browser extension in this product. The picker ships inside the
 * customer's app through the SDK.
 */

const STRATEGY_SCORES: Record<SelectorStrategy, number> = {
  product_attribute: 95,
  test_attribute: 88,
  id: 70,
  semantic: 55,
  class: 30,
  positional: 10,
};

const STRATEGY_BY_ATTRIBUTE = new Map<string, SelectorStrategy>(
  RECOMMENDED_TARGET_ATTRIBUTES.map((attribute) => [
    attribute,
    attribute === "data-onboard" ? "product_attribute" : "test_attribute",
  ]),
);

export type ElementSnapshot = {
  tagName: string;
  id?: string;
  classes?: readonly string[];
  attributes?: Readonly<Record<string, string | undefined>>;
  text?: string;
  role?: string;
  ariaLabel?: string;
  /** True when the selector matches exactly one element on the page. */
  unique: boolean;
  /** How many elements the selector matched, when known. */
  matchCount?: number;
};

export type SelectorDraft = Omit<SelectorCandidate, "score"> & {
  strategy: SelectorStrategy;
};

/**
 * Strategy preference is fixed so two runs of the picker over the same element
 * produce the same selector. Scores are derived, never random.
 */
export function strategyForAttribute(attribute: string): SelectorStrategy {
  return STRATEGY_BY_ATTRIBUTE.get(attribute) ?? "semantic";
}

export function scoreSelector(draft: SelectorDraft): SelectorCandidate {
  const base = STRATEGY_SCORES[draft.strategy];
  const uniquenessPenalty = draft.unique ? 0 : 35;
  const ambiguityPenalty =
    draft.unique || draft.matchCount === undefined
      ? 0
      : Math.min(25, Math.max(0, draft.matchCount - 1) * 5);

  const score = Math.max(
    0,
    Math.min(100, base - uniquenessPenalty - ambiguityPenalty),
  );

  return { ...draft, score };
}

export function healthForScore(score: number): SelectorHealth {
  if (score >= 80) return "stable";
  if (score >= 45) return "needs_review";
  return "fragile";
}

/** Candidate drafts in the order the picker tries them. */
export function buildCandidateDrafts(
  element: ElementSnapshot,
): SelectorDraft[] {
  const drafts: SelectorDraft[] = [];
  const attributes = element.attributes ?? {};

  for (const attribute of RECOMMENDED_TARGET_ATTRIBUTES) {
    const value = attributes[attribute];
    if (!value) continue;

    drafts.push({
      selector: `[${attribute}="${cssEscape(value)}"]`,
      strategy: strategyForAttribute(attribute),
      unique: element.unique,
      matchCount: element.matchCount,
    });
  }

  if (element.id) {
    drafts.push({
      selector: `#${cssEscape(element.id)}`,
      strategy: "id",
      unique: element.unique,
      matchCount: element.matchCount,
    });
  }

  if (element.role && element.ariaLabel) {
    drafts.push({
      selector: `[role="${cssEscape(element.role)}"][aria-label="${cssEscape(element.ariaLabel)}"]`,
      strategy: "semantic",
      unique: element.unique,
      matchCount: element.matchCount,
    });
  }

  const classes = (element.classes ?? []).filter(isStableClassName);
  if (classes.length > 0) {
    drafts.push({
      selector: `${element.tagName.toLowerCase()}.${classes
        .slice(0, 3)
        .map(cssEscape)
        .join(".")}`,
      strategy: "class",
      unique: element.unique,
      matchCount: element.matchCount,
    });
  }

  return drafts;
}

/**
 * Utility class names change between builds (Tailwind, CSS modules hashes), so
 * they are excluded rather than silently stored as if they were stable.
 */
export function isStableClassName(className: string): boolean {
  if (className.length === 0 || className.length > 64) return false;
  if (/(^|[-_])[a-z0-9]{6,}$/i.test(className) && /[0-9]/.test(className)) {
    return false;
  }
  return /^[a-z][a-z0-9_-]*$/i.test(className);
}

function cssEscape(value: string): string {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    return CSS.escape(value);
  }

  return value.replace(/["\\]/g, "\\$&");
}
