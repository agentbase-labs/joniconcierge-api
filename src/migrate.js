// Apply all SQL files in ../migrations in order. Idempotent.
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { pool } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migDir = path.join(__dirname, '..', 'migrations');

const files = (await readdir(migDir)).filter((f) => f.endsWith('.sql')).sort();
console.log(`migrate: ${files.length} files in ${migDir}`);

for (const f of files) {
  const sql = await readFile(path.join(migDir, f), 'utf8');
  console.log(`migrate: applying ${f}`);
  await pool.query(sql);
}

console.log('migrate: done');
await pool.end();
