export const MUSCLES = [
  'Latissimus',
  'Oberer Rücken',
  'Unterer Rücken',
  'Hintere Schulter',
  'Brust',
  'Schultern',
  'Bizeps',
  'Trizeps',
  'Unterarme',
  'Quadrizeps',
  'Beinbeuger',
  'Gesäß',
  'Waden',
  'Core'
] as const

export const MUSCLE_GROUPS: Record<string, string[]> = {
  Rücken: ['Latissimus', 'Oberer Rücken', 'Unterer Rücken', 'Hintere Schulter'],
  Brust: ['Brust'],
  Schultern: ['Schultern', 'Hintere Schulter'],
  Arme: ['Bizeps', 'Trizeps', 'Unterarme'],
  'Beine & Po': ['Quadrizeps', 'Beinbeuger', 'Gesäß', 'Waden'],
  Core: ['Core']
}

export const EXTRA_EQUIPMENT = [
  { key: 'bank', label: 'Bank / Ottomane' },
  { key: 'band', label: 'Band' },
  { key: 'griffscheibe', label: 'Griffscheibe' }
] as const

export function equipmentLabel(key: string): string {
  return EXTRA_EQUIPMENT.find((e) => e.key === key)?.label ?? key
}
