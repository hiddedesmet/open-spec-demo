import type { DatabaseSync } from 'node:sqlite';
import { withTransaction } from './transaction.ts';
import { EmployeeRepository, type Employee } from '../repositories/employeeRepository.ts';

/**
 * Seeded employee directory. Managers are listed before their reports so the
 * manager foreign key is satisfied while seeding.
 */
export const SEED_EMPLOYEES: readonly Employee[] = [
  { id: 'carol', name: 'Carol Jansen', managerId: null },
  { id: 'alice', name: 'Alice Peeters', managerId: 'carol' },
  { id: 'erin', name: 'Erin Maes', managerId: 'carol' },
  { id: 'bob', name: 'Bob Claes', managerId: 'alice' },
  { id: 'dave', name: 'Dave Willems', managerId: 'alice' },
  { id: 'frank', name: 'Frank Goossens', managerId: 'erin' },
];

/** Inserts or updates the seeded employees; safe to run repeatedly. */
export function seedEmployees(db: DatabaseSync, employees: readonly Employee[] = SEED_EMPLOYEES): void {
  const repository = new EmployeeRepository(db);
  withTransaction(db, () => {
    for (const employee of employees) {
      repository.upsert(employee);
    }
  });
}
