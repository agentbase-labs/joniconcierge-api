// Joni Concierge — Phase A backend entry point.
import express from 'express';
import { router as requestsRouter } from './routes/requests.js';
import { router as healthRouter } from './routes/health.js';
import { router as opsRouter } from './routes/ops.js';
import { startPollingIfTokenPresent } from './notify/telegram.js';

globalThis.__startedAt = new Date().toISOString();

const app = express();
app.set('trust proxy', true);
app.disable('x-powered-by');

// CORS for the static frontend on joniconcierge.com
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ||
  'https://joniconcierge.com,https://www.joniconcierge.com')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use((req, res, next) => {
  const origin = req.headers.origin || '';
  if (ALLOWED_ORIGINS.includes(origin)) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Vary', 'Origin');
    res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.set('Access-Control-Max-Age', '86400');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use(express.json({ limit: '32kb' }));

app.use('/api/health', healthRouter);
app.use('/api/requests', requestsRouter);
app.use('/ops', opsRouter);

app.get('/', (_req, res) => {
  res.type('text').send('Joni Concierge — backend is up.');
});

app.use((err, _req, res, _next) => {
  console.error('unhandled:', err);
  res.status(500).json({ ok: false, error: 'server_error' });
});

const port = parseInt(process.env.PORT || '8787', 10);
app.listen(port, () => {
  console.log(`joni-concierge backend listening on :${port}`);
  // Start Telegram /start listener in the background (no-op if no token).
  startPollingIfTokenPresent().catch((e) => console.warn('telegram poller boot err', e));
});
