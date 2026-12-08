# Claims API: submission and retrieval

This page covers submitting an expense claim (`POST /claims`) and retrieving one (`GET /claims/:id`). Manager decisions are documented in [decisions-api.md](decisions-api.md).

All request and response bodies are JSON. Errors always use this shape:

```json
{ "error": "<message>" }
```

## The claim object

Every endpoint that returns a claim uses this representation.

| Field             | Type              | Description |
|-------------------|-------------------|-------------|
| `id`              | integer           | Claim identifier. Use it with `GET /claims/:id`. |
| `employeeId`      | string            | The employee who submitted the claim (from `X-Employee-Id`). |
| `amountEur`       | number            | Claimed amount in EUR. Stored internally as integer cents. |
| `description`     | string            | Description, with leading and trailing whitespace removed. |
| `receiptAttached` | boolean           | Whether a receipt is attached. |
| `status`          | string            | `approved`, `pending_manager_approval`, or `rejected`. |
| `rejectionReason` | string or `null`  | Why the claim was rejected. `null` unless `status` is `rejected`. |
| `createdAt`       | string            | ISO 8601 UTC timestamp of submission. |
| `updatedAt`       | string            | ISO 8601 UTC timestamp of the last status change. |

## `POST /claims`

Submits a claim for the employee named in the `X-Employee-Id` header.

### Headers

