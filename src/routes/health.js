import express from 'express';
import { pool } from '../db.js';
export const router = express.Router();

router.get('/', async (_req, res) => {
  let dbOk = false;
  try {
    const r = await pool.query('select 1 as ok');
    dbOk = r.rows[0]?.ok === 1;
  } catch {}
  res.json({
    ok: true,
    db: dbOk ? 'up' : 'down',
    version: process.env.GIT_SHA || 'dev',
    started_at: globalThis.__startedAt,
  });
});
