import type { TimeEntry } from './types'

// Angenommener Beginn, wenn nur Stunden bekannt sind
export const DEFAULT_START = '09:00'

type Times = Pick<TimeEntry, 'start_time' | 'end_time' | 'break_minutes' | 'work_hours'>

function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

function toTime(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

// Errechnet Beginn/Ende fuer die Anzeige, wenn sie nicht angegeben wurden.
// Die Werte sind nur Platzhalter und werden nie gespeichert. Ohne Stunden
// (z. B. Tag nur mit Bemerkung) bleiben fehlende Zeiten leer.
export function displayTimes(e: Times): { start: string; end: string } {
  if (!(e.work_hours > 0)) return { start: e.start_time || '', end: e.end_time || '' }
  const span = e.work_hours * 60 + (e.break_minutes || 0)
  const start = e.start_time || (e.end_time ? toTime(toMinutes(e.end_time) - span) : DEFAULT_START)
  const end = e.end_time || toTime(toMinutes(start) + span)
  return { start, end }
}
