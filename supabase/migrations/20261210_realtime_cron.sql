do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='grills') then
    alter publication supabase_realtime add table public.grills;
  end if;
end $$;
create extension if not exists pg_cron;
select cron.schedule('expire-grills', '* * * * *', $$update public.grills set status='expired' where status='pending' and expires_at < now()$$);
