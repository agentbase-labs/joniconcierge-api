// Simple leaky-bucket rate limiter. Per-IP. In-memory.
// Production scale: replace with Redis. Phase A volume doesn't need it.

const HOUR_LIMIT = 5;
const DAY_LIMIT = 30;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const hits = new Map(); // ip -> array of timestamps (ms)

function prune(arr, now) {
  while (arr.length && now - arr[0] > DAY_MS) arr.shift();
}

export function check(ip) {
  const now = Date.now();
  let arr = hits.get(ip);
  if (!arr) {
    arr = [];
    hits.set(ip, arr);
  }
  prune(arr, now);
  const inHour = arr.filter((t) => now - t <= HOUR_MS).length;
  const inDay = arr.length;
  if (inHour >= HOUR_LIMIT || inDay >= DAY_LIMIT) {
    return { ok: false, reason: inHour >= HOUR_LIMIT ? 'hour' : 'day' };
  }
  arr.push(now);
  return { ok: true };
}

// Periodic global prune so the map doesn't grow unbounded for unique IPs.
setInterval(() => {
  const now = Date.now();
  for (const [ip, arr] of hits) {
    prune(arr, now);
    if (arr.length === 0) hits.delete(ip);
  }
}, 5 * 60 * 1000).unref();
