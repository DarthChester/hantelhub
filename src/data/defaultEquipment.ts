import type { HandleType, ItemCategory } from '../lib/types'

/** Startausrüstung (kann jederzeit in den Einstellungen geändert werden). */
export const DEFAULT_HANDLES: { name: string; handle_type: HandleType; handle_weight_kg: number; quantity: number }[] = [
  // Eigengewicht der Stange ist eine Annahme – bitte nachwiegen und anpassen.
  { name: 'Kurzhantelstange', handle_type: 'kurzhantel', handle_weight_kg: 2, quantity: 4 }
]

export const DEFAULT_PLATES: { weight_kg: number; quantity: number; has_grip: boolean }[] = [
  { weight_kg: 1.25, quantity: 4, has_grip: false },
  { weight_kg: 2.5, quantity: 8, has_grip: false },
  { weight_kg: 5, quantity: 2, has_grip: true },
  { weight_kg: 10, quantity: 2, has_grip: true }
]

export const DEFAULT_ITEMS: { name: string; category: ItemCategory; quantity: number; details: string }[] = [
  { name: 'Theraband 1', category: 'band', quantity: 1, details: 'Farbe/Stärke eintragen' },
  { name: 'Theraband 2', category: 'band', quantity: 1, details: 'Farbe/Stärke eintragen' },
  { name: 'Theraband 3', category: 'band', quantity: 1, details: 'Farbe/Stärke eintragen' },
  { name: 'Couch mit Ottomane', category: 'bank', quantity: 1, details: 'Flach, nicht verstellbar – dient als Hantelbank' }
]
