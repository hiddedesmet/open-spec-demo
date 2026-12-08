# expense-claim-listing Specification

## Purpose
TBD - Update Purpose after archive.

## Requirements

### Requirement: List employees
The system SHALL provide `GET /employees` returning every employee in the directory with their id, name, and manager id (or `null`), without requiring an employee identity.

#### Scenario: Directory is listed
- **WHEN** a client requests `GET /employees`
- **THEN** the response is `200` with all seeded employees, including each employee's `managerId`

### Requirement: List claims with filters
The system SHALL provide `GET /claims` returning claim objects, newest first, optionally filtered by `employeeId`, `status`, and `managerId` (claims whose claimant is directly managed by that employee). Filters SHALL combine with AND.

#### Scenario: List all claims
- **WHEN** a client requests `GET /claims` with no filters
- **THEN** the response is `200` with all claims, newest first

#### Scenario: Filter by claimant
- **WHEN** a client requests `GET /claims?employeeId=bob`
- **THEN** only claims submitted by `bob` are returned

#### Scenario: Pending claims for a manager
- **WHEN** a client requests `GET /claims?managerId=alice&status=pending_manager_approval`
- **THEN** only pending claims from employees whose manager is `alice` are returned

#### Scenario: Invalid status filter
- **WHEN** a client requests `GET /claims?status=bogus`
- **THEN** the response is `400` with an error naming the invalid `status`

#### Scenario: No matches
- **WHEN** no claim matches the filters
- **THEN** the response is `200` with an empty list
