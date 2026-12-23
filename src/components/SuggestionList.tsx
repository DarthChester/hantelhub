import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useEquipment } from '../hooks/useEquipment'
import { dbError } from '../lib/errors'
import { fmtKg } from '../lib/format'
import { equipmentContext, reoptimizePlan } from '../lib/planStore'
import type { Suggestion } from '../lib/progression'
import { Message, type Msg, btnPrimary, btnSecondary } from './Form'

type Props = { suggestions: Suggestion[]; planId: string | null }

/**
 * Zeigt Progressionsvorschläge. Für jede Hantel-Übung kann das Gewicht für das
 * nächste Training per −/+ gewählt und in den Plan übernommen werden.
 */
export default function SuggestionList({ suggestions, planId }: Props) {
  const { handles, plates } = useEquipment()
  const [targets, setTargets] = useState<Map<string, number | null>>(new Map())
  const [chosen, setChosen] = useState<Map<string, number>>(new Map())
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<Msg>(null)
  const [loaded, setLoaded] = useState(false)

  const ids = useMemo(() => suggestions.map((s) => s.planExerciseId), [suggestions])

  useEffect(() => {
    let active = true
    const load = async () => {
      if (ids.length === 0) return setLoaded(true)
      const { data } = await supabase.from('plan_exercises').select('id, target_weight_kg').in('id', ids)
      if (!active) return
      const map = new Map<string, number | null>()
      for (const row of data ?? []) map.set(row.id as string, row.target_weight_kg === null ? null : Number(row.target_weight_kg))
      setTargets(map)
      const initial = new Map<string, number>()
      for (const s of suggestions) {
        const v = s.newWeight ?? s.current
        if (v !== null && s.need !== 'none') initial.set(s.planExerciseId, v)
      }
      setChosen(initial)
      setLoaded(true)
    }
    void load()
    return () => {
      active = false
    }
  }, [ids, suggestions])

  const step = (s: Suggestion, dir: 1 | -1) => {
    const cur = chosen.get(s.planExerciseId) ?? s.current ?? 0
    const opts = s.options
    const next = dir > 0 ? opts.find((o) => o > cur + 0.001) : [...opts].reverse().find((o) => o < cur - 0.001)
    if (next === undefined) return
    setChosen(new Map(chosen).set(s.planExerciseId, next))
  }

  const inPlan = (s: Suggestion) => targets.has(s.planExerciseId)
  const differs = (s: Suggestion) => {
    const v = chosen.get(s.planExerciseId)
    return v !== undefined && inPlan(s) && Math.abs(v - (targets.get(s.planExerciseId) ?? -1)) > 0.001
  }

  const apply = async (list: Suggestion[]) => {
    if (!planId || list.length === 0) return
    setBusy(true)
    setMsg(null)
    for (const s of list) {
      const value = chosen.get(s.planExerciseId)
      if (value === undefined) continue
      const { error } = await supabase.from('plan_exercises').update({ target_weight_kg: value }).eq('id', s.planExerciseId)
      if (error) {
        setBusy(false)
        return setMsg({ text: navigator.onLine ? dbError(error) : 'Offline – bitte später übernehmen.', ok: false })
      }
    }
    const plan = await supabase.from('plans').select('minimize_weight_changes').eq('id', planId).maybeSingle()
    const err = await reoptimizePlan(planId, equipmentContext(handles, plates, plan.data?.minimize_weight_changes ?? true))
    const next = new Map(targets)
    list.forEach((s) => next.set(s.planExerciseId, chosen.get(s.planExerciseId) ?? null))
    setTargets(next)
    setBusy(false)
    setMsg(err ? { text: err, ok: false } : { text: 'Übernommen – das Hantel-Setup im Plan wurde neu berechnet.', ok: true })
  }

  if (suggestions.length === 0) return <p className="text-sm text-sand-700">Keine Sätze erfasst.</p>

  const proposed = suggestions.filter((s) => s.newWeight !== null && differs(s) && chosen.get(s.planExerciseId) === s.newWeight)

  return (
    <div>
      <ul className="space-y-3">
        {suggestions.map((s) => {
          const value = chosen.get(s.planExerciseId)
          const target = targets.get(s.planExerciseId)
          return (
            <li key={s.planExerciseId} className="rounded-xl border border-sand-200 p-3">
              <p className="font-semibold text-sand-900">{s.name}</p>
              <p className={`text-sm ${s.kind === 'increase' ? 'text-green-800' : s.kind === 'decrease' ? 'text-amber-800' : 'text-sand-700'}`}>{s.text}</p>

              {s.need !== 'none' && value !== undefined && loaded && (
                inPlan(s) ? (
                  <div className="mt-2">
                    <p className="mb-1 text-xs text-sand-500">
                      Gewicht für das nächste Mal{target !== null && target !== undefined ? ` (im Plan: ${fmtKg(target)})` : ''}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" className="h-11 w-11 rounded-xl bg-sand-100 text-xl font-bold text-bordeaux-800" onClick={() => step(s, -1)} aria-label="Leichter">−</button>
                      <span className="min-w-20 text-center text-lg font-bold tabular-nums">{fmtKg(value)}</span>
                      <button type="button" className="h-11 w-11 rounded-xl bg-sand-100 text-xl font-bold text-bordeaux-800" onClick={() => step(s, 1)} aria-label="Schwerer">+</button>
                      {differs(s) ? (
                        <button type="button" className={btnPrimary} onClick={() => apply([s])} disabled={busy}>Übernehmen</button>
                      ) : (
                        <span className="text-sm font-medium text-green-700">✓ im Plan</span>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-sand-500">Übung ist nicht mehr im Plan – keine Übernahme möglich.</p>
                )
              )}
            </li>
          )
        })}
      </ul>
      {proposed.length > 1 && (
        <button type="button" className={`${btnSecondary} mt-3 w-full`} onClick={() => apply(proposed)} disabled={busy}>
          Alle {proposed.length} Gewichtsvorschläge übernehmen
        </button>
      )}
      {!planId && <p className="mt-2 text-xs text-sand-500">Kein Plan zugeordnet – Übernahme nicht möglich.</p>}
      <Message msg={msg} />
    </div>
  )
}
