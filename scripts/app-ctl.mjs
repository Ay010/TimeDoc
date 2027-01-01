// Steuert die über app-test.cjs gestartete App:
//   node scripts/app-ctl.mjs eval "document.title"
//   node scripts/app-ctl.mjs shot bild.png
// Port 9334 = unsichtbarer Test, für das sichtbare Fenster TIMEDOC_PORT=9333 setzen
import fs from 'fs'

const port = process.env.TIMEDOC_PORT || '9334'

const [mode, arg] = process.argv.slice(2)
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
const page = targets.find((t) => t.type === 'page' && t.url.startsWith('file:'))
if (!page) throw new Error('TimeDoc-Testfenster nicht gefunden')

const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject })
function send(method, params) {
  return new Promise((resolve) => {
    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data)
      if (msg.id === 1) resolve(msg)
    }
    ws.send(JSON.stringify({ id: 1, method, params }))
  })
}

if (mode === 'shot') {
  const { result } = await send('Page.captureScreenshot', { format: 'png' })
  fs.writeFileSync(arg, Buffer.from(result.data, 'base64'))
} else {
  const { result } = await send('Runtime.evaluate', { expression: arg, awaitPromise: true, returnByValue: true, replMode: true })
  console.log(JSON.stringify(result.exceptionDetails ?? result.result.value, null, 2))
}
ws.close()
