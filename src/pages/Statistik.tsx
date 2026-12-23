import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { dbError } from '../lib/errors'
import { fmtKg, fmtNum, parseDecimal } from '../lib/format'
import {
  RANGES,
  dayKey,
  exerciseList,
  exerciseSeries,
  loadStats,
  muscleTotals,
  perWorkout,
  rangeStart,
  shortDate,
  type BodyWeight,
  type RangeKey,
  type SetRecord,
  type WorkoutRecord
} from '../lib/stats'
import { WEEKDAYS, buildIcs, canShareFile, downloadIcs, formatDue, googleCalendarUrl, icsFile, nextDue } from '../lib/reminders'
import Card from '../components/Card'
import Modal from '../components/Modal'
import WorkoutDetail from '../components/WorkoutDetail'
import { Chip, Field, Message, type Msg, btnPrimary, btnSecondary, inputCls } from '../components/Form'

const TABS = [
  { key: 'uebersicht', label: 'Übersicht' },
  { key: 'uebungen', label: 'Übungen' },
  { key: 'koerper', label: 'Körpergewicht' },
  { key: 'kalender', label: 'Kalender' }
] as const
type TabKey = (typeof TABS)[number]['key']

const C = { main: '#7B1E2B', accent: '#A33B4C', grid: '#E6DED8', text: '#4F4540' }
const RANGE_STORAGE = 'homegym.statsRange'

