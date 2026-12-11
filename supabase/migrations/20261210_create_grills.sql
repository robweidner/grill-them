create table public.grills (
  id uuid primary key default gen_random_uuid(),
  asker text not null,
  recipient text,
  question text not null,
  context text,
  options jsonb default '[]'::jsonb,
  status text not null default 'pending' check (status in ('pending','answered','expired')),
  answer text,
  answered_by text,
  token_hash text not null,
  expires_at timestamptz not null default (now() + interval '24 hours'),
  created_at timestamptz default now(),
  answered_at timestamptz
);
alter table public.grills enable row level security;
revoke all on table public.grills from anon, authenticated;
create index grills_token_hash_idx on public.grills (token_hash);

-- part A: owner read access
alter table public.grills add column asker_user_id uuid references auth.users(id) on delete set null;
create index grills_asker_user_id_idx on public.grills (asker_user_id, created_at desc);
grant select (id, asker, recipient, question, context, options, status, answer, answered_by, expires_at, created_at, answered_at, asker_user_id) on public.grills to authenticated;
create policy "owners read own grills" on public.grills for select to authenticated using ((select auth.uid()) = asker_user_id);
