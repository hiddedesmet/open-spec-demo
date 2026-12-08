# Design

## Context

The frontend is a static page served by the existing HTTP service. Its behavior lives in `web/app.js`, while `web/styles.css` defines the current card, form, table, and status-badge presentation. Keep the existing single-page workflows and avoid adding a build step or runtime dependency.

## Goals / Non-Goals

**Goals:**
- Make the current expense-claims page feel cohesive and intentional, with clearer hierarchy, more generous spacing, and refined form, table, and status treatments.
- Keep all claim information and actions usable at narrow viewport widths.
- Preserve keyboard operation, visible focus, readable contrast, and the existing status text.

**Non-Goals:**
- Change claim submission, approval, employee selection, or API behavior.
- Introduce a UI framework, external font, image assets, or a new build pipeline.
- Add new product workflows or rewrite existing copy.

## Decisions

- **Refine the existing visual identity rather than replace the page.** Retain the single-page structure and restrained blue accent, then improve typography, spacing, surface contrast, and component states. A full redesign would add scope without evidence that the current workflows or content need replacement.
- **Keep presentation changes in the existing static frontend.** Prefer CSS custom properties and component-level styles in `web/styles.css`; make only small semantic markup changes in `web/index.html` where grouping or responsive table handling requires them. This preserves the no-build, same-service delivery model.
- **Use local table overflow on small screens.** Let the page and cards fit the viewport, and place wide claim tables in their own accessible horizontal scroll regions rather than shrinking columns until content is unreadable or causing page-wide horizontal scrolling.
- **Treat interaction and status cues as part of the visual system.** Preserve status labels, pair them with distinct badge treatments, and give links, inputs, selects, and buttons clear hover, disabled, and keyboard-focus states.

## Risks / Trade-offs

- [Dense tables may still need horizontal scrolling on a phone] → Keep scrolling local to the table and ensure the region can be reached and operated by keyboard.
- [Decorative colors can reduce readability] → Check text and control contrast and retain textual status labels.
- [Visual changes can accidentally alter existing interactions] → Keep behavior in the existing JavaScript and verify the current flows after markup or style changes.

## Migration Plan

No data or API migration is required. Update the static page and stylesheet in place; rollback consists of reverting those frontend changes.
