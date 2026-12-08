import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';
import {
  AUTO_APPROVED_REASON,
  MANAGER_APPROVAL_REQUIRED_REASON,
  NON_POSITIVE_AMOUNT_REASON,
  RECEIPT_REQUIRED_REASON,
  evaluateSubmission,
  submitClaim,
} from '../../src/domain/claimSubmission.ts';
import { ClaimRepository } from '../../src/repositories/claimRepository.ts';
import { createTestDatabase } from '../helpers/db.ts';

describe('evaluateSubmission', () => {
  it.each([
    [0, true],
    [-1, true],
    [-1, false],
  ])('rejects %i cents (receipt %s) as non-positive', (amountCents, receiptAttached) => {
    expect(evaluateSubmission({ amountCents, receiptAttached })).toEqual({
      status: 'rejected',
      rejectionReason: NON_POSITIVE_AMOUNT_REASON,
      historyReason: NON_POSITIVE_AMOUNT_REASON,
    });
  });

  it('approves exactly EUR 25 without a receipt', () => {
    expect(evaluateSubmission({ amountCents: 2500, receiptAttached: false })).toEqual({
      status: 'approved',
      rejectionReason: null,
      historyReason: AUTO_APPROVED_REASON,
    });
  });

  it('rejects an amount just above EUR 25 without a receipt', () => {
    expect(evaluateSubmission({ amountCents: 2501, receiptAttached: false })).toEqual({
      status: 'rejected',
      rejectionReason: RECEIPT_REQUIRED_REASON,
      historyReason: RECEIPT_REQUIRED_REASON,
    });
  });

  it('rejects an amount above EUR 50 without a receipt for the missing receipt', () => {
    expect(evaluateSubmission({ amountCents: 5001, receiptAttached: false }).rejectionReason).toBe(
      RECEIPT_REQUIRED_REASON,
    );
  });

  it('approves exactly EUR 50 automatically', () => {
    expect(evaluateSubmission({ amountCents: 5000, receiptAttached: true })).toEqual({
      status: 'approved',
      rejectionReason: null,
      historyReason: AUTO_APPROVED_REASON,
    });
  });

  it('leaves an amount just above EUR 50 pending manager approval', () => {
    expect(evaluateSubmission({ amountCents: 5001, receiptAttached: true })).toEqual({
      status: 'pending_manager_approval',
      rejectionReason: null,
      historyReason: MANAGER_APPROVAL_REQUIRED_REASON,
    });
  });
});

describe('submitClaim', () => {
  let db: DatabaseSync;
  let claims: ClaimRepository;

  beforeEach(() => {
    db = createTestDatabase();
    claims = new ClaimRepository(db);
  });

  afterEach(() => {
    db.close();
  });

  it('stores a rejected claim with its reason and an initial history entry by the submitter', () => {
    const now = new Date('2026-03-01T10:00:00.000Z');
    const claim = submitClaim(
      claims,
      { employeeId: 'bob', amountCents: 3000, description: 'Taxi', receiptAttached: false },
      now,
    );

    expect(claim).toMatchObject({
      employeeId: 'bob',
      amountCents: 3000,
      status: 'rejected',
      rejectionReason: RECEIPT_REQUIRED_REASON,
      createdAt: now.toISOString(),
    });
    expect(claims.findById(claim.id)).toEqual(claim);
    expect(claims.listStatusHistory(claim.id)).toEqual([
      expect.objectContaining({
        fromStatus: null,
        toStatus: 'rejected',
        actorId: 'bob',
        reason: RECEIPT_REQUIRED_REASON,
      }),
    ]);
  });
});
