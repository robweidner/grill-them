create table if not exists public.profiles (
 id uuid primary key references auth.users on delete cascade, email text unique, display_name text,
 created_at timestamptz not null default now()
);
create or replace function public.handle_new_user_profile() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 v_name text := coalesce(new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'name',split_part(new.email,'@',1));
begin
 begin
  -- Keep a display name the user already has: sign-in rewrites raw_user_meta_data every time.
  insert into public.profiles(id,email,display_name) values(new.id,lower(new.email),v_name)
  on conflict(id) do update set email=excluded.email,
   display_name=coalesce(public.profiles.display_name,excluded.display_name);
 exception when unique_violation then
  -- Another profile already holds this email. The first owner keeps it; this account gets none.
  insert into public.profiles(id,display_name) values(new.id,v_name)
  on conflict(id) do update set email=null;
 end;
 return new;
exception when others then
 -- This runs inside the auth.users write. A profile failure must never block sign-in.
 raise warning 'handle_new_user_profile failed for %: %',new.id,sqlerrm;
 return new;
end $$;
drop trigger if exists handle_new_user_profile on auth.users;
create trigger handle_new_user_profile after insert or update of email,raw_user_meta_data on auth.users
for each row execute function public.handle_new_user_profile();
insert into public.profiles(id,email,display_name)
select id,lower(email),coalesce(raw_user_meta_data->>'full_name',raw_user_meta_data->>'name',split_part(email,'@',1))
from auth.users where email is not null order by created_at on conflict do nothing;
alter table public.profiles enable row level security;
revoke all on public.profiles from anon,authenticated;
grant select,update(display_name) on public.profiles to authenticated;
drop policy if exists profile_read on public.profiles;
create policy profile_read on public.profiles for select to authenticated using(id=(select auth.uid()));
drop policy if exists profile_edit on public.profiles;
create policy profile_edit on public.profiles for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));

create table if not exists public.api_keys (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
 name text not null,key_prefix text not null,key_hash text unique not null,last_used_at timestamptz,
 revoked_at timestamptz,created_at timestamptz not null default now()
);
create index if not exists api_keys_owner_idx on public.api_keys(user_id);
alter table public.api_keys enable row level security;
drop policy if exists key_read on public.api_keys;
create policy key_read on public.api_keys for select to authenticated using(user_id=(select auth.uid()));
revoke all on public.api_keys from anon,authenticated;
revoke all(key_hash) on public.api_keys from anon,authenticated;
grant select(id,user_id,name,key_prefix,last_used_at,revoked_at,created_at) on public.api_keys to authenticated;

create table if not exists public.grilling_buddies (
 id uuid primary key default gen_random_uuid(),owner_user_id uuid not null references auth.users on delete cascade,
 display_name text not null,slug text not null,channel_type text not null check(channel_type in ('account','webhook','link')),
 email text,linked_user_id uuid references auth.users on delete set null,webhook_url text,webhook_secret text,
 status text not null default 'connected' check(status in ('connected','invited')),created_at timestamptz not null default now(),
 unique(owner_user_id,slug)
);
alter table public.grilling_buddies enable row level security;
drop policy if exists buddy_read on public.grilling_buddies;
create policy buddy_read on public.grilling_buddies for select to authenticated using(owner_user_id=(select auth.uid()));
revoke all on public.grilling_buddies from anon,authenticated;
revoke all(webhook_secret) on public.grilling_buddies from anon,authenticated;
grant select(id,owner_user_id,display_name,slug,channel_type,email,linked_user_id,webhook_url,status,created_at) on public.grilling_buddies to authenticated;

alter table public.grills
 add column if not exists questions jsonb not null default '[]'::jsonb,
 add column if not exists answers jsonb,
 add column if not exists parent_grill_id uuid references public.grills on delete set null,
 add column if not exists buddy_id uuid references public.grilling_buddies on delete set null,
 add column if not exists recipient_user_id uuid references auth.users on delete set null,
 add column if not exists brand_variant text not null default 'grill-them';
create index if not exists grills_recipient_user_idx on public.grills(recipient_user_id);
create index if not exists grills_parent_idx on public.grills(parent_grill_id);
create index if not exists grills_buddy_idx on public.grills(buddy_id);
drop policy if exists "owners read own grills" on public.grills;
create policy "owners read own grills" on public.grills for select to authenticated
 using((select auth.uid()) in (asker_user_id,recipient_user_id));
revoke all on public.grills from anon,authenticated;
revoke all(token_hash,read_token_hash) on public.grills from anon,authenticated;
grant select(id,asker,recipient,question,context,options,status,answer,answered_by,expires_at,created_at,answered_at,
 asker_user_id,source,questions,answers,parent_grill_id,buddy_id,recipient_user_id,brand_variant) on public.grills to authenticated;

create table if not exists public.user_notification_prefs (
 user_id uuid primary key references auth.users on delete cascade,email_on_answer boolean not null default true,
 email_on_incoming boolean not null default true,notify_email text,updated_at timestamptz not null default now()
);
alter table public.user_notification_prefs enable row level security;
revoke all on public.user_notification_prefs from anon,authenticated;
grant select,insert,update on public.user_notification_prefs to authenticated;
drop policy if exists prefs_owner on public.user_notification_prefs;
create policy prefs_owner on public.user_notification_prefs to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));

create table if not exists public.brand_events (
 id uuid primary key default gen_random_uuid(),brand_variant text not null,event_type text not null,session_id text,
 user_id uuid references auth.users on delete set null,meta jsonb not null default '{}'::jsonb,created_at timestamptz not null default now()
);
alter table public.brand_events enable row level security;
revoke all on public.brand_events from anon,authenticated;
create index if not exists brand_events_funnel_idx on public.brand_events(brand_variant,event_type,created_at);
create or replace function public.get_brand_funnel_stats() returns table(brand_variant text,event_type text,event_count bigint)
language sql stable security definer set search_path='' as $$
 select e.brand_variant,e.event_type,count(*) from public.brand_events e where e.created_at>=now()-interval '30 days' group by 1,2
$$;
revoke all on function public.get_brand_funnel_stats() from public,anon;
grant execute on function public.get_brand_funnel_stats() to authenticated,service_role;
grant all on public.api_keys, public.grilling_buddies, public.profiles, public.brand_events, public.user_notification_prefs to service_role;
