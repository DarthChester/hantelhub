import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { dbError } from '../lib/errors'
import { EXTRA_EQUIPMENT, MUSCLES } from '../lib/muscles'
import { isValidVideoUrl, youtubeSearchUrl } from '../lib/youtube'
import type { Exercise } from '../lib/types'
import { Chip, Field, Message, type Msg, btnDanger, btnPrimary, btnSecondary, inputCls } from './Form'

type Props = {
  exercise: Exercise | null
  userId: string
  onClose: () => void
  onSaved: () => void
}

type Draft = {
  name: string
  primary: string[]
  secondary: string[]
  dumbbells: number
  unilateral: boolean
  ceilingSafe: boolean
  equipment: string[]
  instructions: string
  youtube: string
}

const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value])

export default function ExerciseEditor({ exercise, userId, onClose, onSaved }: Props) {
  const [draft, setDraft] = useState<Draft>({
    name: exercise?.name ?? '',
    primary: exercise?.primary_muscles ?? [],
    secondary: exercise?.secondary_muscles ?? [],
    dumbbells: exercise?.dumbbells_required ?? 2,
    unilateral: exercise?.is_unilateral ?? false,
    ceilingSafe: exercise?.ceiling_safe ?? true,
    equipment: exercise?.required_equipment ?? [],
    instructions: exercise?.instructions ?? '',
    youtube: exercise?.youtube_url ?? ''
  })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<Msg>(null)

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }))

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const name = draft.name.trim()
    if (name.length < 2) return setMsg({ text: 'Bitte einen Namen eingeben.', ok: false })
    if (draft.primary.length === 0) return setMsg({ text: 'Bitte mindestens eine primäre Muskelgruppe wählen.', ok: false })
    if (draft.youtube.trim() && !isValidVideoUrl(draft.youtube)) {
      return setMsg({ text: 'Der Video-Link muss mit https://www.youtube.com/ oder https://youtu.be/ beginnen.', ok: false })
    }
    const payload = {
      name,
      primary_muscles: draft.primary,
      secondary_muscles: draft.secondary.filter((m) => !draft.primary.includes(m)),
      dumbbells_required: draft.dumbbells,
      is_unilateral: draft.unilateral,
      ceiling_safe: draft.ceilingSafe,
      required_equipment: draft.equipment,
      instructions: draft.instructions.trim() || null,
      youtube_url: draft.youtube.trim() || null
    }
    setBusy(true)
    const { error } = exercise
      ? await supabase.from('exercises').update(payload).eq('id', exercise.id)
      : await supabase.from('exercises').insert({ ...payload, user_id: userId })
    setBusy(false)
    if (error) return setMsg({ text: dbError(error, 'Eine Übung mit diesem Namen gibt es bereits.'), ok: false })
    onSaved()
  }

  const remove = async () => {
    if (!exercise) return
    const ok = window.confirm(
      `„${exercise.name}“ löschen?\n\nDie Übung wird auch aus Trainingsplänen entfernt. Bereits erfasste Trainings bleiben erhalten.`
    )
    if (!ok) return
    setBusy(true)
    const { error } = await supabase.from('exercises').delete().eq('id', exercise.id)
    setBusy(false)
    if (error) return setMsg({ text: dbError(error), ok: false })
    onSaved()
  }

  const searchUrl = youtubeSearchUrl({ name: draft.name || 'Übung', dumbbells_required: draft.dumbbells, required_equipment: draft.equipment })

  return (
    <form onSubmit={save} className="space-y-4" noValidate>
      <Field label="Name">
        <input className={inputCls} value={draft.name} onChange={(e) => set('name', e.target.value)} maxLength={80} />
      </Field>

      <fieldset>
        <legend className="mb-1 text-xs font-medium text-sand-700">Primäre Muskeln</legend>
        <div className="flex flex-wrap gap-2">
          {MUSCLES.map((m) => (
            <Chip key={m} active={draft.primary.includes(m)} onClick={() => set('primary', toggle(draft.primary, m))}>
              {m}
            </Chip>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1 text-xs font-medium text-sand-700">Sekundäre Muskeln</legend>
        <div className="flex flex-wrap gap-2">
          {MUSCLES.filter((m) => !draft.primary.includes(m)).map((m) => (
            <Chip key={m} active={draft.secondary.includes(m)} onClick={() => set('secondary', toggle(draft.secondary, m))}>
              {m}
            </Chip>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1 text-xs font-medium text-sand-700">Benötigte Kurzhanteln</legend>
        <div className="grid grid-cols-3 gap-2">
          {[0, 1, 2].map((n) => (
            <Chip key={n} active={draft.dumbbells === n} onClick={() => set('dumbbells', n)}>
              {n === 0 ? 'Keine' : n === 1 ? '1 Hantel' : '2 Hanteln'}
            </Chip>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1 text-xs font-medium text-sand-700">Zusätzliche Ausrüstung</legend>
        <div className="flex flex-wrap gap-2">
          {EXTRA_EQUIPMENT.map((e) => (
            <Chip key={e.key} active={draft.equipment.includes(e.key)} onClick={() => set('equipment', toggle(draft.equipment, e.key))}>
              {e.label}
            </Chip>
          ))}
        </div>
      </fieldset>

      <div className="space-y-2">
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="h-5 w-5 accent-bordeaux-700" checked={draft.unilateral} onChange={(e) => set('unilateral', e.target.checked)} />
          <span>Einseitig (pro Seite ausführen)</span>
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="h-5 w-5 accent-bordeaux-700" checked={draft.ceilingSafe} onChange={(e) => set('ceilingSafe', e.target.checked)} />
          <span>Deckenhöhentauglich (keine Überkopfbewegung im Stehen)</span>
        </label>
      </div>

      <Field label="Ausführung">
        <textarea className={`${inputCls} min-h-24`} value={draft.instructions} onChange={(e) => set('instructions', e.target.value)} maxLength={600} />
      </Field>

      <Field label="Eigener YouTube-Link (optional)" hint="Leer lassen, um automatisch die YouTube-Suche zu verwenden.">
        <input className={inputCls} type="url" inputMode="url" placeholder="https://www.youtube.com/watch?v=…" value={draft.youtube} onChange={(e) => set('youtube', e.target.value)} />
      </Field>
      <a href={draft.youtube.trim() && isValidVideoUrl(draft.youtube) ? draft.youtube.trim() : searchUrl} target="_blank" rel="noopener noreferrer" className="inline-block text-sm text-bordeaux-700 underline">
        Video-Link testen
      </a>

      <Message msg={msg} />

      <div className="flex flex-col gap-2 pt-2 sm:flex-row-reverse">
        <button type="submit" disabled={busy} className={`${btnPrimary} sm:flex-1`}>
          {busy ? 'Speichern …' : 'Speichern'}
        </button>
        <button type="button" onClick={onClose} className={`${btnSecondary} sm:flex-1`}>
          Abbrechen
        </button>
        {exercise && (
          <button type="button" onClick={remove} disabled={busy} className={btnDanger}>
            Löschen
          </button>
        )}
      </div>
    </form>
  )
}
