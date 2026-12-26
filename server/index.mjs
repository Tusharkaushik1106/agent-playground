// The playground's local server: serves the canvas and connects it to the agents.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { WebSocketServer } from 'ws'
import { Store, DATA_DIR, brief, tidyName, carried } from './store.mjs'
import { ClaudeDriver, Asks } from './claude.mjs'
import { CodexDriver } from './codex.mjs'
import { MainAgent } from './main-agent.mjs'
import { Threads } from './threads.mjs'
import { inApp, tell, ask, hear } from './desktop.mjs'
import { findUpdates, install } from './updates.mjs'
import { LOOKS } from '../public/sprites.js'
import { checkClaude, checkCodex } from './env.mjs'
import { startPreviews, canEmbed, inside } from './preview.mjs'
import { pickFiles, describe, asImage, saveUpload } from './files.mjs'

const STARTED = Date.now()
const PORT = Number(process.env.PORT) || 4317
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const URL_ = `http://localhost:${PORT}`
const MODES = ['default', 'acceptEdits', 'plan', 'auto']

const store = new Store()
store.load()
for (const a of store.agents.values()) if (!Object.hasOwn(LOOKS, a.look) && !a.sub) dress(a)
// Canvases saved when there was only one main agent: everyone was on its team.
if (store.settings.updates === false) for (const m of store.mains()) store.patch(m, { quiet: true })
delete store.settings.updates
if (store.mains().length === 1) for (const a of store.agents.values()) if (!a.sub && !a.main && a.lead === undefined) store.patch(a, { lead: store.active().id })

/** Give a new Claude any outfit at random, but not one somebody else is wearing while there are others left. */
function dress(a) {
  if (a.kind !== 'claude') return
  const all = Object.keys(LOOKS).filter(l => l !== 'plain'), worn = new Set([...store.agents.values()].filter(x => !x.sub && x !== a).map(x => x.look))
  const free = all.filter(l => !worn.has(l)), rack = free.length ? free : all
  wear(a, rack[Math.floor(Math.random() * rack.length)])
}
/** A team dresses alike: subagents match the agent they work for. */
function wear(a, look) {
  store.patch(a, { look })
  for (const c of store.children(a.id)) wear(c, look)
}
const asks = new Asks(store)

/** An agent names itself after the first thing it is asked to do. Until then it carries its folder's name. */
async function nameAfter(a, text) {
  store.patch(a, { named: true })
  const folder = a.name
  let name
  try { name = tidyName(await drivers[a.kind].suggestName(text)) } catch (err) { console.error('Naming failed:', err.message) }
  if (a.name === folder) store.patch(a, { name: name || brief(text, 28) || folder }) // unless you renamed it meanwhile
}

// ── What can be done to an agent ─────────────────────────────────────────

