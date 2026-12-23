/* Trainingstage, nächster Termin und Kalender-Export (.ics / Google Kalender) */

export const WEEKDAYS = [
  { n: 1, short: 'Mo', long: 'Montag', ics: 'MO' },
  { n: 2, short: 'Di', long: 'Dienstag', ics: 'TU' },
  { n: 3, short: 'Mi', long: 'Mittwoch', ics: 'WE' },
  { n: 4, short: 'Do', long: 'Donnerstag', ics: 'TH' },
  { n: 5, short: 'Fr', long: 'Freitag', ics: 'FR' },
  { n: 6, short: 'Sa', long: 'Samstag', ics: 'SA' },
  { n: 7, short: 'So', long: 'Sonntag', ics: 'SU' }
] as const

/** ISO-Wochentag 1 = Montag … 7 = Sonntag */
const isoDay = (d: Date) => ((d.getDay() + 6) % 7) + 1

function parseTime(time: string | null): { h: number; m: number } {
  const [h, m] = (time ?? '18:00').split(':').map((x) => Number(x))
  return { h: Number.isFinite(h) ? h : 18, m: Number.isFinite(m) ? m : 0 }
}

/** Nächster geplanter Trainingstermin ab jetzt */
export function nextDue(weekdays: number[], time: string | null, from = new Date()): Date | null {
  if (weekdays.length === 0) return null
  const { h, m } = parseTime(time)
  for (let i = 0; i < 8; i++) {
    const d = new Date(from)
    d.setDate(from.getDate() + i)
    d.setHours(h, m, 0, 0)
    if (weekdays.includes(isoDay(d)) && d.getTime() > from.getTime()) return d
  }
  return null
}

export function formatDue(d: Date): string {
  const date = d.toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: '2-digit' })
  const time = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
  return `${date}, ${time} Uhr`
}

const pad = (n: number) => String(n).padStart(2, '0')
const local = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`
const utc = (d: Date) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`

type ReminderInput = { weekdays: number[]; time: string | null; minutes: number; alarmMinutes: number; appUrl: string }

function byDay(weekdays: number[]) {
  return WEEKDAYS.filter((w) => weekdays.includes(w.n)).map((w) => w.ics).join(',')
}

/** iCalendar-Datei mit wöchentlich wiederkehrendem Termin und Erinnerung */
export function buildIcs({ weekdays, time, minutes, alarmMinutes, appUrl }: ReminderInput): string {
  const start = nextDue(weekdays, time, new Date(Date.now() - 60_000)) ?? new Date()
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//HomeGym//Trainingsplan//DE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VTIMEZONE',
    'TZID:Europe/Berlin',
    'BEGIN:DAYLIGHT',
    'TZOFFSETFROM:+0100',
    'TZOFFSETTO:+0200',
    'TZNAME:CEST',
    'DTSTART:19700329T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
    'END:DAYLIGHT',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:+0200',
    'TZOFFSETTO:+0100',
    'TZNAME:CET',
    'DTSTART:19701025T030000',
    'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
    'END:STANDARD',
    'END:VTIMEZONE',
    'BEGIN:VEVENT',
    `UID:homegym-training-${Date.now()}@homegym`,
    `DTSTAMP:${utc(new Date())}`,
    `DTSTART;TZID=Europe/Berlin:${local(start)}`,
    `DURATION:PT${Math.max(10, Math.round(minutes))}M`,
    `RRULE:FREQ=WEEKLY;BYDAY=${byDay(weekdays)}`,
    'SUMMARY:HomeGym – Training',
    `DESCRIPTION:Zeit fürs Training! App öffnen: ${appUrl}`,
    `URL:${appUrl}`
  ]
  if (alarmMinutes >= 0) {
    lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:HomeGym – Training', `TRIGGER:-PT${alarmMinutes}M`, 'END:VALARM')
  }
  lines.push('END:VEVENT', 'END:VCALENDAR')
  return lines.join('\r\n') + '\r\n'
}

/** Link, der direkt einen wiederkehrenden Termin im Google Kalender anlegt */
export function googleCalendarUrl({ weekdays, time, minutes, appUrl }: ReminderInput): string {
  const start = nextDue(weekdays, time, new Date(Date.now() - 60_000)) ?? new Date()
  const end = new Date(start.getTime() + Math.max(10, minutes) * 60_000)
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: 'HomeGym – Training',
    dates: `${local(start)}/${local(end)}`,
    ctz: 'Europe/Berlin',
    recur: `RRULE:FREQ=WEEKLY;BYDAY=${byDay(weekdays)}`,
    details: `Zeit fürs Training! App öffnen: ${appUrl}`
  })
  return `https://calendar.google.com/calendar/render?${params.toString()}`
}

export function icsFile(content: string): File {
  return new File([content], 'homegym-training.ics', { type: 'text/calendar' })
}

export function downloadIcs(content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/calendar;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'homegym-training.ics'
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function canShareFile(file: File): boolean {
  return typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })
}
