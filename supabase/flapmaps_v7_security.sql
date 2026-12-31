-- FlapMaps v7 — Supabase Schema, Row Level Security (RLS), & Rate-Limiting Setup
-- Run once inside Supabase Dashboard -> SQL Editor

-- 1. Pilot Pins (ensure columns & hardened RLS — no anonymous UPDATE or DELETE)
create table if not exists public.pilot_pins (
  id uuid primary key default gen_random_uuid(),
  lat double precision not null,
  lon double precision not null,
  pin_type text not null,
  title text not null,
  notes text default '',
  is_persistent boolean default false,
  expires_at timestamptz not null default (now() + interval '6 hours'),
  created_at timestamptz not null default now()
);

alter table public.pilot_pins enable row level security;

drop policy if exists "Public read active pilot pins" on public.pilot_pins;
drop policy if exists "Public insert pilot pins rate limited" on public.pilot_pins;

create policy "Public read active pilot pins"
  on public.pilot_pins
  for select
  using (is_persistent = true or expires_at > now());

create policy "Public insert pilot pins rate limited"
  on public.pilot_pins
  for insert
  with check (
    is_persistent = false
    and pin_type in ('rotor_turbulence', 'low_vis', 'nearby_mogas', 'landing_field', 'traffic_hazard')
    and char_length(title) between 3 and 120
    and char_length(coalesce(notes, '')) <= 400
    and title !~ '[<>]'
    and coalesce(notes, '') !~ '[<>]'
    and lat between -90 and 90
    and lon between -180 and 180
  );

create or replace function public.flapmaps_guard_pin_rate()
returns trigger
language plpgsql
security definer
as $$
declare
  recent_count integer;
begin
  select count(*) into recent_count
  from public.pilot_pins
  where created_at > now() - interval '1 minute';

  if recent_count >= 20 then
    raise exception 'Pilot pin rate limit exceeded — please wait a moment and try again.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_flapmaps_guard_pin_rate on public.pilot_pins;
create trigger trg_flapmaps_guard_pin_rate
  before insert on public.pilot_pins
  for each row execute function public.flapmaps_guard_pin_rate();

-- 2. Community Pin Moderation Reports
create table if not exists public.pin_reports (
  id uuid primary key default gen_random_uuid(),
  pin_id text not null,
  pin_title text,
  reason text not null,
  details text default '',
  reporter_device_id text,
  created_at timestamptz not null default now()
);

alter table public.pin_reports enable row level security;

drop policy if exists "Allow anonymous insert pin reports" on public.pin_reports;
create policy "Allow anonymous insert pin reports"
  on public.pin_reports
  for insert
  with check (char_length(reason) between 2 and 80 and char_length(coalesce(details, '')) <= 400);

-- 3. Clickwrap Terms of Service Acceptance Log
create table if not exists public.terms_acceptances (
  id uuid primary key default gen_random_uuid(),
  device_id text not null,
  terms_version text not null,
  accepted_at timestamptz not null default now(),
  user_agent text
);

alter table public.terms_acceptances enable row level security;

drop policy if exists "Allow anonymous insert terms acceptances" on public.terms_acceptances;
create policy "Allow anonymous insert terms acceptances"
  on public.terms_acceptances
  for insert
  with check (char_length(device_id) >= 6 and char_length(terms_version) >= 2);

-- 4. In-App Bad Data / Bug Reports
create table if not exists public.bug_reports (
  id uuid primary key default gen_random_uuid(),
  category text not null,
  description text not null,
  lat double precision,
  lon double precision,
  aircraft_name text,
  app_version text default 'v7',
  created_at timestamptz not null default now()
);

alter table public.bug_reports enable row level security;

drop policy if exists "Allow anonymous insert bug reports" on public.bug_reports;
create policy "Allow anonymous insert bug reports"
  on public.bug_reports
  for insert
  with check (char_length(description) between 5 and 1500);
