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
