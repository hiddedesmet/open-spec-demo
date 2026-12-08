import type { DatabaseSync } from 'node:sqlite';
import { withTransaction } from '../db/transaction.ts';
import type { Claim, ClaimRepository, DecisionStatus } from '../repositories/claimRepository.ts';
import type { EmployeeRepository } from '../repositories/employeeRepository.ts';

export const CLAIM_DECISIONS = ['approve', 'reject'] as const;
export type ClaimDecision = (typeof CLAIM_DECISIONS)[number];

export interface ClaimDecisionDependencies {
  db: DatabaseSync;
  claims: ClaimRepository;
  employees: EmployeeRepository;
}

export interface DecideClaimInput {
  claimId: number;
  /** Acting employee; authority is always derived from the directory, never from the caller. */
  actorId: string;
  decision: ClaimDecision;
  /** Recorded in the status history, and as the rejection reason when rejecting. */
  reason: string | null;
}

export type DecisionErrorCode = 'claim_not_found' | 'own_claim' | 'not_manager' | 'not_pending';

export type DecisionResult =
  | { ok: true; claim: Claim }
  | { ok: false; error: DecisionErrorCode; message: string };

export const DECISION_ERROR_MESSAGES: Readonly<Record<DecisionErrorCode, string>> = {
  claim_not_found: 'Claim not found',
  own_claim: 'Employees cannot decide their own claims',
  not_manager: "Only the claimant's manager can decide this claim",
  not_pending: 'Claim is not pending manager approval',
};

const TARGET_STATUS: Readonly<Record<ClaimDecision, DecisionStatus>> = {
  approve: 'approved',
  reject: 'rejected',
};

function failure(error: DecisionErrorCode): DecisionResult {
  return { ok: false, error, message: DECISION_ERROR_MESSAGES[error] };
}

/**
 * Approves or rejects a claim on behalf of `actorId`. The claim lookup, the
 * manager check against the employee directory, and the conditional status
 * update run in one transaction, so concurrent decisions cannot both succeed.
 */
export function decideClaim(
  deps: ClaimDecisionDependencies,
  input: DecideClaimInput,
  now: Date = new Date(),
): DecisionResult {
  return withTransaction(deps.db, () => {
    const claim = deps.claims.findById(input.claimId);
    if (!claim) {
      return failure('claim_not_found');
    }

    if (claim.employeeId === input.actorId) {
      return failure('own_claim');
    }

    const claimant = deps.employees.findById(claim.employeeId);
    const managerId = claimant?.managerId ?? null;
    if (managerId === null || managerId !== input.actorId || !deps.employees.findById(managerId)) {
      return failure('not_manager');
    }

    const updated = deps.claims.resolvePending(
      {
        claimId: claim.id,
        toStatus: TARGET_STATUS[input.decision],
        actorId: input.actorId,
        reason: input.reason,
      },
      now,
    );
    if (!updated) {
      return failure('not_pending');
    }
    return { ok: true, claim: updated };
  });
}
