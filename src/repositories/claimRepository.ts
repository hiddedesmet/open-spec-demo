import type { DatabaseSync } from 'node:sqlite';
import type { ClaimStatus } from '../db/schema.ts';
import { withTransaction } from '../db/transaction.ts';

export interface Claim {
  id: number;
  employeeId: string;
  amountCents: number;
  description: string;
  receiptAttached: boolean;
  status: ClaimStatus;
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StatusHistoryEntry {
  id: number;
  claimId: number;
  fromStatus: ClaimStatus | null;
  toStatus: ClaimStatus;
  actorId: string | null;
  reason: string | null;
  createdAt: string;
}

export interface NewClaim {
  employeeId: string;
  amountCents: number;
  description: string;
  receiptAttached: boolean;
  status: ClaimStatus;
  rejectionReason: string | null;
  /** Actor recorded on the initial status-history entry. */
  historyActorId: string | null;
  /** Reason recorded on the initial status-history entry. */
  historyReason: string | null;
}

export type DecisionStatus = Extract<ClaimStatus, 'approved' | 'rejected'>;

export interface PendingDecision {
  claimId: number;
  toStatus: DecisionStatus;
  actorId: string;
  reason: string | null;
}

export interface ClaimListFilters {
  employeeId?: string;
  status?: ClaimStatus;
  managerId?: string;
}

interface ClaimRow {
  id: number;
  employee_id: string;
  amount_cents: number;
  description: string;
  receipt_attached: number;
  status: ClaimStatus;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
}

interface StatusHistoryRow {
  id: number;
  claim_id: number;
  from_status: ClaimStatus | null;
  to_status: ClaimStatus;
  actor_id: string | null;
  reason: string | null;
  created_at: string;
}

const CLAIM_COLUMNS =
  'claims.id, claims.employee_id, claims.amount_cents, claims.description, claims.receipt_attached, claims.status, claims.rejection_reason, claims.created_at, claims.updated_at';

function toClaim(row: ClaimRow): Claim {
  return {
    id: row.id,
    employeeId: row.employee_id,
    amountCents: row.amount_cents,
    description: row.description,
    receiptAttached: row.receipt_attached === 1,
    status: row.status,
    rejectionReason: row.rejection_reason,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toStatusHistoryEntry(row: StatusHistoryRow): StatusHistoryEntry {
  return {
    id: row.id,
    claimId: row.claim_id,
    fromStatus: row.from_status,
    toStatus: row.to_status,
    actorId: row.actor_id,
    reason: row.reason,
    createdAt: row.created_at,
  };
}

export class ClaimRepository {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  /** Creates a claim and its initial status-history entry in one transaction. */
  create(input: NewClaim, now: Date = new Date()): Claim {
    const timestamp = now.toISOString();
    return withTransaction(this.db, () => {
      const result = this.db
        .prepare(
          `INSERT INTO claims
             (employee_id, amount_cents, description, receipt_attached, status, rejection_reason, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          input.employeeId,
          input.amountCents,
          input.description,
          input.receiptAttached ? 1 : 0,
          input.status,
          input.rejectionReason,
          timestamp,
          timestamp,
        );
      const claimId = Number(result.lastInsertRowid);
      this.appendHistory(claimId, null, input.status, input.historyActorId, input.historyReason, timestamp);
      return this.requireById(claimId);
    });
  }

  findById(id: number): Claim | undefined {
    const row = this.db.prepare(`SELECT ${CLAIM_COLUMNS} FROM claims WHERE id = ?`).get(id) as
      | ClaimRow
      | undefined;
    return row ? toClaim(row) : undefined;
  }

  list(filters: ClaimListFilters = {}): Claim[] {
    const conditions: string[] = [];
    const params: string[] = [];

    if (filters.employeeId !== undefined) {
      conditions.push('claims.employee_id = ?');
      params.push(filters.employeeId);
    }
    if (filters.status !== undefined) {
      conditions.push('claims.status = ?');
      params.push(filters.status);
    }
    if (filters.managerId !== undefined) {
      conditions.push('employees.manager_id = ?');
      params.push(filters.managerId);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = this.db
      .prepare(
        `SELECT ${CLAIM_COLUMNS}
         FROM claims
         JOIN employees ON employees.id = claims.employee_id
         ${where}
         ORDER BY claims.created_at DESC, claims.id DESC`,
      )
      .all(...params) as unknown as ClaimRow[];
    return rows.map(toClaim);
  }

  listStatusHistory(claimId: number): StatusHistoryEntry[] {
    const rows = this.db
      .prepare(
        `SELECT id, claim_id, from_status, to_status, actor_id, reason, created_at
         FROM claim_status_history WHERE claim_id = ? ORDER BY id`,
      )
      .all(claimId) as unknown as StatusHistoryRow[];
    return rows.map(toStatusHistoryEntry);
  }

  /**
   * Moves a claim out of `pending_manager_approval` and appends the decision to
   * its history in one transaction. Returns `undefined` without changing
   * anything when the claim is missing or no longer pending.
   */
  resolvePending(decision: PendingDecision, now: Date = new Date()): Claim | undefined {
    const timestamp = now.toISOString();
    return withTransaction(this.db, () => {
      const rejectionReason = decision.toStatus === 'rejected' ? decision.reason : null;
      const result = this.db
        .prepare(
          `UPDATE claims SET status = ?, rejection_reason = ?, updated_at = ?
           WHERE id = ? AND status = 'pending_manager_approval'`,
        )
        .run(decision.toStatus, rejectionReason, timestamp, decision.claimId);
      if (Number(result.changes) === 0) {
        return undefined;
      }
      this.appendHistory(
        decision.claimId,
        'pending_manager_approval',
        decision.toStatus,
        decision.actorId,
        decision.reason,
        timestamp,
      );
      return this.requireById(decision.claimId);
    });
  }

  private appendHistory(
    claimId: number,
    fromStatus: ClaimStatus | null,
    toStatus: ClaimStatus,
    actorId: string | null,
    reason: string | null,
    timestamp: string,
  ): void {
    this.db
      .prepare(
        `INSERT INTO claim_status_history (claim_id, from_status, to_status, actor_id, reason, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(claimId, fromStatus, toStatus, actorId, reason, timestamp);
  }

  private requireById(id: number): Claim {
    const claim = this.findById(id);
    if (!claim) {
      throw new Error(`Claim ${id} not found after write`);
    }
    return claim;
  }
}
