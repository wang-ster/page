-- =====================================================================
-- SOC COMMAND — update: profile pictures
-- Run once in Supabase → SQL Editor. Safe to run again.
-- Pictures are small images (PNG/JPEG/WebP) stored as text.
-- Everyone in the class can see them; each person changes only their own;
-- the CISO can remove anyone's.
-- =====================================================================
create table if not exists public.avatars (
  user_id     uuid primary key references public.profiles on delete cascade,
  image       text not null
              check (char_length(image) < 150000 and image ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$'),
  updated_at  timestamptz not null default now()
);

alter table public.avatars enable row level security;
drop policy if exists av_read on public.avatars;
drop policy if exists av_own  on public.avatars;
drop policy if exists av_ciso on public.avatars;
create policy av_read on public.avatars for select to authenticated using (is_member());
create policy av_own  on public.avatars for all    to authenticated
  using (user_id = auth.uid() and is_member()) with check (user_id = auth.uid() and is_member());
create policy av_ciso on public.avatars for all    to authenticated using (is_ciso()) with check (is_ciso());

grant select, insert, update, delete on public.avatars to authenticated;
grant all on public.avatars to service_role;
revoke all on public.avatars from anon;