const actions = {
  create({ kind, folder, name, main = false, x = null, y = null, lead }) {
    const first = main && !store.mains().length
    if (lead === undefined) lead = store.active()?.id
    const a = store.add({ kind, folder, name: name || path.basename(folder) || folder, named: !!name, main, x, y, lead: main ? null : lead || null })
    dress(a)
    if (first) actions.adopt(a)
    if (!main) {
      store.settings.recents = [folder, ...store.settings.recents.filter(f => f !== folder)].slice(0, 12)
      store.save()
    }
    return a
  },

  send(a, text, { images = [], files = [], from, event } = {}) {
    files = files.map(f => describe(String(f?.path || ''))).filter(Boolean)
    if (files.length) {
      images = [...images, ...files.map(asImage).filter(Boolean)]
      store.patch(a, { attached: [...new Set([...(a.attached || []), ...files.map(f => f.path)])].slice(-100) })
    }
    if (event) store.item(a, { type: 'event', text: event })
    else {
      store.item(a, { type: 'user', text, from: from?.name, images: images.map(i => `data:${i.type};base64,${i.data}`), files: files.filter(f => !asImage(f)).map(({ name, size }) => ({ name, size })) })
      if (from) { mainAgent.asked(from, a); broadcast({ t: 'pulse', from: from.id, to: a.id }) }
      else mainAgent.personSpoke(a)
      if (!a.named && !text.startsWith('/')) nameAfter(a, text)
    }
    // Last round's finished helpers leave the canvas; they stay reachable from the conversation.
    for (const c of store.children(a.id)) if (c.status !== 'working' && c.status !== 'waiting') store.patch(c, { hidden: true })
    store.patch(a, { unseen: false })
    if (a.intro && !text.startsWith('/')) { text = `${a.intro}\n\n${text}`; store.patch(a, { intro: null }) } // the first message since its context was copied
    try {
      drivers[a.kind].send(a, files.length ? `${text}\n\nAttached files:\n${files.map(f => `- ${f.path}`).join('\n')}` : text, images)
    } catch (err) {
      store.item(a, { type: 'notice', tone: 'error', text: err.message })
      store.patch(a, { status: 'error', activity: brief(err.message, 44) })
    }
  },

  stop: a => drivers[a.kind].interrupt(a),

  /** Agents on no team join this main agent's. */
  adopt(main) { for (const a of store.agents.values()) if (!a.sub && !a.main && !a.lead) store.patch(a, { lead: main.id }) },

  /** A main agent is leaving or stepping down: its team moves to another one, if there is one. */
  disband(main) {
    const next = store.mains().find(m => m !== main && m.id === store.settings.active) || store.mains().find(m => m !== main)
    for (const a of store.team(main.id)) store.patch(a, { lead: next?.id || null })
    mainAgent.forget(main.id)
    if (store.settings.active === main.id) actions.talkTo(next)
    return next
  },

  talkTo(main) { store.settings.active = main?.id || null; store.save(); broadcast({ t: 'active', id: store.active()?.id || null }) },

  /** The canvas tools are given when a session starts, so changing roles restarts it. The conversation is kept. */
  setMain(a, on) {
    if (a.main === on) return
    drivers.claude.close(a)
    if (on) {
      const first = !store.mains().length
      store.patch(a, { main: true, lead: null, status: 'idle' })
      if (first) actions.adopt(a)
      actions.talkTo(a)
    } else {
      const next = actions.disband(a)
      store.patch(a, { main: false, lead: next?.id || null, status: 'idle' })
      broadcast({ t: 'active', id: store.active()?.id || null })
    }
  },
}

actions.connect = (from, to) => threads.connect(from, to)
const mainAgent = new MainAgent(store, actions)
const hooks = {
  mainOptions: a => mainAgent.options(a),
  finished(a, how) { nudgeFinished(a, how); mainAgent.agentFinished(a, how) },
  models(kind, list) { store.settings.models[kind] = list; store.save(); broadcast({ t: 'models', models: store.settings.models }) },
}
const drivers = { claude: new ClaudeDriver(store, asks, hooks), codex: new CodexDriver(store, asks, hooks) }

const threads = new Threads(store, drivers, { send: (...x) => actions.send(...x) }, m => broadcast(m))
// Anything that was still waiting when the playground closed is passed on now.
setTimeout(() => { for (const a of store.agents.values()) for (const t of a.threads || []) if (t.state !== 'done') { t.state = 'waiting'; threads.settle(t.from) } }, 3000)

// ── Nudges: Windows notifications while you are doing something else ───────

const watching = () => [...wss.clients].some(ws => ws.looking)
const nudged = new Set() // agents with a request still sitting in the notification list
function nudge(n) { if (inApp && store.settings.nudges !== false && !watching()) { tell('notify', n); return true } }

const busy = () => [...store.agents.values()].filter(a => !a.sub && (a.status === 'working' || a.status === 'waiting')).length
let counted = 0
store.on('agent', a => {
  if (a.sub) return
  if (busy() !== counted) tell('working', { count: counted = busy() })
  const asks = a.status === 'waiting'
  if (asks && a.told !== a.statusAt) {
    a.told = a.statusAt
    const it = a.items.findLast(i => i.type === 'ask' && !i.answer)
    const title = { question: `${a.name} has a question`, plan: `${a.name} has a plan to approve` }[it?.kind] || `${a.name} needs your approval`
    if (nudge({ about: a.id, title, text: brief(it?.kind === 'question' ? it.questions?.[0]?.question : it?.kind === 'plan' ? it.plan : it?.title || '', 140), urgent: true })) nudged.add(a.id)
  } else if (!asks && nudged.delete(a.id)) tell('unnotify', { about: a.id })
  if (a.status === 'error' && a.told !== a.statusAt) {
    a.told = a.statusAt
    nudge({ about: a.id, title: `${a.name} stopped with an error`, text: brief(a.items.findLast(i => i.tone === 'error')?.text || a.activity, 140), urgent: true })
  }
})
/** One nudge per piece of news: work a main agent asked for is reported by that main agent. */
function nudgeFinished(a, { stopped, error }) {
  if (stopped || error || a.sub || mainAgent.reports(a) || (a.main && mainAgent.state(a.id).passingOn)) return
  nudge({ about: a.id, title: `${a.name} finished`, text: brief(store.lastText(a), 140) || 'Its work is done.' })
}

