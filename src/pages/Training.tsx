import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useEquipment } from '../hooks/useEquipment'
import { dbError } from '../lib/errors'
import { fmtKg, fmtNum, parseDecimal, parseInteger } from '../lib/format'
import { needOf, SLOT_LABELS } from '../lib/planner'
import { computeDay, equipmentContext, loadPlanData, reoptimizePlan } from '../lib/planStore'
import { achievableWeights, describeSide } from '../lib/weights'
import { youtubeUrl } from '../lib/youtube'
import { TIMED_EXERCISES } from '../data/planDefaults'
import { keepAwake, unlockAudio } from '../lib/alarm'
import { suggestFor, type Suggestion } from '../lib/progression'
import {
  SYNC_EVENT,
  discardWorkout,
  enqueueDelete,
  enqueueUpsert,
  finishWorkout,
  flushQueue,
  loadActive,
  pendingCount,
  saveActive,
  setRow,
  uuid,
  workoutRow,
  type ActiveWorkout,
  type LoggedSet,
  type PrevSet,
  type WorkoutExercise
} from '../lib/workoutStore'
import type { Plan, PlanDay, PlanExercise } from '../lib/types'
import Card from '../components/Card'
import RestTimer from '../components/RestTimer'
import { Chip, Message, type Msg, btnDanger, btnPrimary, btnSecondary, inputCls } from '../components/Form'
import { PlayIcon } from '../components/Icons'

/* ==================================================================== */
type SummaryData = {
  planId: string
  dayName: string
  minutes: number
  sets: number
  volume: number
  prs: { name: string; weight: number; previous: number }[]
  suggestions: Suggestion[]
}

const unitOf = (ex: WorkoutExercise) => (ex.timed ? 'Sek.' : 'Wdh.')

export default function Training() {
  const [active, setActive] = useState<ActiveWorkout | null>(() => loadActive())
  const [summary, setSummary] = useState<SummaryData | null>(null)
  const [pending, setPending] = useState(() => pendingCount())

  useEffect(() => {
    const onSync = () => setPending(pendingCount())
    window.addEventListener(SYNC_EVENT, onSync)
    void flushQueue().then(setPending)
    return () => window.removeEventListener(SYNC_EVENT, onSync)
  }, [])

  const update = useCallback((w: ActiveWorkout | null) => {
    saveActive(w)
    setActive(w)
  }, [])

  const syncBadge =
    pending > 0 ? (
      <p className="mb-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-800" role="status">
        {pending} Einträge warten auf Upload – werden automatisch übertragen, sobald Internet da ist.
      </p>
    ) : null

  if (summary) return <SummaryView data={summary} onDone={() => setSummary(null)} />
  if (active) {
    return (
      <>
        {syncBadge}
        <WorkoutView
          workout={active}
          onChange={update}
          onFinished={(s) => {
            setActive(null)
            setSummary(s)
          }}
        />
      </>
    )
  }
  return (
    <>
      {syncBadge}
      <StartView onStart={update} />
    </>
  )
}

