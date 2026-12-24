// The right-hand panel of a conversation. "Session" is a glance at how this agent is set up, where each
// line opens its command screen. "Preview" shows pages, files and websites.
import { state, call, act } from './app.js'
import { OWN } from './screens.js'
import { $, el, openMenu, usage, markdown, short } from './ui.js'

const ICONS = {
  close: '<svg viewBox="0 0 20 20"><path d="M5.5 5.5l9 9M14.5 5.500l-9 9"/></svg>',
  reload: '<svg viewBox="0 0 20 20"><path d="M15.5 7.500A6 6 0 1 0 16 11M16 4v3.500h-3.5"/></svg>',
  out: '<svg viewBox="0 0 20 20"><path d="M11.5 4H16v4.500M16 4l-7 7M14 11.500V15a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h3.5"/></svg>',
  down: '<svg viewBox="0 0 10 10"><path d="M2 3.500l3 3 3-3"/></svg>',
}
const SHOWS = /\.(html?|svg|png|jpe?g|gif|webp|pdf|mp4|webm|mov|mp3|wav|md|txt|csv)$/i
const LOCAL = /\bhttps?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(?:\/[^\s"'`<>)\]]*)?/g
const EFFORT = { low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Extra', max: 'Max', ultra: 'Ultra', persistent: 'Persistent' }
export const effortName = e => EFFORT[e] || (e ? e[0].toUpperCase() + e.slice(1) : 'Default')
const base = p => p.replace(/[\\/]+$/, '').split(/[\\/]/).pop()

export class Side {
  root = $('#chat .side')
  tab = null
  commands = new Map() // agent id -> its slash commands

  constructor(chat) {
    this.chat = chat
    this.body = el('div', { class: 'side-body' })
    this.tabs = el('div', { class: 'tabs', role: 'tablist' })
    this.root.append(el('div', { class: 'side-head' }, this.tabs,
      el('button', { class: 'icon', 'aria-label': 'Close panel', title: 'Close panel', html: ICONS.close, onclick: () => this.close() })), this.body)
  }

  get agent() { return this.chat.agent }

  toggle(tab) { this.tab === tab ? this.close() : this.open(tab) }

  open(tab) {
    const was = this.tab
    this.tab = tab
    const show = () => { this.root.hidden = false; this.chat.root.classList.add('wide'); this.chat.root.classList.toggle('viewing', tab === 'preview') }
    was === tab ? show() : this.chat.reshape(show)
    this.draw()
  }

  close() {
    if (!this.tab) return
    this.tab = null
    this.chat.reshape(() => { this.root.hidden = true; this.chat.root.classList.remove('wide', 'viewing') })
    this.body.replaceChildren()
    this.mark()
  }

  /** A different conversation is on screen. */
  switched() { this.address = null; if (this.tab) this.draw() }

  mark() { for (const b of this.chat.root.querySelectorAll('[data-side]')) b.setAttribute('aria-pressed', String(b.dataset.side === this.tab)) }

  draw() {
    this.mark()
    this.tabs.replaceChildren(...[['controls', 'Session'], ['preview', 'Preview']].map(([id, name]) =>
      el('button', { role: 'tab', 'aria-selected': String(this.tab === id), onclick: () => this.tab !== id && this.open(id) }, name)))
    this.tab === 'controls' ? this.controls() : this.preview()
  }

  /** The agent changed: refresh what depends on it, without disturbing a search or a page in view. */
  update() {
    if (this.tab !== 'controls') return
    const key = JSON.stringify([this.agent.id, this.agent.model, this.agent.effort, this.agent.mode, this.agent.main, state.models[this.agent.kind]?.length])
    if (this.key !== key) return this.controls()
    this.meter()
  }

  // ── Controls ───────────────────────────────────────────────────────────

  models() { return state.models[this.agent.kind] || [] }
  model() { const a = this.agent; return this.models().find(m => m.id === (a.model || 'default')) || this.models().find(m => m.real === a.model) || (a.model ? { id: a.model, name: a.model, efforts: ['low', 'medium', 'high', 'xhigh', 'max'] } : null) }

  modelMenu(at) {
    const a = this.agent, all = this.models(), pick = id => () => act('model', { id: a.id, model: id === 'default' ? '' : id })
    const row = m => ({ label: m.name, note: m.note, on: (a.model || 'default') === m.id || (!a.model && m.id === ''), run: pick(m.id) })
    const list = [...(all.some(m => m.id === 'default') ? [] : [{ id: '', name: 'Default model' }]), ...all.filter(m => !m.older)]
    openMenu(at, [...list.map(row),
      all.some(m => m.older) && { label: 'Older models', run: () => openMenu(at, all.filter(m => m.older).map(row)) },
      { label: 'Another model', note: 'Type its exact name', run: () => this.typeModel() }].filter(Boolean))
  }

  typeModel() { this.chat.prefill('/model ') }

  effortMenu(at) {
    const a = this.agent
    openMenu(at, [{ id: '', name: 'Default effort' }, ...(this.model()?.efforts || []).map(e => ({ id: e, name: `${effortName(e)} effort` }))]
      .map(e => ({ label: e.name, on: (a.effort || '') === e.id, run: () => act('effort', { id: a.id, effort: e.id }) })))
  }

  controls() {
    const a = this.agent, m = this.model(), efforts = m?.efforts || [], at = efforts.indexOf(a.effort)
    this.key = JSON.stringify([a.id, a.model, a.effort, a.mode, a.main, this.models().length])
    const row = (name, value, open, title) => el('button', { class: 'line', title, onclick: open }, el('span', {}, name), el('b', {}, value))
    const screen = name => () => this.chat.screens.open(name)
    const context = el('button', { class: 'gist', title: 'See what is filling it', onclick: a.sub ? null : screen('context') },
      el('span', { class: 'row' }, el('span', {}, 'Context'), el('b')), el('span', { class: 'meter' }, el('i')))
    if (a.sub) { this.body.replaceChildren(context, el('p', { class: 'hint' }, `Its model and permissions come from ${state.agents.get(a.parent)?.name || 'the agent it works for'}.`)); return this.meter() }

    this.plan = row('Plan used', '…', screen('usage'), 'See your plan limits')
    const ticks = el('span', { class: 'ticks' }, efforts.map((e, i) => el('i', { class: i <= at ? 'lit' : null })))
    this.body.replaceChildren(context,
      el('div', { class: 'lines' },
        row('Model', (m?.name || 'Default').replace(/ \(recommended\)$/, ''), screen('model')),
        efforts.length > 0 ? row('Effort', el('span', { class: 'level' }, ticks, a.effort ? effortName(a.effort) : 'Default'), screen('effort')) : '',
        row('Permissions', this.chat.modeOf(a)[1], screen('permissions'), this.chat.modeOf(a)[2]),
        this.plan),
      this.commandList(),
      el('div', { class: 'side-more' },
        a.kind === 'claude' && !a.main ? el('button', { onclick: () => act('main', { id: a.id }) }, 'Make main agent') : '',
        el('button', { title: 'This conversation continues in a real command line', onclick: () => act('terminal', { id: a.id }) }, 'Continue in a terminal')))
    this.meter()
    this.measure()
  }

  meter() {
    const a = this.agent, box = $('.gist', this.body)
    if (!box) return
    const full = usage(a, $('.meter', box))
    $('b', box).textContent = a.context ? full.tokens : a.sessionId && !a.sub ? 'Measuring…' : 'Nothing yet'
  }

  /** Fill in what isn't known yet: context for a conversation that was asleep, and plan use. */
  measure() {
    const a = this.agent, here = () => this.agent?.id === a.id && this.tab === 'controls'
    if (!a.context && a.sessionId) call('contextAll', { id: a.id }).catch(() => { if (here() && !this.agent.context) $('.gist b', this.body).textContent = 'Not known yet' })
    const fresh = this.planAt?.[a.kind]
    const say = u => { const l = u.limits[0]; if (here()) $('b', this.plan).textContent = l ? `${Math.round(l.used)}%` : 'See' }
    if (fresh && Date.now() - fresh.at < 60e3) return say(fresh.u)
    call('planUsage', { id: a.id }).then(u => { (this.planAt ||= {})[a.kind] = { at: Date.now(), u }; say(u) }, () => { if (here()) $('b', this.plan).textContent = 'See' })
  }

  /** Claude Code's commands plus the ones this page answers itself, best known first. */
  async getCommands() {
    const { id, kind } = this.agent
    if (!this.commands.has(id)) this.commands.set(id, call('commands', { id }).then(theirs => {
      const own = OWN.filter(c => kind === 'claude' || !c.claude), names = new Set(own.map(c => c.name))
      const order = ['model', 'effort', 'usage', 'context', 'compact', 'clear', 'resume', 'permissions', 'mcp', 'agents', 'skills', 'review', 'code-review', 'init']
      const rank = c => { const i = order.indexOf(c.name); return i < 0 ? (c.builtin ? 50 : 90) : i }
      return [...own, ...theirs.filter(c => !names.has(c.name))].sort((x, y) => rank(x) - rank(y))
    }).catch(err => { this.commands.delete(id); throw err }))
    return this.commands.get(id)
  }

  commandList() {
    const list = el('div', { class: 'commands' }), id = this.agent.id
    const find = el('input', { placeholder: 'Find a command or skill', 'aria-label': 'Find a command or skill', spellcheck: 'false' })
    this.getCommands().then(all => {
      if (this.agent?.id !== id) return
      const line = c => el('button', { title: c.note, onclick: () => this.chat.run(c) }, el('span', {}, `/${c.name}`), el('small', {}, c.note))
      const show = () => {
        const q = find.value.trim().toLowerCase().replace(/^\//, '')
        const hits = q ? all.filter(c => c.name.toLowerCase().includes(q)).concat(all.filter(c => !c.name.toLowerCase().includes(q) && c.note.toLowerCase().includes(q))) : all.slice(0, 11)
        list.replaceChildren(...hits.slice(0, 40).map(line), !hits.length ? el('p', { class: 'hint' }, 'Nothing matches.') : '',
          !q ? el('button', { class: 'more', onclick: () => this.chat.screens.open('help') }, `All ${all.length} commands and skills`) : '')
      }
      find.oninput = show
      show()
    }, err => list.replaceChildren(el('p', { class: 'hint' }, err.message)))
    return el('div', { class: 'palette' }, find, list)
  }

  // ── Preview ────────────────────────────────────────────────────────────

  /** Pages and files this agent has made or mentioned, newest first. */
  found() {
    const files = new Map(), sites = new Set()
    for (const it of [...this.chat.items.values()].reverse()) {
      if (it.type === 'tool') for (const p of [it.path, ...(it.paths || [])]) if (p && it.status !== 'error' && SHOWS.test(p) && !files.has(p)) files.set(p, base(p))
      if (it.type === 'text' || it.type === 'tool') for (const u of `${it.text || ''} ${it.output || ''}`.match(LOCAL) || []) sites.add(u.replace(/[.,;:*_]+$/, ''))
    }
    return [...[...sites].slice(0, 6).map(url => ({ url, label: url.replace(/^https?:\/\//, '') })), ...[...files].slice(0, 14).map(([file, label]) => ({ file, label }))]
  }

  preview() {
    this.bar = el('input', { 'aria-label': 'Address', placeholder: 'localhost:3000 or a web address', spellcheck: 'false' })
    this.bar.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' && this.bar.value.trim()) this.show(this.bar.value.trim()) }
    this.frame = el('div', { class: 'view' })
    this.body.replaceChildren(el('div', { class: 'address' }, this.bar,
      el('button', { class: 'icon', 'aria-label': 'Reload', title: 'Reload', html: ICONS.reload, onclick: () => this.address && this.show(this.address) }),
      el('button', { class: 'icon', 'aria-label': 'Open in your browser', title: 'Open in your browser', html: ICONS.out, onclick: () => this.url && window.open(this.url, '_blank', 'noopener') })), this.frame)
    if (this.address) return this.show(this.address)
    this.url = null
    const found = this.found()
    this.frame.append(el('div', { class: 'found' }, el('h4', {}, found.length ? 'From this conversation' : 'Nothing to show yet'),
      found.length ? found.map(f => el('button', { onclick: () => this.show(f.file ? { file: f.file } : f.url) }, f.label)) : el('p', { class: 'hint' }, 'Pages, images and documents this agent makes will be listed here. You can also type an address above.')))
  }

  /** `what` is a web address, or { file } for something in the agent's folder. */
  async show(what) {
    if (this.tab !== 'preview') { this.address = what; return this.open('preview') }
    this.address = what
    const id = this.agent.id, note = (...kids) => this.frame.replaceChildren(el('div', { class: 'found' }, ...kids))
    try {
      if (what.file) {
        this.bar.value = base(what.file)
        const { url } = await call('preview', { id, file: what.file })
        this.url = url
        if (/\.(md|txt|csv)$/i.test(what.file)) {
          const text = (await call('readText', { id, file: what.file })).text
          return this.frame.replaceChildren(/\.md$/i.test(what.file) ? el('div', { class: 'paper md', html: markdown(text) }) : el('pre', { class: 'paper' }, text))
        }
        if (/\.(mp4|webm|mov|mp3|wav)$/i.test(what.file)) return this.frame.replaceChildren(el('iframe', { src: url, title: base(what.file), allow: 'autoplay; fullscreen' }))
        return this.frame.replaceChildren(el('iframe', { src: url, title: base(what.file) }))
      }
      let url = what
      if (!/^[a-z]+:\/\//i.test(url)) url = (/^(localhost|127\.0\.0\.1)(:|\/|$)/.test(url) ? 'http://' : 'https://') + url
      url = new URL(url).href
      this.url = this.address = this.bar.value = url
      note(el('p', { class: 'hint' }, 'Opening…'))
      const { ok } = await call('canEmbed', { url })
      if (this.address !== url || this.agent?.id !== id) return
      if (!ok) return note(el('h4', {}, `${new URL(url).host} can’t be shown here`), el('p', { class: 'hint' }, 'It doesn’t allow other apps to display it.'), el('button', { class: 'btn go', onclick: () => window.open(url, '_blank', 'noopener') }, 'Open in your browser'))
      this.frame.replaceChildren(el('iframe', { src: url, title: url, sandbox: 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals', allow: 'clipboard-write; fullscreen' }))
    } catch (err) { note(el('h4', {}, 'Couldn’t open that'), el('p', { class: 'hint' }, /Invalid URL/.test(err.message) ? 'Check the address and try again.' : err.message)) }
  }
}