let updates = [], checkedAt = 0
async function checkUpdates() {
  checkedAt = Date.now()
  updates = await findUpdates()
  broadcast({ t: 'updates', updates })
  const told = (store.settings.told ||= {}), news = updates.filter(u => told[u.id] !== u.latest)
  if (!news.length) return
  // Say it once per version: as a notification, or in the window if that is where you are.
  if (nudge({ about: 'update', title: news.length > 1 ? 'Updates for Claude Code and Codex' : `${news[0].name} ${news[0].latest} is available`, text: `${news.map(u => `${u.name} ${u.current} to ${u.latest}`).join(', ')}. Click to update.` }) || watching()) for (const u of news) told[u.id] = u.latest
  store.save()
}
setTimeout(checkUpdates, 15_000)
setInterval(checkUpdates, 6 * 3600e3)

// ── Folder picker ────────────────────────────────────────────────────────

const slash = p => path.normalize(p)
const isDir = p => { try { return fs.statSync(p).isDirectory() } catch { return false } }

function recentFolders() {
  let fromClaude = []
  try { fromClaude = Object.keys(JSON.parse(fs.readFileSync(path.join(os.homedir(), '.claude.json'), 'utf8')).projects || {}) } catch {}
  const seen = new Set()
  return [...store.settings.recents, ...fromClaude.map(slash)].filter(f => {
    const key = f.toLowerCase()
    if (seen.has(key) || /[\\/]AppData[\\/]|[\\/]Temp[\\/]/i.test(f) || !isDir(f)) return false
    return seen.add(key)
  }).slice(0, 8)
}

function browse(dir) {
  dir = path.resolve(dir || os.homedir())
  if (!isDir(dir)) throw new Error('That folder doesn’t exist.')
  let names
  try {
    names = fs.readdirSync(dir, { withFileTypes: true })
      .filter(d => (d.isDirectory() || d.isSymbolicLink()) && !/^[.$]/.test(d.name) && !['node_modules', 'AppData', 'System Volume Information'].includes(d.name))
      .map(d => path.join(dir, d.name)).filter(isDir)
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true }))
  } catch { throw new Error('Windows won’t let this app open that folder.') }
  const up = path.dirname(dir)
  return { dir, up: up === dir ? null : up, folders: names.slice(0, 400) }
}

// ── Requests from the canvas ─────────────────────────────────────────────

const claude = id => { const a = need(id); if (a.kind !== 'claude' || a.sub) throw new Error('That only works for a Claude agent.'); return a }
const need = id => { const a = store.get(id); if (!a) throw new Error('That agent is no longer on the canvas.'); return a }

const spot = (x, y) => (Number.isFinite(x) && Number.isFinite(y) ? { x: Math.round(x), y: Math.round(y) } : {})

/** Main agents work from an empty folder of their own: their job is directing others, not files. */
function newMain(name, at) {
  const folder = path.join(DATA_DIR, 'main')
  fs.mkdirSync(folder, { recursive: true })
  if (!name) {
    const taken = new Set(store.mains().map(m => m.name))
    name = 'Main agent'
    for (let n = 2; taken.has(name); n++) name = `Main agent ${n}`
  }
  const a = actions.create({ kind: 'claude', folder, name, main: true, ...at })
  actions.talkTo(a)
  return a
}

