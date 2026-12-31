-- FlapMaps Phase 1 Database Schema
-- Paste this entire file into Supabase -> SQL Editor -> New Query -> Run

-- 1. Modular Aircraft Profiles ("My Hangar")
create table if not exists public.aircraft_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  name text not null,
  category text not null check (category in ('part103_ultralight', 'paramotor', 'helicopter', 'lsa_mosaic', 'ga_part91')),
  engine_type text not null check (engine_type in ('2stroke', '4stroke', 'turbine', 'electric')),
  fuel_type text not null check (fuel_type in ('mogas_e0', '100ll', 'jet_a', 'electric')),
  oil_mix_ratio int,
  main_tank_gal numeric(6,2) not null default 5.0,
  aux_tank_gal numeric(6,2) not null default 0.0,
  unusable_fuel_gal numeric(5,2) not null default 0.3,
  reserve_minutes int not null default 30,
  wingspan_ft numeric(6,2),
  rotor_diameter_ft numeric(6,2),
  canopy_area_m2 numeric(6,2),
  has_winglets boolean not null default false,
  drag_class text not null default 'open_frame' check (drag_class in ('open_frame', 'strut_high_wing', 'sleek_composite', 'rotorcraft')),
  gross_weight_lbs numeric(7,2) not null default 450,
  cruise_speed_kts numeric(6,2) not null default 45,
  cruise_gph numeric(6,2) not null default 2.5,
  glide_ratio numeric(5,2) not null default 8.0,
  has_3mi_strobe boolean not null default false,
  has_radio_transponder boolean not null default false,
  night_vfr_capable boolean not null default false,
  max_wind_kts numeric(5,2) not null default 12,
  max_gust_spread_kts numeric(5,2) not null default 6,
  cursor_icon text not null default 'ultralight',
  cursor_color text not null default '#f5b700',
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);

-- 2. Waze-Style Community Pilot Pins
create table if not exists public.pilot_pins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  lat double precision not null,
  lon double precision not null,
  pin_type text not null check (pin_type in (
    'rotor_turbulence', 'muddy_strip', 'pump_down', 'wildlife_birds',
    'unmarked_wires', 'friendly_strip', 'nearby_mogas', 'good_thermals'
  )),
  title text not null,
  notes text,
  is_persistent boolean not null default false,
  expires_at timestamptz,
  upvotes int not null default 0,
  flag_count int not null default 0,
  created_at timestamptz not null default now()
);

-- 3. Auto-Learn Fuel Calibration Logs
create table if not exists public.refuel_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  aircraft_id uuid references public.aircraft_profiles(id) on delete cascade not null,
  flight_minutes numeric(7,2) not null,
  gallons_added numeric(6,2) not null,
  measured_gph numeric(6,2) generated always as (
    case when flight_minutes > 0 then round((gallons_added / (flight_minutes / 60.0))::numeric, 2) else 0 end
  ) stored,
  created_at timestamptz not null default now()
);

-- Row Level Security
alter table public.aircraft_profiles enable row level security;
alter table public.pilot_pins enable row level security;
alter table public.refuel_logs enable row level security;

drop policy if exists "Users manage own aircraft" on public.aircraft_profiles;
create policy "Users manage own aircraft" on public.aircraft_profiles
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Anyone can view active non-flagged pins" on public.pilot_pins;
create policy "Anyone can view active non-flagged pins" on public.pilot_pins
  for select using (flag_count < 3 and (is_persistent = true or expires_at > now()));

drop policy if exists "Anyone can drop community pins for MVP" on public.pilot_pins;
create policy "Anyone can drop community pins for MVP" on public.pilot_pins
  for insert with check (true);

drop policy if exists "Users manage own refuel logs" on public.refuel_logs;
create policy "Users manage own refuel logs" on public.refuel_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