| Header          | Required | Description |
|-----------------|----------|-------------|
| `X-Employee-Id` | yes      | Id of the submitting employee from the seeded directory (for example `bob`). Not verified, see the [README](../README.md#limitations). |
| `Content-Type`  | yes      | `application/json` |

### Request fields

| Field             | Type                       | Rules |
|-------------------|----------------------------|-------|
| `amountEur`       | number or decimal string   | Required. At most two decimal places, for example `42.5`, `"42.50"`, or `"-5"`. Exponent notation (`1e3`), `NaN`, `Infinity`, padded strings, and other formats are rejected. Zero and negative amounts are accepted here and then rejected by the expense policy (see below). |
| `description`     | string                     | Required. Must contain at least one non-whitespace character. Stored trimmed. |
| `receiptAttached` | boolean                    | Required. Must be the JSON value `true` or `false`; the string `"true"` is rejected. |

Unknown fields are ignored.

### Expense policy

A structurally valid request always creates a claim. Its initial status follows these rules, checked in order:

| # | Condition                                          | `status`                   | `rejectionReason` |
|---|----------------------------------------------------|----------------------------|-------------------|
| 1 | Amount is zero or less                             | `rejected`                 | `Amount must be greater than zero` |
| 2 | Amount is above EUR 25 and no receipt is attached  | `rejected`                 | `A receipt is required for amounts above EUR 25` |
| 3 | Amount is EUR 50 or less                           | `approved`                 | `null` |
| 4 | Amount is above EUR 50                             | `pending_manager_approval` | `null` |

Exactly EUR 25 without a receipt is approved, and exactly EUR 50 is approved automatically. Comparisons use integer cents, so there are no rounding errors at the thresholds.

The service also records the initial status in the claim's status history, with the submitting employee as the actor and the reason: the rejection reason, `Automatically approved: amount is EUR 50 or less`, or `Amount above EUR 50 requires manager approval`.

### Responses

| Status | When |
|--------|------|
| `201 Created` | A claim was created. This includes claims the expense policy rejected: they have an `id` and can be retrieved. The `Location` header contains `/claims/<id>`. |
| `400 Bad Request` | The body is not a JSON object, is invalid JSON, or a field is missing or malformed. The error message names the field. No claim is created. |
| `403 Forbidden` | `X-Employee-Id` is missing or does not match a seeded employee. No claim is created. This check runs before body validation. |

`400` error messages:

| Message | Cause |
|---------|-------|
| `Request body must be a JSON object` | The body is not a JSON object (for example an array, or a non-JSON content type). |
| `Malformed request body` | The body is not valid JSON. |
| `amountEur is required` | `amountEur` is missing. |
| `amountEur must be a number or a decimal string with at most two decimal places` | `amountEur` has the wrong type or format. |
| `amountEur is out of range` | The amount in cents is larger than `Number.MAX_SAFE_INTEGER`. |
| `description is required` | `description` is missing. |
| `description must be a non-empty string` | `description` is not a string, or is empty or whitespace only. |
| `receiptAttached is required` | `receiptAttached` is missing. |
| `receiptAttached must be a boolean` | `receiptAttached` is not `true` or `false`. |

### Examples

These examples were run with `curl` against a freshly initialized database. Timestamps will differ.

Automatically approved (EUR 50 or less):

```bash
curl -i -X POST http://localhost:3000/claims \
  -H 'Content-Type: application/json' \
  -H 'X-Employee-Id: bob' \
  -d '{"amountEur": 42.5, "description": "Team lunch", "receiptAttached": true}'
```

```http
HTTP/1.1 201 Created
Location: /claims/1
Content-Type: application/json; charset=utf-8

{
  "id": 1,
  "employeeId": "bob",
  "amountEur": 42.5,
  "description": "Team lunch",
  "receiptAttached": true,
  "status": "approved",
  "rejectionReason": null,
  "createdAt": "2026-12-08T20:29:42.404Z",
  "updatedAt": "2026-12-08T20:29:42.404Z"
}
```

Pending manager approval (above EUR 50), with the amount as a decimal string:

```bash
curl -i -X POST http://localhost:3000/claims \
  -H 'Content-Type: application/json' \
  -H 'X-Employee-Id: bob' \
  -d '{"amountEur": "120.00", "description": "Conference ticket", "receiptAttached": true}'
```

```http
HTTP/1.1 201 Created
Location: /claims/2
Content-Type: application/json; charset=utf-8

{
  "id": 2,
  "employeeId": "bob",
  "amountEur": 120,
  "description": "Conference ticket",
  "receiptAttached": true,
  "status": "pending_manager_approval",
  "rejectionReason": null,
  "createdAt": "2026-12-08T20:29:42.432Z",
  "updatedAt": "2026-12-08T20:29:42.432Z"
}
```

Rejected: above EUR 25 without a receipt:

```bash
curl -i -X POST http://localhost:3000/claims \
  -H 'Content-Type: application/json' \
  -H 'X-Employee-Id: bob' \
  -d '{"amountEur": 30, "description": "Taxi to client", "receiptAttached": false}'
```

```http
HTTP/1.1 201 Created
Location: /claims/3
Content-Type: application/json; charset=utf-8

{
  "id": 3,
  "employeeId": "bob",
  "amountEur": 30,
  "description": "Taxi to client",
  "receiptAttached": false,
  "status": "rejected",
  "rejectionReason": "A receipt is required for amounts above EUR 25",
  "createdAt": "2026-12-08T20:29:42.449Z",
  "updatedAt": "2026-12-08T20:29:42.449Z"
}
```

Rejected: amount not greater than zero:

```bash
curl -i -X POST http://localhost:3000/claims \
  -H 'Content-Type: application/json' \
  -H 'X-Employee-Id: bob' \
  -d '{"amountEur": 0, "description": "Nothing", "receiptAttached": true}'
```

```http
HTTP/1.1 201 Created
Location: /claims/4
Content-Type: application/json; charset=utf-8

{
  "id": 4,
  "employeeId": "bob",
  "amountEur": 0,
  "description": "Nothing",
  "receiptAttached": true,
  "status": "rejected",
  "rejectionReason": "Amount must be greater than zero",
  "createdAt": "2026-12-08T20:29:42.467Z",
  "updatedAt": "2026-12-08T20:29:42.467Z"
}
```

Malformed amount (more than two decimal places):

```bash
curl -i -X POST http://localhost:3000/claims \
  -H 'Content-Type: application/json' \
  -H 'X-Employee-Id: bob' \
  -d '{"amountEur": 10.123, "description": "Coffee", "receiptAttached": true}'
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8

{"error":"amountEur must be a number or a decimal string with at most two decimal places"}
```

Non-boolean `receiptAttached`:

```bash
curl -i -X POST http://localhost:3000/claims \
  -H 'Content-Type: application/json' \
  -H 'X-Employee-Id: bob' \
  -d '{"amountEur": 10, "description": "Coffee", "receiptAttached": "true"}'
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8

{"error":"receiptAttached must be a boolean"}
```

Invalid JSON:

```bash
curl -i -X POST http://localhost:3000/claims \
  -H 'Content-Type: application/json' \
  -H 'X-Employee-Id: bob' \
  -d '{"amountEur": 10,'
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8

{"error":"Malformed request body"}
```

Missing `X-Employee-Id`:

```bash
curl -i -X POST http://localhost:3000/claims \
  -H 'Content-Type: application/json' \
  -d '{"amountEur": 10, "description": "Coffee", "receiptAttached": true}'
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json; charset=utf-8

{"error":"Missing X-Employee-Id header"}
```

Unknown employee:

```bash
curl -i -X POST http://localhost:3000/claims \
  -H 'Content-Type: application/json' \
  -H 'X-Employee-Id: mallory' \
  -d '{"amountEur": 10, "description": "Coffee", "receiptAttached": true}'
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json; charset=utf-8

{"error":"Unknown employee: mallory"}
```

## `GET /claims/:id`

Returns a claim with its submission details and current status. No `X-Employee-Id` header is needed, so anyone who can reach the API can read any claim. The status history is not included.

### Responses

| Status | When |
|--------|------|
| `200 OK` | The claim exists. The body is the [claim object](#the-claim-object). |
| `404 Not Found` | No claim has this id, or the id is not a positive integer without leading zeros (for example `abc`, `0`, `01`, `1.5`). The body is `{"error":"Claim not found"}`. |

### Examples

Existing claim:

```bash
curl -i http://localhost:3000/claims/2
```

```http
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{
  "id": 2,
  "employeeId": "bob",
  "amountEur": 120,
  "description": "Conference ticket",
  "receiptAttached": true,
  "status": "pending_manager_approval",
  "rejectionReason": null,
  "createdAt": "2026-12-08T20:29:42.432Z",
  "updatedAt": "2026-12-08T20:29:42.432Z"
}
```

Nonexistent claim:

```bash
curl -i http://localhost:3000/claims/999
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json; charset=utf-8

{"error":"Claim not found"}
```
