import { useEffect, useState } from 'react'
import { SYNC_EVENT, flushQueue, pendingCount } from '../lib/workoutStore'

/** Hinweisleiste: offline und/oder noch nicht hochgeladene Trainingsdaten */
export default function StatusBar() {
  const [online, setOnline] = useState(() => navigator.onLine)
  const [pending, setPending] = useState(() => pendingCount())
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    const sync = () => setPending(pendingCount())
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    window.addEventListener(SYNC_EVENT, sync)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
      window.removeEventListener(SYNC_EVENT, sync)
    }
  }, [])

  if (online && pending === 0) return null

  return (
    <div className={`px-4 py-2 text-sm ${online ? 'bg-amber-100 text-amber-900' : 'bg-sand-700 text-white'}`} role="status" aria-live="polite">
      <div className="mx-auto flex max-w-xl items-center justify-between gap-2">
        <span>
          {!online && 'Offline – alles wird auf dem Handy gespeichert. '}
          {pending > 0 && `${pending} Einträge warten auf Upload.`}
        </span>
        {online && pending > 0 && (
          <button
            type="button"
            className="min-h-9 shrink-0 rounded-lg bg-white/70 px-3 font-semibold"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              setPending(await flushQueue())
              setBusy(false)
            }}
          >
            {busy ? 'Sende …' : 'Jetzt senden'}
          </button>
        )}
      </div>
    </div>
  )
}
