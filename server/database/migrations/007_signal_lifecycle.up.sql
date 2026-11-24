alter table signals
  add column entry_type text not null default 'market' check (entry_type in ('market', 'limit', 'stop')),
  add column expires_at timestamptz,
  add column activated_at timestamptz,
  add column activation_price numeric(20,10),
  add column last_quote_at timestamptz,
  add column simulated boolean not null default false;

create index signals_pending_expiry_idx on signals (expires_at)
  where expires_at is not null and status in ('published', 'running');