const api = {
  folders: () => ({ recents: recentFolders(), home: os.homedir() }),
  browse: ({ dir }) => browse(dir),
  async accounts() { const [claude, codex] = await Promise.all([checkClaude(), checkCodex()]); return { claude, codex } },

  create({ kind, folder, x, y, lead }) {
    if (!['claude', 'codex'].includes(kind)) throw new Error('Choose Claude or Codex.')
    folder = path.resolve(String(folder || ''))
    if (!isDir(folder)) throw new Error('That folder doesn’t exist.')
    if (lead && !store.get(lead)?.main) lead = undefined
    return { id: actions.create({ kind, folder, lead, ...spot(x, y) }).id }
  },
  createMain({ name, x, y }) { return { id: newMain(String(name || '').trim().slice(0, 40), spot(x, y)).id } },
  open({ id }) { const a = need(id); store.patch(a, { unseen: false }); return { items: a.items } },
  seen({ id }) { store.patch(need(id), { unseen: false }) },
  async send({ id, text, images, files }) {
    const a = need(id)
    if (a.sub) throw new Error('This agent takes its instructions from the one that started it.')
    if (a.kind === 'codex' && /^\/(review|compact)\s*$/.test(text)) {
      store.item(a, { type: 'user', text })
      return text.startsWith('/review') ? drivers.codex.review(a) : drivers.codex.freeUp(a)
    }
    actions.send(a, String(text), { images: (images || []).slice(0, 8), files: (files || []).slice(0, 20) })
  },
  stop: ({ id }) => actions.stop(need(id)),
  answer({ askId, answer }) { if (!asks.answer(askId, answer)) throw new Error('That request has already closed.') },
  async mode({ id, mode }) { if (MODES.includes(mode)) { const a = need(id); await drivers[a.kind].setMode(a, mode); store.patch(a, { mode }) } },
  async model({ id, model }) { const a = need(id); await drivers[a.kind].setModel(a, model); store.patch(a, { model: String(model || '') }) },
  async effort({ id, effort }) { const a = need(id); effort = /^[a-z]{0,12}$/.test(effort) ? effort : ''; await drivers[a.kind].setEffort(a, effort); store.patch(a, { effort }) },
  commands: ({ id }) => { const a = need(id); return drivers[a.kind].commands(a) },
  contextAll: ({ id }) => { const a = need(id); if (a.sub) throw new Error('Open the agent it works for to see this.'); return drivers[a.kind].contextAll(a) },
  planUsage: ({ id }) => { const a = need(id); return drivers[a.kind].planUsage(store.root(a)) },
  mcp: ({ id }) => drivers.claude.mcp(claude(id)),
  mcpDo: ({ id, name, what }) => drivers.claude.mcpDo(claude(id), String(name), what),
  agentTypes: ({ id }) => drivers.claude.agentTypes(claude(id)),
  sessions: ({ id }) => drivers.claude.sessions(claude(id)),
  /** The earlier conversation comes back as an agent of its own, so nothing on the canvas is replaced. */
  async resume({ id, session }) {
    const from = claude(id), found = (await drivers.claude.sessions(from)).find(x => x.id === session)
    if (!found) throw new Error('That conversation is no longer there.')
    const items = await drivers.claude.history(from, session)
    const a = actions.create({ kind: 'claude', folder: from.folder, name: brief(found.title, 30), lead: from.main ? from.id : from.lead })
    a.items = items
    store.patch(a, { sessionId: session, activity: 'Picked up from before' })
    return { id: a.id }
  },
  pickFiles: async ({ id }) => { const from = need(id).folder; return inApp ? (await ask('pickFiles', { from })).map(describe).filter(Boolean) : pickFiles(from) },
  preview: ({ id, file }) => ({ url: previews.url(need(id), String(file)) }),
  readText({ id, file }) {
    const hit = inside(need(id).folder, String(file))
    if (!hit) throw new Error('That file isn’t in the agent’s folder any more.')
    return { text: fs.readFileSync(hit.full, 'utf8').slice(0, 1e6) }
  },
  canEmbed: async ({ url }) => ({ ok: ![`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(new URL(url).host) && await canEmbed(url) }),
  terminal({ id }) {
    const a = need(id)
    if (a.sub) throw new Error('Open the agent it works for instead.')
    if (a.status === 'working' || a.status === 'waiting') throw new Error('Wait until it finishes, then try again.')
    drivers[a.kind].terminal(a)
  },
  rename({ id, name }) { name = String(name).trim().slice(0, 60); if (name) store.patch(need(id), { name, named: true }) },
  look({ id, look }) { if (Object.hasOwn(LOOKS, look)) wear(need(id), look) },

  // Threads: give one agent another's context.
  thread: ({ from, to }) => threads.connect(need(from), need(to)),
  /** Pull a thread out to an empty spot: a new agent that already knows everything. */
  async extend({ from, kind, x, y }) {
    const a = need(from)
    if (!['claude', 'codex'].includes(kind)) throw new Error('Choose Claude or Codex.')
    threads.check(a)
    const top = store.root(a), same = kind === a.kind
    const b = actions.create({ kind, folder: a.folder, lead: top.main ? top.id : top.lead, ...spot(x, y) })
    store.patch(b, { name: brief(`${a.name} next`, 40), ...(same && (kind === 'claude' ? carried(top) : { model: a.model, effort: a.effort })) })
    try { return { id: b.id, ...await threads.connect(a, b) } }
    catch (err) { store.remove(b.id); throw err }
  },
  looking({ on }, ws) {
    ws.looking = !!on
    if (on && updates.length && Date.now() - checkedAt > 60e3) checkUpdates() // perhaps you have just installed one
  },
  nudges({ on }) { store.settings.nudges = !!on; store.save() },
  update({ name }) {
    const u = updates.find(u => u.id === name)
    if (!u) throw new Error('That is already up to date.')
    if ([...store.agents.values()].some(a => a.kind === u.id && (a.status === 'working' || a.status === 'waiting'))) throw new Error(`Wait until your ${u.id === 'claude' ? 'Claude' : 'Codex'} agents finish, then update.`)
    drivers[u.id].closeAll() // a running program can't be replaced; conversations pick up again by themselves
    install(u)
  },
  cut: ({ from, to }) => threads.cut(String(from), need(to)),
  arrange({ places }) { for (const { id, x, y } of (places || []).slice(0, 500)) { const a = store.get(id); if (a && !a.sub && Number.isFinite(x) && Number.isFinite(y)) store.patch(a, spot(x, y)) } },
  move({ id, x, y }) { store.patch(need(id), { x: Math.round(x), y: Math.round(y) }) },
  remove({ id }) { const a = need(id); if (a.sub) return store.patch(a, { hidden: true }); drivers[a.kind].close(a); if (a.main) actions.disband(a); mainAgent.forget(id); store.remove(id) },
  main({ id, on = true }) {
    const a = need(id)
    if (a.kind !== 'claude' || a.sub) throw new Error('Only a Claude agent can be a main agent.')
    actions.setMain(a, !!on)
  },
  lead({ id, lead }) {
    const a = need(id)
    if (a.sub || a.main) throw new Error('Only a regular agent can join a team.')
    if (lead && !need(lead).main) throw new Error('That isn’t a main agent.')
    store.patch(a, { lead: lead || null })
  },
  async freeUp({ id }) {
    const a = need(id)
    if (a.sub || !a.sessionId) throw new Error('There’s nothing to summarize yet.')
    if (a.status === 'working' || a.status === 'waiting') throw new Error('Wait until it finishes, then try again.')
    store.item(a, { type: 'event', text: 'Summarizing the conversation to free up context' })
    await drivers[a.kind].freeUp(a)
  },
  talkTo({ id }) { if (need(id).main) actions.talkTo(store.get(id)) },
  quiet({ id, on }) { store.patch(need(id), { quiet: !!on }) },
  /** A message typed in the bar goes to the chosen main agent. The first one is created on demand. */
  tell({ text }) {
    const a = store.active() || newMain()
    actions.send(a, String(text))
    return { id: a.id }
  },
}

// ── Web server ───────────────────────────────────────────────────────────

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }
const LIBS = {
  '/lib/marked.js': 'node_modules/marked/lib/marked.esm.js',
  '/lib/highlight.js': 'node_modules/@highlightjs/cdn-assets/es/highlight.min.js',
  '/lib/purify.js': 'node_modules/dompurify/dist/purify.es.mjs',
  '/lib/geist.woff2': 'node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2',
  '/lib/geist-mono.woff2': 'node_modules/@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2',
}
// Only this page may talk to the server. Other websites open in a browser could otherwise reach
// localhost and drive the agents, so both the address asked for and the page asking are checked.
const HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`])
const ORIGINS = new Set([...HOSTS].map(h => `http://${h}`))

const previews = startPreviews(PORT + 1, store)

const server = http.createServer((req, res) => {
  if (!HOSTS.has(req.headers.host)) return res.writeHead(403).end()
  if (req.method === 'POST') { // files dropped onto a conversation
    if (!ORIGINS.has(req.headers.origin) || !req.url.startsWith('/upload?')) return res.writeHead(403).end()
    const done = (code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)) }
    return saveUpload(req, new URL(req.url, URL_).searchParams.get('name') || 'file').then(f => done(200, f), e => done(400, { error: e.message }))
  }
  const url = new URL(req.url, URL_).pathname
  const pub = path.join(ROOT, 'public')
  // Your own characters and icon, if you have put any in the data folder, stand in for the ones that come with the app.
  const own = ['/character.js', '/icon.svg'].includes(url) && path.join(DATA_DIR, url)
  const file = own && fs.existsSync(own) ? own : LIBS[url] ? path.join(ROOT, LIBS[url]) : path.join(pub, url === '/' ? 'index.html' : decodeURIComponent(url))
  if (!LIBS[url] && file !== own && !file.startsWith(pub + path.sep)) return res.writeHead(404).end()
  fs.readFile(file, (err, body) => {
    if (err) return res.writeHead(404).end()
    res.writeHead(200, {
      'content-type': TYPES[path.extname(file)] || 'application/octet-stream',
      'cache-control': 'no-cache',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self' ws://localhost:* ws://127.0.0.1:*; frame-src http://localhost:* http://127.0.0.1:* https:; frame-ancestors 'self'",
    })
    res.end(body)
  })
})

