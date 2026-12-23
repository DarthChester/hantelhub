import { supabase } from './supabase'
import { dbError } from './errors'
import { checkExercise, type Environment } from './availability'
import { needOf, optimizeDay, type DayResult, type EquipmentContext } from './planner'
import { TEMPLATES, TIMED_EXERCISES, defaultsFor, type ExerciseDefaults } from '../data/planDefaults'
import type { Exercise, Handle, PlanDay, PlanExercise, Plate, Profile, SlotKey } from './types'

export function equipmentContext(handles: Handle[], plates: Plate[], minimize: boolean): EquipmentContext {
  const dumbbells = handles.filter((h) => h.handle_type === 'kurzhantel')
  const handleCount = dumbbells.reduce((s, h) => s + Number(h.quantity), 0)
  const main = [...dumbbells].sort((a, b) => Number(b.quantity) - Number(a.quantity))[0]
  return { handleWeight: main ? Number(main.handle_weight_kg) : 0, handleCount, plates, minimize }
}

export function computeDay(rows: PlanExercise[], ctx: EquipmentContext): DayResult {
  return optimizeDay(
    rows.map((r) => ({
      id: r.id,
      name: r.exercise.name,
      need: needOf(r.exercise.dumbbells_required),
      target: r.target_weight_kg,
      locked: r.weight_locked
    })),
    ctx
  )
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v))

export async function loadPlanData(planId: string): Promise<{ days: PlanDay[]; rows: PlanExercise[]; error: string | null }> {
  const d = await supabase.from('plan_days').select('*').eq('plan_id', planId).order('day_order')
  if (d.error) return { days: [], rows: [], error: dbError(d.error) }
  const days = (d.data ?? []) as PlanDay[]
  if (days.length === 0) return { days, rows: [], error: null }
  const r = await supabase
    .from('plan_exercises')
    .select('*, exercise:exercises(*)')
    .in('plan_day_id', days.map((x) => x.id))
    .order('sort_order')
  if (r.error) return { days, rows: [], error: dbError(r.error) }
  const rows = (r.data ?? [])
    .filter((x) => x.exercise)
    .map((x) => ({
      ...x,
      sets: Number(x.sets),
      rep_min: Number(x.rep_min),
      rep_max: Number(x.rep_max),
      sort_order: Number(x.sort_order),
      target_weight_kg: num(x.target_weight_kg),
      rest_seconds: num(x.rest_seconds),
      weight_locked: Boolean(x.weight_locked)
    })) as PlanExercise[]
  return { days, rows, error: null }
}

/** Speichert Setup und Stufen-Zuordnung eines Tages. */
export async function saveDayResult(dayId: string, rows: PlanExercise[], result: DayResult): Promise<string | null> {
  const d = await supabase.from('plan_days').update({ handle_setup: result.setup }).eq('id', dayId)
  if (d.error) return dbError(d.error)
  for (const item of result.items) {
    const row = rows.find((r) => r.id === item.id)
    if (row && row.weight_slot !== item.slot) {
      const u = await supabase.from('plan_exercises').update({ weight_slot: item.slot }).eq('id', item.id)
      if (u.error) return dbError(u.error)
    }
  }
  return null
}

export async function reoptimizePlan(planId: string, ctx: EquipmentContext): Promise<string | null> {
  const { days, rows, error } = await loadPlanData(planId)
  if (error) return error
  for (const day of days) {
    const dayRows = rows.filter((r) => r.plan_day_id === day.id)
    const err = await saveDayResult(day.id, dayRows, computeDay(dayRows, ctx))
    if (err) return err
  }
  return null
}

/** Macht genau einen Plan aktiv und prüft, ob es geklappt hat. */
export async function activatePlan(planId: string): Promise<string | null> {
  const off = await supabase.from('plans').update({ is_active: false }).eq('is_active', true).neq('id', planId)
  if (off.error) return dbError(off.error)
  const on = await supabase.from('plans').update({ is_active: true }).eq('id', planId).select('id')
  if (on.error) return dbError(on.error)
  if (!on.data || on.data.length === 0) return 'Plan konnte nicht aktiviert werden.'
  return null
}

