# Product Onboarding Builder: Research & Implementation Brief

**Research snapshot:** 15 December 2026  
**Purpose:** Give a coding agent an evidence-based product direction, UX specification, technical architecture, MVP scope, and acceptance criteria for a visual SaaS onboarding builder.

---

## 0. Executive recommendation

Build a **design-first, no-code in-app onboarding builder** for indie SaaS founders and small product teams. It should let a product owner create a polished, interactive walkthrough by opening their own application, visually selecting real UI elements, writing guidance, arranging steps, previewing the result, and publishing it without writing tour-specific code.

Do not position it as “a prettier Driver.js” or simply “cheaper Appcues.” The market already has affordable and open-source alternatives, including Usertour. The product must win on a much better authoring workflow, high-quality end-user experiences, reliable selectors, and low setup friction.

**Recommended product promise:** Create and publish a useful, beautifully designed product walkthrough without needing to understand CSS selectors, routing, or onboarding software.

**MVP recommendation:** Build one excellent end-to-end path:

1. Install a small SDK in a customer's web app.
2. Connect a Chrome extension to the customer's app.
3. Create a flow in a visual builder.
4. Select elements by hovering and clicking on the real app.
5. Mix welcome modals and anchored spotlight tooltips.
6. Support same-origin multi-route flows, including SPA route transitions and full page reloads.
7. Preview, publish, and measure starts, step progression, completion, dismissals, selector failures, and a customer-defined activation event.

Do not start with analytics suites, session replay, surveys, A/B testing, native mobile, AI agents, or enterprise governance.

---

## 1. Product hypothesis and evidence

### Hypothesis

Many SaaS users sign up, see a feature-rich dashboard, and do not know what action to take first. A product team can reduce this friction by showing guidance at the moment a user needs it and by connecting instructions to actual actions inside the product.

### Keep the claim honest

- Contextual guidance and progressive disclosure are established UX techniques.
- Forced, front-loaded tutorials can interrupt users, be skipped, and be forgotten. Nielsen Norman Group recommends contextual, user-triggered guidance over indiscriminate tutorials.
- It is **not yet established** that this product will increase activation or paid conversion for its customers. Those outcomes depend on the product, audience, implementation quality, and the activation event being measured.
- Tour completion is not the same as activation. A user can finish a tour without receiving value from the product.

### Product implication

The builder should ask each customer to define the user's **first meaningful outcome** (activation event), then help design a flow that gets users to that outcome. Measure the funnel from eligible users through guidance exposure and task completion to the actual activation event.

Useful metrics:

| Metric | Definition |
|---|---|
| Eligible users | Users who match the flow's targeting rules |
| Flow start rate | Started / eligible |
| Step reach rate | Users reaching each step / users starting |
| Step completion rate | Completed / reached |
| Flow completion rate | Completed / started |
| Dismissal rate | Dismissed / started |
| Task completion | Users who completed the intended in-product task |
| Activation rate | Users who triggered the customer's defined activation event |
| Time to activation | Time from signup (or first session) to activation |
| Trial-to-paid | Paid conversions / trial cohort; requires cohort or experiment analysis |

Do not claim lift based only on completion rate. For causal evidence, encourage a randomized holdout or at least a staged cohort comparison, with the same activation definition and observation window.

**UX research:** Nielsen Norman Group, *Onboarding Tutorials vs. Contextual Help* (12 Feb 2023): https://www.nngroup.com/articles/onboarding-tutorials/  
**Progressive disclosure:** Nielsen Norman Group: https://www.nngroup.com/articles/progressive-disclosure/

---

## 2. Competitive landscape (public pricing checked 15 Dec 2026)

Prices are not directly comparable: vendors use different measures (MAU, tracked users, or sessions) and bundle different capabilities.

