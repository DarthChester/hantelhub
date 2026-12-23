import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useEquipment } from '../hooks/useEquipment'
import { dbError } from '../lib/errors'
import { buildEnvironment, checkExercise } from '../lib/availability'
import { estimateMinutes, SLOT_LABELS, type DayResult } from '../lib/planner'
import { activatePlan, computeDay, equipmentContext, generatePlan, loadPlanData, reoptimizePlan, rowFromDefaults, saveDayResult } from '../lib/planStore'
import { defaultsFor, TIMED_EXERCISES } from '../data/planDefaults'
import { SEED_EXERCISES } from '../data/seedExercises'
import { fmtKg } from '../lib/format'
import { youtubeUrl } from '../lib/youtube'
import { MUSCLE_GROUPS } from '../lib/muscles'
import type { Exercise, Plan, PlanDay, PlanExercise } from '../lib/types'
import Card from '../components/Card'
import Modal from '../components/Modal'
import HandleSetupCard from '../components/HandleSetupCard'
import ExercisePicker from '../components/ExercisePicker'
import PlanExerciseEditor, { type PlanExercisePatch } from '../components/PlanExerciseEditor'
import { Chip, Message, type Msg, btnDanger, btnPrimary, btnSecondary } from '../components/Form'
import { ArrowDownIcon, ArrowUpIcon, PlayIcon, PlusIcon } from '../components/Icons'

type ModalState = { type: 'edit'; row: PlanExercise } | { type: 'swap'; row: PlanExercise } | { type: 'add' } | null

function setupSummary(r: DayResult | undefined): string {
  if (!r?.setup) return 'ohne Hanteln'
  return r.setup.slots.filter((s) => s.used).map((s) => `${s.label} ${fmtKg(s.weight)}`).join(', ') || 'ohne Hanteln'
}

