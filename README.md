# Expense Claims API

An HTTP API where employees submit expense claims in EUR and the expense policy is applied automatically. Claims of EUR 50 or less are approved automatically. Larger claims wait for the submitting employee's manager to approve or reject them.

Built with TypeScript, Node.js, Express, and SQLite (the built-in `node:sqlite` module). Requirements and design live in [`openspec/`](openspec/).

## Requirements

- Node.js 22.18 or later. The service runs TypeScript directly with Node's built-in type stripping, so there is no build step.
- npm

## Local setup

```bash
npm install        # install dependencies
npm run db:init    # create the SQLite schema and seed the employee directory
npm start          # start the API (also creates the schema and seeds on startup)
```

`npm run db:init` is optional before the first start, because the server does the same work on startup. Use it to create or refresh a database without starting the API.

### Configuration

| Variable        | Default                                  | Purpose                                   |
|-----------------|------------------------------------------|-------------------------------------------|
| `DATABASE_PATH` | `data/expense-claims.db` in the project  | SQLite database file. Relative paths are resolved from the current directory. |
| `PORT`          | `3000`                                   | HTTP listening port.                      |

The default database path is resolved from the project directory, not from the directory you run the command in. Missing parent directories are created automatically.

```bash
DATABASE_PATH=/tmp/claims.db PORT=8080 npm start
```

### Database initialization

On startup, and when you run `npm run db:init`, the service:

1. Opens (or creates) the SQLite file at `DATABASE_PATH` and turns on foreign-key enforcement.
2. Creates any tables, indexes, and triggers that don't exist yet. This step never drops or changes existing data.
3. Seeds the employee directory.

Tables:

- `employees`: the seeded directory with each employee's `manager_id`.
- `claims`: each claim, with the amount as integer EUR cents (`amount_cents`), its current status, and the rejection reason.
- `claim_status_history`: an append-only record of every status change, with the actor and the reason.

### Seed behavior

The seed upserts a fixed set of employees, matching each one by `id`:

- Running it repeatedly never creates duplicate employees.
- It resets the name and manager of each seeded employee to their seeded values.
- It leaves claims, and any employees you added by hand, untouched.

| Employee id | Name           | Manager |
|-------------|----------------|---------|
| `carol`     | Carol Jansen   | none    |
| `alice`     | Alice Peeters  | `carol` |
| `erin`      | Erin Maes      | `carol` |
| `bob`       | Bob Claes      | `alice` |
| `dave`      | Dave Willems   | `alice` |
| `frank`     | Frank Goossens | `erin`  |

Use these ids in the `X-Employee-Id` header. `carol` has no manager, so a claim she submits above EUR 50 stays pending, because nobody is allowed to decide it.

## API

| Method | Path                    | Description | Docs |
|--------|-------------------------|-------------|------|
| `POST` | `/claims`               | Submit a claim. Needs `X-Employee-Id`. | [docs/claims-api.md](docs/claims-api.md) |
| `GET`  | `/employees`            | List employees and their managers. | [docs/listing-api.md](docs/listing-api.md) |
| `GET`  | `/claims`               | List claims, with optional employee, status, and manager filters. | [docs/listing-api.md](docs/listing-api.md) |
| `GET`  | `/claims/:id`           | Retrieve a claim and its current status. No identity needed. | [docs/claims-api.md](docs/claims-api.md) |
| `POST` | `/claims/:id/decision`  | The claimant's manager approves or rejects a pending claim. Needs `X-Employee-Id`. | [docs/decisions-api.md](docs/decisions-api.md) |

## Development

```bash
npm run typecheck  # type-check with tsc
npm test           # run the test suite (Vitest)
```

## Web frontend

Start the service with `npm start` and open [http://localhost:3000](http://localhost:3000). Choose an employee from the **Acting as** menu to submit claims and view that employee's claims. When the selected employee manages others, the page also shows their pending claims for approval or rejection.

The employee selection is saved in this browser. This is a demo identity selector, not authentication: as described below, anyone who can reach the service can act as any employee. The UI displays errors returned by the API; the API remains authoritative for claim policy and manager permissions.

## Limitations

Authentication is out of scope. The caller states who they are in the `X-Employee-Id` header, and nothing verifies it, so anyone can act as any employee. Only run this API locally or on a trusted network.
