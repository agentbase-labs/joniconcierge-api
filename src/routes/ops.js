// Ops dashboard. HTTP basic auth. Server-rendered HTML, no JS framework.
import express from 'express';
import { pool } from '../db.js';

export const router = express.Router();

const USER = process.env.OPS_USER || 'joni';
const PASS = process.env.OPS_PASSWORD || '';

function authed(req, res, next) {
  if (!PASS) {
    return res.status(503).type('text').send('OPS_PASSWORD env not set');
  }
  const h = req.headers.authorization || '';
  if (!h.startsWith('Basic ')) {
    res.set('WWW-Authenticate', 'Basic realm="Joni Ops"');
    return res.status(401).type('text').send('auth required');
  }
  try {
    const [u, p] = Buffer.from(h.slice(6), 'base64').toString('utf8').split(':');
    if (u === USER && p === PASS) return next();
  } catch {}
  res.set('WWW-Authenticate', 'Basic realm="Joni Ops"');
  return res.status(401).type('text').send('bad credentials');
}

router.use(authed);

const STATUS_ORDER = ['new', 'in_review', 'quoted', 'approved', 'executing', 'done', 'declined', 'cancelled'];

function esc(s) {
  return String(s ?? '').replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]));
}

function ago(ts) {
  const s = Math.max(0, (Date.now() - new Date(ts).getTime()) / 1000);
  if (s < 60) return `${Math.floor(s)}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

const layout = (title, body) => `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<style>
  :root{--bg:#0a0a0a;--ink:#f5f0e4;--muted:#a49777;--gold:#c9a96a;--line:#1a1510;--card:#12100c}
  *{box-sizing:border-box}
  html,body{background:var(--bg);color:var(--ink);font-family:'Inter','SF Pro Text',-apple-system,sans-serif;margin:0;line-height:1.55}
  a{color:var(--gold);text-decoration:none}
  a:hover{color:#d4af37}
  .wrap{max-width:1100px;margin:0 auto;padding:32px 22px}
  h1{font-family:'Playfair Display',Georgia,serif;font-weight:500;letter-spacing:.01em;margin:0 0 4px}
  .sub{color:var(--muted);font-size:.85rem;margin-bottom:28px}
  .filters{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:18px;font-size:.78rem;text-transform:uppercase;letter-spacing:.14em}
  .pill{padding:6px 11px;border:1px solid var(--line);border-radius:2px;color:var(--muted);background:rgba(255,255,255,0)}
  .pill.active{border-color:var(--gold);color:var(--gold)}
  .row{border:1px solid var(--line);border-radius:4px;background:var(--card);padding:18px 20px;margin-bottom:12px;display:block;color:var(--ink)}
  .row:hover{border-color:var(--gold)}
  .row .meta{display:flex;gap:14px;font-size:.75rem;color:var(--muted);text-transform:uppercase;letter-spacing:.12em;margin-bottom:8px}
  .row .meta .stat-new{color:var(--gold)}
  .row .meta .stat-done{color:#5a8a3a}
  .row .body{font-size:.95rem;color:var(--ink);max-width:920px}
  .row .contact{font-size:.82rem;color:var(--muted);margin-top:6px}
  .empty{padding:60px 20px;text-align:center;color:var(--muted)}
  /* detail */
  .detail-grid{display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:28px}
  @media (max-width:760px){.detail-grid{grid-template-columns:1fr}}
  .panel{border:1px solid var(--line);border-radius:4px;background:var(--card);padding:22px}
  .panel h2{font-family:'Playfair Display',serif;font-weight:500;margin:0 0 16px;font-size:1.15rem;color:var(--gold);letter-spacing:.02em}
  .panel .body{font-size:1.05rem;line-height:1.7;white-space:pre-wrap;color:var(--ink)}
  .kv{display:grid;grid-template-columns:120px 1fr;gap:8px 14px;font-size:.85rem;margin-bottom:14px;color:var(--muted)}
  .kv b{color:var(--ink);font-weight:500}
  textarea{width:100%;min-height:90px;background:#0e0c08;border:1px solid var(--line);color:var(--ink);padding:10px;font-family:inherit;font-size:.9rem;border-radius:3px;resize:vertical}
  select,button,input{font-family:inherit;font-size:.85rem}
  select{background:#0e0c08;color:var(--ink);border:1px solid var(--line);padding:7px 10px;border-radius:3px}
  button{background:var(--gold);color:#0a0a0a;border:0;padding:9px 16px;letter-spacing:.1em;text-transform:uppercase;border-radius:2px;cursor:pointer;font-weight:500}
  button.secondary{background:transparent;color:var(--ink);border:1px solid var(--line)}
  button.secondary:hover{border-color:var(--gold);color:var(--gold)}
  .actions{display:flex;gap:10px;flex-wrap:wrap;margin:14px 0}
  .timeline{font-size:.82rem;color:var(--muted)}
  .timeline .ev{padding:6px 0;border-bottom:1px dashed rgba(255,255,255,.05)}
  .timeline .ev b{color:var(--ink);font-weight:500}
  .topnav{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:18px;font-size:.78rem;color:var(--muted)}
</style>
</head><body><div class="wrap">${body}</div></body></html>`;

router.get('/', async (req, res) => {
  const filter = String(req.query.status || 'all');
  const where = filter === 'all' ? '' : `where status = '${filter.replace(/[^a-z_]/g, '')}'`;
  const r = await pool.query(`select id, language, contact, body, status, created_at from requests ${where} order by created_at desc limit 200`);
  const counts = await pool.query(`select status, count(*)::int as n from requests group by status`);
  const totals = Object.fromEntries(counts.rows.map((row) => [row.status, row.n]));

  const filterPills = ['all', ...STATUS_ORDER]
    .map((s) => {
      const n = s === 'all' ? Object.values(totals).reduce((a, b) => a + b, 0) : totals[s] || 0;
      const cls = s === filter ? 'pill active' : 'pill';
      return `<a class="${cls}" href="/ops/?status=${s}">${esc(s)} <span style="opacity:.6">(${n})</span></a>`;
    })
    .join(' ');

  const rows = r.rows
    .map((row) => {
      const statClass = `stat-${row.status}`;
      return `<a class="row" href="/ops/r/${row.id}">
        <div class="meta">
          <span class="${statClass}">● ${esc(row.status)}</span>
          <span>${esc(row.language)}</span>
          <span>${esc(ago(row.created_at))}</span>
        </div>
        <div class="body">${esc(row.body.slice(0, 240))}${row.body.length > 240 ? '…' : ''}</div>
        <div class="contact">contact: ${esc(row.contact)}</div>
      </a>`;
    })
    .join('') || '<div class="empty">No requests yet.</div>';

  res.type('html').send(
    layout(
      'Joni · Ops',
      `<div class="topnav"><span>Joni · Ops</span><span>${esc(USER)} · <a href="/ops/logout">logout</a></span></div>
       <h1>Concierge requests</h1>
       <div class="sub">Quiet doorway → real people. Treat each one like a personal note.</div>
       <div class="filters">${filterPills}</div>
       ${rows}`,
    ),
  );
});

router.get('/r/:id', async (req, res) => {
  const id = req.params.id;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).type('text').send('bad id');
  const r = await pool.query('select * from requests where id = $1', [id]);
  if (!r.rows[0]) return res.status(404).type('text').send('not found');
  const row = r.rows[0];
  const ev = await pool.query('select * from request_events where request_id = $1 order by at asc', [id]);

  const services = (row.detected_services || []).join(', ') || '—';
  const opts = STATUS_ORDER.map((s) => `<option value="${s}"${s === row.status ? ' selected' : ''}>${esc(s)}</option>`).join('');

  const tl = ev.rows
    .map((e) => `<div class="ev"><b>${esc(new Date(e.at).toISOString().slice(11, 19))}</b> · ${esc(e.actor)} · ${esc(e.kind)}</div>`)
    .join('') || '<div class="ev">—</div>';

  // mailto reply
  const subj = encodeURIComponent(`Joni · #${row.id.slice(0, 8)}`);
  const greet = encodeURIComponent('— ');
  const mailto = row.contact && row.contact.includes('@') ? `mailto:${row.contact}?subject=${subj}&body=${greet}` : '';
  const wa = row.contact && /\d{6,}/.test(row.contact)
    ? `https://wa.me/${row.contact.replace(/[^\d]/g, '')}`
    : '';

  res.type('html').send(
    layout(
      `Joni · Ops · #${row.id.slice(0, 8)}`,
      `<div class="topnav"><a href="/ops/">← all</a><span>#${esc(row.id.slice(0, 8))}</span></div>
       <h1>Request</h1>
       <div class="sub">created ${esc(new Date(row.created_at).toISOString().replace('T', ' ').slice(0, 19))} UTC</div>
       <div class="detail-grid">
         <div>
           <div class="panel">
             <h2>The ask</h2>
             <div class="body">${esc(row.body)}</div>
           </div>

           <div class="panel" style="margin-top:18px">
             <h2>Internal notes</h2>
             <form method="post" action="/ops/r/${row.id}/notes">
               <textarea name="notes">${esc(row.internal_notes || '')}</textarea>
               <div class="actions"><button type="submit">save</button></div>
             </form>
           </div>

           <div class="panel" style="margin-top:18px">
             <h2>Timeline</h2>
             <div class="timeline">${tl}</div>
           </div>
         </div>

         <div>
           <div class="panel">
             <h2>Meta</h2>
             <div class="kv">
               <span>contact</span><b>${esc(row.contact)}</b>
               <span>language</span><b>${esc(row.language)}</b>
               <span>city</span><b>${esc(row.detected_city || '—')}</b>
               <span>urgency</span><b>${esc(row.detected_urgency || '—')}</b>
               <span>services</span><b>${esc(services)}</b>
               <span>ip</span><b>${esc(row.ip || '—')}</b>
             </div>
             <form method="post" action="/ops/r/${row.id}/status">
               <select name="status">${opts}</select>
               <div class="actions"><button type="submit">update</button></div>
             </form>
             <div class="actions">
               ${mailto ? `<a class="secondary" href="${mailto}"><button class="secondary" type="button">📧 reply by email</button></a>` : ''}
               ${wa ? `<a class="secondary" href="${wa}" target="_blank"><button class="secondary" type="button">📱 open whatsapp</button></a>` : ''}
             </div>
           </div>
         </div>
       </div>`,
    ),
  );
});

router.post('/r/:id/notes', express.urlencoded({ extended: false }), async (req, res) => {
  const id = req.params.id;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).type('text').send('bad id');
  const notes = String(req.body.notes || '');
  await pool.query('update requests set internal_notes = $1 where id = $2', [notes, id]);
  await pool
    .query(
      `insert into request_events (request_id, actor, kind, payload) values ($1, $2, 'note', $3)`,
      [id, `ops:${USER}`, JSON.stringify({ len: notes.length })],
    )
    .catch(() => {});
  res.redirect(`/ops/r/${id}`);
});

router.post('/r/:id/status', express.urlencoded({ extended: false }), async (req, res) => {
  const id = req.params.id;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).type('text').send('bad id');
  const status = String(req.body.status || '');
  if (!STATUS_ORDER.includes(status)) return res.status(400).type('text').send('bad status');
  await pool.query('update requests set status = $1 where id = $2', [status, id]);
  await pool
    .query(
      `insert into request_events (request_id, actor, kind, payload) values ($1, $2, 'status_change', $3)`,
      [id, `ops:${USER}`, JSON.stringify({ to: status })],
    )
    .catch(() => {});
  res.redirect(`/ops/r/${id}`);
});

router.get('/logout', (_req, res) => {
  res.set('WWW-Authenticate', 'Basic realm="Joni Ops"');
  res.status(401).type('text').send('logged out');
});
