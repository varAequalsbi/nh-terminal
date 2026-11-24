drop index signals_pending_expiry_idx;
alter table signals
  drop column entry_type,
  drop column expires_at,
  drop column activated_at,
  drop column activation_price,
  drop column last_quote_at,
  drop column simulated;
