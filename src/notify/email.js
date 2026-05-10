// Email notifications via AgentMail.
// Env:
//   AGENTMAIL_API_KEY    — token for AgentMail API
//   AGENTMAIL_INBOX_ID   — sender inbox (also used for replies)
//   OPS_NOTIFY_EMAIL     — comma-separated recipients

const KEY = process.env.AGENTMAIL_API_KEY || '';
const INBOX = process.env.AGENTMAIL_INBOX_ID || process.env.JONI_EMAIL_ADDRESS || '';
const RCPTS = (process.env.OPS_NOTIFY_EMAIL || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const API_BASE = 'https://api.agentmail.to/v0';

export function isReady() {
  return Boolean(KEY && INBOX && RCPTS.length);
}

export async function sendOps({ subject, body }) {
  if (!isReady()) {
    console.warn('email: not configured; skipping');
    return { sent: 0, skipped: 'not_configured' };
  }
  let sent = 0;
  for (const to of RCPTS) {
    try {
      const r = await fetch(`${API_BASE}/inboxes/${encodeURIComponent(INBOX)}/messages/send`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${KEY}`,
        },
        body: JSON.stringify({
          to: [to],
          subject,
          text: body,
        }),
      });
      if (r.ok) sent++;
      else {
        const t = await r.text().catch(() => '');
        console.warn('email: send fail', to, r.status, t.slice(0, 200));
      }
    } catch (e) {
      console.warn('email: send error', to, e.message);
    }
  }
  return { sent };
}

export function fmtRequestText({ id, language, contact, body, detected, opsUrl }) {
  const services = (detected?.services || []).join(', ') || '—';
  const city = detected?.city || '—';
  const urgency = detected?.urgency || '—';
  return [
    `New Joni Concierge request · #${id.slice(0, 8)}`,
    `Language: ${language}`,
    `Contact: ${contact}`,
    `Detected: ${services} · ${city} · ${urgency}`,
    '',
    '── Body ──',
    body,
    '──',
    '',
    `Open: ${opsUrl}`,
  ].join('\n');
}