| Product | Public pricing snapshot | Product/UX lessons |
|---|---|---|
| Appcues | Grow from **$9,000/year**; page lists up to 50,000 MAUs and 25 published experiences | Mature visual builder, Chrome extension, modal + tooltip steps, rich content blocks, themes, advanced targeting, analytics, and selector-health guidance |
| Userpilot | Starter **$299/month** for up to 2,000 MAUs; Growth from $849/month | Bundles in-app engagement with segmentation, analytics, event autocapture, surveys, and session replay |
| Userflow | Essentials **$240/month billed annually** at 1,000 MAUs; Studio $400/month billed annually | Strong product adoption platform with flows, tours, checklists, in-app agent, integrations and AI-assisted authoring |
| Chameleon | Startup starts at **$279/month** for 2,000 tracked users; Pro from $750/month for 5,000; Growth from $1,250/month billed annually | Customization, targeting, A/B testing, themes, and high-end in-app experiences |
| Usertour | Hobby free; Starter $59/month; Growth $119/month; Business $249/month | Direct competitor: open-source/self-hostable MIT-licensed core, tours, checklists, surveys, banners, launchers, resource center, SDK, and MCP/AI-assisted build workflows |
| Driver.js | MIT-licensed open-source library | Useful UI runtime for highlighting and tours; not a complete no-code builder, hosted platform, customer identity layer, publishing system, or analytics product |
| React Joyride | Open-source React tour library | Useful reference for React walkthroughs and multi-route step handling; still requires a product layer around it |

### Most important competitive discovery: Usertour

Usertour is already close to the broad product idea. Its current site describes tours, checklists, surveys, banners, launchers, a resource center, an SDK, a visual builder that points at elements, self-hosting, and an MCP server. Its cloud pricing is $0/$59/$119/$249 per month. It also describes its core as MIT-licensed.

Usertour GitHub: https://github.com/usertour/usertour  
Usertour pricing: https://www.usertour.io/pricing  
Usertour website: https://www.usertour.io/

**Implication:** Low price and open-source are not enough to differentiate. We need to test whether users prefer a substantially easier, more polished authoring experience and whether a narrower product can outperform a broad platform for small SaaS teams.

### OpenPicker: potentially reusable element-picker technology

Usertour also publishes **OpenPicker**, an MIT-licensed open-source browser element picker: https://github.com/usertour/openpicker

Its README describes:
- A Chrome/Chromium extension plus a small npm SDK.
- Cross-tab selection: open a target URL, select an element there, and return the selector to the originating app.
- Hover highlighting and a sidebar inspector.
- Editable selector, DOM-tree navigation, live match count, selector settings per origin, and optional screenshots.
- User-controlled extension authorization modes.
- A current limitation/roadmap including cross-origin iframe resolution and Shadow-DOM-piercing selectors.

**Recommendation:** Run a technical proof-of-concept against OpenPicker before building a selector engine from scratch. It could accelerate the hardest part, but verify current maintenance, browser compatibility, extension installation friction, API ergonomics, and license obligations. Do not make the whole product critically dependent on it until that spike passes.

OpenPicker docs/repo: https://github.com/usertour/openpicker

### Competitive positioning to test

Possible wedge:

> The easiest way for small SaaS teams to build beautiful, interactive, multi-page onboarding without needing a product-growth team.

Potential differentiators to test, not assume:
- A much simpler path from signup to first published flow.
- Exceptional design quality and thoughtful motion, without requiring CSS.
- Visual route + element authoring that is understandable to non-technical founders.
- Clear selector reliability diagnostics and automatic recovery.
- Activation-focused analytics rather than a sprawling product analytics suite.
- Templates based on real SaaS onboarding jobs (invite a teammate, connect an integration, create a first project, publish a first item, configure a workspace).

---

## 3. Product architecture: separate three surfaces

The product is not just a tour library. It has three distinct surfaces that must work together.

### A. Control plane: web dashboard

The customer's workspace for:
- Projects and environments (development/staging/production).
- SDK installation and setup verification.
- Flow list, drafts, published versions, and status.
- Visual builder entry point.
- Audience/targeting configuration.
- Theme and brand settings.
- Analytics and diagnostics.
- Team access (later).

