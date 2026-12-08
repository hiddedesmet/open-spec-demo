import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ClaimStatus } from '../../src/db/schema.ts';
import { createTestApp, type TestApp } from '../helpers/app.ts';

describe('GET /claims', () => {
  let ctx: TestApp;
  let claimIds: {
    bobPending: number;
    davePending: number;
    bobApproved: number;
    frankRejected: number;
  };

  function createClaim(employeeId: string, status: ClaimStatus, createdAt: string) {
    return ctx.claims.create(
      {
        employeeId,
        amountCents: 6000,
        description: `${employeeId} ${status}`,
        receiptAttached: true,
        status,
        rejectionReason: status === 'rejected' ? 'Policy rejection' : null,
        historyActorId: employeeId,
        historyReason: null,
      },
      new Date(createdAt),
    );
  }

  beforeEach(() => {
    ctx = createTestApp();
    claimIds = {
      bobPending: createClaim('bob', 'pending_manager_approval', '2026-01-01T09:00:00.000Z').id,
      davePending: createClaim('dave', 'pending_manager_approval', '2026-01-02T09:00:00.000Z').id,
      bobApproved: createClaim('bob', 'approved', '2026-01-03T09:00:00.000Z').id,
      frankRejected: createClaim('frank', 'rejected', '2026-01-04T09:00:00.000Z').id,
    };
  });

  it('returns all claims newest first without requiring an employee identity', async () => {
    const res = await request(ctx.app).get('/claims');

    expect(res.status).toBe(200);
    expect(res.body.map((claim: { id: number }) => claim.id)).toEqual([
      claimIds.frankRejected,
      claimIds.bobApproved,
      claimIds.davePending,
      claimIds.bobPending,
    ]);
  });

  it('filters by employeeId', async () => {
    const res = await request(ctx.app).get('/claims?employeeId=bob');

    expect(res.status).toBe(200);
    expect(res.body.map((claim: { id: number }) => claim.id)).toEqual([
      claimIds.bobApproved,
      claimIds.bobPending,
    ]);
  });

  it('filters by status', async () => {
    const res = await request(ctx.app).get('/claims?status=pending_manager_approval');

    expect(res.status).toBe(200);
    expect(res.body.map((claim: { id: number }) => claim.id)).toEqual([
      claimIds.davePending,
      claimIds.bobPending,
    ]);
  });

  it('filters by direct-report managerId', async () => {
    const res = await request(ctx.app).get('/claims?managerId=alice');

    expect(res.status).toBe(200);
    expect(res.body.map((claim: { id: number }) => claim.id)).toEqual([
      claimIds.bobApproved,
      claimIds.davePending,
      claimIds.bobPending,
    ]);
  });

  it('combines employeeId, status, and managerId filters with AND', async () => {
    const res = await request(ctx.app).get(
      '/claims?employeeId=bob&status=pending_manager_approval&managerId=alice',
    );

    expect(res.status).toBe(200);
    expect(res.body.map((claim: { id: number }) => claim.id)).toEqual([claimIds.bobPending]);
  });

  it('returns an empty list when no claim matches', async () => {
    const res = await request(ctx.app).get('/claims?employeeId=alice');

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('returns 400 naming an unsupported status', async () => {
    const res = await request(ctx.app).get('/claims?status=bogus');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Invalid status: bogus' });
  });
});
