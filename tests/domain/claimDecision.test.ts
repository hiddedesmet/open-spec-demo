import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { Worker } from 'node:worker_threads';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase } from '../../src/db/connection.ts';
import type { ClaimStatus } from '../../src/db/schema.ts';
import { seedEmployees } from '../../src/db/seed.ts';
import {
  decideClaim,
  type ClaimDecision,
  type ClaimDecisionDependencies,
  type DecisionErrorCode,
} from '../../src/domain/claimDecision.ts';
import { ClaimRepository, type Claim } from '../../src/repositories/claimRepository.ts';
import { EmployeeRepository } from '../../src/repositories/employeeRepository.ts';
import { createTestDatabase } from '../helpers/db.ts';

const DECIDED_AT = new Date('2026-01-02T09:00:00.000Z');

function createClaim(
  claims: ClaimRepository,
  employeeId = 'bob',
  status: ClaimStatus = 'pending_manager_approval',
): Claim {
  return claims.create({
    employeeId,
    amountCents: 6000,
    description: 'Client dinner',
    receiptAttached: true,
    status,
    rejectionReason: null,
    historyActorId: employeeId,
    historyReason:
      status === 'approved'
        ? 'Amount at or below EUR 50 is approved automatically'
        : 'Amount above EUR 50 requires manager approval',
  });
}

describe('decideClaim', () => {
  let db: DatabaseSync;
  let deps: ClaimDecisionDependencies;

  beforeEach(() => {
    db = createTestDatabase();
    deps = { db, claims: new ClaimRepository(db), employees: new EmployeeRepository(db) };
  });

  afterEach(() => {
    db.close();
  });

  function expectUnchanged(claim: Claim): void {
    expect(deps.claims.findById(claim.id)).toEqual(claim);
    expect(deps.claims.listStatusHistory(claim.id)).toHaveLength(1);
  }

  it("lets the claimant's manager approve a pending claim and records the decision", () => {
    const claim = createClaim(deps.claims);

    const result = decideClaim(
      deps,
      { claimId: claim.id, actorId: 'alice', decision: 'approve', reason: 'Within budget' },
      DECIDED_AT,
    );

    expect(result).toEqual({
      ok: true,
      claim: {
        ...claim,
        status: 'approved',
        rejectionReason: null,
        updatedAt: DECIDED_AT.toISOString(),
      },
    });
    expect(deps.claims.findById(claim.id)?.status).toBe('approved');
    expect(deps.claims.listStatusHistory(claim.id).at(-1)).toEqual({
      id: expect.any(Number),
      claimId: claim.id,
      fromStatus: 'pending_manager_approval',
      toStatus: 'approved',
      actorId: 'alice',
      reason: 'Within budget',
      createdAt: DECIDED_AT.toISOString(),
    });
  });

  it("lets the claimant's manager reject a pending claim with a reason", () => {
    const claim = createClaim(deps.claims);

    const result = decideClaim(
      deps,
      { claimId: claim.id, actorId: 'alice', decision: 'reject', reason: 'Not a business expense' },
      DECIDED_AT,
    );

    expect(result.ok).toBe(true);
    expect(deps.claims.findById(claim.id)).toMatchObject({
      status: 'rejected',
      rejectionReason: 'Not a business expense',
    });
    expect(deps.claims.listStatusHistory(claim.id)).toEqual([
      expect.objectContaining({ fromStatus: null, toStatus: 'pending_manager_approval' }),
      expect.objectContaining({
        fromStatus: 'pending_manager_approval',
        toStatus: 'rejected',
        actorId: 'alice',
        reason: 'Not a business expense',
      }),
    ]);
  });

  it.each<[string, ClaimDecision]>([
    ['dave', 'approve'], // peer with the same manager
    ['erin', 'reject'], // a different manager
    ['carol', 'approve'], // the manager's manager
    ['frank', 'reject'],
    ['mallory', 'approve'], // not in the directory
  ])('denies %s (%s) and leaves the claim pending', (actorId, decision) => {
    const claim = createClaim(deps.claims);

    const result = decideClaim(deps, { claimId: claim.id, actorId, decision, reason: null });

    expect(result).toEqual({
      ok: false,
      error: 'not_manager',
      message: "Only the claimant's manager can decide this claim",
    });
    expectUnchanged(claim);
  });

  it.each<ClaimDecision>(['approve', 'reject'])('denies the claimant deciding their own claim (%s)', (decision) => {
    const claim = createClaim(deps.claims);

    const result = decideClaim(deps, { claimId: claim.id, actorId: 'bob', decision, reason: null });

    expect(result).toEqual({
      ok: false,
      error: 'own_claim',
      message: 'Employees cannot decide their own claims',
    });
    expectUnchanged(claim);
  });

  it('lets nobody decide a claim whose claimant has no manager', () => {
    const claim = createClaim(deps.claims, 'carol');

    for (const employee of deps.employees.list()) {
      const result = decideClaim(deps, {
        claimId: claim.id,
        actorId: employee.id,
        decision: 'approve',
        reason: null,
      });
      expect(result).toMatchObject({
        ok: false,
        error: employee.id === 'carol' ? 'own_claim' : 'not_manager',
      });
    }
    expectUnchanged(claim);
  });

  it('derives the manager from the directory at decision time', () => {
    const claim = createClaim(deps.claims);
    db.prepare("UPDATE employees SET manager_id = 'erin' WHERE id = 'bob'").run();

    expect(
      decideClaim(deps, { claimId: claim.id, actorId: 'alice', decision: 'approve', reason: null }),
    ).toMatchObject({ ok: false, error: 'not_manager' });
    expect(
      decideClaim(deps, { claimId: claim.id, actorId: 'erin', decision: 'approve', reason: null }),
    ).toMatchObject({ ok: true, claim: { status: 'approved' } });
    expect(deps.claims.listStatusHistory(claim.id).at(-1)?.actorId).toBe('erin');
  });

  it('reports an unknown claim', () => {
    expect(
      decideClaim(deps, { claimId: 999, actorId: 'alice', decision: 'approve', reason: null }),
    ).toEqual({ ok: false, error: 'claim_not_found', message: 'Claim not found' });
  });

  it.each<[ClaimDecision, ClaimDecision]>([
    ['approve', 'approve'],
    ['approve', 'reject'],
    ['reject', 'approve'],
    ['reject', 'reject'],
  ])('refuses a repeated decision (%s then %s) without another transition', (first, second) => {
    const claim = createClaim(deps.claims);
    const firstResult = decideClaim(deps, {
      claimId: claim.id,
      actorId: 'alice',
      decision: first,
      reason: 'First decision',
    });
    expect(firstResult.ok).toBe(true);
    const decided = deps.claims.findById(claim.id);

    const result = decideClaim(deps, {
      claimId: claim.id,
      actorId: 'alice',
      decision: second,
      reason: 'Second decision',
    });

    expect(result).toEqual({
      ok: false,
      error: 'not_pending',
      message: 'Claim is not pending manager approval',
    });
    expect(deps.claims.findById(claim.id)).toEqual(decided);
    expect(deps.claims.listStatusHistory(claim.id)).toHaveLength(2);
  });

  it('refuses to decide an automatically approved claim', () => {
    const claim = createClaim(deps.claims, 'bob', 'approved');

    expect(
      decideClaim(deps, { claimId: claim.id, actorId: 'alice', decision: 'reject', reason: null }),
    ).toMatchObject({ ok: false, error: 'not_pending' });
    expectUnchanged(claim);
  });
});

