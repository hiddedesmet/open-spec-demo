import type { ClaimStatus } from '../db/schema.ts';
import type { Claim } from '../repositories/claimRepository.ts';

export interface ClaimResponse {
  id: number;
  employeeId: string;
  amountEur: number;
  description: string;
  receiptAttached: boolean;
  status: ClaimStatus;
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Shared JSON representation of a claim for every endpoint that returns one. */
export function toClaimResponse(claim: Claim): ClaimResponse {
  return {
    id: claim.id,
    employeeId: claim.employeeId,
    amountEur: claim.amountCents / 100,
    description: claim.description,
    receiptAttached: claim.receiptAttached,
    status: claim.status,
    rejectionReason: claim.rejectionReason,
    createdAt: claim.createdAt,
    updatedAt: claim.updatedAt,
  };
}
