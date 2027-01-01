import { useState } from 'react'
import { useEntryStore } from '../stores/useEntryStore'
import { useI18n } from '../i18n'
import { displayTimes } from '../timePlaceholder'
import type { TimeEntry } from '../types'

interface Props {
  entry: TimeEntry
  onClose: () => void
  onNavigate?: (delta: number) => void
  canPrev?: boolean
  canNext?: boolean
}

// "2:01", "2,5", "2.5" oder "2" -> Dezimalstunden
function parseHours(raw: string): number | null {
  const text = raw.trim()
  if (!text) return 0
  const hm = text.match(/^(\d{1,2}):([0-5]\d)$/)
  if (hm) return Number(hm[1]) + Number(hm[2]) / 60
  return /^\d{1,2}([.,]\d+)?$/.test(text) ? parseFloat(text.replace(',', '.')) : null
}

function DayEntry({ entry, onClose, onNavigate, canPrev, canNext }: Props) {
  const t = useI18n((s) => s.t)
  // Vorgabe 09-17 Uhr nur fuer leere Tage. Sind Stunden ohne Zeiten eingetragen,
  // bleiben die Zeiten leer und werden nur als Platzhalter angezeigt.
  const isEmptyDay = !entry.start_time && !entry.end_time && !(entry.work_hours > 0)
  const [startTime, setStartTime] = useState(isEmptyDay ? '09:00' : entry.start_time || '')
  const [endTime, setEndTime] = useState(isEmptyDay ? '17:00' : entry.end_time || '')
  const [startTouched, setStartTouched] = useState(false)
  const [manualHours, setManualHours] = useState(entry.work_hours || 0)
  const [hoursText, setHoursText] = useState<string | null>(null)
  const [breakMinutes, setBreakMinutes] = useState(entry.break_minutes || 0)
  const [notes, setNotes] = useState(entry.notes || '')
  const [touched, setTouched] = useState(false)
  const [justSaved, setJustSaved] = useState(false)

  const upsertEntry = useEntryStore((s) => s.upsertEntry)
  const deleteEntry = useEntryStore((s) => s.deleteEntry)

  function calcWorkHours(): number {
    if (!startTime || !endTime) return 0
    const [sh, sm] = startTime.split(':').map(Number)
    const [eh, em] = endTime.split(':').map(Number)
    const totalMinutes = (eh * 60 + em) - (sh * 60 + sm) - breakMinutes
    return Math.max(0, totalMinutes / 60)
  }

  // Sind beide Zeiten angegeben, ergeben sich die Stunden daraus, sonst zaehlt die Eingabe
  const workHours = startTime && endTime ? calcWorkHours() : manualHours
  const workMinutes = Math.round(workHours * 60)
  const hoursLabel = `${Math.floor(workMinutes / 60)}:${String(workMinutes % 60).padStart(2, '0')}`
  const shown = displayTimes({ start_time: startTime, end_time: endTime, break_minutes: breakMinutes, work_hours: workHours })

  function changeTime(field: 'start' | 'end', value: string) {
    setManualHours(workHours)
    if (field === 'start') {
      setStartTime(value)
      setStartTouched(true)
    } else {
      setEndTime(value)
    }
    setTouched(true)
  }

  // Stunden direkt eingegeben: Ende (und ein nicht selbst gesetzter Beginn) wird Platzhalter
  function changeHours(text: string) {
    setHoursText(text)
    const hours = parseHours(text)
    if (hours === null) return
    setManualHours(hours)
    setEndTime('')
    if (!entry.id && !startTouched) setStartTime('')
    setTouched(true)
  }

  async function doSave() {
    await upsertEntry({
      date: entry.date,
      start_time: startTime,
      end_time: endTime,
      break_minutes: breakMinutes,
      work_hours: workHours,
      notes,
    })
    setTouched(false)
  }

  // Speichern lässt das Fenster offen (für den Bearbeiten → Speichern → Weiter Flow)
  async function handleSave() {
    await doSave()
    setJustSaved(true)
    setTimeout(() => setJustSaved(false), 1500)
  }

  // Pfeil: ungespeicherte Änderungen zuerst sichern, dann zum Nachbartag
  async function handleNavigate(delta: number) {
    if (!onNavigate) return
    if (touched) await doSave()
    onNavigate(delta)
  }

  async function handleDelete() {
    await deleteEntry(entry.date)
    onClose()
  }

  const [yy, mm, dd] = entry.date.split('-')
  const displayDate = `${dd}.${mm}.${yy}`
  const weekdayLabel = t(`weekday.${new Date(Number(yy), Number(mm) - 1, Number(dd)).getDay()}`)

  const navBtn = 'text-gray-400 hover:text-blue-600 disabled:opacity-30 disabled:hover:text-gray-400 text-2xl leading-none px-1.5 transition-colors'

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1">
            <button onClick={() => handleNavigate(-1)} disabled={!canPrev} title={t('day.prevDay')} className={navBtn}>←</button>
            <h3 className="text-lg font-bold text-gray-900">
              {displayDate} <span className="text-sm font-normal text-gray-400">({weekdayLabel})</span>
            </h3>
            <button onClick={() => handleNavigate(1)} disabled={!canNext} title={t('day.nextDay')} className={navBtn}>→</button>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl">&times;</button>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{t('day.start')}</label>
            <input type="time" value={shown.start} onChange={(e) => changeTime('start', e.target.value)} title={startTime ? undefined : t('month.estimated')} className={`input-field w-full ${startTime ? '' : 'text-gray-400'}`} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{t('day.end')}</label>
            <input type="time" value={shown.end} onChange={(e) => changeTime('end', e.target.value)} title={endTime ? undefined : t('month.estimated')} className={`input-field w-full ${endTime ? '' : 'text-gray-400'}`} />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t('day.breakMinutes')}</label>
          <input type="number" min={0} step={5} value={breakMinutes} onChange={(e) => { setBreakMinutes(parseInt(e.target.value) || 0); setTouched(true) }} className="input-field w-full" />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t('day.notes')}</label>
          <input type="text" value={notes} onChange={(e) => { setNotes(e.target.value); setTouched(true) }} className="input-field w-full" placeholder={t('day.notesPlaceholder')} />
        </div>

        <label className="bg-blue-50 rounded-lg p-3 flex items-center justify-center gap-2 cursor-text">
          <span className="text-sm text-blue-600 font-medium">{t('day.workHours')}</span>
          <input
            type="text"
            value={hoursText ?? hoursLabel}
            onChange={(e) => changeHours(e.target.value)}
            onFocus={(e) => e.target.select()}
            onBlur={() => setHoursText(null)}
            title={t('day.workHoursHint')}
            className="w-20 text-center text-xl font-bold text-blue-700 bg-white border border-blue-200 rounded-md py-0.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </label>

        <div className="flex items-center gap-3">
          {entry.id && (
            <button onClick={handleDelete} className="btn-danger">{t('day.delete')}</button>
          )}
          {justSaved && (
            <span className="text-sm text-emerald-600 font-medium whitespace-nowrap">&#10003; {t('day.saved')}</span>
          )}
          <button onClick={onClose} className="btn-secondary ml-auto">{t('day.cancel')}</button>
          <button onClick={handleSave} className="btn-primary">{t('day.save')}</button>
        </div>
      </div>
    </div>
  )
}

export default DayEntry
