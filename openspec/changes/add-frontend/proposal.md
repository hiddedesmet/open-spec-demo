# Proposal

## Why

The expense claims API can only be used with curl or custom clients. Employees cannot easily submit and track claims, and managers have no way to see which claims are waiting for them. A web frontend makes the existing policy usable by people.

## What Changes

- Add a browser frontend, served by the existing Express service, where an employee picks who they are, submits a claim, and sees their claims with current status.
- Managers see the pending claims of their direct reports and can approve or reject them, with an optional reason.
- Add read-only API endpoints the frontend needs and the API lacks today: `GET /employees` (directory, to identify yourself and who is a manager) and `GET /claims` (list claims, filterable by claimant, status, and manager).
- The frontend uses the existing `X-Employee-Id` header and surfaces API error messages as-is. It does not duplicate policy rules, except for client-side input hints.

### Out of scope

- Real authentication or SSO: the "login" is a selector over the seeded directory, with the same limitation as the API.
- Changes to submission, approval, or policy behavior.
- Receipt file upload, other currencies, pagination, and real-time updates.
- A JavaScript build pipeline or frontend framework.

## Capabilities

### New Capabilities

- `expense-claim-listing`: read-only API to list employees and to list claims with filters, so clients can discover claims without knowing their ids.
- `expense-claim-frontend`: the web UI for choosing an employee, submitting claims, viewing own claims, and (for managers) deciding pending claims.

### Modified Capabilities

None. Existing submission and approval requirements are unchanged.

## Impact

- New code: `src/http/employeeRoutes.ts`, list query in `src/repositories/claimRepository.ts`, static assets under `web/`, static serving in `src/http/app.ts`.
- New docs: listing endpoints in `docs/`, frontend usage in `README.md`.
- No new runtime dependencies; no database schema change.
