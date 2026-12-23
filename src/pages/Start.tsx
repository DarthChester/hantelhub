import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import Card from '../components/Card'

type DbStatus = { state: 'loading' } | { state: 'ok' } | { state: 'error'; message: string }

export default function Start() {
  const { user } = useAuth()
  const [name, setName] = useState<string | null>(null)
  const [status, setStatus] = useState<DbStatus>({ state: 'loading' })

  useEffect(() => {
    if (!user) return
    let active = true
    const check = async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('display_name')
        .eq('user_id', user.id)
        .maybeSingle()

      if (!active) return
      if (error) {
        setStatus({ state: 'error', message: error.message })
        return
      }
      if (!data) {
        // Profil fehlt (z. B. Registrierung vor Ausführung des SQL-Skripts) → anlegen
        const { error: insertError } = await supabase.from('profiles').insert({ user_id: user.id })
        if (!active) return
        if (insertError) {
          setStatus({ state: 'error', message: insertError.message })
          return
        }
      }
      setName(data?.display_name ?? null)
      setStatus({ state: 'ok' })
    }
    check()
    return () => {
      active = false
    }
  }, [user])

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold text-bordeaux-800">Hallo{name ? `, ${name}` : ''}!</h1>
      <p className="mb-4 text-sand-700">Willkommen in deinem HomeGym.</p>

      <Card title="Systemstatus">
        {status.state === 'loading' && <p className="text-sand-700">Verbindung wird geprüft …</p>}
        {status.state === 'ok' && (
          <p className="flex items-center gap-2 font-medium text-green-700">
            <span aria-hidden>✓</span> Datenbank verbunden, Profil vorhanden.
          </p>
        )}
        {status.state === 'error' && (
          <div className="space-y-2 text-sm">
            <p className="font-medium text-red-700">Fehler beim Datenbankzugriff:</p>
            <p className="rounded-lg bg-red-50 p-2 font-mono text-red-800">{status.message}</p>
            <p className="text-sand-700">
              Tipp: Prüfe, ob <code>supabase/01_schema.sql</code> vollständig im SQL Editor ausgeführt wurde
              (inklusive GRANTs am Ende).
            </p>
          </div>
        )}
      </Card>

      <Card title="Nächste Einheit">
        <p className="text-sand-700">Sobald du in Phase 3 einen Trainingsplan angelegt hast, siehst du hier deine nächste Einheit.</p>
      </Card>

      <Card title="Fortschritt des Projekts">
        <ul className="space-y-1 text-sm text-sand-700">
          <li>✅ Phase 1: Setup, Login, Datenbank, Installation</li>
          <li>⬜ Phase 2: Ausrüstung & Übungsbibliothek</li>
          <li>⬜ Phase 3: Plan-Generator & Hantel-Setup</li>
          <li>⬜ Phase 4: Trainingsmodus & Pausentimer</li>
          <li>⬜ Phase 5: Statistik, Kalender & Erinnerungen</li>
          <li>⬜ Phase 6: Feinschliff</li>
        </ul>
      </Card>
    </div>
  )
}
