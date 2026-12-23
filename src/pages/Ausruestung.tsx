import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useEquipment } from '../hooks/useEquipment'
import { dbError } from '../lib/errors'
import { fmtKg, fmtNum, parseDecimal, parseInteger } from '../lib/format'
import { achievableWeights, describeSide } from '../lib/weights'
import { overheadStandingOk } from '../lib/availability'
import {
  HANDLE_TYPE_LABELS,
  ITEM_CATEGORY_LABELS,
  type EquipmentItem,
  type Handle,
  type HandleType,
  type ItemCategory,
  type Plate
} from '../lib/types'
import { DEFAULT_HANDLES, DEFAULT_ITEMS, DEFAULT_PLATES } from '../data/defaultEquipment'
import Card from '../components/Card'
import { Field, Message, type Msg, btnDanger, btnPrimary, btnSecondary, inputCls } from '../components/Form'
import { BackIcon, PlusIcon } from '../components/Icons'

type SaveResult = Promise<string | null>

/* ------------------------------------------------------------------ */
/* Hantelstangen                                                       */
/* ------------------------------------------------------------------ */
type HandlePayload = { name: string; handle_type: HandleType; handle_weight_kg: number; quantity: number; max_load_kg: number | null }

function HandleRow({ handle, onSave, onDelete, onCancel }: {
  handle?: Handle
  onSave: (p: HandlePayload) => SaveResult
  onDelete?: () => SaveResult
  onCancel?: () => void
}) {
  const initial = () => ({
    name: handle?.name ?? 'Kurzhantelstange',
    type: (handle?.handle_type ?? 'kurzhantel') as HandleType,
    weight: handle ? fmtNum(handle.handle_weight_kg) : '',
    quantity: handle ? String(handle.quantity) : '2',
    maxLoad: handle?.max_load_kg ? fmtNum(handle.max_load_kg) : ''
  })
  const [d, setD] = useState(initial)
  const [msg, setMsg] = useState<Msg>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => setD(initial()), [handle]) // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    const weight = parseDecimal(d.weight)
    const quantity = parseInteger(d.quantity)
    const maxLoad = parseDecimal(d.maxLoad)
    if (!d.name.trim()) return setMsg({ text: 'Bitte einen Namen eingeben.', ok: false })
    if (weight === null || weight < 0 || weight > 50) return setMsg({ text: 'Eigengewicht muss zwischen 0 und 50 kg liegen.', ok: false })
    if (quantity === null || quantity < 1 || quantity > 20) return setMsg({ text: 'Anzahl muss zwischen 1 und 20 liegen.', ok: false })
    if (d.maxLoad.trim() && (maxLoad === null || maxLoad <= 0)) return setMsg({ text: 'Max. Beladung muss größer als 0 sein oder leer bleiben.', ok: false })
    setBusy(true)
    const err = await onSave({ name: d.name.trim(), handle_type: d.type, handle_weight_kg: weight, quantity, max_load_kg: d.maxLoad.trim() ? maxLoad : null })
    setBusy(false)
    setMsg(err ? { text: err, ok: false } : { text: 'Gespeichert.', ok: true })
  }

  return (
    <div className="rounded-xl border border-sand-200 bg-sand-50 p-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="col-span-2">
          <Field label="Bezeichnung">
            <input className={inputCls} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
          </Field>
        </div>
        <Field label="Typ">
          <select className={inputCls} value={d.type} onChange={(e) => setD({ ...d, type: e.target.value as HandleType })}>
            {Object.entries(HANDLE_TYPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </Field>
        <Field label="Anzahl">
          <input className={inputCls} inputMode="numeric" value={d.quantity} onChange={(e) => setD({ ...d, quantity: e.target.value })} />
        </Field>
        <Field label="Eigengewicht (kg)">
          <input className={inputCls} inputMode="decimal" value={d.weight} onChange={(e) => setD({ ...d, weight: e.target.value })} />
        </Field>
        <Field label="Max. Beladung (kg, optional)">
          <input className={inputCls} inputMode="decimal" value={d.maxLoad} onChange={(e) => setD({ ...d, maxLoad: e.target.value })} />
        </Field>
      </div>
      <Message msg={msg} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={btnPrimary} onClick={save} disabled={busy}>Speichern</button>
        {onCancel && <button type="button" className={btnSecondary} onClick={onCancel}>Abbrechen</button>}
        {onDelete && (
          <button type="button" className={btnDanger} disabled={busy}
            onClick={async () => { if (window.confirm('Hantelstange löschen?')) { const err = await onDelete(); if (err) setMsg({ text: err, ok: false }) } }}>
            Löschen
          </button>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Hantelscheiben                                                      */
/* ------------------------------------------------------------------ */
type PlatePayload = { weight_kg: number; quantity: number; has_grip: boolean }

function PlateRow({ plate, onSave, onDelete, onCancel }: {
  plate?: Plate
  onSave: (p: PlatePayload) => SaveResult
  onDelete?: () => SaveResult
  onCancel?: () => void
}) {
  const initial = () => ({
    weight: plate ? fmtNum(plate.weight_kg) : '',
    quantity: plate ? String(plate.quantity) : '2',
    grip: plate?.has_grip ?? false
  })
  const [d, setD] = useState(initial)
  const [msg, setMsg] = useState<Msg>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => setD(initial()), [plate]) // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    const weight = parseDecimal(d.weight)
    const quantity = parseInteger(d.quantity)
    if (weight === null || weight <= 0 || weight > 50) return setMsg({ text: 'Gewicht muss zwischen 0 und 50 kg liegen.', ok: false })
    if (quantity === null || quantity < 1 || quantity > 50) return setMsg({ text: 'Anzahl muss zwischen 1 und 50 liegen.', ok: false })
    setBusy(true)
    const err = await onSave({ weight_kg: weight, quantity, has_grip: d.grip })
    setBusy(false)
    setMsg(err ? { text: err, ok: false } : { text: 'Gespeichert.', ok: true })
  }

  return (
    <div className="rounded-xl border border-sand-200 bg-sand-50 p-3">
      <div className="grid grid-cols-2 gap-2">
        <Field label="Gewicht (kg)">
          <input className={inputCls} inputMode="decimal" value={d.weight} onChange={(e) => setD({ ...d, weight: e.target.value })} />
        </Field>
        <Field label="Anzahl (gesamt)">
          <input className={inputCls} inputMode="numeric" value={d.quantity} onChange={(e) => setD({ ...d, quantity: e.target.value })} />
        </Field>
      </div>
      <label className="mt-2 flex min-h-11 items-center gap-3">
        <input type="checkbox" className="h-5 w-5 accent-bordeaux-700" checked={d.grip} onChange={(e) => setD({ ...d, grip: e.target.checked })} />
        <span>Mit Griff (auch einzeln nutzbar)</span>
      </label>
      <Message msg={msg} />
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className={btnPrimary} onClick={save} disabled={busy}>Speichern</button>
        {onCancel && <button type="button" className={btnSecondary} onClick={onCancel}>Abbrechen</button>}
        {onDelete && (
          <button type="button" className={btnDanger} disabled={busy}
            onClick={async () => { if (window.confirm('Scheibe löschen?')) { const err = await onDelete(); if (err) setMsg({ text: err, ok: false }) } }}>
            Löschen
          </button>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Weitere Geräte                                                      */
/* ------------------------------------------------------------------ */
type ItemPayload = { name: string; category: ItemCategory; quantity: number; details: string | null; is_available: boolean }

function ItemRow({ item, onSave, onDelete, onCancel }: {
  item?: EquipmentItem
  onSave: (p: ItemPayload) => SaveResult
  onDelete?: () => SaveResult
  onCancel?: () => void
}) {
  const initial = () => ({
    name: item?.name ?? '',
    category: (item?.category ?? 'sonstiges') as ItemCategory,
    quantity: item ? String(item.quantity) : '1',
    details: item?.details ?? '',
    available: item?.is_available ?? true
  })
  const [d, setD] = useState(initial)
  const [msg, setMsg] = useState<Msg>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => setD(initial()), [item]) // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    const quantity = parseInteger(d.quantity)
    if (!d.name.trim()) return setMsg({ text: 'Bitte einen Namen eingeben.', ok: false })
    if (quantity === null || quantity < 1 || quantity > 50) return setMsg({ text: 'Anzahl muss zwischen 1 und 50 liegen.', ok: false })
    setBusy(true)
    const err = await onSave({ name: d.name.trim(), category: d.category, quantity, details: d.details.trim() || null, is_available: d.available })
    setBusy(false)
    setMsg(err ? { text: err, ok: false } : { text: 'Gespeichert.', ok: true })
  }

  return (
    <div className="rounded-xl border border-sand-200 bg-sand-50 p-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="col-span-2">
          <Field label="Name">
            <input className={inputCls} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
          </Field>
        </div>
        <Field label="Kategorie">
          <select className={inputCls} value={d.category} onChange={(e) => setD({ ...d, category: e.target.value as ItemCategory })}>
            {Object.entries(ITEM_CATEGORY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </Field>
        <Field label="Anzahl">
          <input className={inputCls} inputMode="numeric" value={d.quantity} onChange={(e) => setD({ ...d, quantity: e.target.value })} />
        </Field>
        <div className="col-span-2">
          <Field label="Details (z. B. Farbe/Stärke)">
            <input className={inputCls} value={d.details} onChange={(e) => setD({ ...d, details: e.target.value })} />
          </Field>
        </div>
      </div>
      <label className="mt-2 flex min-h-11 items-center gap-3">
        <input type="checkbox" className="h-5 w-5 accent-bordeaux-700" checked={d.available} onChange={(e) => setD({ ...d, available: e.target.checked })} />
        <span>Verfügbar</span>
      </label>
      <Message msg={msg} />
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className={btnPrimary} onClick={save} disabled={busy}>Speichern</button>
        {onCancel && <button type="button" className={btnSecondary} onClick={onCancel}>Abbrechen</button>}
        {onDelete && (
          <button type="button" className={btnDanger} disabled={busy}
            onClick={async () => { if (window.confirm('Gerät löschen?')) { const err = await onDelete(); if (err) setMsg({ text: err, ok: false }) } }}>
            Löschen
          </button>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Seite                                                               */
/* ------------------------------------------------------------------ */
export default function Ausruestung() {
  const { user } = useAuth()
  const { profile, handles, plates, items, loading, error, reload } = useEquipment()
  const [adding, setAdding] = useState<'handle' | 'plate' | 'item' | null>(null)
  const [envDraft, setEnvDraft] = useState({ ceiling: '', body: '', rest: '', sessions: '', minutes: '' })
  const [envMsg, setEnvMsg] = useState<Msg>(null)
  const [seedMsg, setSeedMsg] = useState<Msg>(null)
  const [selectedHandleId, setSelectedHandleId] = useState<string | null>(null)

  useEffect(() => {
    if (!profile) return
    setEnvDraft({
      ceiling: String(profile.ceiling_height_cm),
      body: profile.body_height_cm ? String(profile.body_height_cm) : '',
      rest: String(profile.default_rest_seconds),
      sessions: String(profile.sessions_per_week),
      minutes: String(profile.session_minutes)
    })
  }, [profile])

  const uid = user?.id ?? ''

  const run = async (promise: PromiseLike<{ error: { code?: string; message: string } | null }>, dup?: string): SaveResult => {
    const { error: err } = await promise
    if (err) return dbError(err, dup)
    await reload()
    setAdding(null)
    return null
  }

  const saveEnv = async () => {
    const ceiling = parseInteger(envDraft.ceiling)
    const body = envDraft.body.trim() ? parseInteger(envDraft.body) : null
    const rest = parseInteger(envDraft.rest)
    const sessions = parseInteger(envDraft.sessions)
    const minutes = parseInteger(envDraft.minutes)
    if (ceiling === null || ceiling < 150 || ceiling > 500) return setEnvMsg({ text: 'Deckenhöhe muss zwischen 150 und 500 cm liegen.', ok: false })
    if (envDraft.body.trim() && (body === null || body < 100 || body > 250)) return setEnvMsg({ text: 'Körpergröße muss zwischen 100 und 250 cm liegen.', ok: false })
    if (rest === null || rest < 0 || rest > 900) return setEnvMsg({ text: 'Pausenzeit muss zwischen 0 und 900 Sekunden liegen.', ok: false })
    if (sessions === null || sessions < 1 || sessions > 7) return setEnvMsg({ text: 'Einheiten pro Woche: 1 bis 7.', ok: false })
    if (minutes === null || minutes < 10 || minutes > 180) return setEnvMsg({ text: 'Dauer pro Einheit: 10 bis 180 Minuten.', ok: false })
    const { error: err } = await supabase
      .from('profiles')
      .update({ ceiling_height_cm: ceiling, body_height_cm: body, default_rest_seconds: rest, sessions_per_week: sessions, session_minutes: minutes })
      .eq('user_id', uid)
    if (err) return setEnvMsg({ text: dbError(err), ok: false })
    setEnvMsg({ text: 'Gespeichert.', ok: true })
    reload()
  }

  const loadDefaults = async () => {
    setSeedMsg(null)
    const r1 = await supabase.from('equipment_handles').insert(DEFAULT_HANDLES.map((h) => ({ ...h, user_id: uid })))
    const r2 = await supabase.from('equipment_plates').insert(DEFAULT_PLATES.map((p) => ({ ...p, user_id: uid })))
    const r3 = await supabase.from('equipment_items').insert(DEFAULT_ITEMS.map((i) => ({ ...i, user_id: uid })))
    const err = r1.error ?? r2.error ?? r3.error
    if (err) setSeedMsg({ text: dbError(err), ok: false })
    await reload()
  }

  const selectedHandle = handles.find((h) => h.id === selectedHandleId) ?? handles.find((h) => h.handle_type === 'kurzhantel') ?? handles[0]
  const single = useMemo(
    () => (selectedHandle ? achievableWeights(selectedHandle.handle_weight_kg, plates, 1, selectedHandle.max_load_kg) : []),
    [selectedHandle, plates]
  )
  const pair = useMemo(
    () => (selectedHandle && selectedHandle.quantity >= 2 ? achievableWeights(selectedHandle.handle_weight_kg, plates, 2, selectedHandle.max_load_kg) : []),
    [selectedHandle, plates]
  )
  const gripPlates = plates.filter((p) => p.has_grip)
  const isEmpty = handles.length === 0 && plates.length === 0 && items.length === 0

  if (loading) return <p className="text-sand-700">Lade Ausrüstung …</p>

  return (
    <div>
      <Link to="/einstellungen" className="mb-2 inline-flex min-h-11 items-center gap-1 text-bordeaux-700">
        <BackIcon /> Einstellungen
      </Link>
      <h1 className="mb-4 text-2xl font-bold text-bordeaux-800">Ausrüstung & Umgebung</h1>
      {error && <Message msg={{ text: error, ok: false }} />}

      {isEmpty && (
        <Card title="Startausrüstung übernehmen">
          <p className="mb-2 text-sm text-sand-700">Lädt deine Ausrüstung mit einem Tipp – alles lässt sich danach anpassen:</p>
          <ul className="mb-3 list-disc pl-5 text-sm text-sand-700">
            <li>4 Kurzhantelstangen (Eigengewicht 2 kg angenommen – bitte nachwiegen)</li>
            <li>Scheiben: 4 × 1,25 kg, 8 × 2,5 kg, 2 × 5 kg und 2 × 10 kg mit Griff</li>
            <li>3 Therabänder, Couch mit Ottomane als Bank</li>
          </ul>
          <button type="button" className={`${btnPrimary} w-full`} onClick={loadDefaults}>Startausrüstung übernehmen</button>
          <Message msg={seedMsg} />
        </Card>
      )}

      <Card title="Trainingsumgebung">
        <div className="grid grid-cols-2 gap-2">
          <Field label="Deckenhöhe (cm)">
            <input className={inputCls} inputMode="numeric" value={envDraft.ceiling} onChange={(e) => setEnvDraft({ ...envDraft, ceiling: e.target.value })} />
          </Field>
          <Field label="Körpergröße (cm)">
            <input className={inputCls} inputMode="numeric" value={envDraft.body} onChange={(e) => setEnvDraft({ ...envDraft, body: e.target.value })} />
          </Field>
          <Field label="Einheiten / Woche">
            <input className={inputCls} inputMode="numeric" value={envDraft.sessions} onChange={(e) => setEnvDraft({ ...envDraft, sessions: e.target.value })} />
          </Field>
          <Field label="Minuten / Einheit">
            <input className={inputCls} inputMode="numeric" value={envDraft.minutes} onChange={(e) => setEnvDraft({ ...envDraft, minutes: e.target.value })} />
          </Field>
          <div className="col-span-2">
            <Field label="Standard-Pausenzeit (Sekunden)">
              <input className={inputCls} inputMode="numeric" value={envDraft.rest} onChange={(e) => setEnvDraft({ ...envDraft, rest: e.target.value })} />
            </Field>
          </div>
        </div>
        <p className="mt-2 text-xs text-sand-500">
          Überkopfübungen im Stehen: {overheadStandingOk(profile) ? 'möglich' : 'werden ausgeblendet'} (geschätzt aus Deckenhöhe und Körpergröße).
        </p>
        <button type="button" className={`${btnPrimary} mt-3 w-full`} onClick={saveEnv}>Speichern</button>
        <Message msg={envMsg} />
      </Card>

      <Card title="Hantelstangen">
        <div className="space-y-3">
          {handles.map((h) => (
            <HandleRow key={h.id} handle={h}
              onSave={(p) => run(supabase.from('equipment_handles').update(p).eq('id', h.id))}
              onDelete={() => run(supabase.from('equipment_handles').delete().eq('id', h.id))} />
          ))}
          {adding === 'handle' ? (
            <HandleRow onSave={(p) => run(supabase.from('equipment_handles').insert({ ...p, user_id: uid }))} onCancel={() => setAdding(null)} />
          ) : (
            <button type="button" className={`${btnSecondary} w-full`} onClick={() => setAdding('handle')}><PlusIcon /> Hantelstange hinzufügen</button>
          )}
        </div>
      </Card>

      <Card title="Hantelscheiben">
        <div className="space-y-3">
          {plates.map((p) => (
            <PlateRow key={p.id} plate={p}
              onSave={(pl) => run(supabase.from('equipment_plates').update(pl).eq('id', p.id), 'Diese Scheibe gibt es schon – bitte dort die Anzahl ändern.')}
              onDelete={() => run(supabase.from('equipment_plates').delete().eq('id', p.id))} />
          ))}
          {adding === 'plate' ? (
            <PlateRow onSave={(pl) => run(supabase.from('equipment_plates').insert({ ...pl, user_id: uid }), 'Diese Scheibe gibt es schon – bitte dort die Anzahl ändern.')} onCancel={() => setAdding(null)} />
          ) : (
            <button type="button" className={`${btnSecondary} w-full`} onClick={() => setAdding('plate')}><PlusIcon /> Scheibe hinzufügen</button>
          )}
        </div>
      </Card>

      <Card title="Weitere Geräte">
        <div className="space-y-3">
          {items.map((i) => (
            <ItemRow key={i.id} item={i}
              onSave={(p) => run(supabase.from('equipment_items').update(p).eq('id', i.id))}
              onDelete={() => run(supabase.from('equipment_items').delete().eq('id', i.id))} />
          ))}
          {adding === 'item' ? (
            <ItemRow onSave={(p) => run(supabase.from('equipment_items').insert({ ...p, user_id: uid }))} onCancel={() => setAdding(null)} />
          ) : (
            <button type="button" className={`${btnSecondary} w-full`} onClick={() => setAdding('item')}><PlusIcon /> Gerät hinzufügen</button>
          )}
        </div>
      </Card>

      <Card title="Machbare Gewichte">
        {!selectedHandle || plates.length === 0 ? (
          <p className="text-sm text-sand-700">Lege Hantelstangen und Scheiben an, um die machbaren Gewichte zu sehen.</p>
        ) : (
          <div className="space-y-4">
            {handles.length > 1 && (
              <Field label="Hantelstange">
                <select className={inputCls} value={selectedHandle.id} onChange={(e) => setSelectedHandleId(e.target.value)}>
                  {handles.map((h) => (
                    <option key={h.id} value={h.id}>{h.name} ({fmtKg(h.handle_weight_kg)})</option>
                  ))}
                </select>
              </Field>
            )}
            <WeightList title="Gleiches Paar (2 Hanteln gleich schwer)" options={pair} empty="Für ein Paar werden mindestens 2 Stangen benötigt." />
            <WeightList title="Einzelne Hantel" options={single} empty="Keine Gewichte möglich." />
            {gripPlates.length > 0 && (
              <div>
                <h3 className="mb-1 text-sm font-semibold text-sand-900">Griffscheiben einzeln</h3>
                <div className="flex flex-wrap gap-2">
                  {gripPlates.map((p) => (
                    <span key={p.id} className="rounded-full bg-bordeaux-100 px-3 py-1 text-sm font-medium text-bordeaux-800">
                      {fmtKg(p.weight_kg)} ({p.quantity}×)
                    </span>
                  ))}
                </div>
              </div>
            )}
            <p className="text-xs text-sand-500">
              Beladung immer symmetrisch (gleiche Scheiben auf beiden Seiten). Die Aufteilung auf zwei Paare pro Einheit plant der Generator in Phase 3.
            </p>
          </div>
        )}
      </Card>
    </div>
  )
}

function WeightList({ title, options, empty }: { title: string; options: ReturnType<typeof achievableWeights>; empty: string }) {
  return (
    <div>
      <h3 className="mb-1 text-sm font-semibold text-sand-900">{title}</h3>
      {options.length === 0 ? (
        <p className="text-sm text-sand-700">{empty}</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {options.map((o) => (
              <span key={o.total} className="rounded-full bg-bordeaux-100 px-3 py-1 text-sm font-medium text-bordeaux-800">{fmtKg(o.total)}</span>
            ))}
          </div>
          <details className="mt-2 text-sm">
            <summary className="min-h-9 cursor-pointer py-1 text-bordeaux-700">Beladung anzeigen</summary>
            <table className="mt-1 w-full text-left">
              <thead>
                <tr className="text-xs text-sand-500"><th className="py-1">Gewicht</th><th className="py-1">Je Seite</th></tr>
              </thead>
              <tbody>
                {options.map((o) => (
                  <tr key={o.total} className="border-t border-sand-200"><td className="py-1 pr-2 font-medium">{fmtKg(o.total)}</td><td className="py-1">{describeSide(o.perSide)}</td></tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </div>
  )
}
