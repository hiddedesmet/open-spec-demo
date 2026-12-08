import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { withTransaction } from '../../src/db/transaction.ts';
import { ClaimRepository, type NewClaim } from '../../src/repositories/claimRepository.ts';
import { EmployeeRepository } from '../../src/repositories/employeeRepository.ts';
import { countRows, createTestDatabase } from '../helpers/db.ts';

const CREATED_AT = new Date('2026-01-01T09:00:00.000Z');
const DECIDED_AT = new Date('2026-01-02T09:00:00.000Z');

const pendingClaim: NewClaim = {
  employeeId: 'bob',
  amountCents: 6000,
  description: 'Client dinner',
  receiptAttached: true,
  status: 'pending_manager_approval',
  rejectionReason: null,
  historyActorId: 'bob',
  historyReason: 'Needs manager approval',
};

describe('ClaimRepository', () => {
  let db: DatabaseSync;
  let claims: ClaimRepository;

  beforeEach(() => {
    db = createTestDatabase();
    claims = new ClaimRepository(db);
  });

  afterEach(() => {
    db.close();
  });

  it('creates a claim with its initial status history', () => {
    const claim = claims.create(pendingClaim, CREATED_AT);

    expect(claim).toEqual({
      id: expect.any(Number),
      employeeId: 'bob',
      amountCents: 6000,
      description: 'Client dinner',
      receiptAttached: true,
      status: 'pending_manager_approval',
      rejectionReason: null,
      createdAt: CREATED_AT.toISOString(),
      updatedAt: CREATED_AT.toISOString(),
    });
    expect(claims.findById(claim.id)).toEqual(claim);
    expect(claims.listStatusHistory(claim.id)).toEqual([
      {
        id: expect.any(Number),
        claimId: claim.id,
        fromStatus: null,
        toStatus: 'pending_manager_approval',
        actorId: 'bob',
        reason: 'Needs manager approval',
        createdAt: CREATED_AT.toISOString(),
      },
    ]);
  });

  it('returns undefined for an unknown claim', () => {
    expect(claims.findById(404)).toBeUndefined();
  });

  it('rolls back the claim when its initial history cannot be written', () => {
    expect(() => claims.create({ ...pendingClaim, historyActorId: 'nobody' })).toThrow(
      /FOREIGN KEY constraint failed/,
    );
    expect(countRows(db, 'claims')).toBe(0);
    expect(countRows(db, 'claim_status_history')).toBe(0);
    expect(db.isTransaction).toBe(false);
  });

  it('approves a pending claim and appends the decision to history', () => {
    const created = claims.create(pendingClaim, CREATED_AT);

    const decided = claims.resolvePending(
      { claimId: created.id, toStatus: 'approved', actorId: 'alice', reason: 'Within budget' },
      DECIDED_AT,
    );

    expect(decided).toMatchObject({
      status: 'approved',
      rejectionReason: null,
      createdAt: CREATED_AT.toISOString(),
      updatedAt: DECIDED_AT.toISOString(),
    });
    expect(claims.listStatusHistory(created.id).at(-1)).toMatchObject({
      fromStatus: 'pending_manager_approval',
      toStatus: 'approved',
      actorId: 'alice',
      reason: 'Within budget',
      createdAt: DECIDED_AT.toISOString(),
    });
  });

  it('stores the decision reason as the rejection reason when rejecting', () => {
    const created = claims.create(pendingClaim);

    const decided = claims.resolvePending({
      claimId: created.id,
      toStatus: 'rejected',
      actorId: 'alice',
      reason: 'Not a business expense',
    });

    expect(decided).toMatchObject({ status: 'rejected', rejectionReason: 'Not a business expense' });
  });

  it('does not change a claim that is no longer pending', () => {
    const created = claims.create(pendingClaim);
    claims.resolvePending({ claimId: created.id, toStatus: 'approved', actorId: 'alice', reason: null });

    const second = claims.resolvePending({
      claimId: created.id,
      toStatus: 'rejected',
      actorId: 'alice',
      reason: null,
    });

    expect(second).toBeUndefined();
    expect(claims.findById(created.id)?.status).toBe('approved');
    expect(claims.listStatusHistory(created.id)).toHaveLength(2);
  });

  it('returns undefined when resolving an unknown claim', () => {
    expect(
      claims.resolvePending({ claimId: 404, toStatus: 'approved', actorId: 'alice', reason: null }),
    ).toBeUndefined();
  });

  it('rolls back the status change when the decision history cannot be written', () => {
    const created = claims.create(pendingClaim);

    expect(() =>
      claims.resolvePending({ claimId: created.id, toStatus: 'approved', actorId: 'nobody', reason: null }),
    ).toThrow(/FOREIGN KEY constraint failed/);
    expect(claims.findById(created.id)?.status).toBe('pending_manager_approval');
    expect(claims.listStatusHistory(created.id)).toHaveLength(1);
  });

  it('joins an outer transaction so a caller rollback discards repository writes', () => {
    expect(() =>
      withTransaction(db, () => {
        claims.create(pendingClaim);
        throw new Error('abort');
      }),
    ).toThrow('abort');
    expect(countRows(db, 'claims')).toBe(0);
    expect(countRows(db, 'claim_status_history')).toBe(0);
  });
});

describe('EmployeeRepository', () => {
  let db: DatabaseSync;
  let employees: EmployeeRepository;

  beforeEach(() => {
    db = createTestDatabase({ seed: false });
    employees = new EmployeeRepository(db);
  });

  afterEach(() => {
    db.close();
  });

  it('finds an employee with their manager', () => {
    employees.upsert({ id: 'mia', name: 'Mia', managerId: null });
    employees.upsert({ id: 'tom', name: 'Tom', managerId: 'mia' });

    expect(employees.findById('tom')).toEqual({ id: 'tom', name: 'Tom', managerId: 'mia' });
    expect(employees.findById('nobody')).toBeUndefined();
  });

  it('updates an existing employee on upsert', () => {
    employees.upsert({ id: 'mia', name: 'Mia', managerId: null });
    employees.upsert({ id: 'tom', name: 'Tom', managerId: null });
    employees.upsert({ id: 'tom', name: 'Tom Smith', managerId: 'mia' });

    expect(employees.list()).toEqual([
      { id: 'mia', name: 'Mia', managerId: null },
      { id: 'tom', name: 'Tom Smith', managerId: 'mia' },
    ]);
  });
});
