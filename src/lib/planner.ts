import type { HandleSetup, LayoutKey, Plate, SetupSlot, SlotKey, WeightSlot } from './types'
import { achievableWeights, nearestWeight } from './weights'
import { fmtKg } from './format'

/* ====================================================================
   Hantel-Setup-Optimierung
   - 4 Hanteln werden zu Beginn einer Einheit einmal beladen.
   - Layouts: 2 Paare  ODER  1 Paar + 2 Einzelhanteln (u. a.)
   - Alle Hanteln müssen GLEICHZEITIG mit dem Scheiben-Vorrat beladbar sein.
   - Ziel: Wunschgewichte möglichst gut treffen, ohne Umbau in der Einheit.
   ==================================================================== */

export type Need = 'pair' | 'single' | 'none'

export function needOf(dumbbellsRequired: number): Need {
  return dumbbellsRequired >= 2 ? 'pair' : dumbbellsRequired === 1 ? 'single' : 'none'
}

export type PlanItem = {
  id: string
  name: string
  need: Need
  target: number | null
  /** Gewicht fixiert → eigenes Gewicht, ggf. mit Umbau */
  locked: boolean
}

export type ItemResult = {
  id: string
  slot: SlotKey
  weight: number | null
  target: number | null
  /** relative Abweichung zum Wunschgewicht, z. B. -0.1 = 10 % leichter */
  deviation: number | null
  /** Hinweis, wenn VOR dieser Übung umgebaut werden muss */
  changeBefore: string | null
}

export type DayResult = {
  setup: HandleSetup | null
  items: ItemResult[]
  changes: number
  warnings: string[]
}

export type EquipmentContext = {
  handleWeight: number
  handleCount: number
  plates: Plate[]
  minimize: boolean
}

type PlateType = { weight: number; stock: number }
type Config = { counts: number[]; side: number; plates: number }
type LayoutDef = { key: LayoutKey; slots: { key: WeightSlot; size: 1 | 2 }[] }

const LAYOUTS: LayoutDef[] = [
  { key: 'zwei_paare', slots: [{ key: 'schwer', size: 2 }, { key: 'leicht', size: 2 }] },
  { key: 'paar_zwei_einzel', slots: [{ key: 'schwer', size: 2 }, { key: 'einzel', size: 1 }, { key: 'einzel2', size: 1 }] },
  { key: 'paar_einzel', slots: [{ key: 'schwer', size: 2 }, { key: 'einzel', size: 1 }] },
  { key: 'paar', slots: [{ key: 'schwer', size: 2 }] },
  { key: 'einzel', slots: [{ key: 'einzel', size: 1 }] }
]

export const LAYOUT_LABELS: Record<LayoutKey, string> = {
  zwei_paare: '2 Paare',
  paar_zwei_einzel: '1 Paar + 2 Einzelhanteln',
  paar_einzel: '1 Paar + 1 Einzelhantel',
  paar: '1 Paar',
  einzel: '1 Einzelhantel'
}

export const SLOT_LABELS: Record<SlotKey, string> = {
  schwer: 'Paar A',
  leicht: 'Paar B',
  einzel: 'Einzelhantel 1',
  einzel2: 'Einzelhantel 2',
  koerper: 'Ohne Hantel'
}

const DEFAULT_TARGET: Record<Exclude<Need, 'none'>, number> = { pair: 8, single: 12 }
const round2 = (n: number) => Math.round(n * 100) / 100

function plateTypes(plates: Plate[]): PlateType[] {
  const map = new Map<number, number>()
  for (const p of plates) {
    const w = round2(Number(p.weight_kg))
    if (w > 0) map.set(w, (map.get(w) ?? 0) + Number(p.quantity))
  }
  return [...map.entries()].map(([weight, stock]) => ({ weight, stock })).sort((a, b) => b.weight - a.weight)
}

function configsFor(types: PlateType[], size: number): Config[] {
  const result: Config[] = []
  const counts = new Array(types.length).fill(0)
  const visit = (i: number) => {
    if (i === types.length) {
      const side = round2(types.reduce((s, t, idx) => s + t.weight * counts[idx], 0))
      result.push({ counts: [...counts], side, plates: counts.reduce((a: number, b: number) => a + b, 0) })
      return
    }
    const max = Math.floor(types[i].stock / (2 * size))
    for (let n = 0; n <= max; n++) {
      counts[i] = n
      visit(i + 1)
    }
    counts[i] = 0
  }
  visit(0)
  return result
}

