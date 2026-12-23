-- =====================================================================
-- HomeGym – 02_phase2.sql
-- Ergänzung für Phase 2: Hantelscheiben mit Griff (einzeln nutzbar).
-- Im Supabase SQL Editor komplett einfügen und "Run" klicken.
-- Kann gefahrlos mehrfach ausgeführt werden.
-- =====================================================================

alter table public.equipment_plates
  add column if not exists has_grip boolean not null default false;

-- Gleiche Scheibe darf jetzt mit und ohne Griff existieren
alter table public.equipment_plates drop constraint if exists equipment_plates_user_id_weight_kg_key;
alter table public.equipment_plates drop constraint if exists equipment_plates_user_weight_grip_key;
alter table public.equipment_plates
  add constraint equipment_plates_user_weight_grip_key unique (user_id, weight_kg, has_grip);

-- API-Schema neu laden, damit die neue Spalte sofort verfügbar ist
notify pgrst, 'reload schema';
