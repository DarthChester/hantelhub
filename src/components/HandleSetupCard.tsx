import type { DayResult } from '../lib/planner'
import { LAYOUT_LABELS } from '../lib/planner'
import { describeSide } from '../lib/weights'
import { fmtKg, fmtNum } from '../lib/format'
import Card from './Card'

type Props = { result: DayResult; exerciseCount: number; totalSets: number; minutes: number }

export default function HandleSetupCard({ result, exerciseCount, totalSets, minutes }: Props) {
  const { setup, changes, warnings } = result
  return (
    <Card title="Hantel-Setup für diese Einheit">
      {!setup ? (
        <p className="text-sm text-sand-700">Für diese Einheit werden keine Kurzhanteln benötigt.</p>
      ) : (
        <>
          <p className="mb-2 text-sm text-sand-700">
            {LAYOUT_LABELS[setup.layout]} · Stangengewicht {fmtKg(setup.handleWeight)}
          </p>
          <ul className="space-y-2">
            {setup.slots.map((s) => (
              <li key={s.key} className={`rounded-xl border p-3 ${s.used ? 'border-bordeaux-200 bg-bordeaux-50' : 'border-sand-200 bg-sand-50'}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold text-sand-900">
                    Hantel {s.handles.join(' + ')} · {s.label}
                  </span>
                  <span className={`text-lg font-bold ${s.used ? 'text-bordeaux-800' : 'text-sand-500'}`}>
                    {s.used ? fmtKg(s.weight) : 'frei'}
                  </span>
                </div>
                {s.used && <p className="text-sm text-sand-700">je Seite: {describeSide(s.perSide)}</p>}
              </li>
            ))}
          </ul>
          {setup.leftover.length > 0 && (
            <p className="mt-2 text-xs text-sand-500">
              Übrige Scheiben: {setup.leftover.map((l) => `${l.count} × ${fmtNum(l.weight)} kg`).join(', ')}
            </p>
          )}
        </>
      )}

      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-sand-100 p-2">
          <dt className="text-xs text-sand-700">Übungen</dt>
          <dd className="text-lg font-bold">{exerciseCount}</dd>
        </div>
        <div className="rounded-xl bg-sand-100 p-2">
          <dt className="text-xs text-sand-700">Dauer ca.</dt>
          <dd className="text-lg font-bold">{minutes} min</dd>
        </div>
        <div className={`rounded-xl p-2 ${changes === 0 ? 'bg-green-50' : 'bg-amber-50'}`}>
          <dt className="text-xs text-sand-700">Umbauten</dt>
          <dd className={`text-lg font-bold ${changes === 0 ? 'text-green-700' : 'text-amber-800'}`}>{changes}</dd>
        </div>
      </dl>
      <p className="mt-1 text-xs text-sand-500">{totalSets} Arbeitssätze</p>

      {warnings.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm text-amber-800">
          {warnings.map((w) => (
            <li key={w}>⚠ {w}</li>
          ))}
        </ul>
      )}
    </Card>
  )
}
