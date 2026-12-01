create table if not exists public.coach_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade
);

alter table public.coach_accounts enable row level security;
revoke all on table public.coach_accounts from public, anon, authenticated;
grant select on table public.coach_accounts to authenticated, service_role;

drop policy if exists "Users can read their own coach status" on public.coach_accounts;
create policy "Users can read their own coach status" on public.coach_accounts
  for select to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.runner_access (
  user_id uuid primary key references auth.users (id) on delete cascade,
  approved_at timestamptz not null default now(),
  approved_by uuid references auth.users (id) on delete set null
);

alter table public.runner_access enable row level security;
revoke all on table public.runner_access from public, anon, authenticated;
grant select on table public.runner_access to authenticated;
grant select, insert on table public.runner_access to service_role;

drop policy if exists "Users can read their own approval" on public.runner_access;
create policy "Users can read their own approval" on public.runner_access
  for select to authenticated using ((select auth.uid()) = user_id);

create or replace function public.is_coach()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.coach_accounts where user_id = (select auth.uid()));
$$;

revoke all on function public.is_coach() from public, anon, authenticated;
grant execute on function public.is_coach() to authenticated;

create or replace function public.has_runner_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select public.is_coach()) or exists (
    select 1 from public.runner_access access
    join auth.users account on account.id = access.user_id
    where access.user_id = (select auth.uid()) and account.email_confirmed_at is not null
  );
$$;

revoke all on function public.has_runner_access() from public, anon, authenticated;
grant execute on function public.has_runner_access() to authenticated;

create table if not exists public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  workout_date date not null,
  description text not null,
  warmup_miles numeric(6, 2) not null default 0 check (warmup_miles >= 0),
  other_miles numeric(6, 2) not null default 0 check (other_miles >= 0),
  cooldown_miles numeric(6, 2) not null default 0 check (cooldown_miles >= 0),
  intervals jsonb not null default '[]'::jsonb check (jsonb_typeof(intervals) = 'array'),
  created_at timestamptz not null default now()
);

alter table public.workouts
  add column if not exists strider_count integer not null default 0 check (strider_count >= 0),
  add column if not exists strength boolean not null default false,
  add column if not exists core boolean not null default false,
  add column if not exists stretching boolean not null default false,
  add column if not exists feelings text[] not null default '{}',
  add column if not exists feeling_notes text not null default '';

create index if not exists workouts_user_date_idx
  on public.workouts (user_id, workout_date desc);

alter table public.workouts enable row level security;

grant select, insert, update, delete on table public.workouts to authenticated;

drop policy if exists "Runners can read their own workouts" on public.workouts;
create policy "Runners can read their own workouts"
  on public.workouts for select to authenticated
  using ((select auth.uid()) = user_id and (select public.has_runner_access()));

drop policy if exists "Runners can add their own workouts" on public.workouts;
create policy "Runners can add their own workouts"
  on public.workouts for insert to authenticated
  with check ((select auth.uid()) = user_id and (select public.has_runner_access()));

drop policy if exists "Runners can delete their own workouts" on public.workouts;
create policy "Runners can delete their own workouts"
  on public.workouts for delete to authenticated
  using ((select auth.uid()) = user_id and (select public.has_runner_access()));

drop policy if exists "Runners can update their own workouts" on public.workouts;
create policy "Runners can update their own workouts"
  on public.workouts for update to authenticated
  using ((select auth.uid()) = user_id and (select public.has_runner_access()))
  with check ((select auth.uid()) = user_id and (select public.has_runner_access()));

create table if not exists public.season_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  season_start date not null,
  season_end date not null,
  check (season_start <= season_end)
);

alter table public.season_settings enable row level security;
grant select, insert, update on table public.season_settings to authenticated;

drop policy if exists "Runners can read their own season settings" on public.season_settings;
create policy "Runners can read their own season settings" on public.season_settings
  for select to authenticated using ((select auth.uid()) = user_id and (select public.has_runner_access()));

drop policy if exists "Runners can add their own season settings" on public.season_settings;
create policy "Runners can add their own season settings" on public.season_settings
  for insert to authenticated with check ((select auth.uid()) = user_id and (select public.has_runner_access()));

drop policy if exists "Runners can update their own season settings" on public.season_settings;
create policy "Runners can update their own season settings" on public.season_settings
  for update to authenticated using ((select auth.uid()) = user_id and (select public.has_runner_access()))
  with check ((select auth.uid()) = user_id and (select public.has_runner_access()));

create table if not exists public.race_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  race_date date not null,
  name text not null,
  distance_meters numeric(10, 2) not null check (distance_meters > 0),
  time_seconds numeric(10, 2) not null check (time_seconds > 0),
  created_at timestamptz not null default now()
);

create index if not exists race_results_user_date_idx
  on public.race_results (user_id, race_date desc);

alter table public.race_results enable row level security;
grant select, insert, update, delete on table public.race_results to authenticated;

drop policy if exists "Runners can read their own races" on public.race_results;
create policy "Runners can read their own races" on public.race_results
  for select to authenticated using ((select auth.uid()) = user_id and (select public.has_runner_access()));

drop policy if exists "Runners can add their own races" on public.race_results;
create policy "Runners can add their own races" on public.race_results
  for insert to authenticated with check ((select auth.uid()) = user_id and (select public.has_runner_access()));

drop policy if exists "Runners can update their own races" on public.race_results;
create policy "Runners can update their own races" on public.race_results
  for update to authenticated using ((select auth.uid()) = user_id and (select public.has_runner_access()))
  with check ((select auth.uid()) = user_id and (select public.has_runner_access()));

drop policy if exists "Runners can delete their own races" on public.race_results;
create policy "Runners can delete their own races" on public.race_results
  for delete to authenticated using ((select auth.uid()) = user_id and (select public.has_runner_access()));

drop function if exists public.coach_list_users();
create function public.coach_list_users()
returns table (id uuid, email text, created_at timestamptz, is_coach boolean, is_approved boolean, email_confirmed boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select public.is_coach()) then
    raise exception 'Coach access required' using errcode = '42501';
  end if;

  return query
    select account.id, account.email::text, account.created_at,
      exists (select 1 from public.coach_accounts coaches where coaches.user_id = account.id),
      exists (select 1 from public.runner_access access where access.user_id = account.id),
      account.email_confirmed_at is not null
    from auth.users account
    order by account.created_at desc, account.id;
end;
$$;

revoke all on function public.coach_list_users() from public, anon, authenticated;
grant execute on function public.coach_list_users() to authenticated;

drop policy if exists "Coaches can read workouts" on public.workouts;
create policy "Coaches can read workouts" on public.workouts
  for select to authenticated using ((select public.is_coach()));

drop policy if exists "Coaches can read race results" on public.race_results;
create policy "Coaches can read race results" on public.race_results
  for select to authenticated using ((select public.is_coach()));

drop policy if exists "Coaches can read season settings" on public.season_settings;
create policy "Coaches can read season settings" on public.season_settings
  for select to authenticated using ((select public.is_coach()));