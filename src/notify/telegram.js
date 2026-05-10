// Telegram bot notifier. Self-discovers ops chat IDs from /start messages.
// Env:
//   TELEGRAM_BOT_TOKEN  — required for sending; if missing, sender is a no-op.
//   TELEGRAM_CHAT_IDS   — optional comma-separated chat ids; if missing, we listen
//                          for /start messages and persist the chat_id in DB.

import { pool } from '../db.js';

const TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const STATIC_IDS = (process.env.TELEGRAM_CHAT_IDS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const API = (m) => `https://api.telegram.org/bot${TOKEN}/${m}`;

let pollingStarted = false;
let lastUpdateId = 0;

// --- DB helpers for chat-id discovery ---
async function ensureTable() {
  await pool.query(
    `create table if not exists telegram_subscribers (
        chat_id     bigint primary key,
        username    text,
        first_name  text,
        added_at    timestamptz not null default now()
    )`,
  );
  await pool.query(
    `create table if not exists telegram_state (
        k text primary key, v text
    )`,
  );
}

async function loadDbChatIds() {
  await ensureTable();
  const r = await pool.query('select chat_id from telegram_subscribers');
  return r.rows.map((row) => String(row.chat_id));
}

async function persistChatId(msg) {
  if (!msg?.chat?.id) return;
  await ensureTable();
  await pool.query(
    `insert into telegram_subscribers (chat_id, username, first_name)
     values ($1, $2, $3)
     on conflict (chat_id) do update set username = excluded.username, first_name = excluded.first_name`,
    [msg.chat.id, msg.chat.username || null, msg.chat.first_name || null],
  );
}

async function loadOffset() {
  await ensureTable();
  const r = await pool.query("select v from telegram_state where k = 'last_update_id'");
  return r.rows[0]?.v ? parseInt(r.rows[0].v, 10) : 0;
}

async function saveOffset(id) {
  await pool.query(
    `insert into telegram_state (k, v) values ('last_update_id', $1)
     on conflict (k) do update set v = excluded.v`,
    [String(id)],
  );
}

// --- Sender ---

export async function isReady() {
  return Boolean(TOKEN);
}

export async function sendOps(text, parseMode = 'HTML') {
  if (!TOKEN) {
    console.warn('telegram: no bot token; skipping send');
    return { sent: 0, skipped: 'no_token' };
  }
  const dynIds = await loadDbChatIds().catch(() => []);
  const ids = Array.from(new Set([...STATIC_IDS, ...dynIds]));
  if (!ids.length) {
    console.warn('telegram: no chat IDs registered; bot waits for /start');
    return { sent: 0, skipped: 'no_chats' };
  }
  let sent = 0;
  for (const chatId of ids) {
    try {
      const r = await fetch(API('sendMessage'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          parse_mode: parseMode,
          disable_web_page_preview: true,
        }),
      });
      const j = await r.json();
      if (j.ok) sent++;
      else console.warn('telegram: send fail', chatId, j.description);
    } catch (e) {
      console.warn('telegram: send error', chatId, e.message);
    }
  }
  return { sent };
}

// --- Long-polling for chat-id discovery ---
// Runs in background. Watches for /start messages and adds chat IDs.
export async function startPollingIfTokenPresent() {
  if (!TOKEN || pollingStarted) return;
  pollingStarted = true;
  lastUpdateId = await loadOffset();
  console.log('telegram: polling started, offset=' + lastUpdateId);
  loop().catch((e) => console.error('telegram: polling loop crashed', e));
}

async function loop() {
  while (true) {
    try {
      const url = `${API('getUpdates')}?timeout=25&offset=${lastUpdateId + 1}`;
      const r = await fetch(url);
      const j = await r.json();
      if (j.ok && Array.isArray(j.result)) {
        for (const upd of j.result) {
          lastUpdateId = Math.max(lastUpdateId, upd.update_id);
          const msg = upd.message;
          if (msg?.text === '/start' || msg?.text?.startsWith('/start')) {
            await persistChatId(msg);
            await fetch(API('sendMessage'), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                chat_id: msg.chat.id,
                text:
                  '🐙 You are now linked to Joni Concierge Ops.\n' +
                  'You will receive new request alerts here.\n\n' +
                  `chat_id: <code>${msg.chat.id}</code>`,
                parse_mode: 'HTML',
              }),
            }).catch(() => {});
          }
        }
        await saveOffset(lastUpdateId);
      } else {
        await sleep(2000);
      }
    } catch {
      await sleep(3000);
    }
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// Format a request for Telegram (HTML).
export function fmtRequestHtml({ id, language, contact, body, detected, opsUrl }) {
  const services = (detected?.services || []).slice(0, 6).join(', ') || '—';
  const city = detected?.city || '—';
  const urgency = detected?.urgency || '—';
  const safe = (s) => String(s).replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));
  return [
    `🆕 <b>${language}</b> · just now`,
    `contact: <code>${safe(contact)}</code>`,
    '',
    `<i>${safe(body)}</i>`,
    '',
    `<i>(detected: ${safe(services)} · ${safe(city)} · ${safe(urgency)})</i>`,
    `<a href="${opsUrl}">open ↗</a>  ·  <code>#${id.slice(0, 8)}</code>`,
  ].join('\n');
}