### B. Authoring surface: browser extension + visual builder

A Chrome extension is the practical way to let a customer select elements on their real application while the builder UI is controlled from the SaaS dashboard.

Important distinction: the extension is for the **person creating onboarding**, not for their end users. End users should only need the customer's application with the installed runtime SDK; they should never need to install the extension.

Recommended authoring flow:
1. In the dashboard, create a project and enter the target application URL.
2. Install the SDK using a copyable snippet or framework package.
3. Verify that the SDK can communicate with the backend.
4. Install the browser extension and grant access only to the customer's application domain where possible.
5. Click **Open visual builder**. Open the real application in a new tab or connect to the active tab.
6. The extension injects a visually isolated editor overlay.
7. Select a step type, then hover and click the actual element to anchor a tooltip.
8. Edit copy, layout, action, placement, route rule, and styling in a side inspector.
9. Preview the entire flow in context.
10. Publish to the chosen environment.

### C. Runtime surface: lightweight JavaScript SDK

Installed once in the customer's app. It:
- Identifies the current user/account.
- Fetches the published flow definitions for that project/environment.
- Evaluates targeting and trigger rules.
- Renders modal/tooltip/checklist experiences.
- Resolves element selectors and waits for route targets.
- Persists flow progress across routes/reloads.
- Emits lifecycle and customer-defined activation events.

Keep the SDK small, dependency-light, asynchronous, and safe to initialize more than once. It must fail gracefully if the network is unavailable or the target selector cannot be found.

---

## 4. The core authoring experience (highest product priority)

The builder should feel closer to a polished design tool than a settings form.

### Suggested builder layout

- **Top bar:** flow name, draft/published state, undo/redo, device preview, test, publish.
- **Left rail:** ordered step timeline with small previews, step type icon, route label, drag-to-reorder, duplicate, delete.
- **Center canvas:** live customer's application, not a static screenshot. Show a precise hover outline and selected-element state.
- **Right inspector:** content, placement, behavior, targeting, and style settings for the selected step.
- **Bottom status strip:** selected URL/route, target selector health, preview status, and unsaved/published state.

Avoid opening many nested configuration modals. Keep the current step visible and make common changes inline.

### Creation flow should be obvious

1. **Choose the outcome:** “What should a new user accomplish?”
2. Choose a starting pattern: welcome + guided action, task walkthrough, or blank flow.
3. Choose where it begins: automatically after signup, on a route, after an event, or from a help launcher. MVP can start with manual preview and one simple first-session trigger.
4. Add a modal or tooltip step.
5. If tooltip: select target on the real app.
6. Add short copy and one clear action.
7. Add the next step and optionally select a different route.
8. Preview end-to-end, fix selector warnings, publish.

Do not ask customers for CSS selectors in the happy path.

### Element selection UX

The picker should support:
- Hover outline that tracks the exact DOM element.
- A floating label with element type and a short text/accessible-name preview.
- Click to select; Esc to cancel.
- A clear “Use this element” confirmation.
- A compact inspector showing the selected element and its parent/child hierarchy.
- Parent/child/sibling selection so the user can correct an imprecise pick without starting over.
- Editable selector for advanced users, but keep it secondary.
- Live selector validity and match count.
- A target-health grade: **Stable / Needs review / Fragile**.
- A visible warning when the selector matches zero or multiple elements.
- Route/page capture for every selected element.
- Preview this step in place.

### Selector strategy (important)

A selector that works today but breaks after a CSS refactor makes the product feel unreliable. Do not store only a long `nth-child()` path.

Recommended priority:
1. Unique product-specific attribute if present (e.g. `data-onboard`, `data-tour`, or a user-configured attribute).
2. Unique test attributes: `data-testid`, `data-test`, `data-cy`, `data-qa`.
3. Stable unique ID.
4. Stable semantic attributes (`aria-label`, `name`, role, href) where suitable.
5. Stable class/tag combination as a fallback.
6. Positional ancestry only as a last resort and mark fragile.

