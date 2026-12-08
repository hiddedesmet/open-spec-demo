import type { DatabaseSync } from 'node:sqlite';

/**
 * Runs `fn` inside an IMMEDIATE transaction, or joins the caller's transaction
 * when one is already open so repository calls can be composed by services.
 */
export function withTransaction<T>(db: DatabaseSync, fn: () => T): T {
  if (db.isTransaction) {
    return fn();
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    if (db.isTransaction) {
      db.exec('ROLLBACK');
    }
    throw error;
  }
}
