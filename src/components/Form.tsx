import type { ReactNode } from 'react'

export const inputCls =
  'w-full rounded-xl border border-sand-300 bg-white px-3 py-2.5 text-base outline-none focus:border-bordeaux-500 focus:ring-2 focus:ring-bordeaux-200'

export const btnPrimary =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-bordeaux-700 px-4 font-semibold text-white hover:bg-bordeaux-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-500 disabled:opacity-50'

export const btnSecondary =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-bordeaux-700 px-4 font-semibold text-bordeaux-700 hover:bg-bordeaux-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-500 disabled:opacity-50'

export const btnDanger =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 font-semibold text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500 disabled:opacity-50'

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-sand-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-sand-500">{hint}</span>}
    </label>
  )
}

export function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`min-h-9 rounded-full border px-3 text-sm font-medium transition-colors ${
        active
          ? 'border-bordeaux-700 bg-bordeaux-700 text-white'
          : 'border-sand-300 bg-white text-sand-700 hover:border-bordeaux-400'
      }`}
    >
      {children}
    </button>
  )
}

export type Msg = { text: string; ok: boolean } | null

export function Message({ msg }: { msg: Msg }) {
  if (!msg) return null
  return (
    <p
      className={`mt-2 rounded-lg p-2 text-sm ${msg.ok ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-700'}`}
      role={msg.ok ? 'status' : 'alert'}
    >
      {msg.text}
    </p>
  )
}