Generate a selector plus a short list of fallback candidates, validate uniqueness on the current route, and store the element's route and selected metadata. Do not save selectors based on dynamic list-row IDs or generated CSS-module hashes without warning.

Appcues publicly documents selector health grades and recommends unique named/test attributes over positional selectors. This is a key pattern to reproduce: https://docs.appcues.com/user-experiences-targeting/pick-a-stable-element-to-target

### Potential differentiator: record a workflow, then turn it into a live tour

Explore a “Record workflow” authoring mode after the basic picker is reliable:

1. The customer clicks **Start recording** in the extension.
2. They perform the real setup task in their application.
3. The recorder captures route changes, clicked element targets, and step order.
4. It deliberately does not record typed values or sensitive field contents.
5. The builder generates a draft with one step per meaningful action.
6. The customer edits the copy, removes irrelevant steps, chooses modal/tooltip presentation, and previews the live journey.

This could reduce the mental effort of translating a workflow into a sequence of manually authored tooltips. It should be treated as a hypothesis to test, not an assumed moat.

Adjacent products demonstrate pieces of this interaction:
- Supademo records clicks and turns them into guided screenshot or HTML-clone demos: https://supademo.com/features/guided-demos
- Tango’s Guide Me turns a captured workflow into a live in-browser walkthrough that highlights the relevant elements: https://help.tango.ai/en/articles/6790534-what-is-guide-me

The opportunity worth exploring is to combine the easy recording workflow with a tour that acts on the customer’s **real live application**, uses actual DOM selectors, and preserves multi-route state. Verify that distinction through hands-on competitor testing before using it in positioning.

**Priority:** P1 experiment, not a P0 dependency. First make picker selection, route transitions, and live rendering reliable. Then compare manual authoring vs. record-and-edit with target users.

### Preview and test UX

- Preview from the first step or the selected step.
- Test as a new user and as a returning user.
- Show which targeting rule made the flow eligible.
- Preview on desktop and mobile viewport sizes.
- Pause, resume, next, previous, skip, restart.
- Surface missing selector/route errors before publishing.
- Do not require a live publish to test a draft.
- Autosave with clear “Saved” state and undo/redo.

---

## 5. End-user experience patterns

The end-user experience has to be beautiful, but it should also be useful and non-intrusive. Make the most common patterns excellent before expanding the component catalogue.

### MVP patterns

**1. Welcome modal**
- Centered or side-aligned card.
- Optional illustration/image.
- Clear outcome-based headline and concise copy.
- One primary CTA such as “Set up my workspace.”
- Secondary “Maybe later” / close action.
- Entrance/exit transitions with reduced-motion support.

**2. Spotlight tooltip / coachmark**
- Anchored to a real element.
- Three backdrop modes: none, soft dim/spotlight, and strong focus mask.
- Smart placement around target: top/bottom/left/right with collision detection and auto-flip.
- Scroll target into view before display.
- Optional arrow, progress, back/next/skip/close.
- Option to progress when the user clicks the target itself.
- Tooltip must not disappear when the pointer moves from the target to the tooltip.

**3. Setup checklist**
- Persistent compact panel or launcher.
- Task title, brief description, completion state, progress.
- Each task can launch a flow or navigate to the relevant route.
- Completion must be tied to a defined condition/event, not simply the user pressing “Next.”

### Later patterns (do not build all in MVP)

- Slideout/side panel for longer instruction or media.
- Hotspots for optional feature discovery.
- Banner/announcement.
- Resource center/help launcher.
- Surveys/NPS.
- Embedded inline help.
- Branching flows and conditional steps.
- Video/screen recordings.

### Design quality requirements

