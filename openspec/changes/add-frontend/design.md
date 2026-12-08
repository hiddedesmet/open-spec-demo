# Design

## Context

The service is Express + `node:sqlite`, runs TypeScript via Node type stripping, and has no build step. The API has no list endpoints and no employee endpoint; identity is the unverified `X-Employee-Id` header (see README limitations). See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- A usable UI for submit, track, and decide, with minimal tooling.
- Keep the policy and authorization solely in the API; the UI reflects API responses.

**Non-Goals:**
- Real auth, pagination, realtime updates, SPA routing, or a design system.

## Decisions

- **Static vanilla HTML/CSS/ES modules in `web/`, served with `express.static`.** Matches the no-build-step stance and adds no dependencies. Alternatives: React/Vite (needs build pipeline and dev proxy, disproportionate here); server-rendered templates (new rendering stack).
- **Add `GET /employees` and `GET /claims` instead of hardcoding data in the UI.** The directory is the source of truth for identity and manager relationships, and managers need a pending list. Alternative: client-side polling of `GET /claims/:id` — impractical. Both are read-only, need no identity, and are additive, so existing contracts are untouched. `managerId` filter is resolved by a SQL join on `employees.manager_id`.
- **Static middleware mounted before API routes is limited to `/`; unknown paths still return the JSON 404.** Static serving must not shadow API routes or change error shapes.
- **Manager detection in the UI** = any employee whose `managerId` equals the selected id, derived from `GET /employees`. The server still enforces authorization.
- **Selected employee stored in `localStorage`.** Simple, matches the "pick an identity" model.
- **Amounts are sent as decimal strings** from the input to avoid float issues; the API already accepts them.
- **Testing:** API tests with supertest for the new endpoints and static serving; the UI logic is kept in small pure modules (formatting, error mapping) unit-tested with vitest; a manual/browser smoke check of the golden path.

## Risks / Trade-offs

- [Unauthenticated listing exposes all claims] → Consistent with existing unauthenticated `GET /claims/:id`; documented in README limitations.
- [UI inputs drift from API rules] → UI only hints; API errors are always displayed verbatim.
- [Vanilla JS grows unwieldy] → Split into small ES modules; revisit a framework in a later change if needed.
