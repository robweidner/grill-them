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
