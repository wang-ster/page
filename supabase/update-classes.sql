-- =====================================================================
-- SOC COMMAND — update: multiple classes
-- Run once in Supabase → SQL Editor (after all the earlier update files).
-- Safe to run again.
--
-- • classes + class_members (a student can be in more than one class;
--   each class has its own student order)
-- • Character Chart grades, chat channels and announcements are per class
-- • labs can be assigned to some classes (no assignment = every class)
-- • your existing students and data move into a first class called "My Class"
-- =====================================================================

-- ---------- classes and who is in them ----------
create table if not exists public.classes (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(btrim(name)) between 1 and 60),
  sort          int  not null default 0,
  chat_enabled  boolean not null default true,
  chat_slow     int  not null default 3 check (chat_slow between 0 and 300),
  created_at    timestamptz not null default now()
);
create table if not exists public.class_members (
  class_id    uuid references public.classes on delete cascade,
  user_id     uuid references public.profiles on delete cascade,
  sort_order  int,
  primary key (class_id, user_id)
);
create index if not exists class_members_user on public.class_members (user_id);

-- labs limited to certain classes (a lab with no rows here is for every class)
create table if not exists public.lab_classes (
  lab_id    uuid references public.labs on delete cascade,
  class_id  uuid references public.classes on delete cascade,
  primary key (lab_id, class_id)
);

-- ---------- helpers ----------
create or replace function public.in_class(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from class_members where class_id = cid and user_id = auth.uid());
$$;
-- is this lab meant for this person?
create or replace function public.lab_for(p_lab uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from lab_classes where lab_id = p_lab)
      or exists (select 1 from lab_classes lc join class_members cm on cm.class_id = lc.class_id
                  where lc.lab_id = p_lab and cm.user_id = p_user);
$$;

-- ---------- move existing students into a first class ----------
do $$
declare cid uuid;
begin
  if not exists (select 1 from classes) then
    insert into classes (name, sort) values ('My Class', 1) returning id into cid;
    insert into class_members (class_id, user_id, sort_order)
      select cid, p.id, (to_jsonb(p) ->> 'sort_order')::int from profiles p where p.role = 'analyst';
  end if;
end $$;

-- ---------- per-class Character Chart ----------
alter table public.character_events add column if not exists class_id uuid references public.classes on delete cascade;
alter table public.character_days   add column if not exists class_id uuid references public.classes on delete cascade;
update public.character_events set class_id = (select id from classes order by sort, created_at limit 1) where class_id is null;
update public.character_days   set class_id = (select id from classes order by sort, created_at limit 1) where class_id is null;
alter table public.character_events alter column class_id set not null;
alter table public.character_days   alter column class_id set not null;
do $$
begin
  if not exists (
    select 1 from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
     where i.indrelid = 'public.character_days'::regclass and i.indisprimary and a.attname = 'class_id') then
    alter table public.character_days drop constraint character_days_pkey;
    alter table public.character_days add primary key (user_id, day, class_id);
  end if;
end $$;
create index if not exists character_events_class_day on public.character_events (class_id, day);

-- ---------- per-class chat ----------
alter table public.chat_messages add column if not exists class_id uuid references public.classes on delete cascade;
update public.chat_messages set class_id = (select id from classes order by sort, created_at limit 1) where class_id is null;
alter table public.chat_messages alter column class_id set not null;
create index if not exists chat_messages_class_time on public.chat_messages (class_id, created_at desc);

