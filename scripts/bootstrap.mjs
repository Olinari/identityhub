// Creates .env on first run so `npm run dev` works from a fresh clone.
// Never overwrites an existing .env.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const envPath = resolve(root, '.env');
const examplePath = resolve(root, '.env.example');

if (existsSync(envPath)) {
  process.exit(0);
}

const key = randomBytes(32).toString('base64');
const example = readFileSync(examplePath, 'utf8');
writeFileSync(envPath, example.replace(/^ENCRYPTION_KEY=$/m, `ENCRYPTION_KEY=${key}`), { mode: 0o600 });
console.log('Created .env with a new ENCRYPTION_KEY.');
