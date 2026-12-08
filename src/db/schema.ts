import type { DatabaseSync } from 'node:sqlite';

export const CLAIM_STATUSES = ['approved', 'pending_manager_approval', 'rejected'] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

const statusList = CLAIM_STATUSES.map((status) => `'${status}'`).join(', ');

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS employees (
  id TEXT PRIMARY KEY CHECK (length(id) > 0),
  name TEXT NOT NULL CHECK (length(name) > 0),
  manager_id TEXT REFERENCES employees(id),
  CHECK (manager_id IS NULL OR manager_id <> id)
);

CREATE TABLE IF NOT EXISTS claims (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id TEXT NOT NULL REFERENCES employees(id),
  amount_cents INTEGER NOT NULL CHECK (typeof(amount_cents) = 'integer'),
  description TEXT NOT NULL CHECK (length(description) > 0),
  receipt_attached INTEGER NOT NULL CHECK (receipt_attached IN (0, 1)),
  status TEXT NOT NULL CHECK (status IN (${statusList})),
  rejection_reason TEXT CHECK (rejection_reason IS NULL OR status = 'rejected'),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_claims_employee ON claims(employee_id);

CREATE TABLE IF NOT EXISTS claim_status_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  claim_id INTEGER NOT NULL REFERENCES claims(id),
  from_status TEXT CHECK (from_status IS NULL OR from_status IN (${statusList})),
  to_status TEXT NOT NULL CHECK (to_status IN (${statusList})),
  actor_id TEXT REFERENCES employees(id),
  reason TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_claim_status_history_claim ON claim_status_history(claim_id, id);

CREATE TRIGGER IF NOT EXISTS claim_status_history_no_update
BEFORE UPDATE ON claim_status_history
BEGIN
  SELECT RAISE(ABORT, 'claim_status_history is append-only');
END;

CREATE TRIGGER IF NOT EXISTS claim_status_history_no_delete
BEFORE DELETE ON claim_status_history
BEGIN
  SELECT RAISE(ABORT, 'claim_status_history is append-only');
END;
`;

export function applySchema(db: DatabaseSync): void {
  db.exec(SCHEMA_SQL);
}