/** Vergleich unabhängig von der Schlüssel-Reihenfolge (jsonb sortiert Schlüssel um) */
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`
  if (value && typeof value === 'object') {
    return `{${Object.keys(value as Record<string, unknown>).sort().map((k) => `${k}:${stable((value as Record<string, unknown>)[k])}`).join(',')}}`
  }
  return JSON.stringify(value ?? null)
}

function groupsOf(ex: Exercise): string[] {
  return Object.entries(MUSCLE_GROUPS)
    .filter(([, muscles]) => ex.primary_muscles.some((m) => muscles.includes(m)))
    .map(([g]) => g)
}

export default function Plaene() {
  const { user } = useAuth()
  const { profile, handles, plates, items, loading: eqLoading } = useEquipment()
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [plans, setPlans] = useState<Plan[]>([])
  const [days, setDays] = useState<PlanDay[]>([])
  const [rows, setRows] = useState<PlanExercise[]>([])
  const [dayId, setDayId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<Msg>(null)
  const [modal, setModal] = useState<ModalState>(null)

  const plan = plans.find((p) => p.is_active) ?? null
  const env = useMemo(() => buildEnvironment(profile, handles, plates, items), [profile, handles, plates, items])
  const ctx = useMemo(() => equipmentContext(handles, plates, plan?.minimize_weight_changes ?? true), [handles, plates, plan])
  const defaultRest = profile?.default_rest_seconds ?? 90

  const loadPlans = useCallback(async () => {
    const [ex, pl] = await Promise.all([
      supabase.from('exercises').select('*').order('name'),
      supabase.from('plans').select('*').order('created_at', { ascending: false })
    ])
    if (ex.error || pl.error) setMsg({ text: dbError((ex.error ?? pl.error)!), ok: false })
    setExercises((ex.data ?? []) as Exercise[])
    const list = (pl.data ?? []) as Plan[]
    setPlans(list)
    const active = list.find((p) => p.is_active)
    if (active) {
      const data = await loadPlanData(active.id)
      if (data.error) setMsg({ text: data.error, ok: false })
      setDays(data.days)
      setRows(data.rows)
      setDayId((cur) => (cur && data.days.some((d) => d.id === cur) ? cur : data.days[0]?.id ?? null))
    } else {
      setDays([])
      setRows([])
      setDayId(null)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    loadPlans()
  }, [loadPlans])

  const results = useMemo(() => {
    const map = new Map<string, DayResult>()
    for (const d of days) map.set(d.id, computeDay(rows.filter((r) => r.plan_day_id === d.id), ctx))
    return map
  }, [days, rows, ctx])

  // Gespeichertes Setup aktuell halten (z. B. nach Änderung der Ausrüstung)
  useEffect(() => {
    if (eqLoading || loading) return
    for (const d of days) {
      const r = results.get(d.id)
      if (r && stable(r.setup) !== stable(d.handle_setup)) {
        saveDayResult(d.id, rows.filter((x) => x.plan_day_id === d.id), r)
      }
    }
  }, [results, days, rows, eqLoading, loading])

  /** Führt eine Änderung aus, rechnet den Tag neu und zeigt die Auswirkung. */
  const mutate = async (targetDayId: string, action: () => Promise<string | null>) => {
    if (!plan) return 'Kein aktiver Plan.'
    setBusy(true)
    const before = results.get(targetDayId)
    const err = await action()
    if (err) {
      setBusy(false)
      setMsg({ text: err, ok: false })
      return err
    }
    const data = await loadPlanData(plan.id)
    const dayRows = data.rows.filter((r) => r.plan_day_id === targetDayId)
    const after = computeDay(dayRows, ctx)
    await saveDayResult(targetDayId, dayRows, after)
    setDays(data.days)
    setRows(data.rows)
    setBusy(false)
    const changeText = `Umbauten: ${before?.changes ?? 0} → ${after.changes}`
    const setupText = setupSummary(before) !== setupSummary(after) ? ` · Setup jetzt: ${setupSummary(after)}` : ' · Setup unverändert'
    setMsg({ text: `Gespeichert. ${changeText}${setupText}`, ok: true })
    setModal(null)
    return null
  }

  const generate = async () => {
    if (!user) return
    if (plan && !window.confirm('Neue Variante erstellen? Sie nutzt möglichst andere Übungen. Der aktuelle Plan bleibt gespeichert und kann wieder aktiviert werden.')) return
    setBusy(true)
    setMsg(null)
    const res = await generatePlan({
      userId: user.id,
      exercises,
      env,
      profile,
      handles,
      plates,
      avoidExerciseIds: plan ? rows.map((r) => r.exercise_id) : [],
      variantNumber: plans.length + 1
    })
    setBusy(false)
    setMsg(res.error ? { text: res.error, ok: false } : { text: 'Neuer Plan erstellt und aktiviert.', ok: true })
    await loadPlans()
  }

  const toggleMinimize = async () => {
    if (!plan) return
    setBusy(true)
    const value = !plan.minimize_weight_changes
    const { error } = await supabase.from('plans').update({ minimize_weight_changes: value }).eq('id', plan.id)
    if (!error) await reoptimizePlan(plan.id, { ...ctx, minimize: value })
    setBusy(false)
    if (error) return setMsg({ text: dbError(error), ok: false })
    await loadPlans()
    setMsg({ text: value ? 'Gewichtswechsel werden minimiert.' : 'Jede Übung nutzt ihr Wunschgewicht – Umbauten werden angezeigt.', ok: true })
  }

  const renamePlan = async () => {
    if (!plan) return
    const name = window.prompt('Neuer Name des Plans:', plan.name)?.trim()
    if (!name) return
    const { error } = await supabase.from('plans').update({ name }).eq('id', plan.id)
    if (error) return setMsg({ text: dbError(error), ok: false })
    loadPlans()
  }

  const deletePlan = async () => {
    if (!plan || !window.confirm(`Plan „${plan.name}“ löschen? Bereits erfasste Trainings bleiben erhalten.`)) return
    const { error } = await supabase.from('plans').delete().eq('id', plan.id)
    if (error) return setMsg({ text: dbError(error), ok: false })
    setMsg({ text: 'Plan gelöscht. Aktiviere einen anderen Plan oder erstelle einen neuen.', ok: true })
    loadPlans()
  }

  const activate = async (p: Plan) => {
    setBusy(true)
    const err = await activatePlan(p.id)
    setBusy(false)
    if (err) return setMsg({ text: err, ok: false })
    setDayId(null)
    await loadPlans()
    setMsg({ text: `„${p.name}“ ist jetzt aktiv.`, ok: true })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const dayRows = rows.filter((r) => r.plan_day_id === dayId).sort((a, b) => a.sort_order - b.sort_order)
  const result = dayId ? results.get(dayId) : undefined

  const move = (row: PlanExercise, dir: -1 | 1) =>
    mutate(row.plan_day_id, async () => {
      const list = [...dayRows]
      const i = list.findIndex((r) => r.id === row.id)
      const j = i + dir
      if (j < 0 || j >= list.length) return null
      ;[list[i], list[j]] = [list[j], list[i]]
      for (let k = 0; k < list.length; k++) {
        if (list[k].sort_order !== k) {
          const { error } = await supabase.from('plan_exercises').update({ sort_order: k }).eq('id', list[k].id)
          if (error) return dbError(error)
        }
      }
      return null
    })

  const saveEdit = (row: PlanExercise, patch: PlanExercisePatch) =>
    mutate(row.plan_day_id, async () => {
      const { error } = await supabase.from('plan_exercises').update(patch).eq('id', row.id)
      return error ? dbError(error) : null
    })

  const removeRow = (row: PlanExercise) =>
    mutate(row.plan_day_id, async () => {
      const { error } = await supabase.from('plan_exercises').delete().eq('id', row.id)
      return error ? dbError(error) : null
    })

  const swapRow = (row: PlanExercise, ex: Exercise) =>
    mutate(row.plan_day_id, async () => {
      const base = rowFromDefaults(ex, defaultsFor(ex))
      const { error } = await supabase
        .from('plan_exercises')
        .update({ exercise_id: ex.id, target_weight_kg: base.target_weight_kg, weight_locked: false, notes: base.notes })
        .eq('id', row.id)
      return error ? dbError(error) : null
    })

  const addRow = (ex: Exercise) => {
    if (!dayId || !user) return
    return mutate(dayId, async () => {
      const base = rowFromDefaults(ex, defaultsFor(ex))
      const order = dayRows.length ? Math.max(...dayRows.map((r) => r.sort_order)) + 1 : 0
      const { error } = await supabase.from('plan_exercises').insert({ ...base, user_id: user.id, plan_day_id: dayId, sort_order: order })
      return error ? dbError(error) : null
    })
  }

  const suitable = exercises.filter((e) => e.is_active && checkExercise(e, env).length === 0)
  const inDay = new Set(dayRows.map((r) => r.exercise_id))
  const missingSeeds = SEED_EXERCISES.filter((s) => !exercises.some((e) => e.name === s.name)).length

  const minutes = estimateMinutes(
    dayRows.map((r) => ({ sets: r.sets, rest: r.rest_seconds ?? defaultRest, unilateral: r.exercise.is_unilateral })),
    result?.changes ?? 0
  )

  if (loading || eqLoading) return <p className="text-sand-700">Lade Pläne …</p>

  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold text-bordeaux-800">Pläne</h1>
      <Message msg={msg} />

      {missingSeeds > 0 && exercises.length > 0 && (
        <p className="mb-3 rounded-lg bg-bordeaux-50 p-3 text-sm text-bordeaux-800">
          {missingSeeds} neue Standardübungen verfügbar (z. B. Theraband).{' '}
          <Link to="/uebungen" className="font-semibold underline">Unter Übungen ergänzen</Link>
        </p>
      )}

      {!plan && (
        <Card title="Trainingsplan erstellen">
          <p className="mb-2 text-sm text-sand-700">Der Generator erstellt einen Ganzkörperplan A/B mit Rückenfokus:</p>
          <ul className="mb-3 list-disc pl-5 text-sm text-sand-700">
            <li>{profile?.sessions_per_week ?? 2} Einheit(en) pro Woche – A und B wechseln sich ab</li>
            <li>ca. {profile?.session_minutes ?? 40} Minuten pro Einheit</li>
            <li>nur Übungen, die zu Ausrüstung und Deckenhöhe passen</li>
            <li>ein festes Hantel-Setup pro Einheit, möglichst ohne Umbau</li>
          </ul>
          {handles.length === 0 && (
            <p className="mb-2 text-sm text-amber-800">
              Noch keine Hanteln hinterlegt – <Link to="/einstellungen/ausruestung" className="underline">Ausrüstung anlegen</Link>.
            </p>
          )}
          {exercises.length === 0 && (
            <p className="mb-2 text-sm text-amber-800">
              Noch keine Übungen – <Link to="/uebungen" className="underline">Startbibliothek laden</Link>.
            </p>
          )}
          <button type="button" className={`${btnPrimary} w-full`} onClick={generate} disabled={busy || exercises.length === 0}>
            {busy ? 'Erstelle Plan …' : 'Plan generieren'}
          </button>
        </Card>
      )}

      {plan && (
        <>
          <Card>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-bordeaux-600">Aktiver Plan</p>
                <h2 className="font-semibold text-sand-900">{plan.name}</h2>
              </div>
              <button type="button" className="min-h-11 px-2 text-sm text-bordeaux-700 underline" onClick={renamePlan}>
                Umbenennen
              </button>
            </div>
            <label className="mt-2 flex min-h-11 items-start gap-3">
              <input type="checkbox" className="mt-1 h-5 w-5 accent-bordeaux-700" checked={plan.minimize_weight_changes} onChange={toggleMinimize} disabled={busy} />
              <span>
                Gewichtswechsel minimieren
                <span className="block text-xs text-sand-500">Ein festes Hantel-Setup pro Einheit statt exakter Wunschgewichte.</span>
              </span>
            </label>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className={btnSecondary} onClick={generate} disabled={busy}>Neue Variante erstellen</button>
              <button type="button" className={btnDanger} onClick={deletePlan} disabled={busy}>Plan löschen</button>
            </div>
            <p className="mt-2 text-xs text-sand-500">
              Tipp: Einen Plan 6–8 Wochen beibehalten, damit du dich in den Übungen steigern kannst – danach eine neue Variante erstellen.
            </p>
          </Card>

          <div className="mb-3 flex flex-wrap gap-2" role="tablist" aria-label="Trainingstage">
            {days.map((d) => (
              <Chip key={d.id} active={d.id === dayId} onClick={() => setDayId(d.id)}>{d.name}</Chip>
            ))}
          </div>

          {result && <HandleSetupCard result={result} exerciseCount={dayRows.length} totalSets={dayRows.reduce((s, r) => s + r.sets, 0)} minutes={minutes} />}

          <ul className="space-y-3">
            {dayRows.map((row, idx) => {
              const r = result?.items.find((x) => x.id === row.id)
              const isBand = row.exercise.required_equipment.includes('band')
              const unit = TIMED_EXERCISES.has(row.exercise.name) ? 'Sek.' : 'Wdh.'
              return (
                <li key={row.id}>
                  {r?.changeBefore && (
                    <p className="mb-1 rounded-lg bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800">⚠ {r.changeBefore}</p>
                  )}
                  <div className="flex items-stretch gap-2 rounded-2xl border border-sand-200 bg-white p-3 shadow-sm">
                    <div className="flex flex-col justify-center">
                      <button type="button" className="flex h-10 w-10 items-center justify-center rounded-lg text-bordeaux-700 hover:bg-bordeaux-50 disabled:opacity-30" aria-label="Nach oben" disabled={idx === 0 || busy} onClick={() => move(row, -1)}>
                        <ArrowUpIcon />
                      </button>
                      <button type="button" className="flex h-10 w-10 items-center justify-center rounded-lg text-bordeaux-700 hover:bg-bordeaux-50 disabled:opacity-30" aria-label="Nach unten" disabled={idx === dayRows.length - 1 || busy} onClick={() => move(row, 1)}>
                        <ArrowDownIcon />
                      </button>
                    </div>
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setModal({ type: 'edit', row })}>
                      <span className="block font-semibold text-sand-900">{row.exercise.name}</span>
                      <span className="block text-sm text-sand-700">
                        {row.sets} × {row.rep_min}–{row.rep_max} {unit} · Pause {row.rest_seconds ?? defaultRest} s
                      </span>
                      <span className="mt-1 flex flex-wrap gap-1.5 text-xs">
                        {r && r.weight !== null ? (
                          <span className="rounded-full bg-bordeaux-700 px-2 py-0.5 font-semibold text-white">
                            {SLOT_LABELS[r.slot]} · {fmtKg(r.weight)}
                          </span>
                        ) : (
                          <span className="rounded-full bg-sand-100 px-2 py-0.5 text-sand-700">{isBand ? 'Theraband' : 'Körpergewicht'}</span>
                        )}
                        {row.weight_locked && <span className="rounded-full bg-sand-100 px-2 py-0.5 text-sand-700">fixiert</span>}
                        {r && r.deviation !== null && Math.abs(r.deviation) >= 0.05 && row.target_weight_kg !== null && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">Wunsch {fmtKg(row.target_weight_kg)}</span>
                        )}
                      </span>
                      {row.notes && <span className="mt-1 block text-xs text-sand-500">{row.notes}</span>}
                    </button>
                    <a
                      href={youtubeUrl(row.exercise)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex w-11 shrink-0 items-center justify-center rounded-xl text-bordeaux-700 hover:bg-bordeaux-50"
                      aria-label={`Video zu ${row.exercise.name}`}
                    >
                      <PlayIcon className="h-6 w-6" />
                    </a>
                  </div>
                </li>
              )
            })}
          </ul>

          {dayId && (
            <button type="button" className={`${btnSecondary} mt-3 w-full`} onClick={() => setModal({ type: 'add' })} disabled={busy}>
              <PlusIcon /> Übung hinzufügen
            </button>
          )}

          <Link to="/training" className={`${btnPrimary} mt-3 w-full`}>Training starten</Link>
        </>
      )}

      {plans.length > 0 && (
        <Card title={`Alle Pläne (${plans.length})`}>
          <ul className="space-y-2">
            {plans.map((p) => (
              <li key={p.id} className={`flex items-center justify-between gap-2 rounded-xl border p-3 ${p.is_active ? 'border-bordeaux-300 bg-bordeaux-50' : 'border-sand-200'}`}>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-sand-900">{p.name}</span>
                  <span className="block text-xs text-sand-500">erstellt am {new Date(p.created_at).toLocaleDateString('de-DE')}</span>
                </span>
                {p.is_active ? (
                  <span className="shrink-0 rounded-full bg-bordeaux-700 px-3 py-1 text-xs font-semibold text-white">aktiv</span>
                ) : (
                  <button type="button" className={`${btnSecondary} shrink-0`} onClick={() => activate(p)} disabled={busy}>Aktivieren</button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Modal
        open={modal !== null}
        title={modal?.type === 'add' ? 'Übung hinzufügen' : modal?.type === 'swap' ? `${modal.row.exercise.name} tauschen` : modal?.type === 'edit' ? modal.row.exercise.name : ''}
        onClose={() => setModal(null)}
      >
        {modal?.type === 'edit' && (
          <PlanExerciseEditor
            key={modal.row.id}
            row={modal.row}
            defaultRest={defaultRest}
            onSave={(patch) => saveEdit(modal.row, patch)}
            onSwap={() => setModal({ type: 'swap', row: modal.row })}
            onDelete={() => removeRow(modal.row)}
            onClose={() => setModal(null)}
          />
        )}
        {modal?.type === 'swap' && (() => {
          const current = modal.row.exercise
          const groups = groupsOf(current)
          const candidates = suitable.filter((e) => !inDay.has(e.id))
          const suggested = candidates
            .filter((e) => groupsOf(e).some((g) => groups.includes(g)))
            .sort((a, b) => Number(b.dumbbells_required === current.dumbbells_required) - Number(a.dumbbells_required === current.dumbbells_required))
            .map((e) => e.id)
          return <ExercisePicker exercises={candidates} suggestedIds={suggested} onPick={(ex) => swapRow(modal.row, ex)} />
        })()}
        {modal?.type === 'add' && (
          <ExercisePicker exercises={suitable.filter((e) => !inDay.has(e.id))} onPick={(ex) => addRow(ex)} />
        )}
      </Modal>
    </div>
  )
}