function handleNumbers(layout: LayoutDef): Map<WeightSlot, number[]> {
  const map = new Map<WeightSlot, number[]>()
  let next = 1
  for (const s of layout.slots) {
    const nums = Array.from({ length: s.size }, (_, i) => next + i)
    map.set(s.key, nums)
    next += s.size
  }
  return map
}

function cost(target: number, weight: number): number {
  const rel = (weight - target) / Math.max(target, 1)
  return rel > 0 ? rel * 1.5 : -rel // zu schwer wird stärker bestraft als zu leicht
}

function compatible(need: Need, size: number): boolean {
  return need === 'single' || (need === 'pair' && size === 2)
}

/** Prüft, ob die Hanteln gleichzeitig mit diesen Gewichten beladen werden können. */
function jointlyFeasible(types: PlateType[], slots: { size: number; weight: number }[], handleWeight: number): boolean {
  const options = slots.map((s) =>
    configsFor(types, s.size).filter((c) => Math.abs(handleWeight + 2 * c.side - s.weight) < 0.001)
  )
  const used = new Array(types.length).fill(0)
  const visit = (i: number): boolean => {
    if (i === slots.length) return true
    for (const c of options[i]) {
      let ok = true
      for (let t = 0; t < types.length; t++) {
        if (used[t] + 2 * slots[i].size * c.counts[t] > types[t].stock) { ok = false; break }
      }
      if (!ok) continue
      for (let t = 0; t < types.length; t++) used[t] += 2 * slots[i].size * c.counts[t]
      if (visit(i + 1)) return true
      for (let t = 0; t < types.length; t++) used[t] -= 2 * slots[i].size * c.counts[t]
    }
    return false
  }
  return visit(0)
}