/* ==================================================================== */
/* Start: Trainingstag wählen                                            */
/* ==================================================================== */
function StartView({ onStart }: { onStart: (w: ActiveWorkout) => void }) {
  const { user } = useAuth()
  const { profile, handles, plates, loading: eqLoading } = useEquipment()
  const [plan, setPlan] = useState<Plan | null>(null)
  const [days, setDays] = useState<PlanDay[]>([])
  const [rows, setRows] = useState<PlanExercise[]>([])
  const [dayId, setDayId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<Msg>(null)

  useEffect(() => {
    const load = async () => {
      const p = await supabase.from('plans').select('*').eq('is_active', true).maybeSingle()
      if (p.error) {
        setMsg({ text: navigator.onLine ? dbError(p.error) : 'Offline – zum Starten eines Trainings wird kurz Internet benötigt.', ok: false })
        setLoading(false)
        return
      }
      if (!p.data) {
        setLoading(false)
        return
      }
      setPlan(p.data as Plan)
      const data = await loadPlanData(p.data.id)
      setDays(data.days)
      setRows(data.rows)
      // nächster Tag = nach dem zuletzt trainierten
      const last = await supabase
        .from('workouts')
        .select('plan_day_id')
        .in('plan_day_id', data.days.map((d) => d.id))
        .not('finished_at', 'is', null)
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      const lastIndex = last.data ? data.days.findIndex((d) => d.id === last.data!.plan_day_id) : -1
      setDayId(data.days.length ? data.days[(lastIndex + 1) % data.days.length].id : null)
      setLoading(false)
    }
    void load()
  }, [])

  const ctx = useMemo(() => equipmentContext(handles, plates, plan?.minimize_weight_changes ?? true), [handles, plates, plan])
  const dayRows = rows.filter((r) => r.plan_day_id === dayId).sort((a, b) => a.sort_order - b.sort_order)
  const result = useMemo(() => computeDay(dayRows, ctx), [dayRows, ctx])
  const day = days.find((d) => d.id === dayId) ?? null
  const defaultRest = profile?.default_rest_seconds ?? 90

  const start = async () => {
    if (!user || !plan || !day) return
    setBusy(true)
    unlockAudio()
    const ids = dayRows.map((r) => r.exercise_id)
    const hist = await supabase
      .from('workout_sets')
      .select('exercise_id, workout_id, set_number, weight_kg, reps, rpe, completed_at')
      .in('exercise_id', ids)
      .order('completed_at', { ascending: false })
      .limit(1000)
    const history = hist.data ?? []

    const exercises: WorkoutExercise[] = dayRows.map((r) => {
      const item = result.items.find((i) => i.id === r.id)
      const mine = history.filter((h) => h.exercise_id === r.exercise_id)
      const lastWorkout = mine[0]?.workout_id
      const previous: PrevSet[] = mine
        .filter((h) => h.workout_id === lastWorkout)
        .sort((a, b) => Number(a.set_number) - Number(b.set_number))
        .map((h) => ({ weight: Number(h.weight_kg), reps: Number(h.reps), rpe: h.rpe === null ? null : Number(h.rpe) }))
      const need = needOf(r.exercise.dumbbells_required)
      return {
        planExerciseId: r.id,
        exerciseId: r.exercise_id,
        name: r.exercise.name,
        need,
        isBand: r.exercise.required_equipment.includes('band'),
        unilateral: r.exercise.is_unilateral,
        timed: TIMED_EXERCISES.has(r.exercise.name),
        sets: r.sets,
        repMin: r.rep_min,
        repMax: r.rep_max,
        restSeconds: r.rest_seconds ?? defaultRest,
        plannedWeight: item?.weight ?? r.target_weight_kg,
        weightOptions: need === 'none' ? [] : achievableWeights(ctx.handleWeight, plates, need === 'pair' ? 2 : 1).map((o) => o.total),
        slotLabel: item && item.weight !== null ? SLOT_LABELS[item.slot] : null,
        changeBefore: item?.changeBefore ?? null,
        instructions: r.exercise.instructions,
        videoUrl: youtubeUrl(r.exercise),
        planNote: r.notes,
        previous,
        previousDate: mine[0]?.completed_at ?? null,
        bestWeight: mine.length ? Math.max(...mine.map((h) => Number(h.weight_kg))) : null,
        logged: [],
        note: '',
        noteId: uuid()
      }
    })

    const w: ActiveWorkout = {
      version: 1,
      id: uuid(),
      userId: user.id,
      planId: plan.id,
      planDayId: day.id,
      dayName: day.name,
      startedAt: new Date().toISOString(),
      setup: result.setup,
      handleWeight: ctx.handleWeight,
      exercises,
      current: 0,
      notes: '',
      setupConfirmed: false
    }
    enqueueUpsert('workouts', workoutRow(w))
    void flushQueue()
    setBusy(false)
    onStart(w)
  }

  if (loading || eqLoading) return <p className="text-sand-700">Lade Training …</p>

  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold text-bordeaux-800">Training</h1>
      <Message msg={msg} />
      {!plan ? (
        <Card title="Kein aktiver Plan">
          <p className="mb-3 text-sm text-sand-700">Erstelle oder aktiviere zuerst einen Trainingsplan.</p>
          <Link to="/plaene" className={`${btnPrimary} w-full`}>Zu den Plänen</Link>
        </Card>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Trainingstag wählen">
            {days.map((d) => (
              <Chip key={d.id} active={d.id === dayId} onClick={() => setDayId(d.id)}>{d.name}</Chip>
            ))}
          </div>
          <Card title={day ? `${day.name} – ${dayRows.length} Übungen` : 'Trainingstag'}>
            <ol className="mb-3 list-decimal space-y-1 pl-5 text-sm text-sand-700">
              {dayRows.map((r) => {
                const item = result.items.find((i) => i.id === r.id)
                return (
                  <li key={r.id}>
                    <span className="font-medium text-sand-900">{r.exercise.name}</span> · {r.sets} × {r.rep_min}–{r.rep_max}
                    {item && item.weight !== null ? ` · ${fmtKg(item.weight)}` : ''}
                  </li>
                )
              })}
            </ol>
            <button type="button" className={`${btnPrimary} w-full text-lg`} onClick={start} disabled={busy || dayRows.length === 0}>
              {busy ? 'Starte …' : 'Training starten'}
            </button>
          </Card>
        </>
      )}
    </div>
  )
}

