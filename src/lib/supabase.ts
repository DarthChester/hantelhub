import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

export const configError: string | null =
  !url || !key
    ? 'Supabase-Konfiguration fehlt. Lokal: .env-Datei prüfen. Online: GitHub-Secrets VITE_SUPABASE_URL und VITE_SUPABASE_ANON_KEY prüfen.'
    : null

export const supabase = createClient(url ?? 'http://localhost', key ?? 'fehlt', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'pkce'
  }
})
