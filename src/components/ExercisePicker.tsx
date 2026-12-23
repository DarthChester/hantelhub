import { useMemo, useState } from 'react'
import type { Exercise } from '../lib/types'
import { MUSCLE_GROUPS } from '../lib/muscles'
import { Chip, inputCls } from './Form'

type Props = {
  exercises: Exercise[]
  /** Vorschläge, die oben angezeigt werden */
  suggestedIds?: string[]
  onPick: (ex: Exercise) => void
}

export default function ExercisePicker({ exercises, suggestedIds = [], onPick }: Props) {
  const [search, setSearch] = useState('')
  const [group, setGroup] = useState<string | null>(null)

  const list = useMemo(() => {
    const q = search.trim().toLowerCase()
    const muscles = group ? MUSCLE_GROUPS[group] : null
    const filtered = exercises.filter(
      (e) => (!q || e.name.toLowerCase().includes(q)) && (!muscles || e.primary_muscles.some((m) => muscles.includes(m)))
    )
    const rank = (e: Exercise) => {
      const i = suggestedIds.indexOf(e.id)
      return i === -1 ? 1000 : i
    }
    return filtered.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'de'))
  }, [exercises, suggestedIds, search, group])

  return (
    <div>
      <input
        className={`${inputCls} mb-3`}
        type="search"
        placeholder="Übung suchen …"
        aria-label="Übung suchen"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div className="mb-3 flex flex-wrap gap-2">
        <Chip active={group === null} onClick={() => setGroup(null)}>Alle</Chip>
        {Object.keys(MUSCLE_GROUPS).map((g) => (
          <Chip key={g} active={group === g} onClick={() => setGroup(group === g ? null : g)}>{g}</Chip>
        ))}
      </div>
      {list.length === 0 && <p className="text-sm text-sand-700">Keine passende Übung gefunden.</p>}
      <ul className="space-y-2">
        {list.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              onClick={() => onPick(e)}
              className="w-full rounded-xl border border-sand-200 bg-white p-3 text-left hover:border-bordeaux-400 focus-visible:outline-2 focus-visible:outline-bordeaux-500"
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sand-900">{e.name}</span>
                {suggestedIds.includes(e.id) && (
                  <span className="shrink-0 rounded-full bg-bordeaux-100 px-2 py-0.5 text-xs text-bordeaux-800">Vorschlag</span>
                )}
              </span>
              <span className="block text-sm text-sand-700">
                {e.primary_muscles.join(', ')} ·{' '}
                {e.dumbbells_required === 0 ? (e.required_equipment.includes('band') ? 'Band' : 'ohne Hantel') : `${e.dumbbells_required} Hantel${e.dumbbells_required > 1 ? 'n' : ''}`}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
