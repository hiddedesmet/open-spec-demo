import type { Express } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { createApp } from '../../src/http/app.ts';
import { ClaimRepository } from '../../src/repositories/claimRepository.ts';
import { EmployeeRepository } from '../../src/repositories/employeeRepository.ts';
import { createTestDatabase } from './db.ts';

export interface TestApp {
  app: Express;
  db: DatabaseSync;
  claims: ClaimRepository;
  employees: EmployeeRepository;
}

/** Builds the Express app on a fresh, seeded in-memory database. */
export function createTestApp(): TestApp {
  const db = createTestDatabase();
  return {
    app: createApp(db),
    db,
    claims: new ClaimRepository(db),
    employees: new EmployeeRepository(db),
  };
}
