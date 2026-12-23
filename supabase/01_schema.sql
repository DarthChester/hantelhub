-- =====================================================================
-- HomeGym – 01_schema.sql
-- Komplettes Datenbankschema für alle Phasen (Tabellen, RLS, GRANTs).
-- Im Supabase SQL Editor komplett einfügen und "Run" klicken.
-- Das Skript kann gefahrlos mehrfach ausgeführt werden.
-- =====================================================================

-- ---------- Hilfsfunktion: updated_at automatisch setzen ----------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- Profil & Einstellungen ----------
create table if not exists public.profiles (
  user_id                 uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  display_name            text,
  ceiling_height_cm       integer  not null default 220 check (ceiling_height_cm between 150 and 500),
  body_height_cm          integer  check (body_height_cm between 100 and 250),
  sessions_per_week       smallint not null default 2   check (sessions_per_week between 1 and 7),
  session_minutes         smallint not null default 40  check (session_minutes between 10 and 180),
  default_rest_seconds    integer  not null default 90  check (default_rest_seconds between 0 and 900),
  minimize_weight_changes boolean  not null default true,
  reminder_weekdays       smallint[] not null default '{}',   -- 1 = Mo … 7 = So
  reminder_time           time,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

-- ---------- Ausrüstung: Hantelstangen ----------
create table if not exists public.equipment_handles (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name             text not null default 'Kurzhantelstange',
  handle_type      text not null default 'kurzhantel'
                   check (handle_type in ('kurzhantel', 'langhantel', 'sz_stange', 'kettlebell_verstellbar')),
  handle_weight_kg numeric(5,2) not null default 0 check (handle_weight_kg >= 0),
  quantity         smallint not null default 1 check (quantity > 0),
  max_load_kg      numeric(6,2) check (max_load_kg > 0),
  sort_order       integer not null default 0,
  created_at       timestamptz not null default now()
);

-- ---------- Ausrüstung: Hantelscheiben (Gesamtanzahl je Gewicht) ----------
create table if not exists public.equipment_plates (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  weight_kg  numeric(5,2) not null check (weight_kg > 0),
  quantity   smallint not null check (quantity > 0),
  created_at timestamptz not null default now(),
  unique (user_id, weight_kg)
);

-- ---------- Ausrüstung: sonstige Geräte (Bank, Bänder, Stange …) ----------
create table if not exists public.equipment_items (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name         text not null,
  category     text not null default 'sonstiges'
               check (category in ('bank', 'stange', 'band', 'kettlebell', 'matte', 'sonstiges')),
  quantity     smallint not null default 1 check (quantity > 0),
  details      text,
  is_available boolean not null default true,
  created_at   timestamptz not null default now()
);

-- ---------- Übungsbibliothek ----------
create table if not exists public.exercises (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name               text not null,
  primary_muscles    text[] not null default '{}',
  secondary_muscles  text[] not null default '{}',
  dumbbells_required smallint not null default 2 check (dumbbells_required between 0 and 2),
  is_unilateral      boolean not null default false,
  ceiling_safe       boolean not null default true,
  required_equipment text[] not null default '{}',
  instructions       text,
  youtube_url        text,
  is_active          boolean not null default true,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (user_id, name)
);

-- ---------- Trainingspläne ----------
create table if not exists public.plans (
  id                      uuid primary key default gen_random_uuid(),
  user_id                 uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name                    text not null,
  is_active               boolean not null default false,
  sessions_per_week       smallint not null default 2 check (sessions_per_week between 1 and 7),
  minimize_weight_changes boolean not null default true,
  notes                   text,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);
create unique index if not exists plans_one_active_per_user on public.plans (user_id) where is_active;

create table if not exists public.plan_days (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  plan_id    uuid not null references public.plans(id) on delete cascade,
  name       text not null,
  day_order  smallint not null default 0,
  notes      text,
  created_at timestamptz not null default now()
);
create index if not exists plan_days_plan_idx on public.plan_days (plan_id, day_order);

create table if not exists public.plan_exercises (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  plan_day_id      uuid not null references public.plan_days(id) on delete cascade,
  exercise_id      uuid not null references public.exercises(id) on delete cascade,
  sort_order       smallint not null default 0,
  weight_slot      text not null default 'schwer'
                   check (weight_slot in ('schwer', 'leicht', 'einzel', 'koerper')),
  sets             smallint not null default 3  check (sets between 1 and 10),
  rep_min          smallint not null default 8  check (rep_min between 1 and 100),
  rep_max          smallint not null default 12 check (rep_max between 1 and 100),
  target_weight_kg numeric(6,2) check (target_weight_kg >= 0),
  rest_seconds     integer check (rest_seconds between 0 and 900),
  notes            text,
  created_at       timestamptz not null default now(),
  check (rep_max >= rep_min)
);
create index if not exists plan_exercises_day_idx on public.plan_exercises (plan_day_id, sort_order);

-- ---------- Trainingseinheiten & Sätze ----------
-- IDs dürfen vom Handy erzeugt werden (wichtig für Offline-Synchronisation).
create table if not exists public.workouts (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  plan_day_id   uuid references public.plan_days(id) on delete set null,
  plan_day_name text,
  started_at    timestamptz not null default now(),
  finished_at   timestamptz,
  handle_setup  jsonb,
  notes         text,
  created_at    timestamptz not null default now(),
  check (finished_at is null or finished_at >= started_at)
);
create index if not exists workouts_user_started_idx on public.workouts (user_id, started_at desc);

create table if not exists public.workout_sets (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  workout_id    uuid not null references public.workouts(id) on delete cascade,
  exercise_id   uuid references public.exercises(id) on delete set null,
  exercise_name text not null,
  set_number    smallint not null check (set_number > 0),
  weight_kg     numeric(6,2) not null default 0 check (weight_kg >= 0),
  reps          smallint not null check (reps >= 0),
  rpe           numeric(3,1) check (rpe between 1 and 10),
  is_warmup     boolean not null default false,
  completed_at  timestamptz not null default now()
);
create index if not exists workout_sets_workout_idx  on public.workout_sets (workout_id);
create index if not exists workout_sets_exercise_idx on public.workout_sets (user_id, exercise_id, completed_at);

create table if not exists public.workout_exercise_notes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  workout_id  uuid not null references public.workouts(id) on delete cascade,
  exercise_id uuid references public.exercises(id) on delete set null,
  note        text not null,
  created_at  timestamptz not null default now()
);
create index if not exists workout_notes_workout_idx on public.workout_exercise_notes (workout_id);

