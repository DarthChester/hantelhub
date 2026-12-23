import type { WorkoutExercise } from './workoutStore'
import type { Need } from './planner'
import { fmtKg } from './format'

export type Suggestion = {
  planExerciseId: string
  name: string
  kind: 'increase' | 'decrease' | 'keep' | 'variation'
  text: string
  /** vorgeschlagenes neues Gewicht (null = Gewicht halten) */
  newWeight: number | null
  /** schwerstes Gewicht in dieser Einheit */
  current: number | null
  need: Need
  /** machbare Gewichte für die manuelle Auswahl */
  options: number[]
}

/** Mindestfelder für einen Vorschlag – passt zu WorkoutExercise und zu gespeicherten Trainings */
export type ProgressionInput = Pick<
  WorkoutExercise,
  'planExerciseId' | 'name' | 'need' | 'isBand' | 'timed' | 'sets' | 'repMin' | 'repMax' | 'weightOptions' | 'logged'
>

/**
 * Doppelprogression:
 * 1. Wiederholungen im Zielbereich steigern.
 * 2. Schaffst du in ALLEN Sätzen das obere Ende (und RPE ≤ 9), kommt die nächste machbare Gewichtsstufe.
 * 3. Liegt die Mehrheit der Sätze unter dem Zielbereich, eine Stufe leichter.
 */
export function suggestFor(ex: ProgressionInput): Suggestion | null {
  const sets = ex.logged
  if (sets.length === 0) return null
  const unit = ex.timed ? 'Sek.' : 'Wdh.'
  const options = [...ex.weightOptions].sort((a, b) => a - b)
  const allTop = sets.length >= ex.sets && sets.every((s) => s.reps >= ex.repMax)
  const under = sets.filter((s) => s.reps < ex.repMin).length > sets.length / 2
  const rpeValues = sets.map((s) => s.rpe).filter((r): r is number => r !== null)
  const maxRpe = rpeValues.length ? Math.max(...rpeValues) : null
  const current = ex.need === 'none' ? null : Math.max(...sets.map((s) => s.weight))
  const base = { planExerciseId: ex.planExerciseId, name: ex.name, need: ex.need, options, current }

  if (ex.need === 'none' || current === null) {
    if (allTop) {
      return {
        ...base,
        kind: 'variation',
        newWeight: null,
        text: ex.isBand
          ? `Alle Sätze ≥ ${ex.repMax} ${unit} – nächstes Mal ein stärkeres Band nehmen oder langsamer ausführen.`
          : `Alle Sätze ≥ ${ex.repMax} ${unit} – schwerere Variante wählen oder langsamer ausführen.`
      }
    }
    return { ...base, kind: 'keep', newWeight: null, text: `Im Zielbereich – nächstes Mal mehr ${unit} anpeilen (Ziel ${ex.repMax}).` }
  }

  if (allTop && (maxRpe === null || maxRpe <= 9)) {
    const next = options.find((w) => w > current + 0.001)
    if (next === undefined) {
      return { ...base, kind: 'keep', newWeight: null, text: 'Maximales Gewicht erreicht – Tempo verlangsamen oder einen Satz ergänzen.' }
    }
    return { ...base, kind: 'increase', newWeight: next, text: `Alle Sätze ≥ ${ex.repMax} ${unit} → nächstes Mal ${fmtKg(next)} statt ${fmtKg(current)}.` }
  }
  if (allTop) {
    return { ...base, kind: 'keep', newWeight: null, text: `Oberes Ende erreicht, aber sehr anstrengend (RPE ${maxRpe}) – Gewicht noch einmal halten.` }
  }
  if (under) {
    const lower = [...options].reverse().find((w) => w < current - 0.001)
    if (lower !== undefined) {
      return { ...base, kind: 'decrease', newWeight: lower, text: `Meist unter ${ex.repMin} ${unit} → nächstes Mal ${fmtKg(lower)} statt ${fmtKg(current)}.` }
    }
  }
  return { ...base, kind: 'keep', newWeight: null, text: `Im Zielbereich – Gewicht halten und mehr ${unit} anpeilen (Ziel ${ex.repMax}).` }
}
