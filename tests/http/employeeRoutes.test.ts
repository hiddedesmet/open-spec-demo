import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from '../helpers/app.ts';

describe('GET /employees', () => {
  let ctx: TestApp;

  beforeEach(() => {
    ctx = createTestApp();
  });

  it('returns the seeded directory with each employee manager id', async () => {
    const res = await request(ctx.app).get('/employees');

    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { id: 'alice', name: 'Alice Peeters', managerId: 'carol' },
      { id: 'bob', name: 'Bob Claes', managerId: 'alice' },
      { id: 'carol', name: 'Carol Jansen', managerId: null },
      { id: 'dave', name: 'Dave Willems', managerId: 'alice' },
      { id: 'erin', name: 'Erin Maes', managerId: 'carol' },
      { id: 'frank', name: 'Frank Goossens', managerId: 'erin' },
    ]);
  });
});
