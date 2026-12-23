import { supabase } from './supabase'
import type { HandleSetup } from './types'
import type { Need } from './planner'

/* ====================================================================
   Aktives Training (lokal gespeichert) + Offline-Synchronisation
   Alle Änderungen landen zuerst im Handy-Speicher und in einer
   Warteschlange. Diese wird an Supabase übertragen, sobald Netz da ist.
   ==================================================================== */

export type LoggedSet = { id: string; setNumber: number; weight: number; reps: number; rpe: number | null; completedAt: string }
export type PrevSet = { weight: number; reps: number; rpe: number | null }

export type WorkoutExercise = {
  planExerciseId: string
  exerciseId: string
  name: string
  need: Need
  isBand: boolean
  unilateral: boolean
  timed: boolean
  sets: number
  repMin: number
  repMax: number
  restSeconds: number
  plannedWeight: number | null
  /** machbare Gewichte für diese Übung (offline verfügbar) */
  weightOptions: number[]
  slotLabel: string | null
  changeBefore: string | null
  instructions: string | null
  videoUrl: string
  planNote: string | null
  previous: PrevSet[]
  previousDate: string | null
  bestWeight: number | null
  logged: LoggedSet[]
  note: string
  noteId: string
}

export type ActiveWorkout = {
  version: 1
  id: string
  userId: string
  planId: string
  planDayId: string
  dayName: string
  startedAt: string
  setup: HandleSetup | null
  handleWeight: number
  exercises: WorkoutExercise[]
  current: number
  notes: string
  setupConfirmed: boolean
}

const ACTIVE_KEY = 'homegym.activeWorkout.v1'
const QUEUE_KEY = 'homegym.syncQueue.v1'
export const SYNC_EVENT = 'homegym-sync'

export function uuid(): string {
  const c: Crypto = globalThis.crypto
  if (typeof c.randomUUID === 'function') return c.randomUUID()
  const b = c.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

export function loadActive(): ActiveWorkout | null {
  try {
    const raw = localStorage.getItem(ACTIVE_KEY)
    if (!raw) return null
    const w = JSON.parse(raw) as ActiveWorkout
    return w.version === 1 ? w : null
  } catch {
    return null
  }
}

export function saveActive(w: ActiveWorkout | null) {
  if (w) localStorage.setItem(ACTIVE_KEY, JSON.stringify(w))
  else localStorage.removeItem(ACTIVE_KEY)
}

/* ---------------- Warteschlange ---------------- */
type Table = 'workouts' | 'workout_sets' | 'workout_exercise_notes'
type Op = { table: Table; kind: 'upsert' | 'delete'; rowId: string; row?: Record<string, unknown>; attempts: number }

function readQueue(): Op[] {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) ?? '[]') as Op[]
  } catch {
    return []
  }
}

function writeQueue(q: Op[]) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(q))
  window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: q.length }))
}

export function pendingCount(): number {
  return readQueue().length
}

export function enqueueUpsert(table: Table, row: Record<string, unknown>) {
  const id = String(row.id)
  const q = readQueue()
  const existing = q.findIndex((o) => o.table === table && o.kind === 'upsert' && o.rowId === id)
  if (existing >= 0) q[existing] = { ...q[existing], row: { ...q[existing].row, ...row } }
  else q.push({ table, kind: 'upsert', rowId: id, row, attempts: 0 })
  writeQueue(q)
}

export function enqueueDelete(table: Table, rowId: string) {
  const q = readQueue().filter((o) => !(o.table === table && o.rowId === rowId))
  // Sätze eines gelöschten Trainings müssen nicht mehr hochgeladen werden
  const cleaned = table === 'workouts' ? q.filter((o) => o.row?.workout_id !== rowId) : q
  cleaned.push({ table, kind: 'delete', rowId, attempts: 0 })
  writeQueue(cleaned)
}

let flushing = false

/** Überträgt die Warteschlange. Gibt die Anzahl offener Einträge zurück. */
export async function flushQueue(): Promise<number> {
  if (flushing) return pendingCount()
  if (typeof navigator !== 'undefined' && !navigator.onLine) return pendingCount()
  const { data } = await supabase.auth.getSession()
  if (!data.session) return pendingCount()
  flushing = true
  try {
    let q = readQueue()
    while (q.length > 0) {
      const op = q[0]
      const res =
        op.kind === 'upsert'
          ? await supabase.from(op.table).upsert(op.row ?? {})
          : await supabase.from(op.table).delete().eq('id', op.rowId)
      if (res.error) {
        if (/failed to fetch|network|load failed/i.test(res.error.message)) break
        op.attempts += 1
        if (op.attempts >= 5) {
          console.warn('HomeGym: Eintrag verworfen nach 5 Fehlversuchen', op, res.error)
          q.shift()
        }
        writeQueue(q)
        break
      }
      q.shift()
      writeQueue(q)
      q = readQueue()
    }
  } finally {
    flushing = false
  }
  return pendingCount()
}

let initialized = false
export function initSync() {
  if (initialized) return
  initialized = true
  window.addEventListener('online', () => void flushQueue())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void flushQueue()
  })
  window.setInterval(() => void flushQueue(), 60_000)
  void flushQueue()
}

/* ---------------- Trainings-Aktionen ---------------- */
export function workoutRow(w: ActiveWorkout, finishedAt: string | null = null) {
  return {
    id: w.id,
    user_id: w.userId,
    plan_day_id: w.planDayId,
    plan_day_name: w.dayName,
    started_at: w.startedAt,
    finished_at: finishedAt,
    handle_setup: w.setup,
    notes: w.notes.trim() || null
  }
}

export function setRow(w: ActiveWorkout, ex: WorkoutExercise, s: LoggedSet) {
  return {
    id: s.id,
    user_id: w.userId,
    workout_id: w.id,
    exercise_id: ex.exerciseId,
    exercise_name: ex.name,
    set_number: s.setNumber,
    weight_kg: s.weight,
    reps: s.reps,
    rpe: s.rpe,
    is_warmup: false,
    completed_at: s.completedAt
  }
}

export function finishWorkout(w: ActiveWorkout): string {
  const finishedAt = new Date().toISOString()
  enqueueUpsert('workouts', workoutRow(w, finishedAt))
  for (const ex of w.exercises) {
    if (ex.note.trim()) {
      enqueueUpsert('workout_exercise_notes', {
        id: ex.noteId,
        user_id: w.userId,
        workout_id: w.id,
        exercise_id: ex.exerciseId,
        note: ex.note.trim()
      })
    }
  }
  saveActive(null)
  void flushQueue()
  return finishedAt
}

export function discardWorkout(w: ActiveWorkout) {
  enqueueDelete('workouts', w.id)
  saveActive(null)
  void flushQueue()
}
