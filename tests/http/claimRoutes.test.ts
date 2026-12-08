import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  AUTO_APPROVED_REASON,
  MANAGER_APPROVAL_REQUIRED_REASON,
  NON_POSITIVE_AMOUNT_REASON,
  RECEIPT_REQUIRED_REASON,
} from '../../src/domain/claimSubmission.ts';
import { countRows } from '../helpers/db.ts';
import { createTestApp, type TestApp } from '../helpers/app.ts';

const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

describe('claim routes', () => {
  let ctx: TestApp;

  beforeEach(() => {
    ctx = createTestApp();
  });

  function submit(body: unknown, employeeId: string | null = 'bob') {
    const req = request(ctx.app).post('/claims');
    if (employeeId !== null) {
      req.set('X-Employee-Id', employeeId);
    }
    return req.send(body as object);
  }

  describe('POST /claims', () => {
    it('automatically approves a claim of exactly EUR 50 and records its initial history', async () => {
      const res = await submit({ amountEur: 50, description: '  Team lunch  ', receiptAttached: true });

      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        id: expect.any(Number),
        employeeId: 'bob',
        amountEur: 50,
        description: 'Team lunch',
        receiptAttached: true,
        status: 'approved',
        rejectionReason: null,
        createdAt: expect.stringMatching(ISO_TIMESTAMP),
        updatedAt: expect.stringMatching(ISO_TIMESTAMP),
      });
      expect(res.headers.location).toBe(`/claims/${res.body.id}`);
      expect(ctx.claims.findById(res.body.id)?.amountCents).toBe(5000);
      expect(ctx.claims.listStatusHistory(res.body.id)).toEqual([
        expect.objectContaining({
          fromStatus: null,
          toStatus: 'approved',
          actorId: 'bob',
          reason: AUTO_APPROVED_REASON,
        }),
      ]);
    });

    it('leaves a claim above EUR 50 pending manager approval and records its initial history', async () => {
      const res = await submit({ amountEur: '50.01', description: 'Client dinner', receiptAttached: true });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        employeeId: 'bob',
        amountEur: 50.01,
        status: 'pending_manager_approval',
        rejectionReason: null,
      });
      expect(ctx.claims.findById(res.body.id)?.amountCents).toBe(5001);
      expect(ctx.claims.listStatusHistory(res.body.id)).toEqual([
        expect.objectContaining({
          fromStatus: null,
          toStatus: 'pending_manager_approval',
          actorId: 'bob',
          reason: MANAGER_APPROVAL_REQUIRED_REASON,
        }),
      ]);
    });

    it('approves exactly EUR 25 without a receipt', async () => {
      const res = await submit({ amountEur: 25, description: 'Parking', receiptAttached: false });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ status: 'approved', rejectionReason: null });
    });

    it.each([
      ['zero', 0, NON_POSITIVE_AMOUNT_REASON],
      ['negative', -10, NON_POSITIVE_AMOUNT_REASON],
      ['EUR 25.01 without a receipt', '25.01', RECEIPT_REQUIRED_REASON],
    ])('creates a retrievable rejected claim for a %s amount', async (_label, amountEur, reason) => {
      const res = await submit({ amountEur, description: 'Train ticket', receiptAttached: false });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ status: 'rejected', rejectionReason: reason });
      expect(ctx.claims.listStatusHistory(res.body.id)).toEqual([
        expect.objectContaining({ toStatus: 'rejected', actorId: 'bob', reason }),
      ]);

      const fetched = await request(ctx.app).get(`/claims/${res.body.id}`);
      expect(fetched.status).toBe(200);
      expect(fetched.body).toEqual(res.body);
    });

    it.each([
      ['missing amount', { description: 'x', receiptAttached: true }, 'amountEur is required'],
      [
        'non-numeric amount',
        { amountEur: 'ten', description: 'x', receiptAttached: true },
        'amountEur must be a number or a decimal string with at most two decimal places',
      ],
      [
        'amount with three decimals',
        { amountEur: 10.123, description: 'x', receiptAttached: true },
        'amountEur must be a number or a decimal string with at most two decimal places',
      ],
      [
        'unsafe amount',
        { amountEur: '90071992547409.92', description: 'x', receiptAttached: true },
        'amountEur is out of range',
      ],
      ['missing description', { amountEur: 10, receiptAttached: true }, 'description is required'],
      [
        'blank description',
        { amountEur: 10, description: '   ', receiptAttached: true },
        'description must be a non-empty string',
      ],
      [
        'non-string description',
        { amountEur: 10, description: 42, receiptAttached: true },
        'description must be a non-empty string',
      ],
      ['missing receiptAttached', { amountEur: 10, description: 'x' }, 'receiptAttached is required'],
      [
        'string receiptAttached',
        { amountEur: 10, description: 'x', receiptAttached: 'true' },
        'receiptAttached must be a boolean',
      ],
      ['array body', [{ amountEur: 10 }], 'Request body must be a JSON object'],
    ])('returns 400 for %s without creating a claim', async (_label, body, error) => {
      const res = await submit(body);

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error });
      expect(countRows(ctx.db, 'claims')).toBe(0);
    });

    it('returns 400 for a non-JSON body', async () => {
      const res = await request(ctx.app)
        .post('/claims')
        .set('X-Employee-Id', 'bob')
        .set('Content-Type', 'text/plain')
        .send('amountEur=10');

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: 'Request body must be a JSON object' });
    });

    it('returns 400 for invalid JSON', async () => {
      const res = await request(ctx.app)
        .post('/claims')
        .set('X-Employee-Id', 'bob')
        .set('Content-Type', 'application/json')
        .send('{"amountEur": 10,');

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: 'Malformed request body' });
      expect(countRows(ctx.db, 'claims')).toBe(0);
    });

    it.each([
      ['missing', null, 'Missing X-Employee-Id header'],
      ['unknown', 'mallory', 'Unknown employee: mallory'],
    ])('returns 403 for a %s employee without creating a claim', async (_label, employeeId, error) => {
      const res = await submit({ amountEur: 10, description: 'Coffee', receiptAttached: true }, employeeId);

      expect(res.status).toBe(403);
      expect(res.body).toEqual({ error });
      expect(countRows(ctx.db, 'claims')).toBe(0);
      expect(countRows(ctx.db, 'claim_status_history')).toBe(0);
    });
  });

  describe('GET /claims/:id', () => {
    it('returns submission details and current status without an employee identity', async () => {
      const created = await request(ctx.app)
        .post('/claims')
        .set('X-Employee-Id', 'dave')
        .send({ amountEur: '120.50', description: 'Conference ticket', receiptAttached: true });

      const res = await request(ctx.app).get(`/claims/${created.body.id}`);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        id: created.body.id,
        employeeId: 'dave',
        amountEur: 120.5,
        description: 'Conference ticket',
        receiptAttached: true,
        status: 'pending_manager_approval',
        rejectionReason: null,
        createdAt: created.body.createdAt,
        updatedAt: created.body.updatedAt,
      });
    });

    it.each(['999', 'abc', '0', '01', '1.5', '-1', '9007199254740993'])(
      'returns 404 for claim id %s',
      async (id) => {
        const res = await request(ctx.app).get(`/claims/${id}`);

        expect(res.status).toBe(404);
        expect(res.body).toEqual({ error: 'Claim not found' });
      },
    );
  });
});
