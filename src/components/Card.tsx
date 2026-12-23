import type { ReactNode } from 'react'

export default function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="mb-4 rounded-2xl border border-sand-200 bg-white p-4 shadow-sm">
      {title && <h2 className="mb-2 text-base font-semibold text-bordeaux-800">{title}</h2>}
      {children}
    </section>
  )
}
