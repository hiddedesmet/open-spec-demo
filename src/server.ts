import { loadConfig } from './config.ts';
import { openDatabase } from './db/connection.ts';
import { seedEmployees } from './db/seed.ts';
import { createApp } from './http/app.ts';

const config = loadConfig();
const db = openDatabase(config.databasePath);
seedEmployees(db);

const server = createApp(db).listen(config.port, () => {
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : config.port;
  console.log(`Expense claims API listening on port ${port} (database: ${config.databasePath})`);
});

function shutdown(): void {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
