# expense-claim-frontend Specification

## Purpose
TBD - Update Purpose after archive.

## Requirements

### Requirement: Frontend is served by the service
The system SHALL serve the web frontend from the same HTTP service at `/`, without a separate build step.

#### Scenario: Open the app
- **WHEN** a browser requests `/`
- **THEN** the frontend page is returned and API routes continue to work unchanged

### Requirement: Choose the acting employee
The frontend SHALL let the user select an employee from the directory and SHALL send that employee's id in `X-Employee-Id` on every write request. The selection SHALL persist across page reloads.

#### Scenario: Select an employee
- **WHEN** the user selects "Bob Claes"
- **THEN** subsequent submissions are sent with `X-Employee-Id: bob`

#### Scenario: Selection survives reload
- **GIVEN** the user selected an employee
- **WHEN** the page is reloaded
- **THEN** the same employee is still selected

### Requirement: Submit a claim
The frontend SHALL provide a form for amount (EUR), description, and receipt attached, submit it to `POST /claims`, and show the resulting claim status. API error messages SHALL be shown to the user.

#### Scenario: Submit a small claim
- **WHEN** the user submits EUR 30 with a receipt
- **THEN** the result is shown as approved and the claim appears in their claims list

#### Scenario: Policy-rejected claim
- **WHEN** the user submits EUR 30 without a receipt
- **THEN** the claim is shown as rejected with reason "A receipt is required for amounts above EUR 25"

#### Scenario: Large claim
- **WHEN** the user submits EUR 120 with a receipt
- **THEN** the claim is shown as pending manager approval

#### Scenario: API validation error
- **WHEN** the API responds with a 400 error
- **THEN** the error message is displayed and the form input is preserved

### Requirement: View own claims
The frontend SHALL list the selected employee's claims with amount, description, receipt flag, status, rejection reason, and submission time.

#### Scenario: Claims list
- **GIVEN** the selected employee has submitted claims
- **WHEN** the claims view is shown
- **THEN** each claim is listed newest first with its current status

### Requirement: Managers decide pending claims
The frontend SHALL show, for an employee who manages others, the pending claims of their direct reports and SHALL let them approve or reject each one with an optional reason, via `POST /claims/:id/decision`. Employees with no reports SHALL NOT see the approval view.

#### Scenario: Manager approves
- **GIVEN** `bob` has a pending claim and `alice` is selected
- **WHEN** alice approves it
- **THEN** the claim leaves the pending list and shows as approved

#### Scenario: Manager rejects with reason
- **WHEN** the manager rejects a claim with reason "Not business related"
- **THEN** the claim shows as rejected with that reason

#### Scenario: Decision error
- **WHEN** the decision request fails (for example 409 because it was already decided)
- **THEN** the error message is shown and the pending list is refreshed

#### Scenario: Non-manager
- **WHEN** an employee without direct reports is selected
- **THEN** no approval view is shown

### Requirement: Frontend presents claim workflows with clear visual hierarchy
The browser frontend SHALL visually distinguish claim submission, personal claims, and pending approvals, and SHALL make key information and actions easy to identify.

#### Scenario: Scan the claims page
- **WHEN** an employee opens the frontend
- **THEN** the submission form, personal claims, and any approval actions are presented in clearly grouped sections with readable claim statuses

### Requirement: Frontend adapts to narrow viewports
The browser frontend SHALL adapt its layout to narrow viewports without clipping controls or requiring page-wide horizontal scrolling, while keeping all claim information and actions available.

#### Scenario: Use the frontend on a narrow screen
- **GIVEN** the frontend is displayed at a narrow viewport
- **WHEN** the employee views or operates a claim workflow
- **THEN** controls remain usable and tabular claim information remains accessible without page-wide horizontal scrolling

### Requirement: Frontend provides accessible visual interaction states
The browser frontend SHALL provide visible keyboard-focus indicators, sufficient text contrast, and status cues that do not rely on color alone.

#### Scenario: Navigate and identify a claim status
- **GIVEN** an employee navigates the frontend using a keyboard
- **WHEN** focus moves between interactive controls or a claim status is displayed
- **THEN** the focused control is visibly identifiable and the status remains understandable without relying only on its color
