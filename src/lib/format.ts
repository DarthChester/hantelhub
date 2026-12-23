export function fmtNum(n: number): string {
  return n.toLocaleString('de-DE', { maximumFractionDigits: 2 })
}

export function fmtKg(n: number): string {
  return `${fmtNum(n)} kg`
}

/** Akzeptiert Komma oder Punkt als Dezimaltrennzeichen. Leere Eingabe → null. */
export function parseDecimal(input: string): number | null {
  const t = input.trim().replace(',', '.')
  if (t === '') return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

export function parseInteger(input: string): number | null {
  const n = parseDecimal(input)
  return n !== null && Number.isInteger(n) ? n : null
}
