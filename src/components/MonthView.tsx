import { useState } from 'react'
import { useEntryStore } from '../stores/useEntryStore'
import { useSettingsStore } from '../stores/useSettingsStore'
import { useI18n } from '../i18n'
import { displayTimes } from '../timePlaceholder'
import DayEntry from './DayEntry'
import ExportButton from './ExportButton'
import ImportDialog from './ImportDialog'
import NotesImportDialog from './NotesImportDialog'
import type { TimeEntry } from '../types'

function MonthView() {
  const t = useI18n((s) => s.t)
  const {
    entries, currentYear, currentMonth,
    nextMonth, prevMonth, totalHours, loading,
  } = useEntryStore()

  const settings = useSettingsStore((s) => s.settings)

  const [editingDate, setEditingDate] = useState<string | null>(null)
  const [showImport, setShowImport] = useState(false)
  const [showNotesImport, setShowNotesImport] = useState(false)

  const daysInMonth = new Date(currentYear, currentMonth, 0).getDate()

  const entriesByDate = new Map<string, TimeEntry>()
  for (const entry of entries) {
    entriesByDate.set(entry.date, entry)
  }

  const total = totalHours()
  const totalH = Math.floor(total)
  const totalM = Math.round((total - totalH) * 60)

  // Umsatz = Monatsstunden × Stundensatz (gleiche Logik wie beim Rechnungs-Export)
  const hourlyRate = parseFloat(settings.stundensatz || '0') || 0
  const revenue = total * hourlyRate
  const currency = (n: number) =>
    new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(n)
  const decimalHours = (n: number) =>
    new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 }).format(n)

  function getWeekday(day: number): string {
    const date = new Date(currentYear, currentMonth - 1, day)
    return t(`weekday.${date.getDay()}`)
  }

  function isWeekend(day: number): boolean {
    const date = new Date(currentYear, currentMonth - 1, day)
    const dow = date.getDay()
    return dow === 0 || dow === 6
  }

  function formatDateKey(day: number): string {
    return `${currentYear}-${String(currentMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  }

  function formatWorkHours(h: number): string {
    const hours = Math.floor(h)
    const mins = Math.round((h - hours) * 60)
    return `${hours}:${String(mins).padStart(2, '0')}`
  }

  function formatBreak(mins: number): string {
    const h = Math.floor(mins / 60)
    const m = mins % 60
    return `${h}:${String(m).padStart(2, '0')}`
  }

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button onClick={prevMonth} className="btn-secondary px-3 py-1.5">←</button>
          <h2 className="text-2xl font-bold text-gray-900 min-w-[220px] text-center">
            {t(`month.${currentMonth - 1}`)} {currentYear}
          </h2>
          <button onClick={nextMonth} className="btn-secondary px-3 py-1.5">→</button>
        </div>
        <div className="flex items-center gap-4">
          <div className="card py-3 px-5 flex items-center gap-3 relative group cursor-help">
            <span className="text-sm text-gray-500">{t('month.totalHours')}</span>
            <span className="text-2xl font-bold text-blue-600">
              {totalH}:{String(totalM).padStart(2, '0')}
            </span>
            <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 z-30 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-opacity duration-150 pointer-events-none">
              <div className="bg-gray-900 text-white rounded-lg px-4 py-2.5 shadow-xl whitespace-nowrap text-center">
                {hourlyRate > 0 ? (
                  <>
                    <div className="text-[11px] uppercase tracking-wide text-gray-400">{t('month.revenue')}</div>
                    <div className="text-lg font-bold text-emerald-400">{currency(revenue)}</div>
                    <div className="text-[11px] text-gray-400 mt-0.5">
                      {t('month.revenueCalc', { hours: decimalHours(total), rate: currency(hourlyRate) })}
                    </div>
                  </>
                ) : (
                  <div className="text-xs text-gray-300">{t('month.noRate')}</div>
                )}
              </div>
            </div>
          </div>
          <button onClick={() => setShowNotesImport(true)} className="btn-secondary">
            {t('month.notesImport')}
          </button>
          <button onClick={() => setShowImport(true)} className="btn-secondary">
            {t('month.import')}
          </button>
          <ExportButton />
        </div>
      </div>

      {loading ? (
        <div className="card flex items-center justify-center py-20">
          <div className="text-gray-400 text-lg">{t('month.loading')}</div>
        </div>
      ) : (
        <div className="card overflow-hidden p-0">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider w-12">{t('month.day')}</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider w-28">{t('month.date')}</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider w-24">{t('month.start')}</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider w-24">{t('month.end')}</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider w-24">{t('month.break')}</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider w-24">{t('month.hours')}</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">{t('month.notes')}</th>
                <th className="px-4 py-3 w-20"></th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
                const dateKey = formatDateKey(day)
                const entry = entriesByDate.get(dateKey)
                const weekend = isWeekend(day)
                const weekday = getWeekday(day)
                const shown = entry ? displayTimes(entry) : null

                return (
                  <tr
                    key={day}
                    className={`border-b border-gray-100 hover:bg-blue-50/50 transition-colors ${
                      weekend ? 'bg-gray-50/80' : ''
                    } ${entry ? '' : 'text-gray-400'}`}
                  >
                    <td className="px-4 py-2.5 text-sm font-medium text-gray-500">{weekday}</td>
                    <td className="px-4 py-2.5 text-sm font-medium">
                      {String(day).padStart(2, '0')}.{String(currentMonth).padStart(2, '0')}.{String(currentYear).slice(2)}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-sm ${entry?.start_time ? '' : 'text-gray-400'}`}
                      title={shown?.start && !entry?.start_time ? t('month.estimated') : undefined}
                    >
                      {shown?.start || '–'}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-sm ${entry?.end_time ? '' : 'text-gray-400'}`}
                      title={shown?.end && !entry?.end_time ? t('month.estimated') : undefined}
                    >
                      {shown?.end || '–'}
                    </td>
                    <td className="px-4 py-2.5 text-sm">{entry ? formatBreak(entry.break_minutes) : '–'}</td>
                    <td className="px-4 py-2.5 text-sm font-semibold">
                      {entry ? formatWorkHours(entry.work_hours) : '–'}
                    </td>
                    <td className="px-4 py-2.5 text-sm text-gray-500 truncate max-w-[200px]">{entry?.notes || ''}</td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        onClick={() => setEditingDate(dateKey)}
                        className="text-xs text-blue-600 hover:text-blue-800 font-medium"
                      >
                        {entry ? t('month.edit') : t('month.addEntry')}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {editingDate && (
        <DayEntry
          key={editingDate}
          entry={entriesByDate.get(editingDate) || {
            date: editingDate,
            start_time: '09:00',
            end_time: '17:00',
            break_minutes: 0,
            work_hours: 8,
            notes: '',
          }}
          onClose={() => setEditingDate(null)}
          onNavigate={(delta) => {
            const day = parseInt(editingDate.split('-')[2], 10) + delta
            if (day >= 1 && day <= daysInMonth) setEditingDate(formatDateKey(day))
          }}
          canPrev={parseInt(editingDate.split('-')[2], 10) > 1}
          canNext={parseInt(editingDate.split('-')[2], 10) < daysInMonth}
        />
      )}

      {showImport && (
        <ImportDialog onClose={() => setShowImport(false)} />
      )}

      {showNotesImport && (
        <NotesImportDialog onClose={() => setShowNotesImport(false)} />
      )}
    </div>
  )
}

export default MonthView
