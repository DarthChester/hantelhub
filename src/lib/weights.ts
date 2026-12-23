import type { Plate } from './types'
import { fmtNum } from './format'

export type SideLoad = { weight: number; count: number }[]

export type WeightOption = {
  /** Gesamtgewicht einer Hantel inkl. Stange */
  total: number
  /** Scheiben pro Seite einer Hantel */
  perSide: SideLoad
  /** Anzahl Scheiben pro Seite */
  plateCount: number
}

const round2 = (n: number) => Math.round(n * 100) / 100

/**
 * Berechnet alle machbaren Gewichte für eine Hantel.
 * handlesLoaded = wie viele Hanteln gleichzeitig identisch beladen werden (1 = einzeln, 2 = Paar).
 * Jede Seite jeder Hantel bekommt dieselben Scheiben (symmetrische Beladung).
 */
export function achievableWeights(
  handleWeight: number,
  plates: Plate[],
  handlesLoaded: number,
  maxLoadKg?: number | null
): WeightOption[] {
  const k = Math.max(1, Math.floor(handlesLoaded))
  const stock = new Map<number, number>()
  for (const p of plates) {
    const w = round2(Number(p.weight_kg))
    stock.set(w, (stock.get(w) ?? 0) + Number(p.quantity))
  }
  const types = [...stock.entries()]
    .map(([weight, qty]) => ({ weight, max: Math.floor(qty / (2 * k)) }))
    .filter((t) => t.weight > 0 && t.max > 0)
    .sort((a, b) => b.weight - a.weight)

  const best = new Map<string, WeightOption>()
  const counts: number[] = new Array(types.length).fill(0)

  const visit = (i: number) => {
    if (i === types.length) {
      const side = types.reduce((sum, t, idx) => sum + t.weight * counts[idx], 0)
      if (maxLoadKg && 2 * side > maxLoadKg + 1e-9) return
      const total = round2(handleWeight + 2 * side)
      const plateCount = counts.reduce((a, b) => a + b, 0)
      const key = total.toFixed(2)
      const existing = best.get(key)
      if (!existing || plateCount < existing.plateCount) {
        best.set(key, {
          total,
          plateCount,
          perSide: types.map((t, idx) => ({ weight: t.weight, count: counts[idx] })).filter((x) => x.count > 0)
        })
      }
      return
    }
    for (let n = 0; n <= types[i].max; n++) {
      counts[i] = n
      visit(i + 1)
    }
    counts[i] = 0
  }
  visit(0)

  return [...best.values()].sort((a, b) => a.total - b.total)
}

/** Nächstes machbares Gewicht zu einem Zielgewicht (bei Gleichstand das leichtere). */
export function nearestWeight(target: number, options: WeightOption[]): WeightOption | null {
  let result: WeightOption | null = null
  for (const o of options) {
    if (!result || Math.abs(o.total - target) < Math.abs(result.total - target)) result = o
  }
  return result
}

export function describeSide(perSide: SideLoad): string {
  if (perSide.length === 0) return 'ohne Scheiben'
  return perSide.map((s) => `${s.count} × ${fmtNum(s.weight)} kg`).join(' + ')
}
