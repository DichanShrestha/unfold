/**
 * @onboarding/picker
 *
 * SDK-only element picker. It runs inside the customer's app, not in a browser
 * extension. The dashboard opens the app with a short-lived picker session; the
 * picker highlights hovered elements, converts the click into validated
 * selector candidates, and submits them to the dashboard API.
 *
 * Nothing is injected until `startPicker` is called, so an app without an
 * active session is byte-for-byte unchanged.
 */
export {
  buildCandidateDrafts,
  healthForScore,
  isStableClassName,
  scoreSelector,
  strategyForAttribute,
  type ElementSnapshot,
  type SelectorDraft,
} from "./selector";
export { buildCandidates, createSelection } from "./capture";
export {
  fetchPickerSession,
  removePickerSelection,
  submitPickerSelection,
  type PickerSessionInfo,
  type PickerSubmitResult,
  type PickerUndoResult,
} from "./client";
export { startPicker, type PickerHandle, type StartPickerOptions } from "./overlay";
