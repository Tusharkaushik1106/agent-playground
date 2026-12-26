// Command screens. As in the command line, `/model` or `/usage` opens where you type, is driven by the
// arrow keys, Enter and Esc, and gives the message box back when it closes.
import { state, call, act, chat, wardrobe } from './app.js'
import { $, el, play, toast, usage, short } from './ui.js'
import { effortName } from './side.js'

const KEY = { move: '↑↓ to move', side: '←→ to adjust', pick: 'Enter to choose', close: 'Esc to close' }
const clock = at => { const d = new Date(at), soon = d - Date.now() < 20 * 36e5; return d.toLocaleString([], soon ? { hour: 'numeric', minute: '2-digit' } : { weekday: 'short', hour: 'numeric', minute: '2-digit' }) }
const ago = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago` }

/** A screen is { title, rows?, body?, keys }. A row is { label, note?, on?, run }. */
export class Screens {
  open(name, args = '') {
    const a = chat.agent, make = SCREENS[name]
    if (!a || !make || (make.claude && a.kind !== 'claude') || (a.sub && !make.sub)) return false
    if (make.takes?.(a, args.trim())) { this.close(); return true } // `/effort high` just does it
    this.show(name)
    make.open(a, this)
    return true
  }

  show(name) {
    this.close(true)
    this.name = name
    this.agentId = chat.id
    this.root = el('div', { class: 'screen', role: 'dialog', 'aria-label': `/${name}`, tabIndex: -1 })
    this.root.onkeydown = e => this.key(e)
    chat.foot.classList.add('asking')
    chat.foot.prepend(this.root)
    this.draw({ body: el('p', { class: 'hint' }, 'Reading…'), keys: [KEY.close] })
    this.root.focus({ preventScroll: true })
    play(this.root, [{ opacity: 0, translate: '0 8px' }, { opacity: 1, translate: '0 0' }], { duration: 150, easing: 'cubic-bezier(.2,0,0,1)' })
    chat.follow()
  }

  close(quiet) {
    if (!this.root) return false
    this.root.remove()
    this.root = this.now = null
    chat.foot.classList.remove('asking')
    if (!quiet) chat.field?.focus()
    return true
  }

  /** Still the same screen, on the same conversation? Answers can arrive after it was closed. */
  live(name) { return this.root && this.name === name && this.agentId === chat.id }

  draw(view) {
    this.now = view
    this.at = Math.max(0, view.at ?? view.rows?.findIndex(r => r.on) ?? 0)
    const rows = view.rows && el('div', { class: 'rows', role: 'listbox' }, view.rows.map((r, i) => el('button', {
      role: 'option', tabIndex: -1, onclick: () => { this.at = i; this.choose() }, onpointermove: () => this.at !== i && this.move(i),
    }, el('span', { class: 'point' }, '❯'), el('span', { class: 'what' }, r.label, r.on && el('span', { class: 'tick' }, ' ✓')), el('small', {}, r.note || ''))))
    this.root.replaceChildren(el('header', {}, el('b', {}, `/${this.name}`), el('span', {}, view.title || '')), ...[view.top, rows, view.body].filter(Boolean),
      el('footer', {}, (view.keys || [view.rows?.length && KEY.move, view.rows?.length && KEY.pick, KEY.close]).filter(Boolean).map(k => el('span', {}, k))))
    this.move(this.at)
    chat.follow()
  }

  move(i) {
    const all = this.root.querySelectorAll('.rows > button')
    all.forEach((b, n) => b.setAttribute('aria-selected', String(n === i)))
    this.at = i
    all[i]?.scrollIntoView({ block: 'nearest' })
    this.now.moved?.(i)
  }

  choose() { const r = this.now.rows?.[this.at]; if (r) r.run() ; else this.now.enter?.() }

  key(e) {
    const n = this.now.rows?.length, step = { ArrowDown: 1, ArrowUp: -1 }[e.key], side = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (e.key === 'Escape') { e.stopPropagation(); this.close() }
    else if (step && n) this.move((this.at + step + n) % n)
    else if (side && this.now.adjust) this.now.adjust(side)
    else if (e.key === 'Enter') this.choose()
    else if (/^[1-9]$/.test(e.key) && this.now.rows?.[e.key - 1]) { this.move(e.key - 1); this.choose() }
    else if (this.now.keysFor?.[e.key]) this.now.keysFor[e.key]()
    else return
    e.preventDefault()
  }
}

/** ▰▰▰▱▱ made of real blocks, so it can be adjusted with the arrow keys or clicked. */
function dial(levels, at, pick) {
  return el('div', { class: 'dial' }, levels.map((l, i) => el('button', { tabIndex: -1, class: i <= at ? 'lit' : null, 'aria-pressed': String(i === at), onclick: () => pick(i) }, el('i'), l)))
}
const bar = (label, share, note) => el('div', { class: 'gauge' }, el('span', {}, label), el('span', { class: 'meter', 'data-level': share >= .9 ? 'high' : share >= .7 ? 'warm' : '' }, el('i', { style: `transform:scaleX(${Math.min(share, 1)})` })), el('b', {}, `${Math.round(share * 100)}%`), el('small', {}, note || ''))

const SCREENS = {
  model: {
    takes(a, arg) { if (!arg) return false; const hit = chat.side.models().find(m => m.id === arg || m.name.toLowerCase() === arg.toLowerCase()); act('model', { id: a.id, model: hit ? hit.id.replace(/^default$/, '') : arg }); return true },
    open(a, s) {
      let effort = a.effort, older = false
      const draw = at => {
        const all = chat.side.models(), list = all.filter(m => older || !m.older), now = chat.side.model()?.id
        const levels = m => m?.efforts || []
        const top = el('div', { class: 'under' }), paint = () => {
          const m = list[s.at], ls = levels(m)
          top.replaceChildren(...(ls.length ? [el('span', {}, effort && ls.includes(effort) ? `${effortName(effort)} effort` : 'Default effort'), dial(ls.map(effortName), ls.indexOf(effort), i => { effort = ls[i]; paint() })] : [el('span', {}, 'This model has no effort setting')]))
        }
        s.draw({
          title: 'Choose a model', at,
          rows: [...list.map(m => ({ label: m.name, note: m.note, on: m.id === now, run: async () => {
            s.close()
            await act('model', { id: a.id, model: m.id === 'default' ? '' : m.id })
            if (effort !== a.effort) act('effort', { id: a.id, effort: levels(m).includes(effort) ? effort : '' })
          } })), !older && all.some(m => m.older) && { label: 'Older models', note: '', run: () => { older = true; draw(list.length) } }].filter(Boolean),
          body: top, moved: paint, keys: [KEY.move, '←→ to adjust effort', KEY.pick, KEY.close],
          adjust: d => { const ls = levels(list[s.at]); if (!ls.length) return; effort = ls[Math.max(0, Math.min(ls.length - 1, (ls.includes(effort) ? ls.indexOf(effort) : 1) + d))]; paint() },
        })
        paint()
      }
      draw()
    },
  },

  effort: {
    takes(a, arg) { const e = (chat.side.model()?.efforts || []).find(x => x === arg || effortName(x).toLowerCase() === arg.toLowerCase()); if (e) act('effort', { id: a.id, effort: e }); return !!e },
    open(a, s) {
      const ls = chat.side.model()?.efforts || []
      if (!ls.length) return s.draw({ title: 'This model has no effort setting' })
      let at = ls.indexOf(a.effort)
      const done = () => { s.close(); act('effort', { id: a.id, effort: ls[at] || '' }) }
      const draw = () => s.draw({
        title: 'How hard it thinks before answering', keys: [KEY.side, 'Enter to set', 'D for the model’s default', KEY.close], enter: done,
        body: el('div', { class: 'wide-dial' }, el('div', { class: 'ends' }, el('span', {}, 'Faster'), el('span', {}, 'Smarter')), dial(ls.map(effortName), at, i => { at = i; draw() })),
        adjust: d => { at = Math.max(0, Math.min(ls.length - 1, at < 0 ? 1 : at + d)); draw() }, keysFor: { d: () => { at = -1; done() } },
      })
      draw()
    },
  },

  permissions: {
    open(a, s) { s.draw({ title: 'What it may do without asking', rows: chat.modes(a).map(([id, label, note]) => ({ label, note, on: chat.modeOf(a)[0] === id, run: () => { s.close(); act('mode', { id: a.id, mode: id }) } })) }) },
  },

  usage: {
    open: (a, s) => load(s, 'usage', 'planUsage', a, u => ({
      title: `${u.plan ? `${u.plan} plan` : 'Your plan'}`,
      body: el('div', {}, u.limits.map(l => bar(l.name, l.used / 100, l.resets ? `Resets ${clock(l.resets)}` : '')), !u.limits.length && el('p', { class: 'hint' }, 'No limits were reported.')),
      keys: a.kind === 'claude' ? ['Enter for the full breakdown', KEY.close] : [KEY.close], enter: a.kind === 'claude' ? () => { s.close(); act('send', { id: a.id, text: '/usage' }) } : null,
    })),
  },

  context: {
    open: (a, s) => load(s, 'context', 'contextAll', a, c => {
      const shades = ['#faf9f6', '#d97757', '#e5a01a', '#799c92', '#bf409d', '#9aa09d', '#bd9f65', '#6f839f'], used = c.parts.filter(p => p.kind === 'used'), cells = 200
      let left = cells
      const squares = []
      used.forEach((p, i) => { const n = Math.min(left, Math.max(1, Math.round(p.tokens / c.max * cells))); left -= n; squares.push(...Array(n).fill(shades[i % shades.length])) })
      return {
        title: `${short(c.total)} of ${short(c.max)} tokens (${Math.round(c.total / c.max * 100)}%)`, keys: ['Enter to free up context', KEY.close], enter: () => { s.close(); act('freeUp', { id: a.id }) },
        body: el('div', { class: 'map' }, el('div', { class: 'cells' }, squares.map(x => el('i', { style: `background:${x}` })), Array.from({ length: left }, () => el('i'))),
          el('div', { class: 'legend' }, used.map((p, i) => el('div', {}, el('i', { style: `background:${shades[i % shades.length]}` }), el('span', {}, p.name), el('b', {}, short(p.tokens)))), el('div', {}, el('i'), el('span', {}, 'Free'), el('b', {}, short(Math.max(0, c.max - c.total)))))),
      }
    }),
  },

  mcp: {
    claude: true,
    open(a, s) {
      const words = { connected: 'Connected', failed: 'Couldn’t connect', 'needs-auth': 'Needs you to sign in', pending: 'Connecting…', disabled: 'Off' }
      const list = () => load(s, 'mcp', 'mcp', a, all => ({
        title: `${all.filter(m => m.status === 'connected').length} of ${all.length} servers connected`,
        rows: all.map(m => ({ label: m.name, note: `${words[m.status] || m.status}${m.status === 'connected' ? `, ${m.tools} tools` : ''}`, run: () => one(m) })),
        body: !all.length && el('p', { class: 'hint' }, 'No MCP servers are set up. Add one with “claude mcp add” in a terminal.'),
      }))
      const one = m => {
        const does = what => async () => { try { s.draw({ title: m.name, body: el('p', { class: 'hint' }, 'One moment…'), keys: [KEY.close] }); await call('mcpDo', { id: a.id, name: m.name, what }) } catch (err) { toast(err.message) } if (s.live('mcp')) list() }
        s.draw({ title: m.name, body: m.error && el('p', { class: 'hint' }, m.error), rows: [
          m.status !== 'disabled' && { label: 'Reconnect', run: does('reconnect') },
          { label: m.status === 'disabled' ? 'Turn on' : 'Turn off', note: 'For this conversation', run: does(m.status === 'disabled' ? 'on' : 'off') },
          m.status === 'needs-auth' && { label: 'Sign in from a terminal', note: 'Then type /mcp there', run: () => { s.close(); act('terminal', { id: a.id }) } },
          { label: 'Back', run: list }].filter(Boolean), keys: [KEY.move, KEY.pick, KEY.close] })
      }
      list()
    },
  },

  resume: {
    claude: true,
    open: (a, s) => load(s, 'resume', 'sessions', a, all => ({
      title: all.length ? 'Pick up an earlier conversation from this folder' : 'No earlier conversations in this folder',
      rows: all.map(x => ({ label: x.title, note: ago(x.at), run: async () => { s.close(); try { const { id } = await call('resume', { id: a.id, session: x.id }); chat.open(id) } catch (err) { toast(err.message) } } })),
    })),
  },

  agents: { claude: true, open: (a, s) => load(s, 'agents', 'agentTypes', a, all => ({ title: 'Helpers it can start', rows: all.map(x => ({ label: x.name, note: x.note, run: () => { s.close(); chat.prefill(`Use the ${x.name} agent to `) } })) })) },

  skills: { claude: true, open: (a, s) => list(a, s, c => !c.builtin, 'Skills it can use') },
  help: { open: (a, s) => list(a, s, () => true, 'Everything you can type here') },
  outfit: { claude: true, open(a, s) { s.close(true); wardrobe.open(a) } },
  rename: { takes(a, arg) { if (arg) act('rename', { id: a.id, name: arg }); return !!arg }, open(a, s) { s.close(); chat.title.focus(); chat.title.select() } },
}

async function load(s, name, what, a, view) {
  try { const r = await call(what, { id: a.id }); if (s.live(name)) s.draw(view(r)) }
  catch (err) { if (s.live(name)) s.draw({ body: el('p', { class: 'hint' }, err.message) }) }
}
async function list(a, s, want, title) {
  const name = s.name, all = await chat.side.getCommands().catch(() => [])
  if (s.live(name)) s.draw({ title, rows: all.filter(want).map(c => ({ label: `/${c.name}`, note: c.note, run: () => { s.close(); chat.run(c) } })) })
}

/** Commands this page answers itself, listed alongside Claude Code's own. */
export const OWN = [
  ['model', 'Choose the model and how hard it thinks'], ['effort', 'Set how hard it thinks before answering'], ['permissions', 'Choose what it may do without asking'],
  ['usage', 'See how much of your plan is used'], ['context', 'See what is filling the context'], ['mcp', 'Check and control MCP servers', true], ['resume', 'Pick up an earlier conversation', true],
  ['agents', 'See the helpers it can start', true], ['skills', 'Browse its skills', true], ['rename', 'Give this agent another name'], ['outfit', 'Change what it wears', true], ['help', 'List every command'],
].map(([name, note, claude]) => ({ name, note, claude, hint: '', builtin: true, own: true }))
