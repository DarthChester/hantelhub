import type { EquipmentItem, Exercise, Handle, Plate, Profile } from './types'
import { equipmentLabel } from './muscles'

export type Environment = {
  dumbbells: number
  hasBank: boolean
  hasBand: boolean
  hasGripPlate: boolean
  overheadStandingOk: boolean
}

/** Grobe Reichhöhe stehend mit gestreckten Armen ≈ 1,33 × Körpergröße + ca. 15 cm für die Hantel. */
export function overheadStandingOk(profile: Profile | null): boolean {
  if (!profile) return false
  const ceiling = Number(profile.ceiling_height_cm)
  const body = profile.body_height_cm ? Number(profile.body_height_cm) : null
  if (body) return body * 1.33 + 15 <= ceiling
  return ceiling >= 250
}

export function buildEnvironment(
  profile: Profile | null,
  handles: Handle[],
  plates: Plate[],
  items: EquipmentItem[]
): Environment {
  const available = items.filter((i) => i.is_available)
  return {
    dumbbells: handles.filter((h) => h.handle_type === 'kurzhantel').reduce((s, h) => s + Number(h.quantity), 0),
    hasBank: available.some((i) => i.category === 'bank'),
    hasBand: available.some((i) => i.category === 'band'),
    hasGripPlate: plates.some((p) => p.has_grip),
    overheadStandingOk: overheadStandingOk(profile)
  }
}

export function checkExercise(ex: Exercise, env: Environment): string[] {
  const reasons: string[] = []
  if (ex.dumbbells_required > env.dumbbells) {
    reasons.push(`Benötigt ${ex.dumbbells_required} Kurzhantel${ex.dumbbells_required > 1 ? 'n' : ''}`)
  }
  for (const key of ex.required_equipment) {
    const ok =
      (key === 'bank' && env.hasBank) || (key === 'band' && env.hasBand) || (key === 'griffscheibe' && env.hasGripPlate)
    if (!ok) reasons.push(`Benötigt: ${equipmentLabel(key)}`)
  }
  if (!ex.ceiling_safe && !env.overheadStandingOk) reasons.push('Nicht für deine Deckenhöhe geeignet')
  return reasons
}
