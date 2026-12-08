import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/app.ts';

describe('frontend static files', () => {
  it('serves the frontend at the root path', async () => {
    const { app, db } = createTestApp();
    try {
      const response = await request(app).get('/');
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toContain('text/html');
      expect(response.text).toContain('Expense claims');
    } finally {
      db.close();
    }
  });

  it('keeps API routes and JSON 404 responses available', async () => {
    const { app, db } = createTestApp();
    try {
      const employees = await request(app).get('/employees');
      expect(employees.status).toBe(200);
      expect(employees.body).toHaveLength(6);

      const missing = await request(app).get('/not-a-static-file');
      expect(missing.status).toBe(404);
      expect(missing.headers['content-type']).toContain('application/json');
      expect(missing.body).toEqual({ error: 'Not found' });
    } finally {
      db.close();
    }
  });
});
