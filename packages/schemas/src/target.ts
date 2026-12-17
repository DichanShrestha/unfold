import type { TargetElement } from "./flow";

type ElementLike = Pick<TargetElement, "tagName"> &
  Partial<Pick<TargetElement, "text" | "ariaLabel" | "role">>;

function clean(value: string | undefined, max: number): string {
  const collapsed = (value ?? "").replace(/\s+/g, " ").trim();
  if (collapsed.length <= max) return collapsed;
  return `${collapsed.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

/** Human-friendly noun for a captured DOM element. */
export function targetElementKind(element: ElementLike): string {
  const role = element.role?.trim().toLowerCase();

  switch (role) {
    case "button":
      return "Button";
    case "link":
      return "Link";
    case "menuitem":
      return "Menu item";
    case "tab":
      return "Tab";
    case "checkbox":
      return "Checkbox";
    case "radio":
      return "Radio";
    case "switch":
      return "Toggle";
    case "textbox":
    case "searchbox":
      return "Text field";
    case "combobox":
      return "Dropdown";
    case "heading":
      return "Heading";
    case "navigation":
      return "Navigation";
    case "dialog":
      return "Dialog";
    case "form":
      return "Form";
    default:
      break;
  }

  const tag = element.tagName.trim().toLowerCase();

  if (tag === "button") return "Button";
  if (tag === "a") return "Link";
  if (tag === "input") return "Input";
  if (tag === "textarea") return "Text area";
  if (tag === "select") return "Dropdown";
  if (tag === "form") return "Form";
  if (tag === "nav") return "Navigation";
  if (tag === "header") return "Header";
  if (tag === "footer") return "Footer";
  if (tag === "main") return "Main area";
  if (tag === "section" || tag === "article") return "Section";
  if (tag === "img" || tag === "svg") return "Image";
  if (tag === "label") return "Label";
  if (/^h[1-6]$/.test(tag)) return "Heading";
  if (tag === "li") return "List item";
  if (tag === "table" || tag === "tr" || tag === "td") return "Table";
  if (tag === "dialog") return "Dialog";

  return "Element";
}

/** The captured element's accessible name, trimmed for display. */
export function targetElementName(
  element: ElementLike,
  maxLength = 64,
): string {
  return (
    clean(element.ariaLabel, maxLength) ||
    clean(element.text, maxLength) ||
    targetElementKind(element)
  );
}

/**
 * One-line label for a picked target, e.g. `Button “New project”`.
 * Falls back to an empty string when the element metadata is missing.
 */
export function describeTargetElement(element: ElementLike | undefined): string {
  if (!element) return "";

  const kind = targetElementKind(element);
  const name = targetElementName(element, 56);

  return name && name !== kind ? `${kind} “${name}”` : kind;
}

/**
 * A sensible editable step title for a fresh pick. Chrome caps titles at 120
 * characters; 80 leaves room for the author to add a suffix.
 */
export function suggestedStepTitle(
  element: ElementLike | undefined,
  maxLength = 80,
): string {
  if (!element) return "";

  const aria = clean(element.ariaLabel, maxLength);
  if (aria) return aria;

  const text = clean(element.text, maxLength);
  if (text) return text;

  return targetElementKind(element);
}
