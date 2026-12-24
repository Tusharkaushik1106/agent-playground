// Connects to the local server and holds what every part of the page shares.
import { Canvas } from './canvas.js'
import { Chat } from './chat.js'
import { Picker } from './picker.js'
import { sprite, portrait, anyLook, direct, show } from './sprites.js'
import { Wardrobe } from './wardrobe.js'
import { COLOR } from './character.js'
import { $, toast, openMenu, closeMenu, plain } from './ui.js'

export const state = { agents: new Map(), models: {}, active: null, said: {} }

// ── Server connection ────────────────────────────────────────────────────

let ws, rid = 0, tries = 0
const waiting = new Map()

/** Ask the server to do something. Rejects with a message fit to show. */
export function call(what, args = {}) {
  return new Promise((resolve, reject) => {
    if (ws?.readyState !== 1) return reject(new Error('Not connected. Start the playground again if this doesn’t clear.'))
    waiting.set(++rid, { resolve, reject })
    ws.send(JSON.stringify({ do: what, rid, ...args }))
  })
}
/** The same, for actions whose only possible outcome worth showing is a failure. */
export const act = (what, args) => call(what, args).catch(err => { toast(err.message) })

function connect() {
  ws = new WebSocket(`ws://${location.host}/ws`)
  ws.onopen = () => { if (tries) toast('Connected again'); tries = 0 }
  ws.onmessage = e => receive(JSON.parse(e.data))
  ws.onclose = () => {
    for (const w of waiting.values()) w.reject(new Error('The connection dropped. Try again in a moment.'))
    waiting.clear()
    if (tries++ === 1) toast('Lost the connection. Reconnecting…', 60000)
    setTimeout(connect, Math.min(400 * tries, 3000))
  }
}

function receive(m) {
  switch (m.t) {
    case 'reply': {
      const w = waiting.get(m.rid)
      waiting.delete(m.rid)
      return m.error ? w?.reject(new Error(m.error)) : w?.resolve(m.result)
    }
    case 'hello':
      // The playground was restarted, perhaps with a newer version: load the page that matches it.
      if (state.started && state.started !== m.started) return location.reload()
      state.started = m.started
      state.agents = new Map(m.agents.map(a => [a.id, a]))
      state.models = m.models
      state.active = m.active
      state.said = m.said
      state.updates = m.updates || []
      state.nudges = m.nudges
      showUpdates()
      looking()
      canvas.reset()
      chat.reconnect()
      return showSaid()
    case 'agent':
      state.agents.set(m.agent.id, m.agent)
      canvas.update(m.agent)
      chat.update(m.agent)
      if (m.agent.main || state.active === m.agent.id) showSaid()
      return
    case 'remove':
      state.agents.delete(m.id)
      canvas.remove(m.id)
      chat.removed(m.id)
      return showSaid()
    case 'item':
      if (m.item.type === 'text' && state.agents.get(m.id)?.main) { state.said[m.id] = m.item.text; showSaid() }
      return chat.item(m.id, m.item)
    case 'delta':
      if (state.agents.get(m.id)?.main) { state.said[m.id] = (state.said[m.id] || '') + m.text; showSaid() }
      return chat.delta(m.id, m.item, m.text)
    case 'pulse': return canvas.message(m.from, m.to)
    case 'passed': return canvas.threads.passed(m.from, m.to)
    case 'refill': return chat.id === m.id ? chat.reconnect() : undefined
    case 'show': return showAgent(m.id)
    case 'updates': state.updates = m.updates; return showUpdates()
    case 'models': state.models = m.models; return chat.controls()
    case 'active': state.active = m.id; return showSaid()
    case 'full': return toast(`${state.agents.get(m.id)?.name || 'An agent'} is almost out of context`, 7000)
  }
}

// ── The message bar: who it talks to, and what they last said ────────────

const said = $('#said'), saidText = $('#said-text'), to = $('#to'), tell = $('#tell-text')
export const mains = () => [...state.agents.values()].filter(a => a.main)