/* ==================================================================== */
/* Aktives Training                                                      */
/* ==================================================================== */
function WorkoutView({ workout: w, onChange, onFinished }: {
  workout: ActiveWorkout
  onChange: (w: ActiveWorkout | null) => void
  onFinished: (s: SummaryData) => void
}) {
  const ex = w.exercises[w.current]
  const [rest, setRest] = useState<{ endsAt: number; duration: number } | null>(null)
  const [weight, setWeight] = useState('')
  const [reps, setReps] = useState('')
  const [rpe, setRpe] = useState<number | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [msg, setMsg] = useState<Msg>(null)
  const [now, setNow] = useState(() => Date.now())
  const [showOverview, setShowOverview] = useState(false)

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [])

  useEffect(() => {
    if (w.setupConfirmed) void keepAwake(true)
    return () => void keepAwake(false)
  }, [w.setupConfirmed])

  const nextSetNumber = ex.logged.length + 1
  const prevForSet = ex.previous[nextSetNumber - 1] ?? ex.previous[ex.previous.length - 1]

  // Eingabefelder vorbelegen
  useEffect(() => {
    if (editingId) return
    const lastLogged = ex.logged[ex.logged.length - 1]
    const wDefault = lastLogged?.weight ?? ex.plannedWeight ?? prevForSet?.weight ?? 0
    const rDefault = prevForSet?.reps ?? ex.repMin
    setWeight(ex.need === 'none' ? '0' : fmtNum(wDefault))
    setReps(String(lastLogged ? lastLogged.reps : rDefault))
    setRpe(null)
    setMsg(null)
  }, [w.current, ex.logged.length, editingId]) // eslint-disable-line react-hooks/exhaustive-deps

  const changeExercise = (patch: Partial<WorkoutExercise>) => {
    const exercises = w.exercises.map((e, i) => (i === w.current ? { ...e, ...patch } : e))
    onChange({ ...w, exercises })
  }

  const stepWeight = (dir: 1 | -1) => {
    const cur = parseDecimal(weight) ?? 0
    const opts = ex.weightOptions
    let next: number | undefined
    if (opts.length) {
      next = dir > 0 ? opts.find((o) => o > cur + 0.001) : [...opts].reverse().find((o) => o < cur - 0.001)
    }
    if (next === undefined) next = Math.max(0, cur + dir * 1.25)
    setWeight(fmtNum(next))
  }

  const stepReps = (dir: 1 | -1) => {
    const cur = parseInteger(reps) ?? 0
    setReps(String(Math.max(0, cur + dir)))
  }

  const logSet = () => {
    unlockAudio()
    const wv = ex.need === 'none' ? 0 : parseDecimal(weight)
    const rv = parseInteger(reps)
    if (wv === null || wv < 0 || wv > 200) return setMsg({ text: 'Bitte ein gültiges Gewicht eingeben.', ok: false })
    if (rv === null || rv < 0 || rv > 999) return setMsg({ text: `Bitte gültige ${unitOf(ex)} eingeben.`, ok: false })

    let logged: LoggedSet[]
    let saved: LoggedSet
    if (editingId) {
      logged = ex.logged.map((s) => (s.id === editingId ? { ...s, weight: wv, reps: rv, rpe } : s))
      saved = logged.find((s) => s.id === editingId)!
      setEditingId(null)
    } else {
      saved = { id: uuid(), setNumber: nextSetNumber, weight: wv, reps: rv, rpe, completedAt: new Date().toISOString() }
      logged = [...ex.logged, saved]
      if (ex.restSeconds > 0) setRest({ endsAt: Date.now() + ex.restSeconds * 1000, duration: ex.restSeconds })
    }
    enqueueUpsert('workout_sets', setRow(w, ex, saved))
    changeExercise({ logged })
    void flushQueue()
  }

  const deleteSet = (id: string) => {
    if (!window.confirm('Satz löschen?')) return
    enqueueDelete('workout_sets', id)
    const logged = ex.logged.filter((s) => s.id !== id).map((s, i) => ({ ...s, setNumber: i + 1 }))
    logged.forEach((s) => {
      const old = ex.logged.find((o) => o.id === s.id)
      if (old && old.setNumber !== s.setNumber) enqueueUpsert('workout_sets', setRow(w, ex, s))
    })
    setEditingId(null)
    changeExercise({ logged })
    void flushQueue()
  }

  const startEdit = (s: LoggedSet) => {
    setEditingId(s.id)
    setWeight(fmtNum(s.weight))
    setReps(String(s.reps))
    setRpe(s.rpe)
  }

  const go = (index: number) => {
    setEditingId(null)
    setShowOverview(false)
    onChange({ ...w, current: Math.max(0, Math.min(w.exercises.length - 1, index)) })
    window.scrollTo({ top: 0 })
  }

  const finish = () => {
    const open = w.exercises.filter((e) => e.logged.length === 0).length
    if (!window.confirm(open > 0 ? `${open} Übung(en) ohne erfasste Sätze. Training trotzdem beenden?` : 'Training beenden und speichern?')) return
    const finishedAt = finishWorkout(w)
    void keepAwake(false)
    const sets = w.exercises.reduce((s, e) => s + e.logged.length, 0)
    const volume = w.exercises.reduce(
      (sum, e) => sum + e.logged.reduce((s, x) => s + x.weight * x.reps * (e.need === 'pair' || e.unilateral ? 2 : 1), 0),
      0
    )
    const prs = w.exercises
      .filter((e) => e.need !== 'none' && e.logged.length > 0 && e.bestWeight !== null)
      .map((e) => ({ name: e.name, weight: Math.max(...e.logged.map((s) => s.weight)), previous: e.bestWeight! }))
      .filter((p) => p.weight > p.previous + 0.001)
    const suggestions = w.exercises.map((e) => suggestFor(e)).filter((s): s is Suggestion => s !== null)
    onFinished({
      planId: w.planId,
      dayName: w.dayName,
      minutes: Math.max(1, Math.round((new Date(finishedAt).getTime() - new Date(w.startedAt).getTime()) / 60000)),
      sets,
      volume,
      prs,
      suggestions
    })
  }

  const discard = () => {
    if (!window.confirm('Training verwerfen? Alle Sätze dieser Einheit werden gelöscht.')) return
    discardWorkout(w)
    void keepAwake(false)
    onChange(null)
  }

  const elapsed = Math.max(0, Math.floor((now - new Date(w.startedAt).getTime()) / 1000))
  const elapsedText = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`
  const isLast = w.current === w.exercises.length - 1
  const plannedDone = ex.logged.length >= ex.sets
  const nextLabel = !plannedDone ? `${ex.name} – Satz ${nextSetNumber}` : isLast ? 'Training beenden' : w.exercises[w.current + 1].name

  /* ---------- Hantel-Setup bestätigen ---------- */
  if (!w.setupConfirmed) {
    const used = w.setup?.slots.filter((s) => s.used) ?? []
    return (
      <div>
        <h1 className="mb-1 text-2xl font-bold text-bordeaux-800">{w.dayName}</h1>
        <p className="mb-4 text-sand-700">Zuerst die Hanteln vorbereiten:</p>
        <Card title="Hantel-Setup">
          {used.length === 0 ? (
            <p className="text-sm text-sand-700">Heute keine Kurzhanteln nötig.</p>
          ) : (
            <ul className="space-y-2">
              {used.map((s) => (
                <li key={s.key} className="rounded-xl border border-bordeaux-200 bg-bordeaux-50 p-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-semibold">Hantel {s.handles.join(' + ')}</span>
                    <span className="text-xl font-bold text-bordeaux-800">{fmtKg(s.weight)}</span>
                  </div>
                  <p className="text-sm text-sand-700">je Seite: {describeSide(s.perSide)}</p>
                </li>
              ))}
            </ul>
          )}
          {w.exercises.some((e) => e.changeBefore) && (
            <p className="mt-3 text-sm text-amber-800">⚠ Während der Einheit ist mindestens ein Umbau nötig – die App weist an der Stelle darauf hin.</p>
          )}
        </Card>
        <button
          type="button"
          className={`${btnPrimary} w-full text-lg`}
          onClick={() => {
            unlockAudio()
            onChange({ ...w, setupConfirmed: true })
          }}
        >
          Alles bereit – los geht’s
        </button>
        <button type="button" className={`${btnDanger} mt-2 w-full`} onClick={discard}>Training verwerfen</button>
      </div>
    )
  }

  /* ---------- Übung ---------- */
  return (
    <div className={rest ? 'pb-40' : ''}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-bordeaux-600">{w.dayName}</p>
          <p className="text-sm text-sand-700">Übung {w.current + 1}/{w.exercises.length} · ⏱ {elapsedText}</p>
        </div>
        <button type="button" className={btnSecondary} onClick={() => setShowOverview((v) => !v)} aria-expanded={showOverview}>
          Übersicht
        </button>
      </div>

      {showOverview && (
        <Card>
          <ol className="space-y-1">
            {w.exercises.map((e, i) => (
              <li key={e.planExerciseId}>
                <button
                  type="button"
                  onClick={() => go(i)}
                  className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-2 text-left ${i === w.current ? 'bg-bordeaux-50 font-semibold' : 'hover:bg-sand-100'}`}
                >
                  <span>{i + 1}. {e.name}</span>
                  <span className={`text-sm ${e.logged.length >= e.sets ? 'text-green-700' : 'text-sand-500'}`}>
                    {e.logged.length}/{e.sets} {e.logged.length >= e.sets ? '✓' : ''}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </Card>
      )}

      {ex.changeBefore && ex.logged.length === 0 && (
        <p className="mb-3 rounded-xl bg-amber-50 p-3 font-medium text-amber-900">⚠ {ex.changeBefore}</p>
      )}

      <Card>
        <div className="flex items-start justify-between gap-2">
          <h1 className="text-xl font-bold text-sand-900">{ex.name}</h1>
          <a
            href={ex.videoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-11 shrink-0 items-center gap-1 rounded-xl bg-bordeaux-700 px-3 text-sm font-semibold text-white"
            aria-label={`Video zu ${ex.name}`}
          >
            <PlayIcon /> Video
          </a>
        </div>
        <p className="mt-1 text-sand-700">
          {ex.sets} × {ex.repMin}–{ex.repMax} {unitOf(ex)}
          {ex.unilateral ? ' pro Seite' : ''}
          {ex.plannedWeight !== null && ex.need !== 'none' ? ` · ${fmtKg(ex.plannedWeight)}${ex.need === 'pair' ? ' pro Hantel' : ''}` : ''}
          {ex.slotLabel ? ` (${ex.slotLabel})` : ''}
        </p>
        {ex.planNote && <p className="text-sm text-sand-500">{ex.planNote}</p>}
        {ex.previous.length > 0 && (
          <p className="mt-2 rounded-lg bg-sand-100 p-2 text-sm text-sand-700">
            Letztes Mal{ex.previousDate ? ` (${new Date(ex.previousDate).toLocaleDateString('de-DE')})` : ''}:{' '}
            {ex.previous.map((p) => (ex.need === 'none' ? `${p.reps}` : `${fmtNum(p.weight)} × ${p.reps}`)).join(' · ')}
          </p>
        )}
        {ex.instructions && (
          <details className="mt-2 text-sm text-sand-700">
            <summary className="min-h-9 cursor-pointer py-1 text-bordeaux-700">Ausführung</summary>
            <p>{ex.instructions}</p>
          </details>
        )}
      </Card>

      {/* Erfasste Sätze */}
      {ex.logged.length > 0 && (
        <ul className="mb-3 space-y-2">
          {ex.logged.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => startEdit(s)}
                className={`flex min-h-12 w-full items-center justify-between rounded-xl border px-3 text-left ${editingId === s.id ? 'border-bordeaux-500 bg-bordeaux-50' : 'border-green-200 bg-green-50'}`}
              >
                <span className="font-semibold text-green-800">✓ Satz {s.setNumber}</span>
                <span className="font-mono text-lg tabular-nums">
                  {ex.need === 'none' ? '' : `${fmtNum(s.weight)} kg × `}{s.reps}{s.rpe !== null ? ` · RPE ${s.rpe}` : ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Eingabe */}
      <Card title={editingId ? `Satz ${ex.logged.find((s) => s.id === editingId)?.setNumber} bearbeiten` : `Satz ${nextSetNumber}${nextSetNumber > ex.sets ? ' (Zusatzsatz)' : ''}`}>
        {ex.need !== 'none' && (
          <div className="mb-3">
            <span className="mb-1 block text-xs font-medium text-sand-700">Gewicht (kg{ex.need === 'pair' ? ' pro Hantel' : ''})</span>
            <div className="flex items-center gap-2">
              <button type="button" className="h-14 w-14 shrink-0 rounded-xl bg-sand-100 text-2xl font-bold text-bordeaux-800" onClick={() => stepWeight(-1)} aria-label="Gewicht verringern">−</button>
              <input className={`${inputCls} h-14 text-center text-2xl font-bold`} inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} aria-label="Gewicht" />
              <button type="button" className="h-14 w-14 shrink-0 rounded-xl bg-sand-100 text-2xl font-bold text-bordeaux-800" onClick={() => stepWeight(1)} aria-label="Gewicht erhöhen">+</button>
            </div>
          </div>
        )}
        <div className="mb-3">
          <span className="mb-1 block text-xs font-medium text-sand-700">{ex.timed ? 'Sekunden' : 'Wiederholungen'}{ex.unilateral ? ' (pro Seite)' : ''}</span>
          <div className="flex items-center gap-2">
            <button type="button" className="h-14 w-14 shrink-0 rounded-xl bg-sand-100 text-2xl font-bold text-bordeaux-800" onClick={() => stepReps(-1)} aria-label="Weniger">−</button>
            <input className={`${inputCls} h-14 text-center text-2xl font-bold`} inputMode="numeric" value={reps} onChange={(e) => setReps(e.target.value)} aria-label={unitOf(ex)} />
            <button type="button" className="h-14 w-14 shrink-0 rounded-xl bg-sand-100 text-2xl font-bold text-bordeaux-800" onClick={() => stepReps(1)} aria-label="Mehr">+</button>
          </div>
        </div>
        <fieldset className="mb-3">
          <legend className="mb-1 text-xs font-medium text-sand-700">RPE – Anstrengung (optional, 10 = nichts mehr möglich)</legend>
          <div className="grid grid-cols-5 gap-1.5">
            {Array.from({ length: 10 }, (_, i) => i + 1).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={rpe === v}
                onClick={() => setRpe(rpe === v ? null : v)}
                className={`h-10 rounded-lg text-sm font-semibold ${rpe === v ? 'bg-bordeaux-700 text-white' : 'bg-sand-100 text-sand-700'}`}
              >
                {v}
              </button>
            ))}
          </div>
        </fieldset>
        {prevForSet && !editingId && (
          <button
            type="button"
            className="mb-2 min-h-11 w-full rounded-xl border border-sand-300 text-sm text-sand-700 hover:bg-sand-100"
            onClick={() => {
              setWeight(fmtNum(prevForSet.weight))
              setReps(String(prevForSet.reps))
              setRpe(prevForSet.rpe)
            }}
          >
            Wie letztes Mal: {ex.need === 'none' ? '' : `${fmtNum(prevForSet.weight)} kg × `}{prevForSet.reps}
          </button>
        )}
        <Message msg={msg} />
        <button type="button" className={`${btnPrimary} min-h-14 w-full text-lg`} onClick={logSet}>
          {editingId ? 'Änderung speichern' : '✓ Satz erledigt'}
        </button>
        {editingId && (
          <div className="mt-2 flex gap-2">
            <button type="button" className={`${btnSecondary} flex-1`} onClick={() => setEditingId(null)}>Abbrechen</button>
            <button type="button" className={`${btnDanger} flex-1`} onClick={() => deleteSet(editingId)}>Satz löschen</button>
          </div>
        )}
      </Card>

      <Card>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-sand-700">Notiz zur Übung</span>
          <textarea className={`${inputCls} min-h-16`} value={ex.note} onChange={(e) => changeExercise({ note: e.target.value })} maxLength={300} />
        </label>
      </Card>

      <div className="flex gap-2">
        <button type="button" className={`${btnSecondary} flex-1`} onClick={() => go(w.current - 1)} disabled={w.current === 0}>← Zurück</button>
        {!isLast ? (
          <button type="button" className={`${plannedDone ? btnPrimary : btnSecondary} flex-1`} onClick={() => go(w.current + 1)}>Weiter →</button>
        ) : (
          <button type="button" className={`${btnPrimary} flex-1`} onClick={finish}>Training beenden</button>
        )}
      </div>

      <Card title="Notiz zur Einheit">
        <textarea className={`${inputCls} min-h-16`} value={w.notes} onChange={(e) => onChange({ ...w, notes: e.target.value })} maxLength={500} aria-label="Notiz zur Einheit" />
        <div className="mt-3 flex flex-col gap-2">
          {!isLast && <button type="button" className={btnSecondary} onClick={finish}>Training jetzt beenden</button>}
          <button type="button" className={btnDanger} onClick={discard}>Training verwerfen</button>
        </div>
      </Card>

      {rest && (
        <RestTimer
          endsAt={rest.endsAt}
          duration={rest.duration}
          nextLabel={nextLabel}
          onAdjust={(d) => setRest((r) => (r ? { ...r, endsAt: Math.max(Date.now(), r.endsAt + d * 1000), duration: Math.max(1, r.duration + d) } : r))}
          onClose={() => setRest(null)}
        />
      )}
    </div>
  )
}

