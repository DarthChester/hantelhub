import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { fmtKg } from '../lib/format'
import { loadActive } from '../lib/workoutStore'
import { formatDue, nextDue } from '../lib/reminders'
import type { HandleSetup } from '../lib/types'
import Card from '../components/Card'

type DbStatus = { state: 'loading' } | { state: 'ok' } | { state: 'error'; message: string }
type NextDay = { planName: string; dayName: string; exerciseCount: number; setup: HandleSetup | null }

const btn = 'inline-flex min-h-11 items-center justify-center rounded-xl bg-bordeaux-700 px-4 font-semibold text-white hover:bg-bordeaux-800'

export default function Start() {
  const { user } = useAuth()
  const [name, setName] = useState<string | null>(null)
  const [status, setStatus] = useState<DbStatus>({ state: 'loading' })
  const [counts, setCounts] = useState<{ exercises: number; handles: number } | null>(null)
  const [next, setNext] = useState<NextDay | null>(null)
  const [due, setDue] = useState<Date | null>(null)
  const [hasReminder, setHasReminder] = useState(true)
  const [lastWorkout, setLastWorkout] = useState<{ name: string; date: string } | null>(null)
  const [week, setWeek] = useState<{ done: number; goal: number } | null>(null)
  const running = loadActive()

  useEffect(() => {
    if (!user) return
    let active = true
    const check = async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('display_name, reminder_weekdays, reminder_time, sessions_per_week')
        .eq('user_id', user.id)
        .maybeSingle()

      if (!active) return
      if (error) {
        setStatus({
          state: 'error',
          message: navigator.onLine ? error.message : 'Offline und noch keine zwischengespeicherten Daten vorhanden.'
        })
        return
      }
      if (!data) {
        const { error: insertError } = await supabase.from('profiles').insert({ user_id: user.id })
        if (!active) return
        if (insertError) {
          setStatus({ state: 'error', message: insertError.message })
          return
        }
      }
      setName(data?.display_name ?? null)
      const weekdays = ((data?.reminder_weekdays ?? []) as number[]).map(Number)
      setHasReminder(weekdays.length > 0)
      setDue(nextDue(weekdays, data?.reminder_time ? String(data.reminder_time).slice(0, 5) : null))
      setStatus({ state: 'ok' })

      // Wochenbeginn (Montag 0:00)
      const monday = new Date()
      monday.setHours(0, 0, 0, 0)
      monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))

      const [ex, h, plan, lw, wk] = await Promise.all([
        supabase.from('exercises').select('id', { count: 'exact', head: true }),
        supabase.from('equipment_handles').select('id', { count: 'exact', head: true }),
        supabase.from('plans').select('id, name').eq('is_active', true).maybeSingle(),
        supabase.from('workouts').select('plan_day_name, started_at').not('finished_at', 'is', null).order('started_at', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('workouts').select('id').not('finished_at', 'is', null).gte('started_at', monday.toISOString())
      ])
      if (!active) return
      setCounts({ exercises: ex.count ?? 0, handles: h.count ?? 0 })
      setWeek({ done: (wk.data ?? []).length, goal: Number(data?.sessions_per_week ?? 2) })
      if (lw.data) setLastWorkout({ name: lw.data.plan_day_name ?? 'Training', date: new Date(lw.data.started_at).toLocaleDateString('de-DE') })

      if (plan.data) {
        const days = await supabase.from('plan_days').select('id, name, day_order, handle_setup').eq('plan_id', plan.data.id).order('day_order')
        const list = days.data ?? []
        if (list.length > 0) {
          const last = await supabase
            .from('workouts')
            .select('plan_day_id')
            .in('plan_day_id', list.map((d) => d.id))
            .not('finished_at', 'is', null)
            .order('started_at', { ascending: false })
            .limit(1)
            .maybeSingle()
          const lastIndex = last.data ? list.findIndex((d) => d.id === last.data!.plan_day_id) : -1
          const day = list[(lastIndex + 1) % list.length]
          const pe = await supabase.from('plan_exercises').select('id', { count: 'exact', head: true }).eq('plan_day_id', day.id)
          if (active) {
            setNext({
              planName: plan.data.name,
              dayName: day.name,
              exerciseCount: pe.count ?? 0,
              setup: (day.handle_setup ?? null) as HandleSetup | null
            })
          }
        }
      }
    }
    check()
    return () => {
      active = false
    }
  }, [user])

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold text-bordeaux-800">Hallo{name ? `, ${name}` : ''}!</h1>
      <p className="mb-4 text-sand-700">
        Willkommen in deinem HomeGym.{lastWorkout ? ` Letztes Training: ${lastWorkout.name} am ${lastWorkout.date}.` : ''}
      </p>

      {running && (
        <Card title="Training läuft">
          <p className="mb-3 text-sm text-sand-700">
            {running.dayName} – gestartet um {new Date(running.startedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr
          </p>
          <Link to="/training" className={`${btn} w-full`}>Training fortsetzen</Link>
        </Card>
      )}

      {status.state === 'error' && (
        <Card title="Systemstatus">
          <div className="space-y-2 text-sm">
            <p className="font-medium text-red-700">Daten konnten nicht geladen werden:</p>
            <p className="rounded-lg bg-red-50 p-2 font-mono text-red-800">{status.message}</p>
            <p className="text-sand-700">Tipp: Internetverbindung prüfen. Bei „permission denied“ die SQL-Skripte im Ordner <code>supabase</code> erneut ausführen.</p>
          </div>
        </Card>
      )}

      {counts && (counts.handles === 0 || counts.exercises === 0) && (
        <Card title="Einrichtung abschließen">
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            {counts.handles === 0 && (
              <li>
                <Link to="/einstellungen/ausruestung" className="text-bordeaux-700 underline">Ausrüstung anlegen</Link>
              </li>
            )}
            {counts.exercises === 0 && (
              <li>
                <Link to="/uebungen" className="text-bordeaux-700 underline">Übungsbibliothek laden</Link>
              </li>
            )}
            <li>
              <Link to="/plaene" className="text-bordeaux-700 underline">Trainingsplan generieren</Link>
            </li>
          </ol>
        </Card>
      )}

      {week && (
        <div className="mb-4 rounded-2xl bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-sm font-semibold text-sand-900">Diese Woche</span>
            <span className="text-sm text-sand-700">{week.done} von {week.goal} Einheiten</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-sand-100" role="progressbar" aria-valuemin={0} aria-valuemax={week.goal} aria-valuenow={week.done}>
            <div className="h-full rounded-full bg-bordeaux-700 transition-[width]" style={{ width: `${Math.min(100, (week.done / Math.max(1, week.goal)) * 100)}%` }} />
          </div>
          {week.done >= week.goal && <p className="mt-2 text-sm font-medium text-green-700">Wochenziel erreicht 💪</p>}
        </div>
      )}

      {!running && (
        <Card title="Nächste Einheit">
          {next ? (
            <div>
              <p className="text-lg font-bold text-sand-900">{next.dayName}</p>
              {due ? (
                <p className="text-sm font-medium text-bordeaux-700">Fällig: {formatDue(due)}</p>
              ) : (
                !hasReminder && (
                  <p className="text-sm">
                    <Link to="/statistik/kalender" className="text-bordeaux-700 underline">Trainingstage & Erinnerung festlegen</Link>
                  </p>
                )
              )}
              <p className="mb-2 text-sm text-sand-700">{next.exerciseCount} Übungen · {next.planName}</p>
              {next.setup && next.setup.slots.some((s) => s.used) && (
                <p className="mb-3 text-sm text-sand-700">
                  Hanteln vorbereiten:{' '}
                  {next.setup.slots.filter((s) => s.used).map((s) => `Hantel ${s.handles.join('+')} ${fmtKg(s.weight)}`).join(' · ')}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Link to="/training" className={btn}>Training starten</Link>
                <Link to="/plaene" className="inline-flex min-h-11 items-center px-2 text-bordeaux-700 underline">Plan ansehen</Link>
              </div>
            </div>
          ) : (
            <p className="text-sand-700">
              Noch kein Trainingsplan. <Link to="/plaene" className="text-bordeaux-700 underline">Jetzt Plan erstellen</Link>
            </p>
          )}
        </Card>
      )}
    </div>
  )
}