function showSaid() {
  const all = mains(), main = all.find(a => a.id === state.active) || all[0]
  const words = main && plain(state.said[main.id])
  const busy = !!main && (main.status === 'waiting' || (main.status === 'working' && !words))
  const text = busy ? main.activity : words || ''
  const grew = said.hidden && text
  said.hidden = !text
  said.classList.toggle('busy', busy)
  if (saidText.textContent !== text) saidText.textContent = text
  tell.placeholder = main ? `Ask ${main.name} anything` : 'Ask the main agent anything'
  // With several main agents, show which one is listening and let it be switched.
  to.hidden = all.length < 2
  if (!to.hidden && to.dataset.key !== main.id + main.look) { to.dataset.key = main.id + main.look; to.innerHTML = portrait(main) }
  to.setAttribute('aria-label', `Talking to ${main?.name}. Switch main agent`)
  to.title = 'Switch main agent'
  canvas.listening(all.length > 1 ? main.id : null)
  if (grew) { canvas.offscreen(); canvas.reframe() }
}
said.onclick = () => { const id = state.agents.has(state.active) ? state.active : mains()[0]?.id; if (id) chat.open(id) }
to.onclick = () => openMenu(to, mains().map(m => ({ label: m.name, art: portrait(m), on: m.id === state.active, run: () => talkTo(m.id) })))

/** Point the message bar at a main agent and start typing. */
export async function talkTo(id) { await act('talkTo', { id }); tell.focus() }

$('#tell').onsubmit = async e => {
  e.preventDefault()
  const text = tell.value.trim()
  if (!text) return
  if (/^\/?sort$/i.test(text)) { tell.value = ''; return canvas.sort() }
  tell.value = ''
  if (state.active) state.said[state.active] = ''
  try { await call('tell', { text }) } catch (err) { tell.value = text; toast(err.message) }
}

// ── Parts of the page ────────────────────────────────────────────────────

export const canvas = new Canvas()
export const chat = new Chat()
export const picker = new Picker()
export const wardrobe = new Wardrobe()
document.documentElement.style.setProperty('--me', COLOR) // buttons that send take the colour of your character

$('#empty .art').innerHTML = sprite('claude', anyLook())
const greetEmpty = () => { if (!$('#empty').hidden) direct($('#empty'), Math.random() < .5 ? 'greet' : 'idle', { again: true }) }
direct($('#empty'), 'greet')
setInterval(greetEmpty, 6000)
$('#empty').onclick = () => picker.open()
$('#plus').onclick = () => picker.toggle()

addEventListener('keydown', e => {
  const typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)
  if (e.key === 'Escape') {
    if (closeMenu()) return
    if (chat.closeSuggest() || chat.screens.close() || canvas.threads.letGo() || wardrobe.close() || picker.close() || canvas.stopNaming()) return
    if (chat.id) return chat.minimize()
    document.activeElement?.blur()
  } else if (chat.id && e.ctrlKey && e.key.toLowerCase() === 'b') { e.preventDefault(); chat.rail.fold()
  } else if (!typing && !chat.id && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (e.key === 'n' || e.key === '+') { e.preventDefault(); picker.open() }
    else if (e.key === '/') { e.preventDefault(); tell.focus() }
    else if (e.key === 's') canvas.sort()
    else if (e.key === 't') canvas.pullFrom(document.activeElement?.closest?.('.node')?.dataset.id)
  }
})

// ── Nudges and updates ───────────────────────────────────────────────────

/** Tell the server whether you are looking at this window, so it only nudges you when you aren't. */
const looking = () => call('looking', { on: document.hasFocus() }).catch(() => {})
addEventListener('focus', looking)
addEventListener('blur', looking)

/** You clicked a notification: go to the agent it was about. */
function showAgent(id) {
  window.focus()
  if (id === 'update') return updates.click()
  if (state.agents.has(id) && chat.id !== id) chat.open(id)
}

const updates = $('#updates')
function showUpdates() {
  const all = state.updates || []
  updates.hidden = !all.length
  updates.textContent = all.length === 1 ? `Update ${all[0].name}` : 'Updates available'
}
updates.onclick = () => openMenu(updates, state.updates.map(u => ({ label: `Update ${u.name} to ${u.latest}`, note: `You have ${u.current}. Installs it in a terminal window.`, run: () => act('update', { name: u.id }) })))

connect()
