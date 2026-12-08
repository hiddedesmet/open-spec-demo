# Manager decisions API

A claim above EUR 50 waits in `pending_manager_approval` until the claimant's manager approves or rejects it. This page documents the decision endpoint. For submitting and retrieving claims, see [claims-api.md](claims-api.md).

## `POST /claims/:id/decision`

Approves or rejects a claim that is pending manager approval.

### Request

| Part            | Name            | Required | Description |
|-----------------|-----------------|----------|-------------|
| Header          | `X-Employee-Id` | yes      | Id of the acting employee from the seeded directory (see the [README](../README.md#seed-behavior)). |
| Header          | `Content-Type`  | yes      | `application/json` |
| Path            | `id`            | yes      | Claim id, a positive integer. |
| Body            | `decision`      | yes      | `"approve"` or `"reject"`. The match is exact and case-sensitive. |
| Body            | `reason`        | no       | String or `null`. Surrounding whitespace is trimmed, and an empty string counts as `null`. |

The reason is recorded in the claim's status history for both decisions. For a rejection, it's also returned as the claim's `rejectionReason`. An approval always has `rejectionReason: null`.

### Response

On success, the endpoint returns `200 OK` with the updated [claim object](claims-api.md#the-claim-object), the same representation that `GET /claims/:id` returns.

Errors return a JSON body of the form `{ "error": "<message>" }`:

| Status | `error` message | When |
|--------|-----------------|------|
| `403`  | `Missing X-Employee-Id header` | The header is missing or blank. |
| `403`  | `Unknown employee: <id>` | The header names an employee who isn't in the directory. |
| `400`  | `Request body must be a JSON object` | No JSON body was sent (no body, or a `Content-Type` other than `application/json`), or the body is a JSON array. |
| `400`  | `Malformed request body` | The body is invalid JSON, or a JSON value that is neither an object nor an array (for example, `"approve"`). |
| `400`  | `decision must be "approve" or "reject"` | `decision` is missing or has another value. |
| `400`  | `reason must be a string or null` | `reason` is present but isn't a string or `null`. |
| `404`  | `Claim not found` | `id` isn't a positive integer, or no claim has that id. |
| `403`  | `Employees cannot decide their own claims` | The actor submitted the claim. |
| `403`  | `Only the claimant's manager can decide this claim` | The actor isn't the claimant's manager in the directory. |
| `409`  | `Claim is not pending manager approval` | The claim is already approved or rejected. This includes automatic approvals, validation rejections, and earlier manager decisions. |

The service runs the checks in the order shown in the table and returns the first failure. For example, a request without `X-Employee-Id` returns `403` even if its body is also invalid. Authorization comes before the status check, so an employee who isn't allowed to decide a claim gets `403` whatever the claim's status is.

## Authorization

The service decides who may act from the seeded employee directory each time it handles a decision. It never trusts manager information from the request.

- Only the claimant's direct manager (the claimant's `manager_id` in the `employees` table) may decide.
- The claimant can never decide their own claim.
- Other employees are denied. This includes peers, other managers, and the manager's own manager (a skip-level manager).
- If the claimant has no manager, or the claimant or manager is missing from the directory, nobody can decide the claim and it stays pending. In the seed data, `carol` has no manager, so a pending claim from `carol` can't be decided.
- Changes to the directory apply to the next decision. If a claimant gets a new manager, only the new manager can decide their pending claims.

| Claimant | Manager who may decide |
|----------|------------------------|
| `alice`  | `carol` |
| `erin`   | `carol` |
| `bob`    | `alice` |
| `dave`   | `alice` |
| `frank`  | `erin`  |
| `carol`  | nobody  |

A denied request changes nothing: the claim stays pending and the service records no history.

## Status history and conflicts

A successful decision moves the claim from `pending_manager_approval` to `approved` or `rejected`. It also appends a history entry with the previous and new status, the acting manager, the reason, and the time. The API response doesn't include this history. The service stores it in the append-only `claim_status_history` table.

The service handles each decision in a single SQLite `IMMEDIATE` transaction, which:

1. Loads the claim.
2. Checks the actor against the directory.
3. Updates the claim's status, but only if it's still `pending_manager_approval`.
4. Inserts the history entry.

If the claim is no longer pending, the update changes no row and the service returns `409`. It records nothing, so the first decision stands. When two decisions on the same claim arrive at the same time, even over separate database connections, exactly one returns `200` and the other returns `409`. The claim's history then contains exactly one decision.

## Examples

These examples assume a running service on a fresh database (`npm start`, port `3000`) with three pending EUR 60 claims (ids `1`, `2`, and `3`) that `bob` submitted. `bob`'s manager is `alice`. The responses below are real output from the API. Your timestamps will differ.

Create the three pending claims with:

```bash
for description in "Client dinner" "Conference taxi" "Hotel night"; do
  curl -s -X POST http://localhost:3000/claims \
    -H 'X-Employee-Id: bob' \
    -H 'Content-Type: application/json' \
    -d "{\"amountEur\": 60, \"description\": \"$description\", \"receiptAttached\": true}"
  echo
done
```

### Approve a claim

```bash
curl -s -X POST http://localhost:3000/claims/1/decision \
  -H 'X-Employee-Id: alice' \
  -H 'Content-Type: application/json' \
  -d '{"decision": "approve"}'
```

`200 OK`

```json
{
  "id": 1,
  "employeeId": "bob",
  "amountEur": 60,
  "description": "Client dinner",
  "receiptAttached": true,
  "status": "approved",
  "rejectionReason": null,
  "createdAt": "2026-12-08T20:38:51.998Z",
  "updatedAt": "2026-12-08T20:38:52.008Z"
}
```

The service records this history entry for the approval:

```json
{
  "fromStatus": "pending_manager_approval",
  "toStatus": "approved",
  "actorId": "alice",
  "reason": null
}
```

### Reject a claim with a reason

```bash
curl -s -X POST http://localhost:3000/claims/2/decision \
  -H 'X-Employee-Id: alice' \
  -H 'Content-Type: application/json' \
  -d '{"decision": "reject", "reason": "Taxi not covered by travel policy"}'
```

`200 OK`

```json
{
  "id": 2,
  "employeeId": "bob",
  "amountEur": 60,
  "description": "Conference taxi",
  "receiptAttached": true,
  "status": "rejected",
  "rejectionReason": "Taxi not covered by travel policy",
  "createdAt": "2026-12-08T20:38:51.999Z",
  "updatedAt": "2026-12-08T20:38:52.012Z"
}
```

### Decide a claim again

Claim `1` is already approved, so the claim stays `approved`.

```bash
curl -s -X POST http://localhost:3000/claims/1/decision \
  -H 'X-Employee-Id: alice' \
  -H 'Content-Type: application/json' \
  -d '{"decision": "reject", "reason": "Changed my mind"}'
```

`409 Conflict`

```json
{ "error": "Claim is not pending manager approval" }
```

### Denied decisions

In each case, claim `3` stays `pending_manager_approval`.

The claimant tries to approve their own claim:

```bash
curl -s -X POST http://localhost:3000/claims/3/decision \
  -H 'X-Employee-Id: bob' \
  -H 'Content-Type: application/json' \
  -d '{"decision": "approve"}'
```

`403 Forbidden`

```json
{ "error": "Employees cannot decide their own claims" }
```

`dave` (a peer) or `carol` (the skip-level manager) tries to approve it, by sending the same request with `-H 'X-Employee-Id: dave'` or `-H 'X-Employee-Id: carol'`:

`403 Forbidden`

```json
{ "error": "Only the claimant's manager can decide this claim" }
```

An unknown employee (`-H 'X-Employee-Id: mallory'`):

`403 Forbidden`

```json
{ "error": "Unknown employee: mallory" }
```

No `X-Employee-Id` header:

`403 Forbidden`

```json
{ "error": "Missing X-Employee-Id header" }
```

### Invalid requests

An invalid decision value, such as `{"decision": "approved"}`, returns `400 Bad Request`:

```json
{ "error": "decision must be \"approve\" or \"reject\"" }
```

A non-string reason, such as `{"decision": "reject", "reason": 42}`, returns `400 Bad Request`:

```json
{ "error": "reason must be a string or null" }
```

An unknown claim, such as `POST /claims/999/decision` or `POST /claims/abc/decision`, returns `404 Not Found`:

```json
{ "error": "Claim not found" }
```

## Limitation: the identity header isn't authenticated

Authentication is out of scope for this API. The service trusts `X-Employee-Id` as given, so any caller can claim to be any employee, including a manager, and approve claims. All the authorization rules above assume an honest header. Run the API only locally or on a trusted network. Before production use, replace the header with real authentication and take the employee's identity from verified credentials.
