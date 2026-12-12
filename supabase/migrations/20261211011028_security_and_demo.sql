alter table public.grills add column if not exists read_token_hash text;
create unique index if not exists grills_read_token_hash_idx
  on public.grills (read_token_hash) where read_token_hash is not null;
alter table public.grills add column if not exists source text not null default 'api'
  check (source in ('api', 'mcp', 'app', 'try_it'));

-- Preserve the existing owner-only RLS policy.
revoke all on public.grills from anon, authenticated;
-- Table-level revocation does not revoke existing column grants.
revoke all (token_hash, read_token_hash) on public.grills from anon, authenticated;
grant select (id, asker, recipient, question, context, options, status, answer,
  answered_by, expires_at, created_at, answered_at, asker_user_id, source)
  on public.grills to authenticated;