const wss = new WebSocketServer({
  server, path: '/ws', maxPayload: 64 * 1024 * 1024,
  verifyClient: ({ req, origin }) => HOSTS.has(req.headers.host) && ORIGINS.has(origin),
})
const broadcast = m => { const s = JSON.stringify(m); for (const c of wss.clients) if (c.readyState === 1) c.send(s) }

store.on('agent', a => broadcast({ t: 'agent', agent: store.summary(a) }))
store.on('full', a => broadcast({ t: 'full', id: a.id }))
store.on('remove', id => broadcast({ t: 'remove', id }))
store.on('item', (a, item) => broadcast({ t: 'item', id: a.id, item }))
store.on('delta', (a, item, text) => broadcast({ t: 'delta', id: a.id, item: item.id, text }))

// The model menus come from the installed programs. Ask them once each time the playground starts.
let asked = false
function refreshModels() {
  if (asked) return
  asked = true
  for (const d of Object.values(drivers)) d.refreshModels().catch(() => {})
}

let opening = null // what to show in the window a notification is about to open
wss.on('connection', ws => {
  refreshModels()
  clearTimeout(quitTimer)
  ws.send(JSON.stringify({
    t: 'hello', started: STARTED, agents: [...store.agents.values()].map(a => store.summary(a)), models: store.settings.models,
    active: store.active()?.id || null, updates, nudges: store.settings.nudges !== false, said: Object.fromEntries(store.mains().map(m => [m.id, store.lastText(m)])),
  }))
  if (opening) { ws.send(JSON.stringify({ t: 'show', id: opening })); opening = null }
  ws.on('message', async raw => {
    let m
    try { m = JSON.parse(raw) } catch { return }
    try {
      if (!Object.hasOwn(api, m.do)) throw new Error('Unknown request')
      const result = await api[m.do](m, ws)
      ws.send(JSON.stringify({ t: 'reply', rid: m.rid, result: result ?? null }))
    } catch (err) {
      ws.send(JSON.stringify({ t: 'reply', rid: m.rid, error: err.message }))
    }
  })
  ws.on('close', maybeQuit)
})

// ── Starting and stopping ────────────────────────────────────────────────

let quitTimer
/** In the desktop app: once the window is closed and no agent is busy, don't linger in the background. */
function maybeQuit() {
  if (!inApp) return
  clearTimeout(quitTimer)
  quitTimer = setTimeout(() => {
    if (wss.clients.size) return
    if ([...store.agents.values()].some(a => a.status === 'working' || a.status === 'waiting')) return maybeQuit()
    shutdown()
  }, 60_000)
}

function shutdown() {
  drivers.claude.closeAll()
  drivers.codex.closeAll()
  store.flush()
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
process.on('unhandledRejection', err => console.error('Unhandled:', err))
hear('quit', shutdown)
hear('show', ({ id }) => { if (wss.clients.size) broadcast({ t: 'show', id }); else opening = id }) // a notification was clicked

server.on('error', err => {
  if (err.code !== 'EADDRINUSE') throw err
  console.error(`Port ${PORT} is already in use.`)
  process.exit(1)
})
server.listen(PORT, '127.0.0.1', () => {
  console.log(`Playground is at ${URL_}`)
  tell('ready')
  maybeQuit()
})
