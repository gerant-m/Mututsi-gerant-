-- Agasobanuye Stream — Supabase Database Schema
-- Run this in Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)

create extension if not exists pgcrypto;

create table if not exists public.movies (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) >= 1),
  translator text not null check (char_length(trim(translator)) >= 1),
  category text not null check (category in ('Action', 'Comedy', 'Drama', 'Sci-Fi', 'Series')),
  release_year integer not null check (release_year >= 1950 and release_year <= 2100),
  poster_url text not null,
  video_embed_url text not null,
  description text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists movies_created_at_idx on public.movies (created_at desc);
create index if not exists movies_category_idx on public.movies (category);
create index if not exists movies_translator_idx on public.movies (translator);

alter table public.movies enable row level security;

-- Public read access for all visitors
drop policy if exists "Allow public read access on movies" on public.movies;
create policy "Allow public read access on movies"
  on public.movies
  for select
  to anon, authenticated
  using (true);

-- Recommended: Authenticated Supabase users (Admin) can insert, update, delete
drop policy if exists "Allow authenticated insert on movies" on public.movies;
create policy "Allow authenticated insert on movies"
  on public.movies
  for insert
  to authenticated
  with check (true);

drop policy if exists "Allow authenticated update on movies" on public.movies;
create policy "Allow authenticated update on movies"
  on public.movies
  for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Allow authenticated delete on movies" on public.movies;
create policy "Allow authenticated delete on movies"
  on public.movies
  for delete
  to authenticated
  using (true);

-- NOTE: If you want PIN-only admin writes without creating a Supabase Auth user,
-- you may enable anon write policies in Supabase SQL Editor instead, though
-- Supabase Auth (email/password) is strongly recommended for production security.
