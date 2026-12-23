import type { Exercise } from '../lib/types'

export type TemplateSlot = {
  label: string
  /** Bevorzugte Übungen (exakte Namen aus der Bibliothek), in Reihenfolge der Priorität */
  candidates: string[]
  /** Ausweichlösung: irgendeine passende Übung mit diesen primären Muskeln */
  fallbackMuscles: string[]
}

export type DayTemplate = { name: string; slots: TemplateSlot[] }

/** Ganzkörper A/B mit Rückenfokus. Reihenfolge = Priorität (bei wenig Zeit fallen hintere Slots weg). */
export const TEMPLATES: DayTemplate[] = [
  {
    name: 'Tag A – Ganzkörper',
    slots: [
      { label: 'Kniebeuge', candidates: ['Goblet Squat', 'Bulgarische Split Squats', 'Band-Kniebeuge'], fallbackMuscles: ['Quadrizeps'] },
      { label: 'Rudern', candidates: ['Einarmiges Kurzhantelrudern auf der Ottomane', 'Vorgebeugtes Kurzhantelrudern', 'Band-Rudern einarmig'], fallbackMuscles: ['Latissimus', 'Oberer Rücken'] },
      { label: 'Drücken horizontal', candidates: ['Kurzhantel-Bankdrücken auf der Ottomane', 'Kurzhantel-Floor-Press', 'Liegestütze'], fallbackMuscles: ['Brust'] },
      { label: 'Latissimus', candidates: ['Band-Latzug kniend', 'Kurzhantel-Pullover auf der Ottomane', 'Band-Straight-Arm-Pulldown'], fallbackMuscles: ['Latissimus'] },
      { label: 'Hüftstreckung', candidates: ['Rumänisches Kreuzheben mit Kurzhanteln', 'Hip Thrust an der Couch', 'Band-Good-Mornings'], fallbackMuscles: ['Beinbeuger', 'Gesäß'] },
      { label: 'Hintere Schulter', candidates: ['Face Pulls mit Band', 'Reverse Flys vorgebeugt', 'Band Pull-Aparts'], fallbackMuscles: ['Hintere Schulter'] },
      { label: 'Arme', candidates: ['Hammercurls', 'Kurzhantel-Bizepscurls', 'Band-Bizepscurls'], fallbackMuscles: ['Bizeps'] },
      { label: 'Core', candidates: ['Dead Bug', 'Band-Pallof-Press'], fallbackMuscles: ['Core'] }
    ]
  },
  {
    name: 'Tag B – Ganzkörper',
    slots: [
      { label: 'Hüftstreckung', candidates: ['Rumänisches Kreuzheben mit Kurzhanteln', 'Einbeiniges Rumänisches Kreuzheben', 'Hip Thrust an der Couch'], fallbackMuscles: ['Beinbeuger', 'Gesäß'] },
      { label: 'Rudern', candidates: ['Vorgebeugtes Kurzhantelrudern', 'Rudern in Bauchlage auf der Ottomane', 'Band-Rudern sitzend'], fallbackMuscles: ['Oberer Rücken', 'Latissimus'] },
      { label: 'Drücken vertikal', candidates: ['Kurzhantel-Schulterdrücken sitzend', 'Arnold Press sitzend', 'Liegestütze mit erhöhten Füßen'], fallbackMuscles: ['Schultern'] },
      { label: 'Latissimus', candidates: ['Kurzhantel-Pullover auf der Ottomane', 'Band-Straight-Arm-Pulldown', 'Band-Latzug kniend'], fallbackMuscles: ['Latissimus'] },
      { label: 'Beine einseitig', candidates: ['Bulgarische Split Squats', 'Ausfallschritte rückwärts', 'Goblet Squat'], fallbackMuscles: ['Quadrizeps', 'Gesäß'] },
      { label: 'Oberer Rücken', candidates: ['Band-Rudern hoch (High Row)', 'Band Pull-Aparts', 'Kurzhantel-Shrugs'], fallbackMuscles: ['Oberer Rücken', 'Hintere Schulter'] },
      { label: 'Arme', candidates: ['Band-Trizepsdrücken', 'Trizeps-Kickbacks', 'French Press auf der Ottomane'], fallbackMuscles: ['Trizeps'] },
      { label: 'Core', candidates: ['Band-Pallof-Press', 'Seitstütz', 'Dead Bug'], fallbackMuscles: ['Core'] }
    ]
  }
]

export type ExerciseDefaults = { kg: number | null; sets: number; repMin: number; repMax: number; rest: number }

