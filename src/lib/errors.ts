type DbError = { code?: string; message: string }

export function dbError(e: DbError, duplicateText = 'Dieser Eintrag existiert bereits.'): string {
  if (e.code === '23505') return duplicateText
  if (e.code === '23514') return 'Ein Wert liegt außerhalb des erlaubten Bereichs.'
  if (e.code === '42501' || /permission denied/i.test(e.message)) {
    return 'Keine Berechtigung – wurde das SQL-Skript vollständig ausgeführt?'
  }
  if (e.code === 'PGRST204' || /column .* does not exist|could not find the .* column/i.test(e.message)) {
    return 'Die Datenbank ist nicht aktuell – bitte supabase/02_phase2.sql im SQL Editor ausführen.'
  }
  if (/failed to fetch/i.test(e.message)) return 'Keine Verbindung zum Server.'
  return e.message
}
