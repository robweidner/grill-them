create extension if not exists pg_cron;
select cron.schedule('expire-grills', '* * * * *', $$update public.grills set status='expired' where status='pending' and expires_at < now()$$);
