import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from '../helpers/app.ts';

describe('expense claim API flow', () => {
  let ctx: TestApp;

  beforeEach(() => {
    ctx = createTestApp();
  });

  function submit(employeeId: string, body: Record<string, unknown>) {
    return request(ctx.app).post('/claims').set('X-Employee-Id', employeeId).send(body);
  }

  function decide(claimId: number, employeeId: string, body: Record<string, unknown>) {
    return request(ctx.app)
      .post(`/claims/${claimId}/decision`)
      .set('X-Employee-Id', employeeId)
      .send(body);
  }

  it('submits, retrieves, and lets the manager approve a claim above EUR 50', async () => {
    const submitted = await submit('bob', {
      amountEur: 120.5,
      description: 'Train ticket to client',
      receiptAttached: true,
    });
    expect(submitted.status).toBe(201);
    expect(submitted.body).toMatchObject({
      employeeId: 'bob',
      amountEur: 120.5,
      description: 'Train ticket to client',
      receiptAttached: true,
      status: 'pending_manager_approval',
      rejectionReason: null,
    });
    const claimId: number = submitted.body.id;

    const pending = await request(ctx.app).get(`/claims/${claimId}`);
    expect(pending.status).toBe(200);
    expect(pending.body.status).toBe('pending_manager_approval');

    const denied = await decide(claimId, 'dave', { decision: 'approve' });
    expect(denied.status).toBe(403);

    const ownClaim = await decide(claimId, 'bob', { decision: 'approve' });
    expect(ownClaim.status).toBe(403);

    const approved = await decide(claimId, 'alice', { decision: 'approve', reason: 'Client visit' });
    expect(approved.status).toBe(200);
    expect(approved.body).toMatchObject({ id: claimId, status: 'approved', rejectionReason: null });

    const retrieved = await request(ctx.app).get(`/claims/${claimId}`);
    expect(retrieved.status).toBe(200);
    expect(retrieved.body).toEqual(approved.body);

    const again = await decide(claimId, 'alice', { decision: 'reject' });
    expect(again.status).toBe(409);
    expect((await request(ctx.app).get(`/claims/${claimId}`)).body.status).toBe('approved');

    expect(
      ctx.claims.listStatusHistory(claimId).map(({ fromStatus, toStatus, actorId, reason }) => ({
        fromStatus,
        toStatus,
        actorId,
        reason,
      })),
    ).toEqual([
      {
        fromStatus: null,
        toStatus: 'pending_manager_approval',
        actorId: 'bob',
        reason: 'Amount above EUR 50 requires manager approval',
      },
      {
        fromStatus: 'pending_manager_approval',
        toStatus: 'approved',
        actorId: 'alice',
        reason: 'Client visit',
      },
    ]);
  });

  it('lets the manager reject a pending claim with a reason', async () => {
    const submitted = await submit('frank', {
      amountEur: '75.00',
      description: 'Conference dinner',
      receiptAttached: true,
    });
    expect(submitted.body.status).toBe('pending_manager_approval');

    const rejected = await decide(submitted.body.id, 'erin', {
      decision: 'reject',
      reason: 'Covered by the conference fee',
    });
    expect(rejected.status).toBe(200);

    const retrieved = await request(ctx.app).get(`/claims/${submitted.body.id}`);
    expect(retrieved.body).toMatchObject({
      status: 'rejected',
      rejectionReason: 'Covered by the conference fee',
    });
  });

  it('automatically approves a claim of EUR 50 or less without manager action', async () => {
    const submitted = await submit('dave', {
      amountEur: 50,
      description: 'Team lunch',
      receiptAttached: true,
    });
    expect(submitted.status).toBe(201);
    expect(submitted.body.status).toBe('approved');

    const retrieved = await request(ctx.app).get(`/claims/${submitted.body.id}`);
    expect(retrieved.body).toMatchObject({ amountEur: 50, status: 'approved', rejectionReason: null });

    const decision = await decide(submitted.body.id, 'alice', { decision: 'reject' });
    expect(decision.status).toBe(409);
  });

  it('records validation rejections as retrievable claims with a reason', async () => {
    const noReceipt = await submit('bob', {
      amountEur: 25.01,
      description: 'Taxi',
      receiptAttached: false,
    });
    const nonPositive = await submit('bob', {
      amountEur: 0,
      description: 'Nothing',
      receiptAttached: true,
    });

    expect(noReceipt.status).toBe(201);
    expect(nonPositive.status).toBe(201);

    const retrievedNoReceipt = await request(ctx.app).get(`/claims/${noReceipt.body.id}`);
    expect(retrievedNoReceipt.body).toMatchObject({
      status: 'rejected',
      rejectionReason: 'A receipt is required for amounts above EUR 25',
    });
    const retrievedNonPositive = await request(ctx.app).get(`/claims/${nonPositive.body.id}`);
    expect(retrievedNonPositive.body).toMatchObject({
      status: 'rejected',
      rejectionReason: 'Amount must be greater than zero',
    });

    const decision = await decide(noReceipt.body.id, 'alice', { decision: 'approve' });
    expect(decision.status).toBe(409);
  });

  it('accepts exactly EUR 25 without a receipt', async () => {
    const submitted = await submit('bob', { amountEur: 25, description: 'Parking', receiptAttached: false });
    expect(submitted.status).toBe(201);
    expect(submitted.body.status).toBe('approved');
  });

  it('reports a nonexistent claim as not found', async () => {
    const response = await request(ctx.app).get('/claims/999999');
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Claim not found' });
  });
});
