# Tasks

## 1. Frontend visual refresh

- [x] 1.1 Refine the existing page styling and markup for clearer hierarchy, polished form and status treatments, responsive claim tables, and visible keyboard focus; verify visually at desktop and narrow widths, including no page-wide horizontal scrolling.
- [x] 1.2 Check text and status contrast and confirm status meaning remains available without color; verify keyboard users can reach and operate every control and any horizontally scrollable table region.

## 2. Regression and specification verification

- [x] 2.1 Run `npm test` and `npm run typecheck`; verify the existing submission, employee selection, and approval flows remain unchanged.
- [x] 2.2 Run `openspec validate "polish-expense-claims-frontend" --type change --strict`; resolve any validation errors or warnings.
