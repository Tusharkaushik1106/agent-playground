// The desktop app: one window, a tray icon and Windows notifications around the playground's local server.
import { app, BrowserWindow, Menu, Notification, Tray, dialog, nativeImage, nativeTheme, screen, session, shell, utilityProcess } from 'electron'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const DATA = process.env.PLAYGROUND_DATA || path.join(app.getPath('home'), '.agent-playground')
if (process.env.PLAYGROUND_DATA) app.setPath('userData', path.join(DATA, 'window'))
const PLACE = path.join(app.getPath('userData'), 'window.json')

let win, tray, server, url, quitting = false
const notices = new Map() // what each notification is about -> the notification

app.setAppUserModelId('app.agent-playground')
nativeTheme.themeSource = 'dark'
Menu.setApplicationMenu(null)

if (!app.requestSingleInstanceLock()) app.quit() // already open: the first one comes forward instead
else {
  app.on('second-instance', () => showWindow())
  app.whenReady().then(start)
  app.on('window-all-closed', () => {}) // agents may still be working; the server says when it is done
  app.on('before-quit', () => { quitting = true })
}

// ── The server ───────────────────────────────────────────────────────────

const free = port => new Promise(done => { const s = net.createServer(); s.once('error', () => done(false)); s.listen(port, '127.0.0.1', () => s.close(() => done(true))) })

/** Two neighbouring ports: one for the page, one for previews. */
async function findPorts() {
  const first = Number(process.env.PORT) || 4317
  for (let port = first; port < first + 100; port += 10) {
    if (await free(port) && await free(port + 1)) return port
    // Two copies working on the same canvas would overwrite each other.
    const page = await fetch(`http://localhost:${port}/`, { signal: AbortSignal.timeout(1500) }).then(r => r.text(), () => '')
    if (page.includes('<title>Playground</title>')) throw new Error('Playground is already running outside this app. Close it, wait a minute, then open this again.')
  }
  throw new Error('Playground couldn’t find a free port on this computer.')
}

async function start() {
  guard()
  let port
  try { port = await findPorts() } catch (err) { dialog.showErrorBox('Playground', err.message); return app.exit(1) }
  url = `http://localhost:${port}`
  server = utilityProcess.fork(path.join(ROOT, 'server', 'index.mjs'), [], { serviceName: 'Playground', stdio: 'pipe', cwd: app.getPath('home'), env: { ...process.env, PORT: String(port) } })
  let log = ''
  for (const out of [server.stdout, server.stderr]) out.on('data', d => { log = (log + d).slice(-4000); if (!app.isPackaged) process.stdout.write(d) })
  server.on('message', heard)
  server.on('exit', code => {
    server = null
    if (!quitting && code) dialog.showErrorBox('Playground stopped', `Your conversations are saved. Open Playground again to carry on.\n\n${log.slice(-900)}`)
    app.quit()
  })
  makeTray()
}

const heard = m => {
  const reply = result => server?.postMessage({ reply: m.ask, result })
  switch (m.do) {
    case 'ready': return showWindow()
    case 'notify': return notify(m)
    case 'unnotify': { notices.get(m.about)?.close(); return notices.delete(m.about) }
    case 'working': { tray?.setToolTip(m.count ? `Playground, ${m.count} working` : 'Playground'); return }
    case 'pickFiles':
      return dialog.showOpenDialog(win, { title: 'Attach files', defaultPath: m.from, properties: ['openFile', 'multiSelections'] }).then(r => reply(r.canceled ? [] : r.filePaths), () => reply([]))
  }
}

/** Ask the server to save and stop. Its exit ends the app. */
function quit() {
  quitting = true
  if (!server) return app.quit()
  server.postMessage({ do: 'quit' })
  setTimeout(() => app.exit(0), 4000)
}

// ── The window ───────────────────────────────────────────────────────────

const icon = () => { const own = path.join(DATA, 'icon.ico'); return fs.existsSync(own) ? own : path.join(ROOT, 'public', 'icon.ico') }

function remembered() {
  const size = { width: 1360, height: 860 }
  try {
    const was = JSON.parse(fs.readFileSync(PLACE, 'utf8')), { workArea: w } = screen.getDisplayMatching(was)
    // Only if that part of the screen still exists; monitors get unplugged.
    if (was.x < w.x + w.width - 80 && was.x + was.width > w.x + 80 && was.y >= w.y - 10 && was.y < w.y + w.height - 80) return was
  } catch {}
  return size
}

function showWindow() {
  if (!url) return
  if (win) { if (win.isMinimized()) win.restore(); win.show(); return win.focus() }
  const { maximized, ...place } = remembered()
  win = new BrowserWindow({
    ...place, minWidth: 640, minHeight: 480, title: 'Playground', icon: icon(), backgroundColor: '#121212', show: false,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false },
  })
  if (maximized) win.maximize()
  win.once('ready-to-show', () => win.show())
  win.on('close', () => { try { fs.writeFileSync(PLACE, JSON.stringify({ ...win.getNormalBounds(), maximized: win.isMaximized() })) } catch {} })
  win.on('closed', () => { win = null })
  // Nothing an agent or a web page does may turn this window into something else.
  win.webContents.on('will-navigate', (e, to) => { if (new URL(to).origin !== url) e.preventDefault() })
  win.webContents.setWindowOpenHandler(({ url: to }) => { if (/^https?:/.test(to)) shell.openExternal(to); return { action: 'deny' } })
  win.loadURL(url)
}

/** The page may copy text. Everything else a page can ask a browser for is refused, for previews too. */
function guard() {
  const ok = (permission, from) => permission === 'clipboard-sanitized-write' && from?.startsWith(url || 'none')
  session.defaultSession.setPermissionRequestHandler((_, permission, done, d) => done(ok(permission, d.requestingUrl)))
  session.defaultSession.setPermissionCheckHandler((_, permission, from) => ok(permission, from))
}

// ── Tray and notifications ───────────────────────────────────────────────

function makeTray() {
  tray = new Tray(nativeImage.createFromPath(icon()))
  tray.setToolTip('Playground')
  tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Open Playground', click: showWindow }, { type: 'separator' }, { label: 'Quit', click: quit }]))
  tray.on('click', showWindow)
}

function notify({ about, title, text, urgent }) {
  if (!Notification.isSupported()) return
  notices.get(about)?.close()
  const picture = [path.join(DATA, 'notify.png'), path.join(ROOT, 'public', 'notify.png')].find(f => fs.existsSync(f))
  const n = new Notification({ title, body: text, icon: nativeImage.createFromPath(picture), timeoutType: urgent ? 'never' : 'default' })
  n.on('click', () => { notices.delete(about); server?.postMessage({ do: 'show', id: about }); showWindow() })
  notices.set(about, n) // kept, or it could be cleaned up before it is clicked
  n.show()
}
