import { supabase } from './supabase'
import { dbError } from './errors'
import { needOf, type Need } from './planner'

export type RangeKey = '4w' | '3m' | '6m' | '1j' | 'alle'
export const RANGES: { key: RangeKey; label: string; days: number | null }[] = [
  { key: '4w', label: '4 Wochen', days: 28 },
  { key: '3m', label: '3 Monate', days: 91 },
  { key: '6m', label: '6 Monate', days: 182 },
  { key: '1j', label: '1 Jahr', days: 365 },
  { key: 'alle', label: 'Alles', days: null }
]

export function rangeStart(key: RangeKey): Date | null {
  const days = RANGES.find((r) => r.key === key)?.days ?? null
  if (days === null) return null
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - days)
  return d
}

export type WorkoutRecord = {
  id: string
  plan_day_id: string | null
  plan_day_name: string | null
  started_at: string
  finished_at: string | null
  notes: string | null
}

export type SetRecord = {
  workoutId: string
  exerciseId: string | null
  name: string
  weight: number
  reps: number
  completedAt: string
  primary: string[]
  need: Need
  /** 2 bei Paar- oder einseitigen Übungen (beide Hanteln/Seiten bewegt) */
  factor: 1 | 2
}

export type BodyWeight = { id: string; measured_on: string; weight_kg: number; note: string | null }

/** Datum als YYYY-MM-DD in lokaler Zeit */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })
}

export async function loadStats(from: Date | null): Promise<{
  workouts: WorkoutRecord[]
  sets: SetRecord[]
  bodyWeights: BodyWeight[]
  error: string | null
}> {
  let wq = supabase
    .from('workouts')
    .select('id, plan_day_id, plan_day_name, started_at, finished_at, notes')
    .not('finished_at', 'is', null)
    .order('started_at')
  let sq = supabase
    .from('workout_sets')
    .select('workout_id, exercise_id, exercise_name, weight_kg, reps, completed_at, exercise:exercises(primary_muscles, dumbbells_required, is_unilateral)')
    .order('completed_at')
    .limit(10000)
  let bq = supabase.from('body_weights').select('id, measured_on, weight_kg, note').order('measured_on')
  if (from) {
    wq = wq.gte('started_at', from.toISOString())
    sq = sq.gte('completed_at', from.toISOString())
    bq = bq.gte('measured_on', dayKey(from))
  }
  const [w, s, b] = await Promise.all([wq, sq, bq])
  const err = w.error ?? s.error ?? b.error
  const workouts = (w.data ?? []) as WorkoutRecord[]
  const finished = new Set(workouts.map((x) => x.id))
  const sets: SetRecord[] = (s.data ?? [])
    .filter((x) => finished.has(x.workout_id as string))
    .map((x) => {
      const ex = (Array.isArray(x.exercise) ? x.exercise[0] : x.exercise) as
        | { primary_muscles: string[]; dumbbells_required: number; is_unilateral: boolean }
        | null
      const need = needOf(ex ? Number(ex.dumbbells_required) : 0)
      return {
        workoutId: x.workout_id as string,
        exerciseId: (x.exercise_id as string | null) ?? null,
        name: x.exercise_name as string,
        weight: Number(x.weight_kg),
        reps: Number(x.reps),
        completedAt: x.completed_at as string,
        primary: ex?.primary_muscles ?? [],
        need,
        factor: need === 'pair' || ex?.is_unilateral ? 2 : 1
      }
    })
  const bodyWeights = (b.data ?? []).map((x) => ({ ...x, weight_kg: Number(x.weight_kg) })) as BodyWeight[]
  return { workouts, sets, bodyWeights, error: err ? dbError(err) : null }
}

export const setVolume = (s: SetRecord) => s.weight * s.reps * s.factor

export function perWorkout(workouts: WorkoutRecord[], sets: SetRecord[]) {
  return workouts.map((w) => {
    const mine = sets.filter((s) => s.workoutId === w.id)
    return {
      id: w.id,
      date: w.started_at,
      label: shortDate(w.started_at),
      name: w.plan_day_name ?? 'Training',
      volume: Math.round(mine.reduce((sum, s) => sum + setVolume(s), 0)),
      sets: mine.length,
      minutes: w.finished_at ? Math.max(1, Math.round((new Date(w.finished_at).getTime() - new Date(w.started_at).getTime()) / 60000)) : null
    }
  })
}

export function exerciseList(sets: SetRecord[]) {
  const map = new Map<string, { name: string; count: number; need: Need; workouts: Set<string> }>()
  for (const s of sets) {
    const e = map.get(s.name) ?? { name: s.name, count: 0, need: s.need, workouts: new Set<string>() }
    e.count++
    e.workouts.add(s.workoutId)
    map.set(s.name, e)
  }
  return [...map.values()].map((e) => ({ name: e.name, need: e.need, sessions: e.workouts.size })).sort((a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name, 'de'))
}

export function exerciseSeries(workouts: WorkoutRecord[], sets: SetRecord[], name: string) {
  return workouts
    .map((w) => {
      const mine = sets.filter((s) => s.workoutId === w.id && s.name === name)
      if (mine.length === 0) return null
      const maxWeight = Math.max(...mine.map((s) => s.weight))
      const bestReps = Math.max(...mine.filter((s) => s.weight === maxWeight).map((s) => s.reps))
      return {
        date: w.started_at,
        label: shortDate(w.started_at),
        maxWeight,
        bestReps,
        maxReps: Math.max(...mine.map((s) => s.reps)),
        volume: Math.round(mine.reduce((sum, s) => sum + setVolume(s), 0)),
        sets: mine.map((s) => ({ weight: s.weight, reps: s.reps }))
      }
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
}

/** Volumen und Sätze je Muskel – bei mehreren primären Muskeln wird das Volumen aufgeteilt */
export function muscleTotals(sets: SetRecord[]) {
  const map = new Map<string, { muscle: string; volume: number; sets: number }>()
  for (const s of sets) {
    const muscles = s.primary.length ? s.primary : ['Sonstige']
    for (const m of muscles) {
      const e = map.get(m) ?? { muscle: m, volume: 0, sets: 0 }
      e.volume += setVolume(s) / muscles.length
      e.sets += 1
      map.set(m, e)
    }
  }
  return [...map.values()].map((e) => ({ ...e, volume: Math.round(e.volume) }))
}