export default function Statistik() {
  const params = useParams()
  const navigate = useNavigate()
  const tab: TabKey = (TABS.some((t) => t.key === params.tab) ? params.tab : 'uebersicht') as TabKey
  const [range, setRange] = useState<RangeKey>(() => (localStorage.getItem(RANGE_STORAGE) as RangeKey | null) ?? '3m')
  const [data, setData] = useState<{ workouts: WorkoutRecord[]; sets: SetRecord[]; bodyWeights: BodyWeight[] } | null>(null)
  const [msg, setMsg] = useState<Msg>(null)
  const [detailId, setDetailId] = useState<string | null>(null)

  const load = useCallback(async () => {
    const res = await loadStats(rangeStart(range))
    if (res.error) setMsg({ text: res.error, ok: false })
    setData(res)
  }, [range])

  useEffect(() => {
    localStorage.setItem(RANGE_STORAGE, range)
    void load()
  }, [range, load])

  return (
    <div>
      <h1 className="mb-3 text-2xl font-bold text-bordeaux-800">Statistik</h1>
      <div className="mb-3 grid grid-cols-4 gap-1 rounded-xl bg-sand-100 p-1" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => navigate(`/statistik/${t.key}`)}
            className={`min-h-10 rounded-lg px-1 text-xs font-semibold sm:text-sm ${tab === t.key ? 'bg-white text-bordeaux-800 shadow-sm' : 'text-sand-700'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab !== 'kalender' && (
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Zeitraum">
          {RANGES.map((r) => (
            <Chip key={r.key} active={range === r.key} onClick={() => setRange(r.key)}>{r.label}</Chip>
          ))}
        </div>
      )}

      <Message msg={msg} />
      {!data && tab !== 'kalender' && <p className="text-sand-700">Lade Daten …</p>}

      {data && tab === 'uebersicht' && <Overview workouts={data.workouts} sets={data.sets} range={range} onOpen={setDetailId} />}
      {data && tab === 'uebungen' && <ExerciseTab workouts={data.workouts} sets={data.sets} />}
      {data && tab === 'koerper' && <BodyTab entries={data.bodyWeights} onChanged={load} />}
      {tab === 'kalender' && <CalendarTab onOpen={setDetailId} />}

      <Modal open={detailId !== null} title="Training" onClose={() => setDetailId(null)}>
        {detailId && (
          <WorkoutDetail
            key={detailId}
            workoutId={detailId}
            onDeleted={() => {
              setDetailId(null)
              void load()
              window.dispatchEvent(new Event('homegym-workout-deleted'))
            }}
          />
        )}
      </Modal>
    </div>
  )
}

/* ==================================================================== */
function Empty({ text }: { text: string }) {
  return <p className="rounded-xl bg-white p-4 text-center text-sm text-sand-700 shadow-sm">{text}</p>
}

function Overview({ workouts, sets, range, onOpen }: { workouts: WorkoutRecord[]; sets: SetRecord[]; range: RangeKey; onOpen: (id: string) => void }) {
  const [metric, setMetric] = useState<'volume' | 'sets'>('sets')
  const rows = useMemo(() => perWorkout(workouts, sets), [workouts, sets])
  const muscles = useMemo(() => muscleTotals(sets).sort((a, b) => b[metric] - a[metric]), [sets, metric])
  const totalVolume = rows.reduce((s, r) => s + r.volume, 0)
  const start = rangeStart(range) ?? (workouts[0] ? new Date(workouts[0].started_at) : new Date())
  const weeks = Math.max(1, (Date.now() - start.getTime()) / (7 * 86_400_000))

  if (workouts.length === 0) return <Empty text="Noch keine abgeschlossenen Trainings in diesem Zeitraum." />

  return (
    <>
      <dl className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { label: 'Trainings', value: String(workouts.length) },
          { label: 'Ø pro Woche', value: fmtNum(Math.round((workouts.length / weeks) * 10) / 10) },
          { label: 'Sätze', value: String(sets.length) },
          { label: 'Volumen', value: `${Math.round(totalVolume).toLocaleString('de-DE')} kg` }
        ].map((k) => (
          <div key={k.label} className="rounded-2xl bg-white p-3 text-center shadow-sm">
            <dt className="text-xs text-sand-700">{k.label}</dt>
            <dd className="text-lg font-bold text-sand-900">{k.value}</dd>
          </div>
        ))}
      </dl>

      <Card title="Volumen pro Training">
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
              <CartesianGrid stroke={C.grid} vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: C.text }} />
              <YAxis tick={{ fontSize: 11, fill: C.text }} width={48} />
              <Tooltip formatter={(v) => [`${Number(v).toLocaleString('de-DE')} kg`, 'Volumen']} labelFormatter={(l) => `Training am ${l}`} />
              <Bar dataKey="volume" fill={C.main} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-1 text-xs text-sand-500">Volumen = Gewicht × Wiederholungen (bei Paar- und einseitigen Übungen für beide Seiten).</p>
      </Card>

      <Card title="Muskelgruppen">
        <div className="mb-2 flex gap-2">
          <Chip active={metric === 'sets'} onClick={() => setMetric('sets')}>Sätze</Chip>
          <Chip active={metric === 'volume'} onClick={() => setMetric('volume')}>Volumen</Chip>
        </div>
        <div style={{ height: Math.max(160, muscles.length * 30) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={muscles} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }}>
              <CartesianGrid stroke={C.grid} horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 11, fill: C.text }} />
              <YAxis type="category" dataKey="muscle" width={110} tick={{ fontSize: 11, fill: C.text }} />
              <Tooltip formatter={(v) => [metric === 'sets' ? `${v} Sätze` : `${Number(v).toLocaleString('de-DE')} kg`, metric === 'sets' ? 'Sätze' : 'Volumen']} />
              <Bar dataKey={metric} fill={C.accent} radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-1 text-xs text-sand-500">Gezählt werden die primären Muskeln jeder Übung. „Sätze“ berücksichtigt auch Band- und Körpergewichtsübungen.</p>
      </Card>

      <Card title="Letzte Trainings">
        <ul className="space-y-2">
          {[...rows].reverse().slice(0, 8).map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => onOpen(r.id)} className="flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border border-sand-200 px-3 text-left hover:border-bordeaux-300">
                <span>
                  <span className="block text-sm font-semibold">{r.name}</span>
                  <span className="block text-xs text-sand-500">{new Date(r.date).toLocaleDateString('de-DE')} · {r.sets} Sätze{r.minutes ? ` · ${r.minutes} min` : ''}</span>
                </span>
                <span className="text-sm text-bordeaux-700">Details ›</span>
              </button>
            </li>
          ))}
        </ul>
      </Card>
    </>
  )
}

/* ==================================================================== */
function ExerciseTab({ workouts, sets }: { workouts: WorkoutRecord[]; sets: SetRecord[] }) {
  const list = useMemo(() => exerciseList(sets), [sets])
  const [name, setName] = useState<string>('')
  const selected = list.find((e) => e.name === name) ?? list[0]
  const series = useMemo(() => (selected ? exerciseSeries(workouts, sets, selected.name) : []), [workouts, sets, selected])

  if (list.length === 0) return <Empty text="Noch keine Sätze in diesem Zeitraum." />
  const weighted = selected.need !== 'none' && series.some((s) => s.maxWeight > 0)
  const best = weighted ? Math.max(...series.map((s) => s.maxWeight)) : Math.max(...series.map((s) => s.maxReps))
  const first = series[0]
  const last = series[series.length - 1]
  const change = weighted && first ? last.maxWeight - first.maxWeight : null

  return (
    <>
      <Field label="Übung">
        <select className={`${inputCls} mb-4`} value={selected.name} onChange={(e) => setName(e.target.value)}>
          {list.map((e) => (
            <option key={e.name} value={e.name}>{e.name} ({e.sessions}×)</option>
          ))}
        </select>
      </Field>

      <dl className="mb-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl bg-white p-3 shadow-sm">
          <dt className="text-xs text-sand-700">Einheiten</dt>
          <dd className="text-lg font-bold">{series.length}</dd>
        </div>
        <div className="rounded-2xl bg-white p-3 shadow-sm">
          <dt className="text-xs text-sand-700">{weighted ? 'Bestes Gewicht' : 'Beste Wdh.'}</dt>
          <dd className="text-lg font-bold">{weighted ? fmtKg(best) : best}</dd>
        </div>
        <div className="rounded-2xl bg-white p-3 shadow-sm">
          <dt className="text-xs text-sand-700">Veränderung</dt>
          <dd className={`text-lg font-bold ${change !== null && change > 0 ? 'text-green-700' : ''}`}>
            {change === null ? '–' : `${change > 0 ? '+' : ''}${fmtNum(change)} kg`}
          </dd>
        </div>
      </dl>

      <Card title={weighted ? 'Maximalgewicht im Verlauf' : 'Maximale Wiederholungen im Verlauf'}>
        <div className="h-60">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={series} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
              <CartesianGrid stroke={C.grid} vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: C.text }} />
              <YAxis tick={{ fontSize: 11, fill: C.text }} width={44} domain={['auto', 'auto']} />
              <Tooltip
                formatter={(v) => (weighted ? [`${fmtNum(Number(v))} kg`, 'Max. Gewicht'] : [`${v}`, 'Max. Wdh.'])}
                labelFormatter={(l) => `Training am ${l}`}
              />
              <Line type="monotone" dataKey={weighted ? 'maxWeight' : 'maxReps'} stroke={C.main} strokeWidth={3} dot={{ r: 4, fill: C.main }} activeDot={{ r: 6 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {weighted && (
        <Card title="Volumen dieser Übung">
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <CartesianGrid stroke={C.grid} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: C.text }} />
                <YAxis tick={{ fontSize: 11, fill: C.text }} width={44} />
                <Tooltip formatter={(v) => [`${Number(v).toLocaleString('de-DE')} kg`, 'Volumen']} />
                <Bar dataKey="volume" fill={C.accent} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      <Card title="Alle Einheiten">
        <ul className="divide-y divide-sand-200 text-sm">
          {[...series].reverse().map((s) => (
            <li key={s.date} className="flex justify-between gap-3 py-2">
              <span className="text-sand-700">{shortDate(s.date)}</span>
              <span className="text-right font-mono tabular-nums">
                {s.sets.map((x) => (weighted ? `${fmtNum(x.weight)}×${x.reps}` : `${x.reps}`)).join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  )
}

/* ==================================================================== */
function BodyTab({ entries, onChanged }: { entries: BodyWeight[]; onChanged: () => void }) {
  const { user } = useAuth()
  const [date, setDate] = useState(() => dayKey(new Date()))
  const [weight, setWeight] = useState('')
  const [msg, setMsg] = useState<Msg>(null)
  const [busy, setBusy] = useState(false)
  const chart = entries.map((e) => ({ ...e, label: new Date(`${e.measured_on}T12:00:00`).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) }))

  const save = async () => {
    if (!user) return
    const w = parseDecimal(weight)
    if (w === null || w < 20 || w > 400) return setMsg({ text: 'Bitte ein Gewicht zwischen 20 und 400 kg eingeben.', ok: false })
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setMsg({ text: 'Bitte ein gültiges Datum wählen.', ok: false })
    setBusy(true)
    const { error } = await supabase.from('body_weights').upsert({ user_id: user.id, measured_on: date, weight_kg: w }, { onConflict: 'user_id,measured_on' })
    setBusy(false)
    if (error) return setMsg({ text: dbError(error), ok: false })
    setWeight('')
    setMsg({ text: 'Gespeichert.', ok: true })
    onChanged()
  }

  const remove = async (id: string) => {
    if (!window.confirm('Eintrag löschen?')) return
    const { error } = await supabase.from('body_weights').delete().eq('id', id)
    if (error) return setMsg({ text: dbError(error), ok: false })
    onChanged()
  }

  const first = entries[0]
  const last = entries[entries.length - 1]

  return (
    <>
      <Card title="Gewicht eintragen">
        <div className="grid grid-cols-2 gap-2">
          <Field label="Datum">
            <input type="date" className={inputCls} value={date} max={dayKey(new Date())} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Gewicht (kg)">
            <input className={inputCls} inputMode="decimal" placeholder="z. B. 82,5" value={weight} onChange={(e) => setWeight(e.target.value)} />
          </Field>
        </div>
        <button type="button" className={`${btnPrimary} mt-3 w-full`} onClick={save} disabled={busy}>Speichern</button>
        <p className="mt-1 text-xs text-sand-500">Pro Tag ein Eintrag – ein zweiter Eintrag am selben Tag überschreibt den ersten.</p>
        <Message msg={msg} />
      </Card>

      {entries.length === 0 ? (
        <Empty text="Noch keine Einträge in diesem Zeitraum." />
      ) : (
        <>
          <Card title="Verlauf">
            {first && last && entries.length > 1 && (
              <p className="mb-2 text-sm text-sand-700">
                {fmtKg(first.weight_kg)} → {fmtKg(last.weight_kg)} ({last.weight_kg - first.weight_kg > 0 ? '+' : ''}
                {fmtNum(Math.round((last.weight_kg - first.weight_kg) * 10) / 10)} kg)
              </p>
            )}
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chart} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                  <CartesianGrid stroke={C.grid} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: C.text }} />
                  <YAxis tick={{ fontSize: 11, fill: C.text }} width={44} domain={['dataMin - 1', 'dataMax + 1']} tickFormatter={(v) => fmtNum(Number(v))} />
                  <Tooltip formatter={(v) => [`${fmtNum(Number(v))} kg`, 'Körpergewicht']} />
                  <Line type="monotone" dataKey="weight_kg" stroke={C.main} strokeWidth={3} dot={{ r: 3, fill: C.main }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card title="Einträge">
            <ul className="divide-y divide-sand-200">
              {[...entries].reverse().map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-2 py-1">
                  <span className="text-sm">{new Date(`${e.measured_on}T12:00:00`).toLocaleDateString('de-DE')}</span>
                  <span className="font-semibold tabular-nums">{fmtKg(e.weight_kg)}</span>
                  <button type="button" className="min-h-11 px-2 text-sm text-red-700" onClick={() => remove(e.id)} aria-label={`Eintrag vom ${e.measured_on} löschen`}>
                    Löschen
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </>
  )
}

/* ==================================================================== */
function CalendarTab({ onOpen }: { onOpen: (id: string) => void }) {
  const [month, setMonth] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const [workouts, setWorkouts] = useState<WorkoutRecord[]>([])
  const [weekdays, setWeekdays] = useState<number[]>([])
  const [selected, setSelected] = useState<string | null>(null)

  const loadMonth = useCallback(async () => {
    const from = new Date(month.getFullYear(), month.getMonth(), 1)
    const to = new Date(month.getFullYear(), month.getMonth() + 1, 1)
    const { data } = await supabase
      .from('workouts')
      .select('id, plan_day_id, plan_day_name, started_at, finished_at, notes')
      .not('finished_at', 'is', null)
      .gte('started_at', from.toISOString())
      .lt('started_at', to.toISOString())
      .order('started_at')
    setWorkouts((data ?? []) as WorkoutRecord[])
  }, [month])

  useEffect(() => {
    void loadMonth()
    const onDeleted = () => void loadMonth()
    window.addEventListener('homegym-workout-deleted', onDeleted)
    return () => window.removeEventListener('homegym-workout-deleted', onDeleted)
  }, [loadMonth])

  const byDay = useMemo(() => {
    const map = new Map<string, WorkoutRecord[]>()
    for (const w of workouts) {
      const k = dayKey(new Date(w.started_at))
      map.set(k, [...(map.get(k) ?? []), w])
    }
    return map
  }, [workouts])

  const firstWeekday = (month.getDay() + 6) % 7
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const cells: (Date | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))
  ]
  const today = dayKey(new Date())
  const selectedWorkouts = selected ? byDay.get(selected) ?? [] : []

  return (
    <>
      <Card>
        <div className="mb-3 flex items-center justify-between">
          <button type="button" className="h-11 w-11 rounded-xl text-xl text-bordeaux-700 hover:bg-bordeaux-50" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Vorheriger Monat">‹</button>
          <h2 className="font-semibold text-bordeaux-800">
            {month.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })}
          </h2>
          <button type="button" className="h-11 w-11 rounded-xl text-xl text-bordeaux-700 hover:bg-bordeaux-50" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="Nächster Monat">›</button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs text-sand-500">
          {WEEKDAYS.map((w) => (
            <div key={w.n} className={weekdays.includes(w.n) ? 'font-bold text-bordeaux-700' : ''}>{w.short}</div>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {cells.map((d, i) => {
            if (!d) return <div key={`e${i}`} />
            const k = dayKey(d)
            const has = byDay.has(k)
            return (
              <button
                key={k}
                type="button"
                onClick={() => setSelected(has ? k : null)}
                aria-label={`${d.toLocaleDateString('de-DE')}${has ? ' – Training' : ''}`}
                className={`relative flex aspect-square items-center justify-center rounded-lg text-sm ${
                  has ? 'bg-bordeaux-700 font-bold text-white' : 'text-sand-700'
                } ${k === today ? 'ring-2 ring-bordeaux-400' : ''} ${selected === k ? 'outline outline-2 outline-offset-1 outline-bordeaux-800' : ''}`}
              >
                {d.getDate()}
              </button>
            )
          })}
        </div>
        <p className="mt-2 text-xs text-sand-500">{workouts.length} Training(s) in diesem Monat · fett markierte Wochentage = geplante Trainingstage</p>
      </Card>

      {selected && selectedWorkouts.length > 0 && (
        <Card title={new Date(`${selected}T12:00:00`).toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: 'long' })}>
          <ul className="space-y-2">
            {selectedWorkouts.map((w) => (
              <li key={w.id}>
                <button type="button" onClick={() => onOpen(w.id)} className="flex min-h-12 w-full items-center justify-between rounded-xl border border-sand-200 px-3 text-left hover:border-bordeaux-300">
                  <span className="font-semibold">{w.plan_day_name ?? 'Training'}</span>
                  <span className="text-sm text-bordeaux-700">Details ›</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <ReminderCard onWeekdays={setWeekdays} />
    </>
  )
}

/* ==================================================================== */
function ReminderCard({ onWeekdays }: { onWeekdays: (d: number[]) => void }) {
  const { user } = useAuth()
  const [days, setDays] = useState<number[]>([])
  const [time, setTime] = useState('18:00')
  const [minutes, setMinutes] = useState(40)
  const [alarm, setAlarm] = useState(15)
  const [msg, setMsg] = useState<Msg>(null)
  const [savedState, setSavedState] = useState('')

  useEffect(() => {
    if (!user) return
    supabase
      .from('profiles')
      .select('reminder_weekdays, reminder_time, session_minutes')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!data) return
        const d = ((data.reminder_weekdays ?? []) as number[]).map(Number)
        const t = data.reminder_time ? String(data.reminder_time).slice(0, 5) : '18:00'
        setDays(d)
        setTime(t)
        setMinutes(Number(data.session_minutes ?? 40))
        setSavedState(JSON.stringify([d, t]))
        onWeekdays(d)
      })
  }, [user, onWeekdays])

  const toggle = (n: number) => setDays((d) => (d.includes(n) ? d.filter((x) => x !== n) : [...d, n].sort()))
  const dirty = JSON.stringify([days, time]) !== savedState
  const due = nextDue(days, time)
  const appUrl = window.location.origin + import.meta.env.BASE_URL
  const input = { weekdays: days, time, minutes, alarmMinutes: alarm, appUrl }

  const save = async () => {
    if (!user) return
    if (!/^\d{2}:\d{2}$/.test(time)) return setMsg({ text: 'Bitte eine gültige Uhrzeit wählen.', ok: false })
    const { error } = await supabase.from('profiles').update({ reminder_weekdays: days, reminder_time: days.length ? time : null }).eq('user_id', user.id)
    if (error) return setMsg({ text: dbError(error), ok: false })
    setSavedState(JSON.stringify([days, time]))
    onWeekdays(days)
    setMsg({ text: 'Trainingstage gespeichert.', ok: true })
  }

  const share = async () => {
    const file = icsFile(buildIcs(input))
    try {
      await navigator.share({ files: [file], title: 'HomeGym – Trainingstermine' })
    } catch {
      /* abgebrochen */
    }
  }

  const shareable = days.length > 0 && canShareFile(icsFile('BEGIN:VCALENDAR\r\nEND:VCALENDAR'))

  return (
    <Card title="Trainingstage & Erinnerung">
      <fieldset>
        <legend className="mb-1 text-xs font-medium text-sand-700">Feste Trainingstage</legend>
        <div className="grid grid-cols-7 gap-1">
          {WEEKDAYS.map((w) => (
            <button
              key={w.n}
              type="button"
              aria-pressed={days.includes(w.n)}
              aria-label={w.long}
              onClick={() => toggle(w.n)}
              className={`h-11 rounded-lg text-sm font-semibold ${days.includes(w.n) ? 'bg-bordeaux-700 text-white' : 'bg-sand-100 text-sand-700'}`}
            >
              {w.short}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Field label="Uhrzeit">
          <input type="time" className={inputCls} value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
        <Field label="Erinnerung vorher">
          <select className={inputCls} value={alarm} onChange={(e) => setAlarm(Number(e.target.value))}>
            <option value={0}>zum Termin</option>
            <option value={15}>15 Minuten</option>
            <option value={30}>30 Minuten</option>
            <option value={60}>1 Stunde</option>
          </select>
        </Field>
      </div>
      <button type="button" className={`${btnPrimary} mt-3 w-full`} onClick={save} disabled={!dirty}>
        {dirty ? 'Trainingstage speichern' : 'Gespeichert'}
      </button>
      <Message msg={msg} />

      {days.length > 0 && (
        <>
          {due && <p className="mt-3 text-sm text-sand-700">Nächste Einheit: <span className="font-semibold">{formatDue(due)}</span></p>}
          <div className="mt-3 flex flex-col gap-2">
            <a href={googleCalendarUrl(input)} target="_blank" rel="noopener noreferrer" className={btnSecondary}>
              In Google Kalender eintragen
            </a>
            {shareable && (
              <button type="button" className={btnSecondary} onClick={share}>An Kalender-App senden</button>
            )}
            <button type="button" className={btnSecondary} onClick={() => downloadIcs(buildIcs(input))}>.ics-Datei herunterladen</button>
          </div>
          <p className="mt-2 text-xs text-sand-500">
            Die Google-Kalender-App auf Android kann .ics-Dateien nicht selbst importieren – nutze dort „In Google Kalender eintragen“ und
            stelle die Benachrichtigung im Termin ein. Die .ics-Datei (mit Erinnerung) funktioniert z. B. mit Outlook oder dem Samsung-Kalender.
          </p>
        </>
      )}
    </Card>
  )
}
