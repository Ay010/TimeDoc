import { shell } from 'electron'
import { spawn } from 'child_process'
import { randomUUID } from 'crypto'
import fs from 'fs'
import os from 'os'
import path from 'path'

export interface MailDraft {
  to: string
  subject: string
  body: string
  attachments: string[]
}

const CRLF = '\r\n'

function draftDir(): string {
  return path.join(os.tmpdir(), 'timedoc-mail')
}

/** Alte Entwurfsdateien entfernen - sie enthalten Rechnungsdaten und werden nach dem Öffnen nicht mehr gebraucht. */
export function cleanupDrafts(): void {
  try {
    for (const file of fs.readdirSync(draftDir())) {
      if (file.endsWith('.eml')) fs.rmSync(path.join(draftDir(), file), { force: true })
    }
  } catch { /* Ordner fehlt oder Datei gerade gesperrt */ }
}

function oneLine(text: string): string {
  return text.replace(/[\r\n]+/g, ' ').trim()
}

/** Umlaute in Kopfzeilen nach RFC 2047 kodieren (max. 75 Zeichen je Teil). */
function encodeHeader(text: string): string {
  const clean = oneLine(text)
  if (/^[\x20-\x7e]*$/.test(clean)) return clean
  const parts: string[] = []
  let current = ''
  for (const char of clean) {
    if (Buffer.byteLength(current + char) > 42) {
      parts.push(current)
      current = ''
    }
    current += char
  }
  parts.push(current)
  return parts.map((p) => `=?UTF-8?B?${Buffer.from(p).toString('base64')}?=`).join(CRLF + ' ')
}

function base64Lines(data: Buffer): string {
  return (data.toString('base64').match(/.{1,76}/g) || []).join(CRLF)
}

function bodyToHtml(text: string): string {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\r?\n/g, '<br>\n')
  return `<html><head><meta charset="utf-8"></head><body><div>${escaped}</div></body></html>`
}

/** Baut eine .eml, die Outlook dank "X-Unsent: 1" als bearbeitbaren Entwurf öffnet. */
export function buildEml(draft: MailDraft): string {
  const boundary = `----=_TimeDoc_${randomUUID()}`
  const lines = [
    'X-Unsent: 1',
    `To: ${oneLine(draft.to).replace(/;/g, ',')}`,
    `Subject: ${encodeHeader(draft.subject)}`,
    `Message-ID: <${randomUUID()}@timedoc.local>`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="utf-8"',
    'Content-Transfer-Encoding: base64',
    '',
    base64Lines(Buffer.from(bodyToHtml(draft.body))),
  ]
  for (const file of draft.attachments) {
    const name = path.basename(file)
    const asciiName = name.normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/["\\]/g, '')
    lines.push(
      `--${boundary}`,
      `Content-Type: application/pdf; name="${asciiName}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${asciiName}";`,
      ` filename*=UTF-8''${encodeURIComponent(name)}`,
      '',
      base64Lines(fs.readFileSync(file)),
    )
  }
  lines.push(`--${boundary}--`, '')
  return lines.join(CRLF)
}

async function openWithDefaultApp(file: string): Promise<void> {
  const error = await shell.openPath(file)
  if (error) throw new Error(error)
}

/** Neues Outlook (olk.exe) direkt starten; fehlt es, das Standardprogramm für .eml nehmen. */
function openInOutlook(file: string): Promise<void> {
  const olk = path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WindowsApps', 'olk.exe')
  return new Promise((resolve, reject) => {
    const fallback = () => openWithDefaultApp(file).then(resolve, reject)
    try {
      const child = spawn(olk, [file], { detached: true, stdio: 'ignore' })
      child.once('error', fallback)
      child.once('spawn', () => {
        child.unref()
        resolve()
      })
    } catch {
      fallback()
    }
  })
}

export async function openMailDraft(draft: MailDraft): Promise<void> {
  cleanupDrafts()
  fs.mkdirSync(draftDir(), { recursive: true })
  const file = path.join(draftDir(), `Entwurf-${Date.now()}.eml`)
  fs.writeFileSync(file, buildEml(draft))
  await openInOutlook(file)
}