- Elegant typography, spacing, hierarchy, and component proportions.
- Smooth but restrained spring/fade/slide transitions; never animate every element just because it is possible.
- Theme tokens: brand color, surface, border, text, radius, shadow, typography.
- Multiple polished presets (minimal, warm, bold, dark) but keep default beautiful.
- Custom branding without requiring custom CSS.
- Avoid cluttered tooltips; guide one action at a time.
- Copy should explain the value of the action, not just name the interface element.
- Let users skip, dismiss, resume, or reopen guidance.
- Do not force a full product tour on every login.
- Use contextual triggers; let users pull help when they need it.

### Accessibility requirements

- Entire experience operable by keyboard.
- Visible focus, sensible focus order, and focus management for dialogs.
- Escape/dismiss behavior where appropriate.
- Screen-reader labels and semantic roles.
- Respect reduced-motion preferences.
- High contrast and zoom-safe layouts.
- Hover-triggered help must also work with keyboard focus and remain dismissible, hoverable, and persistent as required by WCAG 2.2 SC 1.4.13.

References:
- WCAG 2.2: https://www.w3.org/TR/WCAG22/
- Hover/focus understanding: https://www.w3.org/WAI/WCAG22/Understanding/content-on-hover-or-focus.html

---

## 6. Multi-route support: yes, and it is valuable

### Conclusion

**Support multi-route flows in the MVP, but limit the first version to same-origin routes.** This is valuable for real SaaS setup because a user may start on a dashboard, move to settings, open an integration page, and return to a workspace. A walkthrough that only works on one page will fail on many meaningful tasks.

Multi-route support is already available in competing tools and libraries, so it is a baseline capability rather than a defensible differentiator by itself.

References:
- Driver.js explicitly documents saving a step and resuming after navigation/page load: https://driverjs.com/docs/multi-page-tours
- React Joyride documents multi-route tours and waiting for target elements after navigation: https://react-joyride.com/docs/recipes
- Appcues allows a cross-page step to redirect automatically or wait for the user to navigate: https://docs.appcues.com/flows/flows-20-builder

### How it should work in our builder

Every step has:
- `routeRule`: the URL/path where it is valid.
- `targetSelector`: optional; omitted for modal steps.
- `navigationMode`: none, user navigates, or builder CTA redirects.
- `waitForTarget`: wait for the route and target to become ready.

Example journey:

1. `/dashboard` — welcome modal.
2. `/dashboard` — highlight “Create project”; progress when clicked.
3. `/projects/new` — highlight project name field.
4. `/settings/integrations` — highlight “Connect integration.”
5. `/dashboard` — completion step.

### Runtime behavior

- Persist `{flowId, runId, stepId, userId, origin, startedAt, lastRoute}`.
- For SPA route changes, detect navigation and re-evaluate the current step.
- For full page loads, reinitialize the SDK and resume the pending step only when the same flow/run is still valid.
- Wait for the target element to appear rather than relying on a fixed timeout.
- Scroll target into view, then position the tooltip.
- If a target is missing: wait for a bounded interval, then fail gracefully; log a diagnostic event and do not block normal app usage.
- Add expiry/validity rules so a stale flow does not unexpectedly resume hours or days later.
- Back/forward browser navigation must not accidentally replay the entire flow.

### SPA navigation detection

Use progressive enhancement:
1. Navigation API when available and suitable.
2. History API instrumentation for `pushState` and `replaceState` plus `popstate` and `hashchange` fallbacks.
3. Re-evaluate the active route and selector after navigation.
4. Use `MutationObserver` to wait for asynchronous UI/target rendering.
5. Full document reload naturally re-runs SDK initialization and resumes from persisted run state.

MDN documents the History API and newer Navigation API. The Navigation API is now broadly available in recent browsers but should not be the only compatibility path: https://developer.mozilla.org/en-US/docs/Web/API/Navigation_API and https://developer.mozilla.org/en-US/docs/Web/API/History/pushState

### What is not MVP

- Cross-origin journeys across unrelated domains.
- Cross-origin iframe targeting.
- Shadow DOM piercing.
- Native mobile app navigation.

