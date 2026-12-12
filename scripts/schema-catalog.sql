-- Three read-only catalog queries that a schema dump of `public` does not cover.
-- scripts/compare-schema.sh runs this file on both databases and compares the output.
-- Each statement is one SELECT. Nothing here writes.

-- 1. Cron jobs.
select 'cron_job' as kind, jobname, schedule, command, database, username, active
from cron.job
order by jobname;

-- 2. Triggers on auth and storage tables that a migration made. A trigger whose function is in
--    `auth` or `storage` belongs to the platform and changes with the platform version, so it is left out.
select 'trigger' as kind, n.nspname || '.' || c.relname as on_table, t.tgname, t.tgenabled,
       fn.nspname as function_schema, pg_get_triggerdef(t.oid) as definition
from pg_trigger t
join pg_class c on c.oid = t.tgrelid
join pg_namespace n on n.oid = c.relnamespace
join pg_proc p on p.oid = t.tgfoid
join pg_namespace fn on fn.oid = p.pronamespace
where not t.tgisinternal and n.nspname in ('auth', 'storage') and fn.nspname not in ('auth', 'storage')
order by 2, 3;

-- 3. Publication tables. The `realtime` schema holds a table that the platform publishes itself.
select 'publication_table' as kind, pubname, schemaname, tablename, attnames, rowfilter
from pg_publication_tables
where schemaname <> 'realtime'
order by pubname, schemaname, tablename;
