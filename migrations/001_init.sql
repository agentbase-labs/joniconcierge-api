-- Joni Concierge — Phase A initial schema
-- Run once at first deploy. Idempotent (uses IF NOT EXISTS).

create extension if not exists "pgcrypto";

create table if not exists requests (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  -- What the human typed
  language        text not null check (language in ('en','he','ar','fr','es')),
  body            text not null,
  contact         text not null,
  -- Best-effort enrichment
  detected_services text[],
  detected_city     text,
  detected_urgency  text,
  -- Ops
  status          text not null default 'new'
                  check (status in ('new','in_review','quoted','approved','executing','done','declined','cancelled')),
  assigned_to     text,
  internal_notes  text,
  -- Anti-abuse
  ip              inet,
  user_agent      text,
  honeypot        text,
  source          text default 'website'
);

create index if not exists requests_created_at_idx on requests (created_at desc);
create index if not exists requests_status_idx on requests (status);

create table if not exists request_events (
  id          bigserial primary key,
  request_id  uuid not null references requests(id) on delete cascade,
  at          timestamptz not null default now(),
  actor       text not null,
  kind        text not null,
  payload     jsonb
);

create index if not exists request_events_req_at_idx on request_events (request_id, at);

-- Idempotency cache: same body+contact+ip within 60s returns the same row.
-- We keep last 24h and prune.
create table if not exists request_idempotency (
  fingerprint text primary key,
  request_id  uuid not null references requests(id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index if not exists request_idempotency_created_at_idx on request_idempotency (created_at);
