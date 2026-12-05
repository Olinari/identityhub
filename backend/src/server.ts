import { existsSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app';
import { loadConfig } from './config';
import { openDatabase } from './infrastructure/db/database';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const envFile = resolve(repoRoot, '.env');
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

const config = loadConfig();
const databasePath = isAbsolute(config.databasePath) ? config.databasePath : resolve(repoRoot, config.databasePath);
const db = openDatabase(databasePath);
const app = await buildApp({ config, db });

const shutdown = async () => {
  await app.close();
  db.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

await app.listen({ port: config.port, host: process.env.HOST ?? '127.0.0.1' });
