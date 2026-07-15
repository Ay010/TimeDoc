import { useState } from 'react'
import { useI18n } from '../i18n'
import { useEntryStore } from '../stores/useEntryStore'
import type { TimeEntry } from '../types'

interface ParsedNote {
  date: string        // YYYY-MM-DD
  note: string
}

// Erkennt Tag-Header wie "# 01.07. (Mi)", "01.07.", "1.7 (Di)" – "#" und Wochentag optional.
const HEADER_RE = /^#?\s*(\d{1,2})\.(\d{1,2})\.?\s*(?:\(.*\))?\s*$/

function parseNotesBlock(text: string, year: number): ParsedNote[] {
  const results: ParsedNote[] = []
  let currentDate: string | null = null
  let body: string[] = []

  const flush = () => {
    if (currentDate) {
      const note = body.map((l) => l.trim()).filter(Boolean).join(' ')
      if (note) results.push({ date: currentDate, note })
    }
    body = []
  }

  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim()
    const m = line.match(HEADER_RE)
    if (m) {
      flush()
      const dd = m[1].padStart(2, '0')
      const mm = m[2].padStart(2, '0')
      currentDate = `${year}-${mm}-${dd}`
    } else if (line) {
      body.push(line)
    }
  }
  flush()

  // Gleiche Tage zusammenfassen (falls ein Datum mehrfach vorkommt)
  const byDate = new Map<string, string[]>()
  for (const r of results) {
    const arr = byDate.get(r.date) || []
    arr.push(r.note)
    byDate.set(r.date, arr)
  }
  return Array.from(byDate.entries())
    .map(([date, notes]) => ({ date, note: notes.join(' ') }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

interface Props {
  onClose: () => void
}

function NotesImportDialog({ onClose }: Props) {
  const t = useI18n((s) => s.t)
  const { currentYear, currentMonth, entries, loadEntries } = useEntryStore()
  const [pasteText, setPasteText] = useState('')
  const [parsed, setParsed] = useState<ParsedNote[] | null>(null)
  const [applying, setApplying] = useState(false)
  const [done, setDone] = useState(false)

  const entriesByDate = new Map<string, TimeEntry>()
  for (const e of entries) entriesByDate.set(e.date, e)

  function handleParse() {
    setParsed(parseNotesBlock(pasteText, currentYear))
  }

  async function handleApply() {
    if (!parsed) return
    setApplying(true)
    for (const row of parsed) {
      await window.api.entries.setNotes(row.date, row.note)
    }
    await loadEntries()
    setApplying(false)
    setDone(true)
  }

  function weekday(date: string): string {
    const [y, m, d] = date.split('-').map(Number)
    return t(`weekday.${new Date(y, m - 1, d).getDay()}`)
  }

  function displayDate(date: string): string {
    const [y, m, d] = date.split('-')
    return `${d}.${m}.${y.slice(2)}`
  }

  const otherMonthCount = parsed
    ? parsed.filter((r) => Number(r.date.split('-')[1]) !== currentMonth).length
    : 0

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-6 pb-4 border-b border-gray-200">
          <h3 className="text-lg font-bold text-gray-900">{t('notesImport.title')}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl">&times;</button>
        </div>

        <div className="flex-1 overflow-auto p-6 space-y-4">
          {!done ? (
            !parsed ? (
              <>
                <p className="text-sm text-gray-600">{t('notesImport.description')}</p>

                <div className="bg-gray-50 border border-gray-200 rounded-lg px-4 py-3">
                  <p className="text-xs font-semibold text-gray-600 mb-1">{t('notesImport.formatTitle')}</p>
                  <pre className="font-mono text-xs text-gray-500 whitespace-pre-wrap leading-relaxed">{`# 01.07. (Mi)\nOlymp #100 Olymp #101\n\n# 03.07. (Fr)\nOlymp #40`}</pre>
                </div>

                <textarea
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder={`# 01.07. (Mi)\nOlymp #100 Olymp #101\n\n# 03.07. (Fr)\nOlymp #40`}
                  className="input-field w-full h-56 font-mono text-xs resize-none"
                />
                <div className="flex justify-end">
                  <button onClick={handleParse} disabled={!pasteText.trim()} className="btn-primary">
                    {t('notesImport.detect')}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-4">
                  <span className="text-sm font-medium text-emerald-600">
                    {t('notesImport.detected', { n: parsed.length })}
                  </span>
                  {otherMonthCount > 0 && (
                    <span className="text-sm font-medium text-amber-600">
                      {t('notesImport.otherMonth', { n: otherMonthCount })}
                    </span>
                  )}
                  <button onClick={() => setParsed(null)} className="text-sm text-blue-600 hover:text-blue-800 ml-auto">
                    {t('notesImport.back')}
                  </button>
                </div>

                {parsed.length === 0 ? (
                  <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    <p className="text-xs text-amber-700">{t('notesImport.nothing')}</p>
                  </div>
                ) : (
                  <div className="border border-gray-200 rounded-lg overflow-hidden">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="bg-gray-50 border-b border-gray-200">
                          <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500 w-12">{t('month.day')}</th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500 w-24">{t('month.date')}</th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500">{t('notesImport.headerNote')}</th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500 w-28">{t('notesImport.headerStatus')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {parsed.map((row, i) => {
                          const existing = entriesByDate.get(row.date)
                          const otherMonth = Number(row.date.split('-')[1]) !== currentMonth
                          const willOverwrite = !!existing?.notes && existing.notes !== row.note
                          return (
                            <tr key={i} className="border-b border-gray-100">
                              <td className="px-3 py-1.5 text-gray-500">{weekday(row.date)}</td>
                              <td className="px-3 py-1.5 font-medium">{displayDate(row.date)}</td>
                              <td className="px-3 py-1.5 text-gray-700">
                                {row.note}
                                {willOverwrite && (
                                  <span className="block text-xs text-amber-600 mt-0.5">
                                    {t('notesImport.was')}: {existing!.notes}
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-1.5 text-xs">
                                {otherMonth ? (
                                  <span className="text-amber-600">{t('notesImport.statusOther')}</span>
                                ) : existing ? (
                                  <span className="text-blue-600">{t('notesImport.statusUpdate')}</span>
                                ) : (
                                  <span className="text-emerald-600">{t('notesImport.statusNew')}</span>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="flex justify-end gap-3">
                  <button onClick={onClose} className="btn-secondary">{t('notesImport.cancel')}</button>
                  <button onClick={handleApply} disabled={parsed.length === 0 || applying} className="btn-success">
                    {applying ? t('notesImport.applying') : t('notesImport.apply', { n: parsed.length })}
                  </button>
                </div>
              </>
            )
          ) : (
            <div className="text-center py-12">
              <div className="text-4xl mb-4 text-emerald-500">&#10003;</div>
              <p className="text-lg font-semibold text-gray-900">{t('notesImport.success', { n: parsed?.length ?? 0 })}</p>
              <button onClick={onClose} className="btn-primary mt-6">{t('notesImport.doneBtn')}</button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default NotesImportDialog
