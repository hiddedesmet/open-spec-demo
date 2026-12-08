# Listing API

These read-only endpoints list the employee directory and expense claims. Neither requires an `X-Employee-Id` header. Errors use the JSON shape `{"error":"<message>"}`.

## `GET /employees`

Returns all employees, ordered by employee id. Each item contains:

| Field       | Type             | Description |
|-------------|------------------|-------------|
| `id`        | string           | Employee id. |
| `name`      | string           | Employee name. |
| `managerId` | string or `null` | Id of the employee's manager, or `null` if there is no manager. |

Example:

```bash
curl -i http://localhost:3000/employees
```

```http
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

[
  {"id":"alice","name":"Alice Peeters","managerId":"carol"},
  {"id":"bob","name":"Bob Claes","managerId":"alice"},
  {"id":"carol","name":"Carol Jansen","managerId":null},
  {"id":"dave","name":"Dave Willems","managerId":"alice"},
  {"id":"erin","name":"Erin Maes","managerId":"carol"},
  {"id":"frank","name":"Frank Goossens","managerId":"erin"}
]
```

## `GET /claims`

Returns claim objects in the same format as [`GET /claims/:id`](claims-api.md#the-claim-object), newest first. Without query parameters, all claims are returned.

| Query parameter | Type   | Description |
|-----------------|--------|-------------|
| `employeeId`    | string | Include claims submitted by this employee. |
| `status`        | string | Include claims with this status: `approved`, `pending_manager_approval`, or `rejected`. |
| `managerId`     | string | Include claims submitted by employees directly managed by this employee. |

When multiple filters are provided, they are combined with AND. The endpoint does not require an employee identity, so callers can list claims for any employee.

Example: list pending claims submitted by Alice's direct reports:

```bash
curl -i 'http://localhost:3000/claims?managerId=alice&status=pending_manager_approval'
```

```http
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

[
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
]
```

The example claim uses the same fields and values as the submission and retrieval examples in [claims-api.md](claims-api.md); actual ids and timestamps depend on the database.

An unsupported status returns `400 Bad Request` and names the invalid value:

```bash
curl -i 'http://localhost:3000/claims?status=bogus'
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8

{"error":"Invalid status: bogus"}
```
