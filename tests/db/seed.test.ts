import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SEED_EMPLOYEES, seedEmployees } from '../../src/db/seed.ts';
import { EmployeeRepository } from '../../src/repositories/employeeRepository.ts';
import { countRows, createTestDatabase } from '../helpers/db.ts';

describe('seedEmployees', () => {
  let db: DatabaseSync;

  beforeEach(() => {
    db = createTestDatabase({ seed: false });
  });

  afterEach(() => {
    db.close();
  });

  it('seeds every employee with their manager', () => {
    seedEmployees(db);

    expect(new EmployeeRepository(db).list()).toEqual(
      [...SEED_EMPLOYEES].sort((a, b) => a.id.localeCompare(b.id)),
    );
  });

  it('produces no duplicate employees when run repeatedly', () => {
    seedEmployees(db);
    seedEmployees(db);
    seedEmployees(db);

    expect(countRows(db, 'employees')).toBe(SEED_EMPLOYEES.length);
  });

  it('restores seeded manager relationships that were changed', () => {
    seedEmployees(db);
    db.prepare(`UPDATE employees SET manager_id = 'erin' WHERE id = 'bob'`).run();

    seedEmployees(db);

    expect(new EmployeeRepository(db).findById('bob')?.managerId).toBe('alice');
  });

  it('gives every seeded manager a seeded employee record', () => {
    const ids = new Set(SEED_EMPLOYEES.map((employee) => employee.id));
    for (const employee of SEED_EMPLOYEES) {
      if (employee.managerId !== null) {
        expect(ids.has(employee.managerId)).toBe(true);
      }
    }
  });
});
