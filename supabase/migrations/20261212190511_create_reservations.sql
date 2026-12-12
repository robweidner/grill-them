-- The hourly limits on creation. Only the functions use these objects, with the service role.
--
--   create_reservations: one row for each allowed create in each bucket that counts it.
--     A bucket is an account, the mail of an account, the keyed hash of a caller address, or the demo.
--   reserve_create: counts the last hour in every bucket and adds one row to each, in one transaction.
--     When one bucket is at its limit, it adds no row to any bucket.
--   prune-create-reservations: a job that deletes each row that is older than one hour.
--
-- This file changes no existing table and takes no lock on one. The index is built on a new, empty table.
-- Only the service role has a grant on the table and on the function. Do not add one.

create table public.create_reservations (
  id uuid primary key default gen_random_uuid(),
  bucket text not null,
  created_at timestamptz not null default now()
);
create index create_reservations_bucket_created_at_idx
  on public.create_reservations (bucket, created_at);
alter table public.create_reservations enable row level security;
revoke all on table public.create_reservations from public, anon, authenticated;
grant select, insert, delete on table public.create_reservations to service_role;

create function public.reserve_create(buckets text[], limits integer[])
returns jsonb
language plpgsql
set search_path = ''
set lock_timeout = '3s'
as $$
declare
  item text;
  i integer;
  held integer;
  oldest timestamptz;
  moment timestamptz;
begin
  if coalesce(array_length(buckets, 1), 0) = 0
    or array_length(buckets, 1) is distinct from array_length(limits, 1)
    or array_position(buckets, null) is not null
    or array_position(limits, null) is not null
  then
    raise exception 'reserve_create needs one limit for each bucket' using errcode = '22023';
  end if;
  -- Each count below must see the rows that earlier callers committed. Only this isolation level gives that.
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'reserve_create needs the read committed isolation level' using errcode = '25001';
  end if;
  -- One caller at a time in each bucket, until the transaction ends.
  -- Every caller takes the locks in the same order, so two callers cannot wait for each other.
  for item in select distinct b from unnest(buckets) as b order by b loop
    perform pg_advisory_xact_lock(hashtextextended('create_reservations:' || item, 0));
  end loop;
  -- The clock is read after the locks. Each row of an earlier caller is then older than this time.
  moment := clock_timestamp();
  for i in 1 .. array_length(buckets, 1) loop
    select count(*), min(created_at) into held, oldest
    from public.create_reservations
    where bucket = buckets[i] and created_at > moment - interval '1 hour';
    if held >= limits[i] then
      -- Whole seconds until the oldest row leaves the hour: at least 1, at most 3600.
      return jsonb_build_object(
        'allowed', false,
        'bucket', buckets[i],
        'retry_after_seconds',
        greatest(1, least(3600, coalesce(ceil(extract(epoch from oldest + interval '1 hour' - moment)), 3600)))::integer
      );
    end if;
  end loop;
  insert into public.create_reservations (bucket, created_at)
  select b, moment from unnest(buckets) as b;
  return jsonb_build_object('allowed', true);
end $$;
revoke all on function public.reserve_create(text[], integer[]) from public, anon, authenticated;
grant execute on function public.reserve_create(text[], integer[]) to service_role;

-- A row that is older than one hour is in no count. The job deletes it, so no bucket name stays for long.
select cron.schedule(
  'prune-create-reservations',
  '*/10 * * * *',
  $$delete from public.create_reservations where created_at < now() - interval '1 hour'$$
);