interface WorkerOutcome {
  claimId: number;
  ok: boolean;
  error?: DecisionErrorCode;
}

// Runs as a separate thread with its own SQLite connection. A shared-memory
// barrier per claim makes both workers attempt each decision at the same moment.
const DECISION_WORKER_SOURCE = `
const { parentPort, workerData } = require('node:worker_threads');
(async () => {
  const { openDatabase } = await import(workerData.modules.connection);
  const { ClaimRepository } = await import(workerData.modules.claims);
  const { EmployeeRepository } = await import(workerData.modules.employees);
  const { decideClaim } = await import(workerData.modules.decision);
  const db = openDatabase(workerData.dbPath);
  const deps = { db, claims: new ClaimRepository(db), employees: new EmployeeRepository(db) };
  const barrier = new Int32Array(workerData.barrier);
  const outcomes = workerData.claimIds.map((claimId, index) => {
    Atomics.add(barrier, index, 1);
    Atomics.notify(barrier, index);
    for (let seen = Atomics.load(barrier, index); seen < workerData.parties; seen = Atomics.load(barrier, index)) {
      Atomics.wait(barrier, index, seen, 50);
    }
    const result = decideClaim(deps, {
      claimId,
      actorId: workerData.actorId,
      decision: workerData.decision,
      reason: workerData.decision + ' by worker',
    });
    return result.ok ? { claimId, ok: true } : { claimId, ok: false, error: result.error };
  });
  db.close();
  parentPort.postMessage(outcomes);
})();
`;

const moduleUrl = (relative: string): string => new URL(relative, import.meta.url).href;

function runDecisionWorker(workerData: Record<string, unknown>): Promise<WorkerOutcome[]> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(DECISION_WORKER_SOURCE, { eval: true, workerData });
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', (code) => {
      if (code !== 0) reject(new Error(`Decision worker exited with code ${code}`));
    });
  });
}

describe('decideClaim with concurrent connections', () => {
  let tempDir: string;
  let dbPath: string;
  let db: DatabaseSync;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'claim-decision-'));
    dbPath = path.join(tempDir, 'claims.db');
    db = openDatabase(dbPath);
    seedEmployees(db);
  });

  afterEach(() => {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('lets exactly one of two simultaneous decisions on separate connections succeed', async () => {
    const claims = new ClaimRepository(db);
    const claimIds = Array.from({ length: 20 }, () => createClaim(claims).id);
    const shared = {
      dbPath,
      claimIds,
      actorId: 'alice',
      barrier: new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT * claimIds.length),
      parties: 2,
      modules: {
        connection: moduleUrl('../../src/db/connection.ts'),
        claims: moduleUrl('../../src/repositories/claimRepository.ts'),
        employees: moduleUrl('../../src/repositories/employeeRepository.ts'),
        decision: moduleUrl('../../src/domain/claimDecision.ts'),
      },
    };

    const outcomes = (
      await Promise.all([
        runDecisionWorker({ ...shared, decision: 'approve' }),
        runDecisionWorker({ ...shared, decision: 'reject' }),
      ])
    ).flat();

    for (const claimId of claimIds) {
      const [approval, rejection] = outcomes.filter((outcome) => outcome.claimId === claimId);
      const winners = [approval, rejection].filter((outcome) => outcome?.ok);
      expect(winners).toHaveLength(1);
      expect([approval, rejection].find((outcome) => !outcome?.ok)?.error).toBe('not_pending');

      const winner = approval?.ok ? 'approved' : 'rejected';
      expect(claims.findById(claimId)?.status).toBe(winner);
      const decisions = claims
        .listStatusHistory(claimId)
        .filter((entry) => entry.fromStatus === 'pending_manager_approval');
      expect(decisions).toEqual([expect.objectContaining({ toStatus: winner, actorId: 'alice' })]);
    }
  });
});
