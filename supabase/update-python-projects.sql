-- =====================================================================
-- SOC COMMAND — update: Python Lab saved projects
-- Run once in Supabase → SQL Editor. Safe to run again.
-- Each person saves their own Python projects (up to 100, 200,000 characters each).
-- Students can only see and change their own; the CISO can see everyone's.
-- =====================================================================
create table if not exists public.py_projects (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  code        text not null default '' check (char_length(code) <= 200000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index if not exists py_projects_name on public.py_projects (user_id, lower(btrim(name)));
create index if not exists py_projects_recent on public.py_projects (user_id, updated_at desc);

-- keeps names tidy, stamps updated_at, stops ownership changes and caps students at 100 projects
create or replace function public.py_projects_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.name := btrim(new.name);
  new.updated_at := now();
  if tg_op = 'UPDATE' then
    new.user_id := old.user_id;
    new.created_at := old.created_at;
  elsif not is_ciso() and (select count(*) from py_projects where user_id = new.user_id) >= 100 then
    raise exception 'You can save up to 100 projects. Delete one to make room.';
  end if;
  return new;
end $$;
drop trigger if exists py_projects_guard on public.py_projects;
create trigger py_projects_guard before insert or update on public.py_projects
  for each row execute function public.py_projects_guard();

alter table public.py_projects enable row level security;
drop policy if exists py_own  on public.py_projects;
drop policy if exists py_ciso on public.py_projects;
create policy py_own  on public.py_projects for all to authenticated
  using (user_id = auth.uid() and is_member()) with check (user_id = auth.uid() and is_member());
create policy py_ciso on public.py_projects for all to authenticated using (is_ciso()) with check (is_ciso());

grant select, insert, update, delete on public.py_projects to authenticated;
grant all on public.py_projects to service_role;
revoke all on public.py_projects from anon;
