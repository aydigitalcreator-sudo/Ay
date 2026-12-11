-- AY Digital: Follow button + Reviews. Run once in Supabase: SQL Editor > New query > paste > Run.
-- Run supabase-setup.sql first. Replace YOUR_EMAIL@example.com (1 place) with the owner email, all lowercase.

-- FOLLOWERS: visitors can only follow/unfollow through these functions
create table if not exists public.followers (
  visitor_id text primary key,
  created_at timestamptz default now()
);
alter table public.followers enable row level security;  -- no policies = no direct access

create or replace function public.follow_count() returns bigint
  language sql security definer set search_path = public
  as $$ select count(*) from public.followers $$;
create or replace function public.do_follow(vid text) returns void
  language sql security definer set search_path = public
  as $$ insert into public.followers (visitor_id) values (left(vid, 64)) on conflict do nothing $$;
create or replace function public.do_unfollow(vid text) returns void
  language sql security definer set search_path = public
  as $$ delete from public.followers where visitor_id = left(vid, 64) $$;
grant execute on function public.follow_count(), public.do_follow(text), public.do_unfollow(text) to anon, authenticated;

-- REVIEWS: anyone can read and post (length limited); only the owner can delete
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  item_type text not null check (item_type in ('games','work')),
  item_id text not null,
  name text not null default 'Visitor' check (char_length(name) <= 40),
  rating int not null check (rating between 1 and 5),
  body text not null check (char_length(body) between 1 and 400),
  created_at timestamptz default now()
);
alter table public.reviews enable row level security;

create policy "public read reviews" on public.reviews
  for select using (true);
create policy "public add reviews" on public.reviews
  for insert to anon, authenticated with check (true);
create policy "owner delete reviews" on public.reviews
  for delete to authenticated
  using (lower(auth.jwt() ->> 'email') = 'YOUR_EMAIL@example.com');
