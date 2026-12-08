import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface AppConfig {
  databasePath: string;
  port: number;
}

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const DEFAULT_DATABASE_PATH = path.join(projectRoot, 'data', 'expense-claims.db');
export const DEFAULT_PORT = 3000;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const databasePath = env.DATABASE_PATH?.trim()
    ? path.resolve(env.DATABASE_PATH.trim())
    : DEFAULT_DATABASE_PATH;

  let port = DEFAULT_PORT;
  if (env.PORT?.trim()) {
    port = Number(env.PORT.trim());
    if (!Number.isInteger(port) || port < 0 || port > 65535) {
      throw new Error(`Invalid PORT value: ${env.PORT}`);
    }
  }

  return { databasePath, port };
}
