# HomeGym (Repository: hantelhub)

Trainings-PWA für das Home-Gym – Vite + React + TypeScript + Tailwind + Supabase, gehostet auf GitHub Pages.

## Lokal starten
1. `.env.example` nach `.env` kopieren und Supabase-URL + Key eintragen
2. `npm install`
3. `npm run dev` → http://localhost:5173/hantelhub/

## Deployment
Push auf `main` → GitHub Actions baut und veröffentlicht auf https://darthchester.github.io/hantelhub/
Benötigte Repository-Secrets: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.

## Datenbank
`supabase/01_schema.sql` im Supabase SQL Editor ausführen.
