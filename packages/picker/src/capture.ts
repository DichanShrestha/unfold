import {
  pickerSelectionSchema,
  RECOMMENDED_TARGET_ATTRIBUTES,
  type PickerSelection,
  type SelectorCandidate,
  type SelectorHealth,
} from "@onboarding/schemas";
import {
  buildCandidateDrafts,
  healthForScore,
  scoreSelector,
  type ElementSnapshot,
} from "./selector";

const MAX_CANDIDATES = 10;
const MAX_TEXT = 160;

function matchCountFor(selector: string, scope: Document): number {
  try {
    return scope.querySelectorAll(selector).length;
  } catch {
    return 0;
  }
}

function snapshotOf(element: Element): ElementSnapshot {
  const attributes: Record<string, string | undefined> = {};

  for (const attribute of RECOMMENDED_TARGET_ATTRIBUTES) {
    const value = element.getAttribute(attribute);
    if (value) {
      attributes[attribute] = value;
    }
  }

  const role = element.getAttribute("role") ?? undefined;
  const ariaLabel = element.getAttribute("aria-label")?.trim() || undefined;
  const text = element.textContent?.replace(/\s+/g, " ").trim() || undefined;

  return {
    tagName: element.tagName.toLowerCase(),
    id: element.id || undefined,
    classes: Array.from(element.classList),
    attributes,
    role,
    ariaLabel,
    text,
    // Uniqueness is evaluated per candidate below.
    unique: false,
  };
}

/**
 * Last-resort path through the element's ancestors. Parent/section selection
 * often lands on a plain container without product attributes, an id, or stable
 * classes; a full `body > …` path still resolves uniquely and is scored as a
 * fragile positional selector so the UI can prompt the customer to improve it.
 */
function positionalSelectorFor(element: Element): string | null {
  const doc = element.ownerDocument;
  const segments: string[] = [];
  let current: Element | null = element;

  while (current && current !== doc.body && current !== doc.documentElement) {
    const parent: Element | null = current.parentElement;
    if (!parent) return null;

    const tagName = current.tagName;
    if (!tagName) return null;

    const tag = tagName.toLowerCase();
    const sameTag = Array.from(parent.children).filter(
      (child) => child.tagName === tagName,
    );
    const index = sameTag.indexOf(current);
    segments.unshift(
      sameTag.length > 1 ? `${tag}:nth-of-type(${index + 1})` : tag,
    );
    current = parent;
  }

  if (segments.length === 0 || !doc.body) return null;

  return `body > ${segments.join(" > ")}`;
}

/**
 * Generates ranked candidates for one element. Each candidate is scored against
 * the live document, so the ranking reflects what will actually resolve later
 * rather than what the element happened to look like in isolation.
 */
export function buildCandidates(element: Element): SelectorCandidate[] {
  const scope = element.ownerDocument;
  const drafts = buildCandidateDrafts(snapshotOf(element));
  const positional = positionalSelectorFor(element);

  if (positional) {
    drafts.push({
      selector: positional,
      strategy: "positional",
      unique: false,
    });
  }

  const seen = new Set<string>();
  const candidates: SelectorCandidate[] = [];

  for (const draft of drafts) {
    if (seen.has(draft.selector)) {
      continue;
    }

    seen.add(draft.selector);
    const matchCount = matchCountFor(draft.selector, scope);
    const unique = matchCount === 1;

    candidates.push(
      scoreSelector({ ...draft, unique, matchCount: matchCount || undefined }),
    );
  }

  return candidates
    .sort((a, b) => {
      if (a.unique !== b.unique) return a.unique ? -1 : 1;
      return b.score - a.score;
    })
    .slice(0, MAX_CANDIDATES);
}

/**
 * Converts a clicked element into the validated selection the dashboard will
 * persist. Throws when nothing usable was found, which the overlay surfaces
 * instead of saving a fragile positional path as if it were reliable.
 */
export function createSelection(
  element: Element,
  route: string = window.location.pathname,
): PickerSelection {
  const candidates = buildCandidates(element);
  const best = candidates[0];

  if (!best) {
    throw new Error(
      "No selector could be generated. Add a data-onboard or data-tour attribute and try again.",
    );
  }

  const health: SelectorHealth = healthForScore(best.score);
  const text = element.textContent?.replace(/\s+/g, " ").trim();

  return pickerSelectionSchema.parse({
    route: route || "/",
    selector: best.selector,
    candidates,
    health,
    element: {
      tagName: element.tagName.toLowerCase(),
      text: text ? text.slice(0, MAX_TEXT) : undefined,
      ariaLabel: element.getAttribute("aria-label")?.slice(0, MAX_TEXT) || undefined,
      role: element.getAttribute("role")?.slice(0, 64) || undefined,
    },
    pageTitle: element.ownerDocument.title.slice(0, 300) || undefined,
    pickedAt: new Date().toISOString(),
  });
}
