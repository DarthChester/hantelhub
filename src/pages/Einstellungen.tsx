import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { flushQueue, pendingCount } from '../lib/workoutStore'
import Card from '../components/Card'
import { ChevronRightIcon } from '../components/Icons'

export default function Einstellungen() {
  const { user, signOut } = useAuth()
  const [displayName, setDisplayName] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [pending, setPending] = useState(() => pendingCount())
  const [dataMsg, setDataMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    supabase
      .from('profiles')
      .select('display_name')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data }) => setDisplayName(data?.display_name ?? ''))
  }, [user])

  const save = async () => {
    if (!user) return
    setSaving(true)
    setMessage(null)
    const { error } = await supabase
      .from('profiles')
      .update({ display_name: displayName.trim() || null })
      .eq('user_id', user.id)
    setSaving(false)
    setMessage(error ? `Fehler: ${error.message}` : 'Gespeichert.')
  }

  const sync = async () => {
    const left = await flushQueue()
    setPending(left)
    setDataMsg(left === 0 ? 'Alle Daten sind hochgeladen.' : `${left} Einträge konnten noch nicht gesendet werden – bitte Internetverbindung prüfen.`)
  }

  /** Holt die neueste App-Version: Zwischenspeicher leeren, Service Worker aktualisieren, neu laden. */
  const refreshApp = async () => {
    if (pendingCount() > 0 && !window.confirm('Es warten noch Trainingsdaten auf Upload. Sie bleiben erhalten. Trotzdem aktualisieren?')) return
    setDataMsg('Aktualisiere …')
    try {
      if ('caches' in window) {
        const keys = await caches.keys()
        await Promise.all(keys.map((k) => caches.delete(k)))
      }
      const regs = (await navigator.serviceWorker?.getRegistrations()) ?? []
      await Promise.all(regs.map((r) => r.update()))
    } finally {
      window.location.reload()
    }
  }

  const btnOutline =
    'min-h-12 w-full rounded-xl border-2 border-bordeaux-700 px-4 font-semibold text-bordeaux-700 hover:bg-bordeaux-50'

  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold text-bordeaux-800">Einstellungen</h1>

      <Link
        to="/einstellungen/ausruestung"
        className="mb-4 flex min-h-16 items-center justify-between rounded-2xl border border-sand-200 bg-white p-4 shadow-sm hover:border-bordeaux-300"
      >
        <span>
          <span className="block font-semibold text-bordeaux-800">Ausrüstung & Trainingsumgebung</span>
          <span className="block text-sm text-sand-700">Hanteln, Scheiben, Bänder, Deckenhöhe, Pausenzeit</span>
        </span>
        <ChevronRightIcon className="h-6 w-6 text-bordeaux-700" />
      </Link>

      <Link
        to="/statistik/kalender"
        className="mb-4 flex min-h-16 items-center justify-between rounded-2xl border border-sand-200 bg-white p-4 shadow-sm hover:border-bordeaux-300"
      >
        <span>
          <span className="block font-semibold text-bordeaux-800">Trainingstage & Erinnerung</span>
          <span className="block text-sm text-sand-700">Wochentage, Uhrzeit, Kalender-Export</span>
        </span>
        <ChevronRightIcon className="h-6 w-6 text-bordeaux-700" />
      </Link>

      <Card title="Profil">
        <p className="mb-3 text-sm text-sand-700">Angemeldet als {user?.email}</p>
        <label className="block">
          <span className="mb-1 block text-sm text-sand-700">Anzeigename</span>
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full rounded-xl border border-sand-300 px-4 py-3 text-base outline-none focus:border-bordeaux-500 focus:ring-2 focus:ring-bordeaux-200"
          />
        </label>
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="mt-3 min-h-12 w-full rounded-xl bg-bordeaux-700 px-4 font-semibold text-white hover:bg-bordeaux-800 disabled:opacity-60"
        >
          {saving ? 'Speichern …' : 'Speichern'}
        </button>
        {message && <p className="mt-2 text-sm text-sand-700" role="status">{message}</p>}
      </Card>

      <Card title="App & Daten">
        <p className="mb-3 text-sm text-sand-700">
          {pending === 0 ? 'Alle Trainingsdaten sind hochgeladen.' : `${pending} Einträge warten auf Upload.`}
        </p>
        <div className="flex flex-col gap-2">
          {pending > 0 && <button type="button" className={btnOutline} onClick={sync}>Jetzt hochladen</button>}
          <button type="button" className={btnOutline} onClick={refreshApp}>App aktualisieren</button>
        </div>
        <p className="mt-2 text-xs text-sand-500">„App aktualisieren“ lädt die neueste Version, falls das Handy noch eine alte anzeigt.</p>
        {dataMsg && <p className="mt-2 text-sm text-sand-700" role="status">{dataMsg}</p>}
      </Card>

      <Card title="Konto">
        <button type="button" onClick={signOut} className={btnOutline}>Abmelden</button>
      </Card>

      <p className="text-center text-xs text-sand-500">HomeGym · Version 1.0</p>
    </div>
  )
}
