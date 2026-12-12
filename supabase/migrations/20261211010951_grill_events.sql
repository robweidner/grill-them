create table public.grill_events (
  id bigint generated always as identity primary key,
  grill_id uuid not null references public.grills(id) on delete cascade,
  event text not null check (event in ('created','answered','expired')),
  at timestamptz not null default now()
);
create index grill_events_grill_id_idx on public.grill_events (grill_id);
alter table public.grill_events enable row level security;
revoke all on public.grill_events from anon, authenticated;
grant select on public.grill_events to authenticated;
create policy "owners read events of own grills" on public.grill_events for select to authenticated
  using (exists (select 1 from public.grills g where g.id = grill_id and g.asker_user_id = (select auth.uid())));

create or replace function public.log_grill_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.grill_events (grill_id, event) values (new.id, 'created');
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status and new.status in ('answered','expired') then
    insert into public.grill_events (grill_id, event) values (new.id, new.status);
  end if;
  return new;
end $$;
revoke all on function public.log_grill_event() from public, anon, authenticated;
create trigger grills_log_event after insert or update of status on public.grills
  for each row execute function public.log_grill_event();

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='grill_events') then
    alter publication supabase_realtime add table public.grill_events;
  end if;
end $$;
