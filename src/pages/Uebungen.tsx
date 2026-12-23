import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useEquipment } from '../hooks/useEquipment'
import { dbError } from '../lib/errors'
import { buildEnvironment, checkExercise } from '../lib/availability'
import { MUSCLE_GROUPS, equipmentLabel } from '../lib/muscles'
import { youtubeUrl } from '../lib/youtube'
import type { Exercise } from '../lib/types'
import { SEED_EXERCISES } from '../data/seedExercises'
import Card from '../components/Card'
import Modal from '../components/Modal'
import ExerciseEditor from '../components/ExerciseEditor'
import { Chip, Message, type Msg, btnPrimary, btnSecondary, inputCls } from '../components/Form'
import { PlayIcon, PlusIcon } from '../components/Icons'

export default function Uebungen() {
  const { user } = useAuth()
  const { profile, handles, plates, items, loading: eqLoading } = useEquipment()
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [loading, setLoading] = useState(true)
  const [msg, setMsg] = useState<Msg>(null)
  const [search, setSearch] = useState('')
  const [group, setGroup] = useState<string | null>(null)
  const [onlySuitable, setOnlySuitable] = useState(true)
  const [editing, setEditing] = useState<Exercise | 'new' | null>(null)
  const [seeding, setSeeding] = useState(false)

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('exercises').select('*').order('name')
    if (error) setMsg({ text: dbError(error), ok: false })
    setExercises((data ?? []) as Exercise[])
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const env = useMemo(() => buildEnvironment(profile, handles, plates, items), [profile, handles, plates, items])
  const noEquipment = !eqLoading && handles.length === 0 && items.length === 0

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    const groupMuscles = group ? MUSCLE_GROUPS[group] : null
    return exercises
      .map((ex) => ({ ex, reasons: checkExercise(ex, env) }))
      .filter(({ ex, reasons }) => {
        if (!ex.is_active) return false
        if (q && !ex.name.toLowerCase().includes(q)) return false
        if (groupMuscles && !ex.primary_muscles.some((m) => groupMuscles.includes(m))) return false
        if (onlySuitable && !noEquipment && reasons.length > 0) return false
        return true
      })
  }, [exercises, env, search, group, onlySuitable, noEquipment])

  const missingSeeds = useMemo(() => {
    const names = new Set(exercises.map((e) => e.name.toLowerCase()))
    return SEED_EXERCISES.filter((s) => !names.has(s.name.toLowerCase())).length
  }, [exercises])

  const seed = async () => {
    if (!user) return
    setSeeding(true)
    setMsg(null)
    const rows = SEED_EXERCISES.map((s) => ({ ...s, user_id: user.id }))
    const { error } = await supabase.from('exercises').upsert(rows, { onConflict: 'user_id,name', ignoreDuplicates: true })
    setSeeding(false)
    if (error) return setMsg({ text: dbError(error), ok: false })
    setMsg({ text: 'Startbibliothek geladen.', ok: true })
    load()
  }

  const hiddenCount = exercises.filter((e) => e.is_active).length - visible.length

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-bordeaux-800">Übungen</h1>
        <button type="button" className={btnPrimary} onClick={() => setEditing('new')}>
          <PlusIcon /> Neu
        </button>
      </div>

      <Message msg={msg} />

      {!loading && exercises.length === 0 && (
        <Card title="Startbibliothek laden">
          <p className="mb-3 text-sm text-sand-700">
            {SEED_EXERCISES.length} Übungen für Kurzhanteln, Bänder, Griffscheiben und Körpergewicht – passend zu deinem Dachboden-Gym.
          </p>
          <button type="button" className={`${btnPrimary} w-full`} onClick={seed} disabled={seeding}>
            {seeding ? 'Lade …' : 'Startbibliothek laden'}
          </button>
        </Card>
      )}

      {exercises.length > 0 && (
        <>
          <input
            className={`${inputCls} mb-3`}
            type="search"
            placeholder="Übung suchen …"
            aria-label="Übung suchen"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Muskelgruppe filtern">
            <Chip active={group === null} onClick={() => setGroup(null)}>Alle</Chip>
            {Object.keys(MUSCLE_GROUPS).map((g) => (
              <Chip key={g} active={group === g} onClick={() => setGroup(group === g ? null : g)}>{g}</Chip>
            ))}
          </div>
          <label className="mb-1 flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" className="h-5 w-5 accent-bordeaux-700" checked={onlySuitable} onChange={(e) => setOnlySuitable(e.target.checked)} />
            <span>Nur Übungen, die zu Ausrüstung & Raum passen</span>
          </label>
          {noEquipment && (
            <p className="mb-2 rounded-lg bg-bordeaux-50 p-2 text-sm text-bordeaux-800">
              Tipp: Lege unter Einstellungen → Ausrüstung deine Geräte an, dann filtert die Liste automatisch.
            </p>
          )}
          <p className="mb-3 text-xs text-sand-500" aria-live="polite">
            {visible.length} Übungen{hiddenCount > 0 ? ` · ${hiddenCount} ausgeblendet` : ''}
          </p>
        </>
      )}

      {loading && <p className="text-sand-700">Lade Übungen …</p>}

      <ul className="space-y-3">
        {visible.map(({ ex, reasons }) => (
          <li key={ex.id} className="rounded-2xl border border-sand-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <button type="button" className="text-left" onClick={() => setEditing(ex)}>
                <h2 className="font-semibold text-sand-900">{ex.name}</h2>
                <p className="text-sm text-sand-700">
                  <span className="font-medium text-bordeaux-700">{ex.primary_muscles.join(', ')}</span>
                  {ex.secondary_muscles.length > 0 && <span> · {ex.secondary_muscles.join(', ')}</span>}
                </p>
              </button>
              <a
                href={youtubeUrl(ex)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-11 shrink-0 items-center gap-1 rounded-xl bg-bordeaux-700 px-3 text-sm font-semibold text-white hover:bg-bordeaux-800"
                aria-label={`Video zu ${ex.name} öffnen`}
              >
                <PlayIcon /> Video
              </a>
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
              <span className="rounded-full bg-sand-100 px-2 py-0.5 text-sand-700">
                {ex.dumbbells_required === 0 ? 'Ohne Hantel' : ex.dumbbells_required === 1 ? '1 Hantel' : '2 Hanteln'}
              </span>
              {ex.required_equipment.map((k) => (
                <span key={k} className="rounded-full bg-sand-100 px-2 py-0.5 text-sand-700">{equipmentLabel(k)}</span>
              ))}
              {ex.is_unilateral && <span className="rounded-full bg-sand-100 px-2 py-0.5 text-sand-700">einseitig</span>}
              {!ex.ceiling_safe && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">Überkopf stehend</span>}
              {ex.youtube_url && <span className="rounded-full bg-bordeaux-100 px-2 py-0.5 text-bordeaux-800">eigenes Video</span>}
            </div>

            {reasons.length > 0 && <p className="mt-2 text-xs text-amber-800">{reasons.join(' · ')}</p>}

            {ex.instructions && (
              <details className="mt-2 text-sm text-sand-700">
                <summary className="min-h-9 cursor-pointer py-1 text-bordeaux-700">Ausführung</summary>
                <p>{ex.instructions}</p>
              </details>
            )}
          </li>
        ))}
      </ul>

      {!loading && exercises.length > 0 && visible.length === 0 && (
        <p className="text-sm text-sand-700">Keine Übung passt zu den Filtern.</p>
      )}

      {exercises.length > 0 && missingSeeds > 0 && (
        <button type="button" className={`${btnSecondary} mt-4 w-full`} onClick={seed} disabled={seeding}>
          {missingSeeds} fehlende Standardübungen ergänzen
        </button>
      )}

      <Modal
        open={editing !== null}
        title={editing === 'new' ? 'Neue Übung' : 'Übung bearbeiten'}
        onClose={() => setEditing(null)}
      >
        {editing !== null && user && (
          <ExerciseEditor
            key={editing === 'new' ? 'new' : editing.id}
            exercise={editing === 'new' ? null : editing}
            userId={user.id}
            onClose={() => setEditing(null)}
            onSaved={() => {
              setEditing(null)
              load()
            }}
          />
        )}
      </Modal>
    </div>
  )
}
