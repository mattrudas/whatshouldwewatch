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

-- Shared lists ("Together", /together): a watchlist a few friends keep together. Run this part once (safe to re-run).
-- Someone makes a list and shares its invite link (/together?join=<code>); anyone signed in who opens it joins.
-- Only members can see a list, its members and its titles. Any member can add or remove titles.
create table if not exists public.lists (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  join_code text not null unique default substr(md5(random()::text || clock_timestamp()::text), 1, 12),
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.list_members (
  list_id uuid not null references public.lists (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text,                            -- first name, shown next to what they added
  joined_at timestamptz not null default now(),
  primary key (list_id, user_id)
);
create index if not exists list_members_user on public.list_members (user_id);
create table if not exists public.list_items (
  list_id uuid not null references public.lists (id) on delete cascade,
  title_id text not null,               -- 'movie/123' or 'tv/456' (TMDB)
  title text not null,
  poster text,
  added_by uuid references auth.users (id) on delete set null,
  added_by_name text,
  created_at timestamptz not null default now(),
  primary key (list_id, title_id)
);

-- Membership check used by the row rules (security definer, so it can read list_members without the rules looping).
create or replace function public.is_list_member(l uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from list_members where list_id = l and user_id = auth.uid())
$$;
-- The signed-in user's first name, from their Google profile.
create or replace function public.my_first_name()
returns text language sql security definer stable set search_path = public as $$
  select nullif(split_part(coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', split_part(u.email, '@', 1)), ' ', 1), '')
  from auth.users u where u.id = auth.uid()
$$;

alter table public.lists enable row level security;
alter table public.list_members enable row level security;
alter table public.list_items enable row level security;

drop policy if exists "members read list" on public.lists;
create policy "members read list" on public.lists for select using (public.is_list_member(id));
drop policy if exists "members rename list" on public.lists;
create policy "members rename list" on public.lists for update using (public.is_list_member(id)) with check (public.is_list_member(id));
drop policy if exists "creator deletes list" on public.lists;
create policy "creator deletes list" on public.lists for delete using (created_by = auth.uid());

drop policy if exists "members read members" on public.list_members;
create policy "members read members" on public.list_members for select using (public.is_list_member(list_id));
drop policy if exists "leave a list" on public.list_members;
create policy "leave a list" on public.list_members for delete using (user_id = auth.uid());

drop policy if exists "members read items" on public.list_items;
create policy "members read items" on public.list_items for select using (public.is_list_member(list_id));
drop policy if exists "members add items" on public.list_items;
create policy "members add items" on public.list_items for insert with check (public.is_list_member(list_id) and added_by = auth.uid());
drop policy if exists "members remove items" on public.list_items;
create policy "members remove items" on public.list_items for delete using (public.is_list_member(list_id));

-- Make a list (and join it as its first member). Returns the new list's id.
create or replace function public.create_list(list_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare lid uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into lists (name, created_by) values (left(trim(list_name), 60), auth.uid()) returning id into lid;
  insert into list_members (list_id, user_id, name) values (lid, auth.uid(), my_first_name());
  return lid;
end $$;
-- Join with an invite code. Returns the list's id (null if the code is wrong).
create or replace function public.join_list(code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare lid uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select id into lid from lists where join_code = code;
  if lid is null then return null; end if;
  insert into list_members (list_id, user_id, name) values (lid, auth.uid(), my_first_name()) on conflict do nothing;
  return lid;
end $$;

grant select, update, delete on public.lists to authenticated;
grant select, delete on public.list_members to authenticated;
grant select, insert, delete on public.list_items to authenticated;
revoke execute on function public.create_list(text), public.join_list(text), public.is_list_member(uuid), public.my_first_name() from public, anon;
grant execute on function public.create_list(text), public.join_list(text), public.is_list_member(uuid), public.my_first_name() to authenticated;
-- Invite previews: what an invite link shows before someone joins (list name, members' first names,
-- how many titles, newest posters). Anyone holding a valid invite code can join anyway, so this is safe
-- to show them. Returns null for a wrong code. Run once (safe to re-run).
create or replace function public.list_preview(code text)
returns json language sql security definer stable set search_path = public as $$
  select json_build_object(
    'name', l.name,
    'members', (select coalesce(json_agg(m.name order by m.joined_at), '[]'::json) from list_members m where m.list_id = l.id and m.name is not null),
    'count', (select count(*) from list_items i where i.list_id = l.id),
    'posters', (select coalesce(json_agg(x.poster), '[]'::json) from (select poster from list_items i where i.list_id = l.id and poster is not null order by created_at desc limit 12) x)
  )
  from lists l where l.join_code = code
$$;
revoke execute on function public.list_preview(text) from public;
grant execute on function public.list_preview(text) to anon, authenticated;
-- Full streaming libraries, for search ("cozy mysteries on Hulu"): every title on each service's US subscription
-- catalog, refreshed by the daily walk. last_seen is the last day the walk found it there, so search can leave out
-- titles that have left. Public data: anyone can read it, only the server (service role key) writes it.
-- Run once (safe to re-run).
create table if not exists public.catalog_titles (
  svc text not null,
  id text not null,                     -- 'movie/123' or 'tv/456' (TMDB)
  ty text not null,
  t text not null,
  y text,
  poster text,
  backdrop text,
  g text[] not null default '{}',       -- the site's genres (Comedy, Thriller, Holiday, Korean…)
  pop integer not null default 0,
  votes integer not null default 0,
  last_seen date not null,
  primary key (svc, id)
);
create index if not exists catalog_titles_g on public.catalog_titles using gin (g);
create index if not exists catalog_titles_rank on public.catalog_titles (last_seen, pop desc);

alter table public.catalog_titles enable row level security;
drop policy if exists "anyone can read catalog titles" on public.catalog_titles;
create policy "anyone can read catalog titles" on public.catalog_titles for select using (true);
grant select on public.catalog_titles to anon, authenticated;

-- The daily walk writes with the service role key. Newer Supabase projects don't grant new tables to it by
-- default, so grant both tables it writes explicitly.
grant select, insert, update, delete on public.catalog_titles to service_role;
grant select, insert, update, delete on public.arrivals to service_role;