drop function if exists public.chat_send(text);
create or replace function public.chat_send(p_body text, p_class uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me profiles; cl classes; cs chat_settings; b text := btrim(coalesce(p_body, '')); w text; last_at timestamptz;
begin
  select * into me from profiles where id = auth.uid();
  if not found or me.role not in ('ciso', 'analyst') then raise exception 'not allowed'; end if;
  select * into cl from classes where id = p_class;
  if not found then raise exception 'No such class.'; end if;
  select * into cs from chat_settings where id = 1;
  if me.role <> 'ciso' then
    if not in_class(p_class) then raise exception 'You are not in this class.'; end if;
    if not cl.chat_enabled then raise exception 'Chat is closed right now.'; end if;
    if me.chat_muted then raise exception 'You have been muted by your CISO.'; end if;
    select max(created_at) into last_at from chat_messages where user_id = me.id and class_id = p_class;
    if cl.chat_slow > 0 and last_at is not null and last_at > now() - make_interval(secs => cl.chat_slow) then
      raise exception 'Slow mode: wait % seconds between messages.', cl.chat_slow;
    end if;
  end if;
  if b = '' then raise exception 'Message is empty.'; end if;
  if char_length(b) > 500 then raise exception 'Messages are limited to 500 characters.'; end if;
  foreach w in array coalesce(cs.blocked, '{}') loop
    w := lower(regexp_replace(w, '[^a-zA-Z0-9]', '', 'g'));
    if w <> '' then b := regexp_replace(b, '\m' || w || '\w*', repeat('*', length(w)), 'gi'); end if;
  end loop;
  insert into chat_messages (user_id, author, author_role, body, class_id)
  values (me.id, coalesce(nullif(btrim(me.display_name), ''), me.username), me.role, b, p_class);
end $$;
revoke execute on function public.chat_send(text, uuid) from public, anon;
grant  execute on function public.chat_send(text, uuid) to authenticated;

drop policy if exists chat_read on public.chat_messages;
create policy chat_read on public.chat_messages for select to authenticated
  using ((in_class(class_id) and not deleted) or is_ciso());

-- ---------- per-class announcements (no class = everyone) ----------
alter table public.announcements add column if not exists class_id uuid references public.classes on delete cascade;
drop policy if exists ann_read on public.announcements;
create policy ann_read on public.announcements for select to authenticated
  using (is_member() and (class_id is null or in_class(class_id)));

-- ---------- labs only for their classes ----------
drop policy if exists labs_read on public.labs;
create policy labs_read on public.labs for select to authenticated
  using ((published and is_member() and lab_for(id, auth.uid())) or is_ciso());

create or replace function public.submit_lab(p_lab uuid, p_score numeric default null,
                                             p_max numeric default null, p_data jsonb default null) returns text
language plpgsql security definer set search_path = public as $$
declare c completions;
begin
  if not is_member() then raise exception 'not allowed'; end if;
  if not exists (select 1 from labs where id = p_lab and published) or not lab_for(p_lab, auth.uid()) then
    raise exception 'This lab is not available.';
  end if;
  select * into c from completions where user_id = auth.uid() and lab_id = p_lab;
  if found and not c.unlocked then
    raise exception 'You already submitted this lab. Ask your CISO to unlock it if you need to resubmit.';
  end if;
  insert into completions (user_id, lab_id, score, max_score, data)
  values (auth.uid(), p_lab, p_score, p_max, p_data)
  on conflict (user_id, lab_id) do update
    set score = excluded.score, max_score = excluded.max_score, data = excluded.data,
        submitted_at = now(), unlocked = false, graded_at = null;
  return 'submitted';
end $$;

-- the LABS bar counts only labs meant for that student
create or replace function public.wallet(uid uuid default auth.uid()) returns json
language plpgsql stable security definer set search_path = public as $$
declare
  p profiles; cur levels; nxt levels;
  v_xp int; v_cleared int; v_total int; v_earned int; v_spent_c int; v_spent_d int;
begin
  if uid is null or (uid <> auth.uid() and not is_ciso()) then
    raise exception 'not allowed';
  end if;
  select * into p from profiles where id = uid;
  if not found then raise exception 'no profile'; end if;

  select coalesce(sum(l.xp), 0), count(*) filter (where l.published and lab_for(l.id, uid))
    into v_xp, v_cleared
    from completions c join labs l on l.id = c.lab_id
   where c.user_id = uid;
  v_xp := v_xp + p.bonus_xp;

  select * into cur from levels where xp <= v_xp order by xp desc limit 1;
  select * into nxt from levels where xp >  v_xp order by xp asc  limit 1;
  select coalesce(sum(coins), 0) + p.bonus_coins into v_earned from levels where xp <= v_xp;
  select coalesce(sum(cost) filter (where currency = 'coins'), 0),
         coalesce(sum(cost) filter (where currency = 'diamonds'), 0)
    into v_spent_c, v_spent_d
    from requisitions where user_id = uid and status <> 'denied';
  select count(*) into v_total from labs l where l.published and (p.role = 'ciso' or lab_for(l.id, uid));

  return json_build_object(
    'id', uid, 'username', p.username, 'display_name', p.display_name, 'role', p.role,
    'xp', v_xp, 'level', coalesce(cur.level, 1), 'rank', coalesce(cur.rank, 'Recruit'),
    'cur_xp', coalesce(cur.xp, 0), 'next_xp', nxt.xp, 'next_level', nxt.level, 'next_coins', nxt.coins,
    'coins', v_earned - v_spent_c, 'diamonds', p.diamonds - v_spent_d,
    'bonus_xp', p.bonus_xp, 'bonus_coins', p.bonus_coins, 'diamonds_awarded', p.diamonds,
    'cleared', v_cleared, 'total_labs', v_total);
end $$;

-- per-class student order (the CISO saves the order of one class)
create or replace function public.ciso_set_class_order(p_class uuid, p_ids uuid[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_ciso() then raise exception 'CISO clearance required.'; end if;
  update class_members m set sort_order = x.ord
    from unnest(p_ids) with ordinality as x(id, ord)
   where m.class_id = p_class and m.user_id = x.id;
end $$;
revoke execute on function public.ciso_set_class_order(uuid, uuid[]) from public, anon;
grant  execute on function public.ciso_set_class_order(uuid, uuid[]) to authenticated;

-- ---------- who can see/change classes ----------
alter table public.classes       enable row level security;
alter table public.class_members enable row level security;
alter table public.lab_classes   enable row level security;
drop policy if exists classes_read  on public.classes;
drop policy if exists classes_ciso  on public.classes;
drop policy if exists members_read  on public.class_members;
drop policy if exists members_ciso  on public.class_members;
drop policy if exists labcls_read   on public.lab_classes;
drop policy if exists labcls_ciso   on public.lab_classes;
create policy classes_read on public.classes       for select to authenticated using (in_class(id) or is_ciso());
create policy classes_ciso on public.classes       for all    to authenticated using (is_ciso()) with check (is_ciso());
create policy members_read on public.class_members for select to authenticated using (user_id = auth.uid() or is_ciso());
create policy members_ciso on public.class_members for all    to authenticated using (is_ciso()) with check (is_ciso());
create policy labcls_read  on public.lab_classes   for select to authenticated using (is_member());
create policy labcls_ciso  on public.lab_classes   for all    to authenticated using (is_ciso()) with check (is_ciso());

grant select, insert, update, delete on public.classes, public.class_members, public.lab_classes to authenticated;
grant all on public.classes, public.class_members, public.lab_classes to service_role;
revoke all on public.classes, public.class_members, public.lab_classes from anon;
