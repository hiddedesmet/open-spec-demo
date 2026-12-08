import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applySchema } from '../../src/db/schema.ts';
import { createTestDatabase } from '../helpers/db.ts';

const NOW = '2026-01-01T00:00:00.000Z';

function insertClaim(
  db: DatabaseSync,
  overrides: Partial<{
    employeeId: string;
    amountCents: number;
    status: string;
    rejectionReason: string | null;
  }> = {},
) {
  return db
    .prepare(
      `INSERT INTO claims
         (employee_id, amount_cents, description, receipt_attached, status, rejection_reason, created_at, updated_at)
       VALUES (?, ?, 'Taxi', 1, ?, ?, ?, ?)`,
    )
    .run(
      overrides.employeeId ?? 'bob',
      overrides.amountCents ?? 1000,
      overrides.status ?? 'approved',
      overrides.rejectionReason ?? null,
      NOW,
      NOW,
    );
}

describe('database schema', () => {
  let db: DatabaseSync;

  beforeEach(() => {
    db = createTestDatabase();
  });

  afterEach(() => {
    db.close();
  });

  it('enables foreign key enforcement', () => {
    expect(db.prepare('PRAGMA foreign_keys').get()).toEqual({ foreign_keys: 1 });
  });

  it('can be applied repeatedly', () => {
    expect(() => applySchema(db)).not.toThrow();
  });

  it('rejects claims for unknown employees', () => {
    expect(() => insertClaim(db, { employeeId: 'nobody' })).toThrow(/FOREIGN KEY constraint failed/);
  });

  it('rejects an unknown manager reference', () => {
    expect(() =>
      db.prepare(`INSERT INTO employees (id, name, manager_id) VALUES ('zoe', 'Zoe', 'nobody')`).run(),
    ).toThrow(/FOREIGN KEY constraint failed/);
  });

  it('rejects an employee who manages themselves', () => {
    expect(() =>
      db.prepare(`INSERT INTO employees (id, name, manager_id) VALUES ('zoe', 'Zoe', 'zoe')`).run(),
    ).toThrow(/CHECK constraint failed/);
  });

  it('stores amounts as integer cents and rejects fractional cents', () => {
    insertClaim(db, { amountCents: 2500 });
    expect(db.prepare('SELECT typeof(amount_cents) AS type FROM claims').get()).toEqual({ type: 'integer' });
    expect(() => insertClaim(db, { amountCents: 25.5 })).toThrow(/CHECK constraint failed/);
  });

  it('rejects unknown claim statuses', () => {
    expect(() => insertClaim(db, { status: 'paid' })).toThrow(/CHECK constraint failed/);
  });

  it('only allows a rejection reason on rejected claims', () => {
    expect(() => insertClaim(db, { status: 'approved', rejectionReason: 'No' })).toThrow(
      /CHECK constraint failed/,
    );
    expect(() => insertClaim(db, { status: 'rejected', rejectionReason: 'No' })).not.toThrow();
  });

  it('rejects history for unknown claims and actors', () => {
    const claimId = Number(insertClaim(db).lastInsertRowid);
    const insertHistory = db.prepare(
      `INSERT INTO claim_status_history (claim_id, from_status, to_status, actor_id, reason, created_at)
       VALUES (?, NULL, 'approved', ?, NULL, ?)`,
    );
    expect(() => insertHistory.run(999, 'bob', NOW)).toThrow(/FOREIGN KEY constraint failed/);
    expect(() => insertHistory.run(claimId, 'nobody', NOW)).toThrow(/FOREIGN KEY constraint failed/);
  });

  it('keeps status history append-only', () => {
    const claimId = Number(insertClaim(db).lastInsertRowid);
    db.prepare(
      `INSERT INTO claim_status_history (claim_id, from_status, to_status, actor_id, reason, created_at)
       VALUES (?, NULL, 'approved', 'bob', NULL, ?)`,
    ).run(claimId, NOW);

    expect(() => db.prepare(`UPDATE claim_status_history SET reason = 'changed'`).run()).toThrow(
      /append-only/,
    );
    expect(() => db.prepare('DELETE FROM claim_status_history').run()).toThrow(/append-only/);
  });
});