These are technically more complex and should be validated before inclusion. Cross-origin iframe DOM access is constrained by the same-origin policy: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe

---

## 7. SDK and browser extension requirements

### Browser extension

- Chrome/Chromium first; consider Edge support as a Chromium distribution target.
- Use Manifest V3.
- Request host access only when needed and preferably only for the customer's selected domain.
- Inject picker/editor UI in a Shadow DOM to avoid collisions with the host app's CSS.
- Keep extension UI isolated from the page's JavaScript where possible.
- Securely authenticate extension-to-dashboard communication.
- Never accept arbitrary origins or untrusted `postMessage` messages without origin and payload validation.
- Clear picker/editor state when the user exits the builder.

Chrome extension documentation: https://developer.chrome.com/docs/extensions/develop/concepts/declare-permissions and https://developer.chrome.com/docs/extensions/reference/api/scripting

### JavaScript SDK

Keep a small public API. Candidate API shape (names are illustrative):

```ts
onboard.init({ projectKey, environment })
onboard.identify(userId, traits?)
onboard.track(eventName, properties?)
onboard.start(flowId?)
onboard.reset() // development/testing only
```

Requirements:
- Project/environment key is safe to expose in the browser; do not put secret API keys in the SDK.
- Stable customer user ID is provided by the customer; avoid fingerprinting.
- User traits are optional and explicitly provided.
- The SDK should not scrape form values or collect arbitrary page content.
- Provide a clear way to avoid double initialization.
- Support async loading and not block the customer's app render.
- Provide a development/debug mode.
- Use versioned published flow definitions and cache safely.
- Handle offline/network errors gracefully.

### Data model concepts

- `Organization`
- `Project`
- `Environment`
- `AppDomain`
- `EndUser` (customer-provided stable ID, project-scoped)
- `UserTraits`
- `Flow`
- `FlowVersion` (immutable published snapshot)
- `FlowStep`
- `StepTarget` (route + selector + selector-health metadata)
- `FlowRun` (current run state)
- `FlowEvent`
- `ActivationDefinition`
- `Theme`

Separate draft state from immutable published versions. Publishing should create a version snapshot so an edit cannot unexpectedly change a live flow mid-run.

---

## 8. Targeting, triggers, and completion logic

### MVP targeting

- Everyone in the project.
- New users only (based on first identified timestamp).
- Optional simple user trait filters (e.g. plan, role, onboarding cohort).
- Route URL match.

### MVP triggers

- Manual launch from dashboard/debug mode.
- First session after signup / identify.
- Explicit customer event trigger (e.g. `workspace_created`).
- Later: click, time delay, feature usage, inactivity, and advanced segmentation.

### Step completion types

- User clicks Next.
- User clicks the target element.
- User completes a customer-defined event.
- Target element appears after route transition.
- Customer-defined task condition (later).

Never mark a setup task complete just because the user clicked Next. Where possible, completion should be tied to persisted state or a specific event.

### Guardrails

- Frequency cap per user.
- One modal/flow at a time.
- Do not re-show a dismissed flow automatically unless configured.
- Respect snooze/skip/dismiss.
- Don't interrupt sensitive tasks or block the underlying application unnecessarily.
- Make guidance manually discoverable again from a launcher/checklist.

---

## 9. Analytics and debugging

### Required event taxonomy

- `flow_eligible`
- `flow_started`
- `step_viewed`
- `step_completed`
- `step_skipped`
- `step_dismissed`
- `flow_completed`
- `flow_dismissed`
- `target_found`
- `target_missing`
- `route_transition_started`
- `route_transition_completed`
- `route_transition_failed`
- `activation_event` (configured by customer or sent via SDK `track`)

Each event should include project, environment, flow/version, step, end-user ID, timestamp, route, and relevant non-sensitive metadata.

### Dashboard views

