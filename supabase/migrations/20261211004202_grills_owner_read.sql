alter table public.grills add column asker_user_id uuid references auth.users(id) on delete set null;
create index grills_asker_user_id_idx on public.grills (asker_user_id, created_at desc);
grant select (id, asker, recipient, question, context, options, status, answer, answered_by, expires_at, created_at, answered_at, asker_user_id) on public.grills to authenticated;
create policy "owners read own grills" on public.grills for select to authenticated using ((select auth.uid()) = asker_user_id);