-- ---------- Körpergewicht ----------
create table if not exists public.body_weights (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  measured_on date not null default current_date,
  weight_kg   numeric(5,2) not null check (weight_kg between 20 and 400),
  note        text,
  created_at  timestamptz not null default now(),
  unique (user_id, measured_on)
);

-- ---------- updated_at-Trigger ----------
drop trigger if exists trg_profiles_updated  on public.profiles;
create trigger trg_profiles_updated  before update on public.profiles  for each row execute function public.set_updated_at();
drop trigger if exists trg_exercises_updated on public.exercises;
create trigger trg_exercises_updated before update on public.exercises for each row execute function public.set_updated_at();
drop trigger if exists trg_plans_updated     on public.plans;
create trigger trg_plans_updated     before update on public.plans     for each row execute function public.set_updated_at();

-- ---------- Row Level Security, Policies und GRANTs ----------
grant usage on schema public to authenticated;

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'equipment_handles', 'equipment_plates', 'equipment_items',
    'exercises', 'plans', 'plan_days', 'plan_exercises',
    'workouts', 'workout_sets', 'workout_exercise_notes', 'body_weights'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "eigene_daten" on public.%I', t);
    execute format(
      'create policy "eigene_daten" on public.%I for all to authenticated
         using (user_id = (select auth.uid()))
         with check (user_id = (select auth.uid()))', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end
$$;

-- ---------- Profil automatisch anlegen, wenn sich jemand registriert ----------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)))
  on conflict (user_id) do nothing;
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Profile für bereits vorhandene Nutzer nachziehen
insert into public.profiles (user_id, display_name)
select id, split_part(email, '@', 1) from auth.users
on conflict (user_id) do nothing;
