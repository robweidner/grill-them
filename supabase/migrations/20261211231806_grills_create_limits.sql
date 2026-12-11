-- Two columns for the hourly limits on creation. Only the functions use them, with the service role.
--   caller_hash: a keyed hash of the caller address. Set only for a create with no API key and no session.
--   emailed: true when the create was marked for mail, also when no mail went out.
-- Both are nullable with no default, so this change rewrites no row and fills in nothing.
-- Neither column has a grant for anon or authenticated. Do not add one.
set lock_timeout = '3s';
alter table public.grills
  add column if not exists caller_hash text,
  add column if not exists emailed boolean;
create index if not exists grills_caller_hash_created_at_idx on public.grills (caller_hash, created_at);
revoke all (caller_hash, emailed) on public.grills from anon, authenticated;
reset lock_timeout;