export function optimizeDay(items: PlanItem[], ctx: EquipmentContext): DayResult {
  const warnings: string[] = []
  const types = plateTypes(ctx.plates)
  const weighted = items.filter((i) => i.need !== 'none')

  if (ctx.handleCount < 1) {
    if (weighted.length) warnings.push('Keine Kurzhanteln in der Ausrüstung hinterlegt.')
    return {
      setup: null,
      items: items.map((i) => ({ id: i.id, slot: 'koerper', weight: null, target: i.target, deviation: null, changeBefore: null })),
      changes: 0,
      warnings
    }
  }

  // Für das Setup zählen die nicht fixierten Übungen (bei "minimieren aus" alle).
  const forSetup = weighted.filter((i) => !ctx.minimize || !i.locked)
  const targetOf = (i: PlanItem) => i.target ?? DEFAULT_TARGET[i.need as 'pair' | 'single']

  type Best = { layoutIndex: number; configs: Config[]; cost: number; plates: number }
  let best: Best | null = null

  LAYOUTS.forEach((layout, layoutIndex) => {
    const size = layout.slots.reduce((s, x) => s + x.size, 0)
    if (size > ctx.handleCount) return
    if (forSetup.some((i) => !layout.slots.some((s) => compatible(i.need, s.size)))) return
    const slotConfigs = layout.slots.map((s) => configsFor(types, s.size))
    const used = new Array(types.length).fill(0)
    const chosen: Config[] = []

    const visit = (si: number) => {
      if (si === layout.slots.length) {
        const weights = chosen.map((c) => round2(ctx.handleWeight + 2 * c.side))
        let total = 0
        for (const it of forSetup) {
          let m = Infinity
          layout.slots.forEach((s, idx) => {
            if (compatible(it.need, s.size)) m = Math.min(m, cost(targetOf(it), weights[idx]))
          })
          total += m
        }
        const plates = chosen.reduce((s, c) => s + c.plates * 2, 0)
        if (!best || total < best.cost - 1e-9 || (Math.abs(total - best.cost) < 1e-9 && plates < best.plates)) {
          best = { layoutIndex, configs: [...chosen], cost: total, plates }
        }
        return
      }
      const sz = layout.slots[si].size
      for (const c of slotConfigs[si]) {
        let ok = true
        for (let t = 0; t < types.length; t++) {
          if (used[t] + 2 * sz * c.counts[t] > types[t].stock) { ok = false; break }
        }
        if (!ok) continue
        for (let t = 0; t < types.length; t++) used[t] += 2 * sz * c.counts[t]
        chosen.push(c)
        visit(si + 1)
        chosen.pop()
        for (let t = 0; t < types.length; t++) used[t] -= 2 * sz * c.counts[t]
      }
    }
    visit(0)
  })

  if (!best) {
    warnings.push('Mit der vorhandenen Ausrüstung ist kein passendes Hantel-Setup möglich (z. B. Paar-Übungen, aber weniger als 2 Hanteln).')
    return {
      setup: null,
      items: items.map((i) => ({ id: i.id, slot: 'koerper', weight: null, target: i.target, deviation: null, changeBefore: null })),
      changes: 0,
      warnings
    }
  }

  const b: Best = best
  const layout = LAYOUTS[b.layoutIndex]
  // Einzelhantel 1 bekommt immer das höhere Gewicht (einheitliche Anzeige)
  const i1 = layout.slots.findIndex((s) => s.key === 'einzel')
  const i2 = layout.slots.findIndex((s) => s.key === 'einzel2')
  if (i1 >= 0 && i2 >= 0 && b.configs[i2].side > b.configs[i1].side) {
    ;[b.configs[i1], b.configs[i2]] = [b.configs[i2], b.configs[i1]]
  }
  const numbers = handleNumbers(layout)
  const slotWeights = new Map<WeightSlot, number>()
  layout.slots.forEach((s, idx) => slotWeights.set(s.key, round2(ctx.handleWeight + 2 * b.configs[idx].side)))

  // Zuordnung jeder Übung zu einer Stufe
  const bestSlotFor = (need: Need, target: number): WeightSlot => {
    let bestKey: WeightSlot = layout.slots[0].key
    let bestCost = Infinity
    for (const s of layout.slots) {
      if (!compatible(need, s.size)) continue
      const c = cost(target, slotWeights.get(s.key)!)
      if (c < bestCost - 1e-9) { bestCost = c; bestKey = s.key }
    }
    return bestKey
  }

  const used = new Set<WeightSlot>()
  // minimieren AN: Start mit optimiertem Setup. AUS: Hanteln werden beim ersten Bedarf beladen.
  const state = new Map<WeightSlot, number>(ctx.minimize ? slotWeights : [])
  const initial = new Map<WeightSlot, number>()
  let changes = 0
  const results: ItemResult[] = []

  for (const it of items) {
    if (it.need === 'none') {
      results.push({ id: it.id, slot: 'koerper', weight: null, target: it.target, deviation: null, changeBefore: null })
      continue
    }
    const target = targetOf(it)
    const isLocked = it.locked || !ctx.minimize
    if (!isLocked) {
      const slot = bestSlotFor(it.need, target)
      used.add(slot)
      const w = slotWeights.get(slot)!
      let changeBefore: string | null = null
      if (state.get(slot) !== w) {
        changes++
        state.set(slot, w)
        changeBefore = `Hantel ${numbers.get(slot)!.join(' + ')} zurück auf ${fmtKg(w)}`
      }
      results.push({ id: it.id, slot, weight: w, target: it.target, deviation: it.target ? (w - it.target) / it.target : null, changeBefore })
      continue
    }

    // Fixiertes Gewicht: nächstes machbares Gewicht für diese Hantelzahl
    const size = it.need === 'pair' ? 2 : 1
    const opt = nearestWeight(target, achievableWeights(ctx.handleWeight, ctx.plates, size))
    const w = opt ? opt.total : ctx.handleWeight
    // Einzel-Übungen bevorzugt auf Einzelhanteln umbauen, Paare nur auf Paaren
    const candidates = layout.slots
      .filter((s) => compatible(it.need, s.size))
      .sort((a, c) => (it.need === 'single' ? a.size - c.size : 0))
    const reloadable = it.need === 'single' && candidates.some((s) => s.size === 1) ? candidates.filter((s) => s.size === 1) : candidates
    let slot = candidates.find((s) => state.get(s.key) === w)?.key
    let changeBefore: string | null = null
    const unloaded = reloadable.find((s) => !state.has(s.key))
    if (!slot && unloaded) {
      slot = unloaded.key
      state.set(slot, w)
      initial.set(slot, w)
    }
    if (!slot) {
      // die Stufe umbauen, deren aktuelles Gewicht am nächsten liegt
      slot = reloadable.reduce((a, s) =>
        Math.abs((state.get(s.key) ?? 0) - w) < Math.abs((state.get(a.key) ?? 0) - w) ? s : a
      ).key
      changes++
      state.set(slot, w)
      changeBefore = `Umbau: Hantel ${numbers.get(slot)!.join(' + ')} auf ${fmtKg(w)}`
      const feasible = jointlyFeasible(
        types,
        layout.slots.map((s) => ({ size: s.size, weight: state.get(s.key) ?? ctx.handleWeight })),
        ctx.handleWeight
      )
      if (!feasible) {
        changeBefore += ' – andere Hantel dafür kurz abrüsten (Scheiben reichen nicht für alle gleichzeitig)'
      }
    }
    used.add(slot)
    results.push({ id: it.id, slot, weight: w, target: it.target, deviation: it.target ? (w - it.target) / it.target : null, changeBefore })
  }

  for (const it of items) {
    const r = results.find((x) => x.id === it.id)
    if (r && r.deviation !== null && Math.abs(r.deviation) > 0.25 && ctx.minimize && !it.locked) {
      warnings.push(`${it.name}: ${fmtKg(r.weight!)} statt Wunsch ${fmtKg(it.target!)} – Wiederholungen anpassen oder Gewicht fixieren.`)
    }
  }

  // Setup-Beschreibung (Startbeladung)
  const stockLeft = types.map((t) => t.stock)
  const slots: SetupSlot[] = layout.slots.map((s, idx) => {
    let weight: number
    let perSide: { weight: number; count: number }[]
    if (ctx.minimize) {
      const c = b.configs[idx]
      weight = slotWeights.get(s.key)!
      perSide = types.map((t, ti) => ({ weight: t.weight, count: c.counts[ti] })).filter((x) => x.count > 0)
    } else {
      weight = initial.get(s.key) ?? ctx.handleWeight
      const opt = achievableWeights(ctx.handleWeight, ctx.plates, s.size).find((o) => Math.abs(o.total - weight) < 0.001)
      perSide = opt ? opt.perSide : []
    }
    for (const p of perSide) {
      const ti = types.findIndex((t) => t.weight === p.weight)
      if (ti >= 0) stockLeft[ti] -= 2 * s.size * p.count
    }
    return { key: s.key, label: SLOT_LABELS[s.key], handles: numbers.get(s.key)!, weight, perSide, used: used.has(s.key) }
  })
  if (stockLeft.some((n) => n < 0)) {
    warnings.push('Die Startbeladung braucht mehr Scheiben als vorhanden – eine Hantel erst bei Bedarf beladen.')
  }
  const leftover = types.map((t, ti) => ({ weight: t.weight, count: Math.max(0, stockLeft[ti]) })).filter((x) => x.count > 0)

  // Layout-Bezeichnung nach tatsächlich genutzten Hanteln
  const usedKeys = new Set(slots.filter((x) => x.used).map((x) => x.key))
  const effective: LayoutKey =
    usedKeys.has('leicht') ? 'zwei_paare'
      : usedKeys.has('einzel2') && usedKeys.has('schwer') ? 'paar_zwei_einzel'
        : usedKeys.has('einzel') && usedKeys.has('schwer') ? 'paar_einzel'
          : usedKeys.has('schwer') ? 'paar'
            : usedKeys.size > 0 ? 'einzel' : layout.key

  return {
    setup: { layout: effective, handleWeight: ctx.handleWeight, slots, leftover },
    items: results,
    changes,
    warnings
  }
}

/** Geschätzte Dauer in Minuten (inkl. 5 Min. Aufwärmen, 1 Min. pro Umbau). */
export function estimateMinutes(
  rows: { sets: number; rest: number; unilateral: boolean }[],
  changes: number
): number {
  const seconds = rows.reduce((s, r) => s + r.sets * ((r.unilateral ? 75 : 40) + r.rest), 0)
  return Math.round(5 + seconds / 60 + changes)
}
