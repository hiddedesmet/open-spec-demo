import type { DatabaseSync } from 'node:sqlite';
import { IN_MEMORY, openDatabase } from '../../src/db/connection.ts';
import { seedEmployees } from '../../src/db/seed.ts';

/** Opens an in-memory database with the schema applied and, by default, the seeded directory. */
export function createTestDatabase(options: { seed?: boolean } = {}): DatabaseSync {
  const db = openDatabase(IN_MEMORY);
  if (options.seed ?? true) {
    seedEmployees(db);
  }
  return db;
}

export function countRows(db: DatabaseSync, table: string): number {
  const row = db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as { count: number };
  return row.count;
}
