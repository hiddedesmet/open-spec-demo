# Spec Delta

## ADDED Requirements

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