export function rowFromDefaults(ex: Exercise, d: ExerciseDefaults) {
  return {
    exercise_id: ex.id,
    sets: d.sets,
    rep_min: d.repMin,
    rep_max: d.repMax,
    target_weight_kg: d.kg,
    rest_seconds: d.rest,
    weight_locked: false,
    weight_slot: (ex.dumbbells_required > 0 ? 'schwer' : 'koerper') as SlotKey,
    notes: TIMED_EXERCISES.has(ex.name) ? 'Wdh. = Sekunden halten' : null
  }
}

/**
 * Wählt Übungen für Tag A/B passend zu Ausrüstung, Raum und Zeitbudget.
 * avoid: Übungen des bisherigen Plans – werden für eine neue Variante nach hinten gestellt.
 */
export function selectExercises(exercises: Exercise[], env: Environment, minutes: number, avoid: Set<string> = new Set()) {
  const suitable = exercises.filter((e) => e.is_active && checkExercise(e, env).length === 0)
  const byName = new Map(suitable.map((e) => [e.name, e]))
  const usedOverall = new Set<string>()

  return TEMPLATES.map((t) => {
    const chosen: { ex: Exercise; d: ExerciseDefaults }[] = []
    let total = 5
    for (const slot of t.slots) {
      const named = slot.candidates.map((n) => byName.get(n)).filter((e): e is Exercise => !!e)
      const fallback = suitable.filter((e) => e.primary_muscles.some((m) => slot.fallbackMuscles.includes(m)))
      const free = (e: Exercise) => !chosen.some((c) => c.ex.id === e.id)
      const fresh = (e: Exercise) => free(e) && !usedOverall.has(e.id)
      const ex =
        named.find((e) => fresh(e) && !avoid.has(e.id)) ??
        (avoid.size > 0 ? fallback.find((e) => fresh(e) && !avoid.has(e.id)) : undefined) ??
        named.find(fresh) ??
        named.find(free) ??
        fallback.find(fresh)
      if (!ex) continue
      const d = defaultsFor(ex)
      const add = (d.sets * ((ex.is_unilateral ? 75 : 40) + d.rest)) / 60
      if (chosen.length >= 4 && total + add > minutes) continue
      chosen.push({ ex, d })
      total += add
    }
    chosen.forEach((c) => usedOverall.add(c.ex.id))
    return { name: t.name, chosen }
  })
}

export async function generatePlan(args: {
  userId: string
  exercises: Exercise[]
  env: Environment
  profile: Profile | null
  handles: Handle[]
  plates: Plate[]
  /** Übungen des aktuellen Plans → neue Variante mit anderen Übungen */
  avoidExerciseIds?: string[]
  variantNumber?: number
}): Promise<{ planId: string | null; error: string | null }> {
  const minutes = args.profile?.session_minutes ?? 40
  const selection = selectExercises(args.exercises, args.env, minutes, new Set(args.avoidExerciseIds ?? []))
  if (selection.every((d) => d.chosen.length === 0)) {
    return { planId: null, error: 'Keine passenden Übungen gefunden – bitte zuerst die Übungsbibliothek laden.' }
  }

  const n = args.variantNumber ?? 1
  const plan = await supabase
    .from('plans')
    .insert({
      user_id: args.userId,
      name: `Ganzkörper A/B – Variante ${n} (${new Date().toLocaleDateString('de-DE')})`,
      is_active: false,
      sessions_per_week: args.profile?.sessions_per_week ?? 2,
      minimize_weight_changes: true
    })
    .select()
    .single()
  if (plan.error || !plan.data) return { planId: null, error: plan.error ? dbError(plan.error) : 'Plan konnte nicht angelegt werden.' }
  const planId = plan.data.id as string

  const days = await supabase
    .from('plan_days')
    .insert(selection.map((d, i) => ({ user_id: args.userId, plan_id: planId, name: d.name, day_order: i })))
    .select()
  if (days.error || !days.data) return { planId, error: days.error ? dbError(days.error) : 'Trainingstage fehlen.' }

  const rows = selection.flatMap((d, i) => {
    const day = days.data.find((x) => Number(x.day_order) === i)
    if (!day) return []
    return d.chosen.map((c, idx) => ({ ...rowFromDefaults(c.ex, c.d), user_id: args.userId, plan_day_id: day.id, sort_order: idx }))
  })
  const ins = await supabase.from('plan_exercises').insert(rows)
  if (ins.error) return { planId, error: dbError(ins.error) }

  const err = await reoptimizePlan(planId, equipmentContext(args.handles, args.plates, true))
  if (err) return { planId, error: err }
  const act = await activatePlan(planId)
  return { planId, error: act }
}
