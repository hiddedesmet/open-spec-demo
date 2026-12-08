import type { ClaimStatus } from '../db/schema.ts';
import type { Claim, ClaimRepository } from '../repositories/claimRepository.ts';

export const RECEIPT_REQUIRED_ABOVE_CENTS = 2500;
export const AUTO_APPROVAL_LIMIT_CENTS = 5000;

export const NON_POSITIVE_AMOUNT_REASON = 'Amount must be greater than zero';
export const RECEIPT_REQUIRED_REASON = 'A receipt is required for amounts above EUR 25';
export const AUTO_APPROVED_REASON = 'Automatically approved: amount is EUR 50 or less';
export const MANAGER_APPROVAL_REQUIRED_REASON = 'Amount above EUR 50 requires manager approval';

export interface ClaimSubmission {
  employeeId: string;
  amountCents: number;
  description: string;
  receiptAttached: boolean;
}

export interface SubmissionOutcome {
  status: ClaimStatus;
  rejectionReason: string | null;
  /** Reason recorded on the claim's initial status-history entry. */
  historyReason: string;
}

function rejected(reason: string): SubmissionOutcome {
  return { status: 'rejected', rejectionReason: reason, historyReason: reason };
}

/** Applies the expense policy to a structurally valid submission. */
export function evaluateSubmission(
  submission: Pick<ClaimSubmission, 'amountCents' | 'receiptAttached'>,
): SubmissionOutcome {
  const { amountCents, receiptAttached } = submission;
  if (amountCents <= 0) {
    return rejected(NON_POSITIVE_AMOUNT_REASON);
  }
  if (amountCents > RECEIPT_REQUIRED_ABOVE_CENTS && !receiptAttached) {
    return rejected(RECEIPT_REQUIRED_REASON);
  }
  if (amountCents <= AUTO_APPROVAL_LIMIT_CENTS) {
    return { status: 'approved', rejectionReason: null, historyReason: AUTO_APPROVED_REASON };
  }
  return {
    status: 'pending_manager_approval',
    rejectionReason: null,
    historyReason: MANAGER_APPROVAL_REQUIRED_REASON,
  };
}

/**
 * Creates a claim with the status chosen by the expense policy. Rejected
 * claims are stored too, so they keep an identifier and remain retrievable.
 */
export function submitClaim(
  claims: Pick<ClaimRepository, 'create'>,
  submission: ClaimSubmission,
  now?: Date,
): Claim {
  const outcome = evaluateSubmission(submission);
  return claims.create(
    {
      employeeId: submission.employeeId,
      amountCents: submission.amountCents,
      description: submission.description,
      receiptAttached: submission.receiptAttached,
      status: outcome.status,
      rejectionReason: outcome.rejectionReason,
      historyActorId: submission.employeeId,
      historyReason: outcome.historyReason,
    },
    now,
  );
}
