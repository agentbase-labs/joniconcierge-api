// Postgres connection pool. Uses DATABASE_URL.
import pg from 'pg';
const { Pool } = pg;

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('FATAL: DATABASE_URL not set');
  process.exit(1);
}

export const pool = new Pool({
  connectionString: url,
  // Render Postgres needs SSL but doesn't expose a CA bundle by default.
  // rejectUnauthorized:false is acceptable for the managed service.
  ssl: url.includes('localhost') ? false : { rejectUnauthorized: false },
  max: 10,
  idleTimeoutMillis: 30_000,
});

export async function q(sql, params) {
  const r = await pool.query(sql, params);
  return r;
}

export async function tx(fn) {
  const c = await pool.connect();
  try {
    await c.query('begin');
    const out = await fn(c);
    await c.query('commit');
    return out;
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