MVP:
- Flow starts, completions, dismissals.
- Step-by-step drop-off funnel.
- Target/route failure diagnostics.
- Activation event count and conversion from flow-start cohort.

Later:
- Holdout/A-B experiments.
- Cohort comparisons.
- Segment breakdowns.
- Time-to-activation distribution.
- Recommendations.

### Debugger (high value)

A lightweight debugger can become a strong differentiator:
- Why did a flow start or not start?
- Which targeting condition passed/failed?
- Is the user identified?
- What route is currently active?
- Does the target selector resolve to exactly one element?
- What step/run state is stored?
- Why did a step get skipped?

Do not build session replay first. A reasoned event log is smaller, cheaper, and directly addresses onboarding reliability.

---

## 10. Security, privacy, and reliability

- Do not collect full DOM snapshots, typed values, passwords, or arbitrary user content by default.
- Do not capture screenshots unless explicitly requested for authoring/debugging and the user understands where they are stored.
- Validate extension messages by origin and schema.
- Use least-privilege browser permissions.
- Keep project keys public but scoped; keep server secrets server-side.
- Ensure published experiences only load for approved domains/environments.
- Do not run arbitrary JavaScript from customer-authored steps in MVP.
- Provide clear data retention and deletion controls before commercial launch.
- Make SDK failures non-fatal to the host application.
- Bound all selector waits/timeouts and clean up event listeners, observers, and overlay DOM on completion/dismissal.

---

## 11. MVP scope and what to defer

### P0 — required for a credible first version

- Organization/project/environment basics.
- SDK install + user identify + custom event track.
- Chrome extension: connect to project, enter builder mode, pick element, return stable selector.
- Visual builder: step list, live app viewport, inspector, autosave, undo/redo, preview.
- Step types: welcome modal and spotlight tooltip.
- Actions: next, back, skip, dismiss, click target to advance, navigate to URL.
- Same-origin multi-route journeys (SPA + full page reload).
- Selector health and target match diagnostics.
- Publish immutable version.
- Basic flow and step analytics + customer-defined activation event.
- Mobile viewport preview and responsive overlay behavior.
- Keyboard accessibility and reduced-motion support.

### P1 — after end-to-end usage is reliable

- Persistent onboarding checklist.
- Reusable themes and templates.
- Audience segments and user-property targeting.
- Conditional branches.
- Frequency caps and snooze.
- Multiple environments and team roles.
- Better diagnostic console.
- Basic localization.

### P2 — only after users ask and retention supports it

- Surveys/NPS.
- Resource center/launcher.
- Hotspots, banners, slideouts, announcements.
- A/B testing and holdout groups.
- AI-assisted flow generation.
- AI answers/help agent.
- Session replay and autocapture analytics.
- Cross-domain flows, cross-origin iframes, shadow DOM piercing.
- Native mobile SDKs.

---

## 12. Technical proof-of-concept before committing to the full build

Build and validate these four hard problems first:

1. **Element picker:** Open a customer's local test app, hover an element, select it, generate a stable selector, verify exactly one match, and return it to the dashboard.
2. **Runtime rendering:** Use the saved selector to render an elegant spotlight tooltip in the customer app without CSS collisions.
3. **SPA route transition:** Start on route A, click a real nav element, detect route B, wait for the target, and resume the next step.
4. **Full page reload:** Start on route A, navigate to route B with a full document load, reinitialize the SDK, and resume only the correct active run.

Evaluate OpenPicker during the first spike. If it is reliable enough, use it as the picker layer behind an adapter. Otherwise implement a focused in-house picker. Keep the picker interface independent of the runtime tour engine.

Driver.js can be evaluated as a runtime engine for spotlight positioning and tour lifecycle. Its documentation includes headless tours, custom tour UI, checklists, and multi-page tour recipes. Do not use its default popover styling as the final design if it limits visual quality. Build a custom renderer/adapter where necessary.

Driver.js docs: https://driverjs.com/docs/multi-page-tours  
Driver.js examples and license: https://driverjs.com/docs/examples