/** Startwerte – grobe Schätzungen für Fortgeschrittene, nach dem ersten Training anpassen. */
const KNOWN: Record<string, Partial<ExerciseDefaults>> = {
  'Goblet Squat': { kg: 22, repMin: 8, repMax: 12, rest: 90 },
  'Bulgarische Split Squats': { kg: 10, repMin: 8, repMax: 12, rest: 90 },
  'Ausfallschritte rückwärts': { kg: 10, repMin: 8, repMax: 12, rest: 90 },
  'Rumänisches Kreuzheben mit Kurzhanteln': { kg: 14, repMin: 8, repMax: 12, rest: 90 },
  'Einbeiniges Rumänisches Kreuzheben': { kg: 16, repMin: 8, repMax: 12, rest: 75 },
  'Hip Thrust an der Couch': { kg: 22, repMin: 10, repMax: 15, rest: 90 },
  'Einarmiges Kurzhantelrudern auf der Ottomane': { kg: 22, repMin: 8, repMax: 12, rest: 75 },
  'Vorgebeugtes Kurzhantelrudern': { kg: 14, repMin: 8, repMax: 12, rest: 90 },
  'Rudern in Bauchlage auf der Ottomane': { kg: 12, repMin: 10, repMax: 12, rest: 75 },
  'Kurzhantel-Pullover auf der Ottomane': { kg: 14, repMin: 10, repMax: 12, rest: 75 },
  'Reverse Flys vorgebeugt': { kg: 4.5, repMin: 12, repMax: 15, rest: 60 },
  'Kurzhantel-Shrugs': { kg: 14, repMin: 12, repMax: 15, rest: 60 },
  'Kurzhantel-Floor-Press': { kg: 14, repMin: 8, repMax: 12, rest: 90 },
  'Kurzhantel-Bankdrücken auf der Ottomane': { kg: 14, repMin: 8, repMax: 12, rest: 90 },
  'Kurzhantel-Flys auf der Ottomane': { kg: 7, repMin: 10, repMax: 15, rest: 60 },
  'Kurzhantel-Schulterdrücken sitzend': { kg: 12, repMin: 8, repMax: 12, rest: 90 },
  'Arnold Press sitzend': { kg: 9.5, repMin: 8, repMax: 12, rest: 75 },
  'Seitheben': { kg: 4.5, repMin: 12, repMax: 15, rest: 60 },
  'Kurzhantel-Bizepscurls': { kg: 9.5, repMin: 10, repMax: 12, rest: 60 },
  'Hammercurls': { kg: 12, repMin: 10, repMax: 12, rest: 60 },
  'Trizeps-Kickbacks': { kg: 7, repMin: 12, repMax: 15, rest: 60 },
  'French Press auf der Ottomane': { kg: 7, repMin: 10, repMax: 12, rest: 60 },
  'Einbeiniges Wadenheben': { kg: 12, repMin: 12, repMax: 20, rest: 45 },
  'Farmer’s Hold': { kg: 14.5, repMin: 30, repMax: 45, rest: 60 },
  'Dead Bug': { repMin: 8, repMax: 12, rest: 45 },
  'Band-Pallof-Press': { repMin: 10, repMax: 12, rest: 45 },
  'Seitstütz': { repMin: 30, repMax: 45, rest: 45 },
  'Unterarmstütz (Plank)': { repMin: 30, repMax: 60, rest: 45 }
}

export function defaultsFor(ex: Exercise): ExerciseDefaults {
  const known = KNOWN[ex.name] ?? {}
  const isBand = ex.required_equipment.includes('band')
  const base: ExerciseDefaults =
    ex.dumbbells_required === 2
      ? { kg: 8, sets: 3, repMin: 8, repMax: 12, rest: 75 }
      : ex.dumbbells_required === 1
        ? { kg: 12, sets: 3, repMin: 8, repMax: 12, rest: 75 }
        : isBand
          ? { kg: null, sets: 3, repMin: 12, repMax: 20, rest: 60 }
          : { kg: null, sets: 3, repMin: 10, repMax: 15, rest: 60 }
  return { ...base, ...known, kg: ex.dumbbells_required === 0 ? null : (known.kg ?? base.kg) }
}

/** Hinweis für Übungen, bei denen „Wdh.“ Sekunden bedeuten */
export const TIMED_EXERCISES = new Set(['Seitstütz', 'Unterarmstütz (Plank)', 'Farmer’s Hold'])
