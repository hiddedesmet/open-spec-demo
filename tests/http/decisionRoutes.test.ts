import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Claim } from '../../src/repositories/claimRepository.ts';
import { createTestApp, type TestApp } from '../helpers/app.ts';

describe('POST /claims/:id/decision', () => {
  let ctx: TestApp;
  let claim: Claim;

  beforeEach(() => {
    ctx = createTestApp();
    claim = ctx.claims.create({
      employeeId: 'bob',
      amountCents: 6000,
      description: 'Client dinner',
      receiptAttached: true,
      status: 'pending_manager_approval',
      rejectionReason: null,
      historyActorId: 'bob',
      historyReason: 'Amount above EUR 50 requires manager approval',
    });
  });

  function decide(actorId: string | undefined, body: unknown, id: string | number = claim.id) {
    const req = request(ctx.app).post(`/claims/${id}/decision`);
    if (actorId !== undefined) {
      req.set('X-Employee-Id', actorId);
    }
    return body === undefined ? req : req.send(body as object);
  }

  function expectStillPending(): void {
    expect(ctx.claims.findById(claim.id)?.status).toBe('pending_manager_approval');
    expect(ctx.claims.listStatusHistory(claim.id)).toHaveLength(1);
  }

  it("approves a pending claim for the claimant's manager", async () => {
    const response = await decide('alice', { decision: 'approve', reason: '   ' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: claim.id,
      employeeId: 'bob',
      amountEur: 60,
      description: 'Client dinner',
      receiptAttached: true,
      status: 'approved',
      rejectionReason: null,
      createdAt: claim.createdAt,
      updatedAt: expect.any(String),
    });
    expect(ctx.claims.listStatusHistory(claim.id).at(-1)).toMatchObject({
      fromStatus: 'pending_manager_approval',
      toStatus: 'approved',
      actorId: 'alice',
      reason: null,
    });
  });

  it("rejects a pending claim for the claimant's manager with a trimmed reason", async () => {
    const response = await decide('alice', { decision: 'reject', reason: '  Not a business expense  ' });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      id: claim.id,
      status: 'rejected',
      rejectionReason: 'Not a business expense',
    });
    expect(ctx.claims.listStatusHistory(claim.id).at(-1)).toMatchObject({
      toStatus: 'rejected',
      actorId: 'alice',
      reason: 'Not a business expense',
    });
  });

  it.each([
    ['another employee', 'dave', "Only the claimant's manager can decide this claim"],
    ['another manager', 'erin', "Only the claimant's manager can decide this claim"],
    ["the manager's manager", 'carol', "Only the claimant's manager can decide this claim"],
    ['the claimant', 'bob', 'Employees cannot decide their own claims'],
    ['an unknown employee', 'mallory', 'Unknown employee: mallory'],
    ['a missing identity header', undefined, 'Missing X-Employee-Id header'],
  ])('returns 403 for %s and leaves the claim pending', async (_label, actorId, message) => {
    const response = await decide(actorId, { decision: 'approve' });

    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: message });
    expectStillPending();
  });

  it('checks the actor before validating the request', async () => {
    const response = await decide(undefined, { decision: 'maybe' }, 'abc');

    expect(response.status).toBe(403);
  });

  it.each([
    ['no body', undefined, 'Request body must be a JSON object'],
    ['an array body', ['approve'], 'Request body must be a JSON object'],
    ['a missing decision', {}, 'decision must be "approve" or "reject"'],
    ['an unknown decision', { decision: 'APPROVE' }, 'decision must be "approve" or "reject"'],
    ['a non-string reason', { decision: 'reject', reason: 42 }, 'reason must be a string or null'],
  ])('returns 400 for %s', async (_label, body, message) => {
    const response = await decide('alice', body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: message });
    expectStillPending();
  });

  it('returns 400 for invalid JSON', async () => {
    const response = await request(ctx.app)
      .post(`/claims/${claim.id}/decision`)
      .set('X-Employee-Id', 'alice')
      .set('Content-Type', 'application/json')
      .send('{"decision": "approve"');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'Malformed request body' });
    expectStillPending();
  });

  it.each(['999', 'abc', '0', '01', '1.0', '99999999999999999999'])(
    'returns 404 for claim id %s',
    async (id) => {
      const response = await decide('alice', { decision: 'approve' }, id);

      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: 'Claim not found' });
    },
  );

  it('returns 409 for a repeated decision and keeps the first one', async () => {
    expect((await decide('alice', { decision: 'approve' })).status).toBe(200);

    const response = await decide('alice', { decision: 'reject', reason: 'Changed my mind' });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({ error: 'Claim is not pending manager approval' });
    expect(ctx.claims.findById(claim.id)).toMatchObject({ status: 'approved', rejectionReason: null });
    expect(ctx.claims.listStatusHistory(claim.id)).toHaveLength(2);
  });

  it('accepts only one of two concurrent decisions', async () => {
    const responses = await Promise.all([
      decide('alice', { decision: 'approve' }),
      decide('alice', { decision: 'reject', reason: 'Duplicate' }),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    const winner = responses.find((response) => response.status === 200)?.body.status;
    expect(ctx.claims.findById(claim.id)?.status).toBe(winner);
    const decisions = ctx.claims
      .listStatusHistory(claim.id)
      .filter((entry) => entry.fromStatus === 'pending_manager_approval');
    expect(decisions).toEqual([expect.objectContaining({ toStatus: winner, actorId: 'alice' })]);
  });
});
