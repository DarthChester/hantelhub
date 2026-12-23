export type Profile = {
  user_id: string
  display_name: string | null
  ceiling_height_cm: number
  body_height_cm: number | null
  sessions_per_week: number
  session_minutes: number
  default_rest_seconds: number
  minimize_weight_changes: boolean
}

export type HandleType = 'kurzhantel' | 'langhantel' | 'sz_stange' | 'kettlebell_verstellbar'

export type Handle = {
  id: string
  name: string
  handle_type: HandleType
  handle_weight_kg: number
  quantity: number
  max_load_kg: number | null
  sort_order: number
}

export type Plate = {
  id: string
  weight_kg: number
  quantity: number
  has_grip: boolean
}

export type ItemCategory = 'bank' | 'stange' | 'band' | 'kettlebell' | 'matte' | 'sonstiges'

export type EquipmentItem = {
  id: string
  name: string
  category: ItemCategory
  quantity: number
  details: string | null
  is_available: boolean
}

export type Exercise = {
  id: string
  name: string
  primary_muscles: string[]
  secondary_muscles: string[]
  dumbbells_required: number
  is_unilateral: boolean
  ceiling_safe: boolean
  required_equipment: string[]
  instructions: string | null
  youtube_url: string | null
  is_active: boolean
}

/* ---------- Pläne (Phase 3) ---------- */
export type SlotKey = 'schwer' | 'leicht' | 'einzel' | 'einzel2' | 'koerper'
export type WeightSlot = Exclude<SlotKey, 'koerper'>
export type LayoutKey = 'zwei_paare' | 'paar_zwei_einzel' | 'paar_einzel' | 'paar' | 'einzel'

export type SetupSlot = {
  key: WeightSlot
  label: string
  handles: number[]
  weight: number
  perSide: { weight: number; count: number }[]
  used: boolean
}

export type HandleSetup = {
  layout: LayoutKey
  handleWeight: number
  slots: SetupSlot[]
  leftover: { weight: number; count: number }[]
}

export type Plan = {
  id: string
  name: string
  is_active: boolean
  sessions_per_week: number
  minimize_weight_changes: boolean
  notes: string | null
  created_at: string
}

export type PlanDay = {
  id: string
  plan_id: string
  name: string
  day_order: number
  notes: string | null
  handle_setup: HandleSetup | null
}

export type PlanExercise = {
  id: string
  plan_day_id: string
  exercise_id: string
  sort_order: number
  weight_slot: SlotKey
  sets: number
  rep_min: number
  rep_max: number
  target_weight_kg: number | null
  rest_seconds: number | null
  notes: string | null
  weight_locked: boolean
  exercise: Exercise
}

export const HANDLE_TYPE_LABELS: Record<HandleType, string> = {
  kurzhantel: 'Kurzhantel',
  langhantel: 'Langhantel',
  sz_stange: 'SZ-Stange',
  kettlebell_verstellbar: 'Kettlebell (verstellbar)'
}

export const ITEM_CATEGORY_LABELS: Record<ItemCategory, string> = {
  bank: 'Bank / Ablage',
  stange: 'Stange',
  band: 'Band',
  kettlebell: 'Kettlebell',
  matte: 'Matte',
  sonstiges: 'Sonstiges'
}
