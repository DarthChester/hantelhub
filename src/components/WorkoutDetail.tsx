import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useEquipment } from '../hooks/useEquipment'
import { dbError } from '../lib/errors'
import { fmtNum } from '../lib/format'
import { needOf } from '../lib/planner'
import { equipmentContext } from '../lib/planStore'
import { achievableWeights } from '../lib/weights'
import { suggestFor, type Suggestion } from '../lib/progression'
import { TIMED_EXERCISES } from '../data/planDefaults'
import SuggestionList from './SuggestionList'
import { Message, type Msg, btnDanger } from './Form'

type Props = { workoutId: string; onDeleted: () => void }

type SetRow = {
  id: string
  exercise_id: string | null
  exercise_name: string
  set_number: number
  weight_kg: number
  reps: number
  rpe: number | null
  completed_at: string
  exercise: { dumbbells_required: number; is_unilateral: boolean; required_equipment: string[] } | null
}
type PlanRow = { id: string; exercise_id: string; sets: number; rep_min: number; rep_max: number }

export default function WorkoutDetail({ workoutId, onDeleted }: Props) {
  const { handles, plates } = useEquipment()
  const [workout, setWorkout] = useState<{ plan_day_id: string | null; plan_day_name: string | null; started_at: string; finished_at: string | null; notes: string | null } | null>(null)
  const [sets, setSets] = useState<SetRow[]>([])
  const [notes, setNotes] = useState<{ exercise_id: string | null; note: string }[]>([])
  const [planRows, setPlanRows] = useState<PlanRow[]>([])
  const [planId, setPlanId] = useState<string | null>(null)
  const [msg, setMsg] = useState<Msg>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const load = async () => {
      const w = await supabase.from('workouts').select('plan_day_id, plan_day_name, started_at, finished_at, notes').eq('id', workoutId).maybeSingle()
      if (w.error || !w.data) {
        setMsg({ text: w.error ? dbError(w.error) : 'Training nicht gefunden.', ok: false })
        setLoading(false)
        return
      }
      setWorkout(w.data)
      const [s, n] = await Promise.all([
        supabase
          .from('workout_sets')
          .select('id, exercise_id, exercise_name, set_number, weight_kg, reps, rpe, completed_at, exercise:exercises(dumbbells_required, is_unilateral, required_equipment)')
          .eq('workout_id', workoutId)
          .order('completed_at'),
        supabase.from('workout_exercise_notes').select('exercise_id, note').eq('workout_id', workoutId)
      ])
      setSets(
        (s.data ?? []).map((x) => ({
          ...x,
          weight_kg: Number(x.weight_kg),
          reps: Number(x.reps),
          rpe: x.rpe === null ? null : Number(x.rpe),
          set_number: Number(x.set_number),
          exercise: (Array.isArray(x.exercise) ? x.exercise[0] : x.exercise) ?? null
        })) as SetRow[]
      )
      setNotes((n.data ?? []) as { exercise_id: string | null; note: string }[])
      if (w.data.plan_day_id) {
        const [day, pe] = await Promise.all([
          supabase.from('plan_days').select('plan_id').eq('id', w.data.plan_day_id).maybeSingle(),
          supabase.from('plan_exercises').select('id, exercise_id, sets, rep_min, rep_max').eq('plan_day_id', w.data.plan_day_id)
        ])
        setPlanId((day.data?.plan_id as string | undefined) ?? null)
        setPlanRows(((pe.data ?? []) as PlanRow[]).map((r) => ({ ...r, sets: Number(r.sets), rep_min: Number(r.rep_min), rep_max: Number(r.rep_max) })))
      }
      setLoading(false)
    }
    void load()
  }, [workoutId])

  // Sätze nach Übung gruppieren (Reihenfolge wie trainiert)
  const groups = useMemo(() => {
    const map = new Map<string, SetRow[]>()
    for (const s of sets) {
      const key = s.exercise_id ?? s.exercise_name
      map.set(key, [...(map.get(key) ?? []), s])
    }
    return [...map.entries()].map(([key, list]) => ({ key, name: list[0].exercise_name, exerciseId: list[0].exercise_id, list: list.sort((a, b) => a.set_number - b.set_number) }))
  }, [sets])

  const suggestions = useMemo(() => {
    const ctx = equipmentContext(handles, plates, true)
    return groups
      .map((g) => {
        const pe = planRows.find((r) => r.exercise_id === g.exerciseId)
        const first = g.list[0]
        if (!pe || !first.exercise) return null
        const need = needOf(first.exercise.dumbbells_required)
        return suggestFor({
          planExerciseId: pe.id,
          name: g.name,
          need,
          isBand: first.exercise.required_equipment.includes('band'),
          timed: TIMED_EXERCISES.has(g.name),
          sets: pe.sets,
          repMin: pe.rep_min,
          repMax: pe.rep_max,
          weightOptions: need === 'none' ? [] : achievableWeights(ctx.handleWeight, plates, need === 'pair' ? 2 : 1).map((o) => o.total),
          logged: g.list.map((s) => ({ id: s.id, setNumber: s.set_number, weight: s.weight_kg, reps: s.reps, rpe: s.rpe, completedAt: s.completed_at }))
        })
      })
      .filter((s): s is Suggestion => s !== null)
  }, [groups, planRows, handles, plates])

  const remove = async () => {
    if (!window.confirm('Dieses Training mit allen Sätzen löschen?')) return
    const { error } = await supabase.from('workouts').delete().eq('id', workoutId)
    if (error) return setMsg({ text: dbError(error), ok: false })
    onDeleted()
  }

  if (loading) return <p className="text-sand-700">Lade Training …</p>
  if (!workout) return <Message msg={msg} />

  const start = new Date(workout.started_at)
  const minutes = workout.finished_at ? Math.max(1, Math.round((new Date(workout.finished_at).getTime() - start.getTime()) / 60000)) : null

  return (
    <div className="space-y-4">
      <p className="text-sm text-sand-700">
        {start.toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })},{' '}
        {start.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr{minutes ? ` · ${minutes} min` : ''}
      </p>
      {workout.notes && <p className="rounded-lg bg-sand-100 p-2 text-sm">📝 {workout.notes}</p>}

      <ul className="space-y-3">
        {groups.map((g) => {
          const note = notes.find((n) => n.exercise_id === g.exerciseId)
          const noWeight = g.list.every((s) => s.weight_kg === 0)
          return (
            <li key={g.key} className="rounded-xl border border-sand-200 p-3">
              <p className="font-semibold text-sand-900">{g.name}</p>
              <p className="font-mono text-sm tabular-nums text-sand-700">
                {g.list.map((s) => `${noWeight ? '' : `${fmtNum(s.weight_kg)}×`}${s.reps}${s.rpe !== null ? ` @${s.rpe}` : ''}`).join(' · ')}
              </p>
              {note && <p className="mt-1 text-xs text-sand-500">📝 {note.note}</p>}
            </li>
          )
        })}
      </ul>
      {groups.length === 0 && <p className="text-sm text-sand-700">Keine Sätze erfasst.</p>}

      {suggestions.length > 0 && (
        <section>
          <h3 className="mb-2 font-semibold text-bordeaux-800">Gewichte für das nächste Mal</h3>
          <SuggestionList suggestions={suggestions} planId={planId} />
        </section>
      )}

      <Message msg={msg} />
      <button type="button" className={`${btnDanger} w-full`} onClick={remove}>Training löschen</button>
    </div>
  )
}
