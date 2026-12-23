import { useState } from 'react'
import type { PlanExercise } from '../lib/types'
import { fmtNum, parseDecimal, parseInteger } from '../lib/format'
import { Field, Message, type Msg, btnDanger, btnPrimary, btnSecondary, inputCls } from './Form'
import { SwapIcon } from './Icons'

export type PlanExercisePatch = {
  sets: number
  rep_min: number
  rep_max: number
  target_weight_kg: number | null
  rest_seconds: number | null
  weight_locked: boolean
  notes: string | null
}

type Props = {
  row: PlanExercise
  defaultRest: number
  onSave: (patch: PlanExercisePatch) => Promise<string | null>
  onSwap: () => void
  onDelete: () => Promise<string | null>
  onClose: () => void
}

export default function PlanExerciseEditor({ row, defaultRest, onSave, onSwap, onDelete, onClose }: Props) {
  const usesWeight = row.exercise.dumbbells_required > 0
  const [d, setD] = useState({
    sets: String(row.sets),
    repMin: String(row.rep_min),
    repMax: String(row.rep_max),
    target: row.target_weight_kg !== null ? fmtNum(row.target_weight_kg) : '',
    rest: row.rest_seconds !== null ? String(row.rest_seconds) : '',
    locked: row.weight_locked,
    notes: row.notes ?? ''
  })
  const [msg, setMsg] = useState<Msg>(null)
  const [busy, setBusy] = useState(false)

  const save = async () => {
    const sets = parseInteger(d.sets)
    const repMin = parseInteger(d.repMin)
    const repMax = parseInteger(d.repMax)
    const target = d.target.trim() ? parseDecimal(d.target) : null
    const rest = d.rest.trim() ? parseInteger(d.rest) : null
    if (sets === null || sets < 1 || sets > 10) return setMsg({ text: 'Sätze: 1 bis 10.', ok: false })
    if (repMin === null || repMax === null || repMin < 1 || repMax > 100 || repMin > repMax) {
      return setMsg({ text: 'Wiederholungen: von ≤ bis, zwischen 1 und 100.', ok: false })
    }
    if (usesWeight && d.target.trim() && (target === null || target < 0 || target > 100)) {
      return setMsg({ text: 'Wunschgewicht: 0 bis 100 kg.', ok: false })
    }
    if (d.rest.trim() && (rest === null || rest < 0 || rest > 900)) return setMsg({ text: 'Pause: 0 bis 900 Sekunden.', ok: false })
    setBusy(true)
    const err = await onSave({
      sets,
      rep_min: repMin,
      rep_max: repMax,
      target_weight_kg: usesWeight ? target : null,
      rest_seconds: rest,
      weight_locked: usesWeight && d.locked,
      notes: d.notes.trim() || null
    })
    setBusy(false)
    if (err) setMsg({ text: err, ok: false })
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-sand-700">{row.exercise.primary_muscles.join(', ')}</p>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Sätze">
          <input className={inputCls} inputMode="numeric" value={d.sets} onChange={(e) => setD({ ...d, sets: e.target.value })} />
        </Field>
        <Field label="Wdh. von">
          <input className={inputCls} inputMode="numeric" value={d.repMin} onChange={(e) => setD({ ...d, repMin: e.target.value })} />
        </Field>
        <Field label="Wdh. bis">
          <input className={inputCls} inputMode="numeric" value={d.repMax} onChange={(e) => setD({ ...d, repMax: e.target.value })} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {usesWeight && (
          <Field label="Wunschgewicht (kg)" hint={row.exercise.dumbbells_required === 2 ? 'pro Hantel' : undefined}>
            <input className={inputCls} inputMode="decimal" value={d.target} onChange={(e) => setD({ ...d, target: e.target.value })} />
          </Field>
        )}
        <Field label="Pause (Sek.)" hint={`leer = Standard (${defaultRest} s)`}>
          <input className={inputCls} inputMode="numeric" value={d.rest} onChange={(e) => setD({ ...d, rest: e.target.value })} />
        </Field>
      </div>
      {usesWeight && (
        <label className="flex min-h-11 items-start gap-3">
          <input type="checkbox" className="mt-1 h-5 w-5 accent-bordeaux-700" checked={d.locked} onChange={(e) => setD({ ...d, locked: e.target.checked })} />
          <span>
            Gewicht fixieren
            <span className="block text-xs text-sand-500">
              Nutzt genau das Wunschgewicht (nächstes machbare). Kann einen Umbau während der Einheit verursachen.
            </span>
          </span>
        </label>
      )}
      <Field label="Notiz">
        <input className={inputCls} value={d.notes} onChange={(e) => setD({ ...d, notes: e.target.value })} maxLength={200} />
      </Field>

      <Message msg={msg} />

      <div className="flex flex-col gap-2 pt-1">
        <button type="button" className={btnPrimary} onClick={save} disabled={busy}>
          {busy ? 'Speichern …' : 'Speichern'}
        </button>
        <button type="button" className={btnSecondary} onClick={onSwap}>
          <SwapIcon /> Übung tauschen
        </button>
        <div className="flex gap-2">
          <button type="button" className={`${btnSecondary} flex-1`} onClick={onClose}>Abbrechen</button>
          <button
            type="button"
            className={`${btnDanger} flex-1`}
            disabled={busy}
            onClick={async () => {
              if (!window.confirm(`„${row.exercise.name}“ aus diesem Trainingstag entfernen?`)) return
              setBusy(true)
              const err = await onDelete()
              setBusy(false)
              if (err) setMsg({ text: err, ok: false })
            }}
          >
            Entfernen
          </button>
        </div>
      </div>
    </div>
  )
}
