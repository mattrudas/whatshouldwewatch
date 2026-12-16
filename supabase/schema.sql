-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- One row per signed-in user, holding the streaming services they picked.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  name text,
  services text[] not null default '{}',
  email_opt_in boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Each user can read and change only their own row.
drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles for select using (auth.uid() = id);
drop policy if exists "update own profile" on public.profiles;
create policy "update own profile" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
drop policy if exists "insert own profile" on public.profiles;
create policy "insert own profile" on public.profiles for insert with check (auth.uid() = id);

-- Create the row automatically the first time someone signs in.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Watchlist and ratings: one row per user per title. Run this part once too (safe to re-run).
-- status: 'watchlist' (want to watch), 'loved' or 'disliked' (watched it; rating it takes it off the watchlist).
-- The title's name and poster are kept with the row so the watchlist page can draw without asking TMDB.
create table if not exists public.library (
  user_id uuid not null references auth.users (id) on delete cascade,
  title_id text not null,               -- 'movie/123' or 'tv/456' (TMDB)
  status text not null check (status in ('watchlist', 'loved', 'disliked')),
  title text not null,
  poster text,
  updated_at timestamptz not null default now(),
  primary key (user_id, title_id)
);

alter table public.library enable row level security;

drop policy if exists "read own library" on public.library;
create policy "read own library" on public.library for select using (auth.uid() = user_id);
drop policy if exists "add to own library" on public.library;
create policy "add to own library" on public.library for insert with check (auth.uid() = user_id);
drop policy if exists "change own library" on public.library;
create policy "change own library" on public.library for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "remove from own library" on public.library;
create policy "remove from own library" on public.library for delete using (auth.uid() = user_id);

-- History of every watchlist and rating change, for recommendations. Rows are only ever added:
-- `library` says where each title stands now; this says how it got there (including things later undone).
-- action: 'watchlist', 'loved', 'disliked' or 'removed'. source: 'title' (title page) or 'card' (a card's ⋯ menu).
create table if not exists public.library_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title_id text not null,
  action text not null check (action in ('watchlist', 'loved', 'disliked', 'removed')),
  prev_status text,
  source text,
  path text,
  created_at timestamptz not null default now()
);
create index if not exists library_events_user on public.library_events (user_id, created_at desc);

alter table public.library_events enable row level security;

drop policy if exists "read own events" on public.library_events;
create policy "read own events" on public.library_events for select using (auth.uid() = user_id);
drop policy if exists "log own events" on public.library_events;
create policy "log own events" on public.library_events for insert with check (auth.uid() = user_id);

-- Let signed-in users reach these tables through the site at all. Supabase projects created after
-- May 30, 2026 no longer grant new tables to the API automatically. The row rules above still decide
-- which rows each person sees; nothing is granted to signed-out (anon) visitors.
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.library to authenticated;
grant select, insert on public.library_events to authenticated;

-- New arrivals on each streaming service (filled by the daily catalog walk, read by the "New this week" pages).
-- One row per title per service; first_seen is the day it was first seen there. Baseline rows are what each
-- service already had when the walk started, so they're never shown as new. Public data: anyone can read it,
-- only the server (service role key) writes it.
create table if not exists public.arrivals (
  svc text not null,
  id text not null,                     -- 'movie/123' or 'tv/456' (TMDB)
  ty text not null,
  first_seen date not null,
  baseline boolean not null default false,
  t text not null,
  y text,
  poster text,
  backdrop text,
  ov text,
  pop integer not null default 0,
  votes integer not null default 0,
  primary key (svc, id)
);
create index if not exists arrivals_day on public.arrivals (first_seen) where not baseline;

alter table public.arrivals enable row level security;
drop policy if exists "anyone can read arrivals" on public.arrivals;
create policy "anyone can read arrivals" on public.arrivals for select using (true);
grant select on public.arrivals to anon, authenticated;