---

## 13. Acceptance criteria for the first usable release

A non-technical SaaS founder should be able to:

1. Create a project and install the SDK by following one clear setup instruction.
2. See a truthful “SDK connected” state.
3. Open their application in the visual builder.
4. Pick a visible UI element without writing a selector.
5. Understand whether that selector is reliable.
6. Add a tooltip, edit its copy, and choose what happens next.
7. Add a step on a different same-origin route.
8. Preview the complete journey without publishing it.
9. Publish a version and test it as a new end user.
10. See starts, drop-offs, completions, route/selector errors, and a configured activation event.

A customer's end user should be able to:
- Understand why guidance is appearing.
- Complete the real task, not just click through a slide deck.
- Skip, dismiss, or resume without losing control.
- Use the experience by keyboard and with reduced motion.
- Continue using the product if the onboarding SDK or network has an error.

---

## 14. What is ready and what still blocks implementation

### Ready

- Product category and core use case are clear.
- Existing competitor capabilities and pricing have been reviewed.
- Multi-route support is technically feasible and worth supporting in the initial release.
- A practical architecture is defined: dashboard + extension-based visual authoring + runtime SDK.
- MVP and deferred scope are separated.
- A concrete technical spike is identified.

### Still needed before implementation in a real repository

- Access to the actual repository and its current framework/package conventions.
- A decision on whether to prototype OpenPicker or write the picker directly (the proof-of-concept should decide this; do not decide from marketing pages alone).
- Confirmed browser target: Chrome/Chromium first is recommended.
- One test SaaS app with at least three routes, a SPA navigation case, and a full page reload case.
- Initial design direction for the builder dashboard and the in-product overlays.
- A handful of target users to validate that the problem is frequent and that the proposed setup workflow is genuinely easier than existing products.

**Do not block the technical spike on full market validation.** Build the smallest proof that the experience works, then test the product workflow with several indie SaaS founders before expanding into a full platform.

---

## 15. Primary research sources

Official product and pricing pages:
- Appcues pricing: https://www.appcues.com/pricing
- Appcues builder: https://docs.appcues.com/flows/flows-20-builder
- Appcues create flow: https://docs.appcues.com/en_US/flows/create-a-flow
- Appcues selector stability: https://docs.appcues.com/user-experiences-targeting/pick-a-stable-element-to-target
- Userpilot pricing: https://userpilot.com/pricing/
- Userflow pricing: https://www.userflow.com/pricing
- Supademo guided demos: https://supademo.com/features/guided-demos
- Tango Guide Me: https://help.tango.ai/en/articles/6790534-what-is-guide-me
- Chameleon pricing: https://www.chameleon.io/plans
- Usertour website/pricing: https://www.usertour.io/ and https://www.usertour.io/pricing
- Usertour GitHub: https://github.com/usertour/usertour
- OpenPicker GitHub: https://github.com/usertour/openpicker

Libraries and browser/platform documentation:
- Driver.js multi-page tours: https://driverjs.com/docs/multi-page-tours
- React Joyride recipes: https://react-joyride.com/docs/recipes
- Chrome extension permissions: https://developer.chrome.com/docs/extensions/develop/concepts/declare-permissions
- Chrome scripting API: https://developer.chrome.com/docs/extensions/reference/api/scripting
- MDN Navigation API: https://developer.mozilla.org/en-US/docs/Web/API/Navigation_API
- MDN History API: https://developer.mozilla.org/en-US/docs/Web/API/History/pushState
- MDN iframe same-origin limitations: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe
- WCAG 2.2: https://www.w3.org/TR/WCAG22/

UX research:
- Nielsen Norman Group, Onboarding Tutorials vs. Contextual Help: https://www.nngroup.com/articles/onboarding-tutorials/
- Nielsen Norman Group, Progressive Disclosure: https://www.nngroup.com/articles/progressive-disclosure/
