// Startet die gebaute App mit einer KOPIE der echten Daten und offenem Debug-Port (nur lokal).
//   npx vite build && npx electron scripts/app-test.cjs             -> unsichtbar, Outlook & Co. werden nur protokolliert (Port 9334)
//   npx electron scripts/app-test.cjs --sichtbar                    -> Fenster für den Nutzer, Outlook öffnet wirklich (Port 9333)
// Steuerung über scripts/app-ctl.mjs. Empfänger ist in der Kopie immer eine Testadresse.
const { app } = require('electron')
const electron = require('electron')
const Module = require('module')
const childProcess = require('child_process')
const { EventEmitter } = require('events')
const fs = require('fs')
const path = require('path')

const visible = process.argv.includes('--sichtbar')
const root = path.join(__dirname, '..')
const source = path.join(app.getPath('appData'), 'timedoc', 'timedoc-data')
const profile = path.join(app.getPath('temp'), visible ? 'timedoc-test' : 'timedoc-test-still')
const target = path.join(profile, 'timedoc-data')

fs.rmSync(profile, { recursive: true, force: true })
fs.mkdirSync(target, { recursive: true })
for (const name of ['.encryption-key', 'stunden.db', 'vorlagen']) {
  const from = path.join(source, name)
  if (fs.existsSync(from)) fs.cpSync(from, path.join(target, name), { recursive: true })
}
// Gepackt liegt die WASM-Datei in resources/, ungepackt hier
fs.copyFileSync(path.join(root, 'node_modules/sql.js/dist/sql-wasm.wasm'), path.join(profile, 'sql-wasm.wasm'))
Object.defineProperty(process, 'resourcesPath', { value: profile })

app.setPath('userData', profile)
app.commandLine.appendSwitch('remote-debugging-port', visible ? '9333' : '9334')
app.commandLine.appendSwitch('remote-debugging-address', '127.0.0.1')
// Testkopie enthält echte Rechnungsdaten, deshalb beim Beenden wieder entfernen
app.on('quit', () => { try { fs.rmSync(target, { recursive: true, force: true }) } catch { /* egal */ } })

if (!visible) {
  // Eigener Temp-Ordner, sonst räumt der Test die Mail-Entwürfe einer echten Instanz weg
  const tmp = path.join(profile, 'tmp')
  fs.mkdirSync(tmp)
  process.env.TEMP = process.env.TMP = tmp
  const log = (what) => fs.appendFileSync(path.join(profile, 'aufrufe.log'), JSON.stringify(what) + '\n')
  class HiddenWindow extends electron.BrowserWindow {
    constructor(options) {
      // Ganz versteckte Fenster werden nicht gezeichnet (keine Screenshots), deshalb außerhalb des Bildschirms und ohne Fokus
      super({ ...options, show: false, x: -20000, y: -20000, focusable: false, skipTaskbar: true,
        webPreferences: { ...options.webPreferences, backgroundThrottling: false } })
      if (options.show !== false) this.showInactive()
    }
  }
  const shell = {
    ...electron.shell,
    openPath: async (p) => { log(['openPath', p]); return '' },
    openExternal: async (u) => { log(['openExternal', u]) },
  }
  const fake = new Proxy(electron, {
    get: (t, k) => (k === 'BrowserWindow' ? HiddenWindow : k === 'shell' ? shell : t[k]),
  })
  const load = Module._load
  Module._load = function (request, ...rest) {
    return request === 'electron' ? fake : load.call(this, request, ...rest)
  }
  childProcess.spawn = (cmd, args) => {
    log(['spawn', cmd, args])
    const child = new EventEmitter()
    child.unref = () => {}
    setImmediate(() => child.emit('spawn'))
    return child
  }
}

async function start() {
  const SQL = await require('sql.js')()
  const file = path.join(target, 'stunden.db')
  if (fs.existsSync(file)) {
    const db = new SQL.Database(fs.readFileSync(file))
    db.run("UPDATE settings SET value = 'test@example.com' WHERE key = 'auftraggeber_email'")
    fs.writeFileSync(file, Buffer.from(db.export()))
    db.close()
  }
  require(path.join(root, 'dist-electron/main.js'))
}
start().catch((err) => { console.error(err); app.exit(1) })
