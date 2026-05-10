// POST /api/requests
import express from 'express';
import crypto from 'node:crypto';
import { pool } from '../db.js';
import { localized, isLang } from '../copy.js';
import { check as rateCheck } from '../ratelimit.js';
import { detect } from '../nlu/detect.js';
import { sendOps as sendTelegram, fmtRequestHtml } from '../notify/telegram.js';
import { sendOps as sendEmail, fmtRequestText } from '../notify/email.js';

export const router = express.Router();

const MAX_BODY = 4000;
const MIN_BODY = 6;
const MAX_CONTACT = 200;
const MIN_CONTACT = 4;
const SITE_BASE = process.env.SITE_BASE_URL || 'https://joniconcierge.com';

router.post('/', async (req, res) => {
  const { language = 'en', body = '', contact = '', honeypot = '' } = req.body || {};
  const lang = isLang(language) ? language : 'en';

  // Quiet bot trap: pretend success, store nothing.
  if (typeof honeypot === 'string' && honeypot.length > 0) {
    return res.json({ ok: true, ack: localized('ack', lang) });
  }

  // Validate body / contact
  const cleanBody = String(body).trim();
  const cleanContact = String(contact).trim();
  if (cleanBody.length < MIN_BODY) {
    return res.status(400).json({ ok: false, error: localized('err_empty_body', lang) });
  }
  if (cleanBody.length > MAX_BODY) {
    return res.status(400).json({ ok: false, error: localized('err_too_long', lang) });
  }
  if (cleanContact.length < MIN_CONTACT) {
    return res.status(400).json({ ok: false, error: localized('err_empty_contact', lang) });
  }
  if (cleanContact.length > MAX_CONTACT) {
    return res.status(400).json({ ok: false, error: localized('err_too_long', lang) });
  }

  // Rate limit per IP
  const ip = (req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for']?.toString().split(',')[0] || req.ip || '').trim();
  const rate = rateCheck(ip || 'unknown');
  if (!rate.ok) {
    return res.status(429).json({ ok: false, error: localized('err_rate_limit', lang) });
  }

  // Idempotency: identical body+contact+ip within 60s returns existing row.
  const fp = crypto.createHash('sha256').update(`${ip}|${cleanContact}|${cleanBody}`).digest('hex');
  try {
    const dup = await pool.query(
      `select request_id from request_idempotency
        where fingerprint = $1
          and created_at > now() - interval '60 seconds'`,
      [fp],
    );
    if (dup.rows[0]) {
      return res.json({ ok: true, ack: localized('ack', lang) });
    }
  } catch (e) {
    // table may not exist yet on first run — proceed
  }

  // Best-effort NLU detection (async, don't block too long)
  let det = { services: [], city: null, urgency: null };
  try {
    det = await Promise.race([
      detect(cleanBody, lang),
      new Promise((r) => setTimeout(() => r(det), 4000)),
    ]);
  } catch {}

  // Insert
  const ua = req.headers['user-agent'] || '';
  const ins = await pool.query(
    `insert into requests
       (language, body, contact, detected_services, detected_city, detected_urgency, ip, user_agent)
     values ($1, $2, $3, $4, $5, $6, $7, $8)
     returning id`,
    [lang, cleanBody, cleanContact, det.services, det.city, det.urgency, ip || null, ua],
  );
  const id = ins.rows[0].id;

  await pool
    .query(
      `insert into request_events (request_id, actor, kind, payload)
       values ($1, 'system', 'created', $2)`,
      [id, JSON.stringify({ ip, lang, det })],
    )
    .catch(() => {});

  await pool
    .query(
      `insert into request_idempotency (fingerprint, request_id)
       values ($1, $2)
       on conflict (fingerprint) do nothing`,
      [fp, id],
    )
    .catch(() => {});

  // Fire-and-forget notifications
  const opsUrl = `${SITE_BASE}/ops/r/${id}`;
  const tgText = fmtRequestHtml({ id, language: lang, contact: cleanContact, body: cleanBody, detected: det, opsUrl });
  const emailText = fmtRequestText({ id, language: lang, contact: cleanContact, body: cleanBody, detected: det, opsUrl });
  sendTelegram(tgText).catch(() => {});
  sendEmail({ subject: `Joni · new request #${id.slice(0, 8)} · ${lang}`, body: emailText }).catch(() => {});

  // Audit notify (best-effort)
  setTimeout(() => {
    pool
      .query(
        `insert into request_events (request_id, actor, kind, payload)
         values ($1, 'system', 'notified', $2)`,
        [id, JSON.stringify({ via: ['telegram', 'email'] })],
      )
      .catch(() => {});
  }, 100);

  return res.json({ ok: true, ack: localized('ack', lang) });
});

// CORS preflight if needed
router.options('/', (_req, res) => res.sendStatus(204));
