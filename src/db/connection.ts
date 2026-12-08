import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { applySchema } from './schema.ts';

export const IN_MEMORY = ':memory:';

export function openDatabase(databasePath: string): DatabaseSync {
  if (databasePath !== IN_MEMORY) {
    fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  }

  const db = new DatabaseSync(databasePath);
  db.exec('PRAGMA foreign_keys = ON');
  db.exec('PRAGMA busy_timeout = 5000');
  if (databasePath !== IN_MEMORY) {
    db.exec('PRAGMA journal_mode = WAL');
  }
  applySchema(db);
  return db;
}
