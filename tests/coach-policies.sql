\set ON_ERROR_STOP on

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key, email text, created_at timestamptz not null default now(), email_confirmed_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;

\ir ../supabase-schema.sql
\ir ../supabase-schema.sql

begin;
insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'coach@example.test'),
  ('22222222-2222-4222-8222-222222222222', 'runner@example.test'),
  ('33333333-3333-4333-8333-333333333333', 'other@example.test');
insert into public.coach_accounts (user_id) values ('11111111-1111-4111-8111-111111111111');
insert into public.runner_access (user_id, approved_by) values
  ('22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111');
insert into public.workouts (user_id, workout_date, description) values
  ('22222222-2222-4222-8222-222222222222', '2026-04-15', 'Runner workout'),
  ('33333333-3333-4333-8333-333333333333', '2026-04-16', 'Other workout');
insert into public.race_results (user_id, race_date, name, distance_meters, time_seconds) values
  ('22222222-2222-4222-8222-222222222222', '2026-04-15', 'Race', 5000, 1200),
  ('33333333-3333-4333-8333-333333333333', '2026-04-16', 'Other race', 5000, 1300);
insert into public.season_settings (user_id, season_start, season_end) values
  ('22222222-2222-4222-8222-222222222222', '2026-01-01', '2026-12-31'),
  ('33333333-3333-4333-8333-333333333333', '2026-01-01', '2026-12-31');

\ir ../supabase-schema.sql

set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', true);
do $$
declare affected integer;
begin
  if public.has_runner_access() then raise exception 'Pending runner incorrectly has access'; end if;
  if (select count(*) from public.workouts) <> 0 then raise exception 'Pending runner can see workouts'; end if;
  if (select count(*) from public.race_results) <> 0 then raise exception 'Pending runner can see races'; end if;
  if (select count(*) from public.season_settings) <> 0 then raise exception 'Pending runner can see season settings'; end if;
  begin
    insert into public.runner_access (user_id) values (auth.uid());
    raise exception 'Pending runner can approve themselves';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.workouts (user_id, workout_date, description) values (auth.uid(), '2026-04-15', 'Pending workout');
    raise exception 'Pending runner can create workouts';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.race_results (user_id, race_date, name, distance_meters, time_seconds)
      values (auth.uid(), '2026-04-15', 'Pending race', 5000, 1200);
    raise exception 'Pending runner can create races';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.season_settings (user_id, season_start, season_end)
      values (auth.uid(), '2025-01-01', '2025-12-31');
    raise exception 'Pending runner can create season settings';
  exception when insufficient_privilege then null;
  end;
  delete from public.workouts where user_id = auth.uid();
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Pending runner can delete workouts'; end if;
end;
$$;

reset role;
set local role service_role;
insert into public.runner_access (user_id, approved_by)
  values ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111')
  on conflict (user_id) do nothing;
set local role authenticated;
do $$
begin
  if not public.has_runner_access() then raise exception 'Approved runner still lacks access'; end if;
  if (select count(*) from public.workouts) <> 1 then raise exception 'Approval did not restore existing workouts'; end if;
end;
$$;

reset role;
update auth.users set email_confirmed_at = null where id = '33333333-3333-4333-8333-333333333333';
set local role authenticated;
do $$
begin
  if public.has_runner_access() then raise exception 'Unconfirmed runner incorrectly has access'; end if;
end;
$$;
reset role;
update auth.users set email_confirmed_at = now() where id = '33333333-3333-4333-8333-333333333333';
set local role authenticated;

select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$
begin
  if public.is_coach() then raise exception 'Runner incorrectly has coach access'; end if;
  if not public.has_runner_access() then raise exception 'Approved runner lacks access'; end if;
  if (select count(*) from public.workouts) <> 1 then raise exception 'Runner workout visibility is incorrect'; end if;
  if (select count(*) from public.race_results) <> 1 then raise exception 'Runner race visibility is incorrect'; end if;
  if (select count(*) from public.season_settings) <> 1 then raise exception 'Runner season visibility is incorrect'; end if;
  begin
    perform * from public.coach_list_users();
    raise exception 'Runner can list all users';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.coach_accounts (user_id) values (auth.uid());
    raise exception 'Runner can grant coach access';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.workouts (user_id, workout_date, description)
      values ('33333333-3333-4333-8333-333333333333', '2026-04-15', 'Impersonated workout');
    raise exception 'Runner can add another runner’s workout';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.race_results (user_id, race_date, name, distance_meters, time_seconds)
      values ('33333333-3333-4333-8333-333333333333', '2026-04-15', 'Impersonated race', 5000, 1200);
    raise exception 'Runner can add another runner’s race';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
do $$
declare affected integer;
begin
  if not public.is_coach() then raise exception 'Coach access not recognized'; end if;
  if not public.has_runner_access() then raise exception 'Coach lacks runner access'; end if;
  if (select count(*) from public.coach_list_users()) <> 3 then raise exception 'Coach user list is incomplete'; end if;
  if (select count(*) from public.workouts) <> 2 then raise exception 'Coach workout visibility is incorrect'; end if;
  if (select count(*) from public.race_results) <> 2 then raise exception 'Coach race visibility is incorrect'; end if;
  if (select count(*) from public.season_settings) <> 2 then raise exception 'Coach season visibility is incorrect'; end if;
  update public.workouts set description = 'Changed' where user_id = '22222222-2222-4222-8222-222222222222';
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Coach can edit another runner’s workout'; end if;
  delete from public.workouts where user_id = '22222222-2222-4222-8222-222222222222';
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Coach can delete another runner’s workout directly'; end if;
  update public.race_results set name = 'Changed' where user_id = '22222222-2222-4222-8222-222222222222';
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Coach can edit another runner’s race'; end if;
  update public.season_settings set season_end = '2027-01-01' where user_id = '22222222-2222-4222-8222-222222222222';
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Coach can edit another runner’s season'; end if;
  begin
    insert into public.coach_accounts (user_id) values ('33333333-3333-4333-8333-333333333333');
    raise exception 'Coach can grant coach privileges through the client';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
do $$
begin
  if has_function_privilege('anon', 'public.is_coach()', 'execute') then raise exception 'Anonymous users can check coach status'; end if;
  if has_function_privilege('anon', 'public.coach_list_users()', 'execute') then raise exception 'Anonymous users can list accounts'; end if;
end;
$$;
delete from auth.users where id = '22222222-2222-4222-8222-222222222222';
do $$
begin
  if exists (select 1 from public.workouts where user_id = '22222222-2222-4222-8222-222222222222') or
     exists (select 1 from public.race_results where user_id = '22222222-2222-4222-8222-222222222222') or
      exists (select 1 from public.season_settings where user_id = '22222222-2222-4222-8222-222222222222') or
      exists (select 1 from public.runner_access where user_id = '22222222-2222-4222-8222-222222222222') then
    raise exception 'Deleting a user did not remove all associated records';
  end if;
end;
$$;
rollback;