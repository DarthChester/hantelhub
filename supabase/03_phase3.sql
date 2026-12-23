-- =====================================================================
-- HomeGym – 03_phase3.sql
-- Ergänzung für Phase 3: Hantel-Setup je Trainingstag, fixierte Gewichte,
-- zweite Einzelhantel-Stufe.
-- Im Supabase SQL Editor komplett einfügen und "Run" klicken.
-- Kann gefahrlos mehrfach ausgeführt werden.
-- =====================================================================

alter table public.plan_days
  add column if not exists handle_setup jsonb;

alter table public.plan_exercises
  add column if not exists weight_locked boolean not null default false;

alter table public.plan_exercises drop constraint if exists plan_exercises_weight_slot_check;
alter table public.plan_exercises
  add constraint plan_exercises_weight_slot_check
  check (weight_slot in ('schwer', 'leicht', 'einzel', 'einzel2', 'koerper'));

notify pgrst, 'reload schema';
