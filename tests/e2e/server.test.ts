import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net, { type AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { SEED_EMPLOYEES } from '../../src/db/seed.ts';

const serverEntry = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src/server.ts');

async function findFreePort(): Promise<number> {
  const probe = net.createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise<void>((resolve) => probe.close(() => resolve()));
  return port;
}

function waitForOutput(child: ChildProcess, text: string, timeoutMs = 10_000): Promise<void> {
  return new Promise((resolve, reject) => {
    let output = '';
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for "${text}". Output:\n${output}`)), timeoutMs);
    const onData = (chunk: Buffer) => {
      output += chunk.toString();
      if (output.includes(text)) {
        clearTimeout(timer);
        resolve();
      }
    };
    child.stdout?.on('data', onData);
    child.stderr?.on('data', onData);
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Server exited with code ${code} before "${text}". Output:\n${output}`));
    });
  });
}

describe('server process', () => {
  let child: ChildProcess | undefined;
  let tempDir: string | undefined;

  afterEach(() => {
    if (child && child.exitCode === null) {
      child.kill('SIGKILL');
    }
    if (tempDir) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('starts with the configured database path and port', async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'expense-claims-server-'));
    const databasePath = path.join(tempDir, 'nested', 'claims.db');
    const port = await findFreePort();

    child = spawn(process.execPath, [serverEntry], {
      cwd: tempDir,
      env: { ...process.env, DATABASE_PATH: databasePath, PORT: String(port) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    await waitForOutput(child, `listening on port ${port} (database: ${databasePath})`);

    const created = await fetch(`http://127.0.0.1:${port}/claims`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Employee-Id': 'bob' },
      body: JSON.stringify({ amountEur: 12.5, description: 'Lunch', receiptAttached: false }),
    });
    expect(created.status).toBe(201);
    const claim = (await created.json()) as { id: number; status: string };
    expect(claim.status).toBe('approved');

    const retrieved = await fetch(`http://127.0.0.1:${port}/claims/${claim.id}`);
    expect(retrieved.status).toBe(200);

    const exited = new Promise<number | null>((resolve) => child?.once('exit', resolve));
    child.kill('SIGTERM');
    expect(await exited).toBe(0);

    const db = new DatabaseSync(databasePath, { readOnly: true });
    try {
      expect(db.prepare('SELECT COUNT(*) AS count FROM employees').get()).toEqual({
        count: SEED_EMPLOYEES.length,
      });
      expect(db.prepare('SELECT status, amount_cents FROM claims WHERE id = ?').get(claim.id)).toEqual({
        status: 'approved',
        amount_cents: 1250,
      });
    } finally {
      db.close();
    }
  });
});
