# Tasks

## 1. Read-only listing API

- [x] 1.1 Add `GET /employees` route returning id, name, managerId; verify with an HTTP test against the seeded directory.
- [x] 1.2 Add claim list query (filters `employeeId`, `status`, `managerId`, newest first) to `ClaimRepository` and `GET /claims` route with 400 on invalid `status`; verify tests for each filter, combined filters, empty results, and invalid status.
- [x] 1.3 Document both endpoints in `docs/` and link from the README; verify examples match responses.

## 2. Serve the frontend

- [x] 2.1 Serve `web/` statically from `src/http/app.ts` at `/` without shadowing API routes or the JSON 404; verify with HTTP tests for `/`, an API route, and an unknown path.
- [x] 2.2 Create the page shell (`web/index.html`, `styles.css`, `app.js`) with employee selector persisted in `localStorage` and an API client that sets `X-Employee-Id` and surfaces `{error}` messages.

## 3. Employee features

- [x] 3.1 Build the claim submission form (amount, description, receipt) showing the resulting status or the API error while preserving input.
- [x] 3.2 Build the "My claims" list with status badges, rejection reasons, and timestamps, refreshed after submission.

## 4. Manager features

- [x] 4.1 Build the manager approval view (shown only for employees with direct reports) listing pending reports' claims with approve/reject and optional reason; refresh the list after success or error.

## 5. Verification and docs

- [x] 5.1 Unit-test pure UI helpers (money/status formatting, manager detection) with vitest.
- [x] 5.2 Smoke-test the golden path in a browser: submit as bob (approved, rejected, pending), decide as alice, check a non-manager and a wrong-manager error; fix any defects.
- [x] 5.3 Document the frontend (how to open it, identity limitation) in the README; run `npm run typecheck` and `npm test`.