/* ==================================================================== */
/* Zusammenfassung                                                       */
/* ==================================================================== */
function SummaryView({ data, onDone }: { data: SummaryData; onDone: () => void }) {
  const { handles, plates } = useEquipment()
  const [applied, setApplied] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<Msg>(null)
  const actionable = data.suggestions.filter((s) => s.newWeight !== null && !applied.has(s.planExerciseId))

  const apply = async (list: Suggestion[]) => {
    if (list.length === 0) return
    setBusy(true)
    setMsg(null)
    for (const s of list) {
      const { error } = await supabase.from('plan_exercises').update({ target_weight_kg: s.newWeight }).eq('id', s.planExerciseId)
      if (error) {
        setBusy(false)
        return setMsg({ text: navigator.onLine ? dbError(error) : 'Offline – Vorschläge bitte später übernehmen.', ok: false })
      }
    }
    const plan = await supabase.from('plans').select('minimize_weight_changes').eq('id', data.planId).maybeSingle()
    const err = await reoptimizePlan(data.planId, equipmentContext(handles, plates, plan.data?.minimize_weight_changes ?? true))
    setBusy(false)
    setApplied((prev) => new Set([...prev, ...list.map((s) => s.planExerciseId)]))
    setMsg(err ? { text: err, ok: false } : { text: 'Übernommen – das Hantel-Setup im Plan wurde neu berechnet.', ok: true })
  }

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold text-bordeaux-800">Stark! 💪</h1>
      <p className="mb-4 text-sand-700">{data.dayName} abgeschlossen.</p>

      <dl className="mb-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl bg-white p-3 shadow-sm">
          <dt className="text-xs text-sand-700">Dauer</dt>
          <dd className="text-xl font-bold">{data.minutes} min</dd>
        </div>
        <div className="rounded-2xl bg-white p-3 shadow-sm">
          <dt className="text-xs text-sand-700">Sätze</dt>
          <dd className="text-xl font-bold">{data.sets}</dd>
        </div>
        <div className="rounded-2xl bg-white p-3 shadow-sm">
          <dt className="text-xs text-sand-700">Volumen</dt>
          <dd className="text-xl font-bold">{Math.round(data.volume).toLocaleString('de-DE')} kg</dd>
        </div>
      </dl>

      {data.prs.length > 0 && (
        <Card title="🏆 Bestleistungen">
          <ul className="space-y-1 text-sm">
            {data.prs.map((p) => (
              <li key={p.name}>
                <span className="font-semibold">{p.name}</span>: {fmtKg(p.weight)} (bisher {fmtKg(p.previous)})
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Vorschläge für das nächste Mal">
        {data.suggestions.length === 0 ? (
          <p className="text-sm text-sand-700">Keine Sätze erfasst.</p>
        ) : (
          <ul className="space-y-3">
            {data.suggestions.map((s) => (
              <li key={s.planExerciseId} className="rounded-xl border border-sand-200 p-3">
                <p className="font-semibold text-sand-900">{s.name}</p>
                <p className={`text-sm ${s.kind === 'increase' ? 'text-green-800' : s.kind === 'decrease' ? 'text-amber-800' : 'text-sand-700'}`}>{s.text}</p>
                {s.newWeight !== null && (
                  applied.has(s.planExerciseId) ? (
                    <p className="mt-1 text-sm font-medium text-green-700">✓ übernommen</p>
                  ) : (
                    <button type="button" className={`${btnSecondary} mt-2`} onClick={() => apply([s])} disabled={busy}>
                      {fmtKg(s.newWeight)} übernehmen
                    </button>
                  )
                )}
              </li>
            ))}
          </ul>
        )}
        {actionable.length > 1 && (
          <button type="button" className={`${btnPrimary} mt-3 w-full`} onClick={() => apply(actionable)} disabled={busy}>
            Alle {actionable.length} Gewichtsvorschläge übernehmen
          </button>
        )}
        <Message msg={msg} />
      </Card>

      <button type="button" className={`${btnPrimary} w-full`} onClick={onDone}>Fertig</button>
    </div>
  )
}
