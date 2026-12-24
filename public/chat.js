// The conversation: opens out of a character on the canvas and falls back into it when minimized.
import { state, call, act, canvas } from './app.js'
import { portrait, mood, direct, redraw, show } from './sprites.js'
import { Side, effortName } from './side.js'
import { Screens } from './screens.js'
import { Rail } from './rail.js'
import { Flow, draw, copier } from './prose.js'
import { $, el, markdown, play, release, toast, openMenu, calm, usage } from './ui.js'

const DOWN = '<svg viewBox="0 0 10 10"><path d="M2 3.5l3 3 3-3"/></svg>'
const SEND = '<svg viewBox="0 0 20 20"><path d="M10 16V4.5M5 9.5l5-5 5 5"/></svg>'
const STOP = '<svg viewBox="0 0 20 20"><rect x="5.5" y="5.5" width="9" height="9" rx="1.5"/></svg>'
const CHEVRON = '<svg viewBox="0 0 12 12"><path d="M2.5 4.5L6 8l3.5-3.5"/></svg>'
const MADE = /\.(html?|svg|pdf|png|jpe?g|gif|webp|mp4|webm|md)$/i
const PAGE = '<svg viewBox="0 0 20 20"><path d="M11.5 3H6a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V6.5zM11.5 3v3.5H15"/></svg>'
const PLUS = '<svg viewBox="0 0 20 20"><path d="M10 4.5v11M4.5 10h11"/></svg>'

const MODES = {
  claude: [
    ['default', 'Ask first', 'Checks with you before edits and commands'],
    ['acceptEdits', 'Edit freely', 'Edits files here, asks before commands'],
    ['auto', 'Auto', 'Claude decides what is safe to do without asking'],
    ['plan', 'Plan only', 'Explores and proposes a plan first'],
  ],
  codex: [
    ['default', 'Ask first', 'Reads freely, checks with you before changing anything'],
    ['acceptEdits', 'Work freely', 'Edits and runs commands in this folder'],
    ['plan', 'Read only', 'Looks but doesn’t change files'],
  ],
}
const FOLD = 'cubic-bezier(.5,0,.25,1)' // gathers itself, then goes
const SURFACE = 'cubic-bezier(.32,.72,0,1)' // starts quickly, settles gently; for anything screen-sized

export class Chat {
  id = null
  root = $('#chat')
  col = $('#chat .col')
  scroller = $('#chat .scroll')
  foot = $('#chat footer')
  perch = $('#chat .perch')
  sheet = $('#chat .sheet')
  title = $('#chat .title')
  rows = new Map()
  items = new Map()
  drafts = new Map()
  pics = []

  constructor() {
    $('.minimize', this.root).onclick = () => this.minimize()
    this.rail = new Rail(this)
    this.side = new Side(this)
    this.screens = new Screens()
    for (const b of this.root.querySelectorAll('[data-side]')) b.onclick = () => this.side.toggle(b.dataset.side)
    $('.usage', this.root).onclick = () => this.side.toggle('controls')
    // Links open beside the conversation; hold Ctrl for the browser.
    this.col.addEventListener('click', e => {
      const a = e.target.closest('a[href]')
      if (!a || e.ctrlKey || e.metaKey || !/^https?:/.test(a.href)) return
      e.preventDefault()
      this.side.show(a.href)
    })
    this.takeDrops()
    this.title.onkeydown = e => { if (e.key === 'Enter') this.title.blur(); if (e.key === 'Escape') { e.stopPropagation(); this.title.value = this.agent?.name; this.title.blur() } }
    this.title.onblur = () => { if (this.agent && this.title.value.trim() && this.title.value !== this.agent.name) act('rename', { id: this.id, name: this.title.value }) }
    this.latest = $('.latest', this.root)
    this.latest.onclick = () => { this.stuck = true; this.glide() }
    // Reading back lets go of the newest words; coming down again takes hold of them.
    this.scroller.onscroll = () => {
      const { scrollTop: at, scrollHeight, clientHeight } = this.scroller, left = scrollHeight - at - clientHeight
      if (at < this.was - 1 && left > 40) this.stuck = false
      else if (left < 40) this.stuck = true
      this.was = at
      this.latest.hidden = this.stuck || left < 160
    }
    this.now = el('div', { class: 'now' }, el('span', { class: 'mini' }), el('span', { class: 'doing' }), el('span', { class: 'time' }))
    setInterval(() => this.clock(), 1000)
  }

  get agent() { return state.agents.get(this.id) }

  // ── Opening and minimizing ─────────────────────────────────────────────

  /** The parts that must never be seen stretched, so they fade while the empty sheet does the moving. */
  get words() { return [this.rail.root, $('.talk', this.root), ...(this.side.tab ? [this.side.root] : [])] }

  async open(id, from) {
    if (this.leaving === id) return this.turnBack()
    if (this.moving || this.id === id || !state.agents.get(id)) return
    const swap = !!this.id
    this.keepDraft()
    this.moving = true
    let items
    try { ({ items } = await call('open', { id })) } catch (err) { this.moving = false; return toast(err.message) }
    from ||= canvas.spriteRect(id)
    this.id = id
    this.fill(items)
    this.root.hidden = false
    this.grow() // sizes can only be measured once it is on screen
    this.toEnd()
    if (swap) {
      play(this.scroller, [{ opacity: 0 }, { opacity: 1 }], { duration: 110, easing: 'ease-out' })
      this.moving = false
      return this.field?.focus()
    }
    const track = this.track = []
    this.entering = true
    this.field?.focus({ preventScroll: true })
    const node = canvas.nodes.get(id)?.node
    if (node) node.style.opacity = 0
    await Promise.all([
      play(this.sheet, [{ transform: this.toward(from), opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: SURFACE, track }),
      ...this.words.map(w => play(w, [{ opacity: 0 }, { opacity: 1 }], { duration: 180, delay: 150, easing: 'ease-out', track })),
      ...this.recede([1, 0], { duration: 300, easing: 'ease-out', track }),
      this.fly(from, this.perch.getBoundingClientRect(), { duration: 340, lift: 24, easing: SURFACE, track }),
    ])
    if (node) node.style.opacity = ''
    const back = this.turned
    this.entering = this.turned = this.moving = false
    if (back) { this.leave(); return release(track) }
    document.body.classList.add('chatting')
    release(track)
  }

  async minimize() {
    if (this.entering) return this.turnBack()
    if (!this.id || this.moving) return
    this.moving = true
    this.keepDraft()
    const { id, agent } = this
    const seen = agent?.sub && agent.hidden ? agent.parent : id // a cleared-away helper lands on its parent
    document.body.classList.remove('chatting')
    canvas.layout()
    canvas.reveal(seen)
    const n = canvas.nodes.get(seen), land = canvas.spriteRect(seen)
    if (land && !calm()) {
      const { node } = n, track = this.track = []
      this.leaving = id
      node.style.opacity = 0
      canvas.gather(seen)
      await Promise.all([
        ...this.words.map(w => play(w, [{ opacity: 1 }, { opacity: 0 }], { duration: 100, easing: 'ease-out', track })),
        play(this.sheet, [{ transform: 'none', opacity: 1 }, { opacity: 1, offset: .55 }, { transform: this.toward(land), opacity: 0 }], { duration: 320, easing: FOLD, track }),
        ...this.recede([0, 1], { duration: 260, delay: 60, easing: 'ease-out', track }),
        this.fly($('.sprite', this.perch).getBoundingClientRect(), land, { duration: 380, lift: 30, easing: 'linear', fall: true, track }),
      ])
      node.style.opacity = ''
      this.leaving = null
      if (this.turned) {
        this.turned = this.moving = false
        document.body.classList.add('chatting')
        release(track)
        canvas.unfurl(seen)
        return this.field?.focus()
      }
      // Touchdown: it gives a little at the knees and its light swells once.
      play($('.sprite', node), [{ transform: 'scale(1.09, .84)' }, { transform: 'scale(.97, 1.04)', offset: .5 }, { transform: 'none' }], { duration: 260, easing: 'ease-out' })
      play($('.label', node), [{ opacity: 0 }, { opacity: 1 }], { duration: 220 })
      this.moving = false
      this.leave()
      release(track)
      canvas.swell(n)
      return canvas.unfurl(seen)
    }
    this.moving = false
    this.leave()
  }

  /** The sheet, shrunk to a small panel right where the character stands. */
  toward(rect) {
    const s = this.sheet.getBoundingClientRect()
    const x = rect ? rect.left + rect.width / 2 : s.left + s.width / 2, y = rect ? rect.top + rect.height / 2 : s.top + s.height
    return `translate(${x - s.left - s.width / 2}px, ${y - s.top - s.height / 2}px) scale(.09)`
  }

  /** The canvas steps back while a conversation is in front, and forward again after. */
  recede([a, b], opts) {
    const back = { opacity: .16, scale: .965 }, front = { opacity: 1, scale: 1 }, at = v => (v ? front : back)
    return [play(canvas.stage, [at(a), at(b)], opts), play($('#dock'), [{ opacity: a }, { opacity: b }], { ...opts, duration: 180 })]
  }

  leave() {
    this.root.hidden = true
    this.id = null
    document.body.classList.remove('chatting')
    canvas.run()
    canvas.offscreen()
  }

  /** Changed your mind partway: run the same motion backwards from wherever it is. */
  turnBack() {
    this.turned = !this.turned
    for (const a of this.track) if (a.playState !== 'idle') a.reverse()
  }

  /** Open or close the side panel. The conversation simply makes room for it. */
  reshape(change) {
    change()
    if (this.root.hidden || this.moving) return
    if (!this.side.root.hidden) play(this.side.root, [{ opacity: 0, translate: '16px 0' }, { opacity: 1, translate: '0 0' }], { duration: 200, easing: SURFACE })
    this.grow()
    this.follow()
  }

  /** Carry a copy of the character between two places on screen, in a hop. */
  async fly(from, to, { fall, lift = 0, easing, ...opts }) {
    if (!from || calm()) return
    const f = el('div', { class: 'flyer', html: this.agent ? portrait(this.agent) : '' })
    show(f, 'leap')
    f.style.width = to.width + 'px'
    document.body.append(f)
    const s = from.width / to.width, h = this.agent?.kind === 'codex' ? to.width : to.width * 17 / 24
    const a = { x: from.left, y: from.top + from.height / 2 - h * s / 2 }, b = { x: to.left, y: to.top + to.height / 2 - h / 2 }
    // Going down: a small push off the edge, then gravity. Going up: quick off the ground, soft arrival.
    const frames = Array.from({ length: 31 }, (_, i) => {
      const t = i / 30
      const side = fall ? 1 - (1 - t) ** 1.5 : 1 - (1 - t) ** 3
      const drop = fall ? t ** 2.1 : 1 - (1 - t) ** 3
      const hop = lift * (fall ? Math.sin(Math.PI * Math.min(t / .7, 1)) : Math.sin(Math.PI * t) * (1 - t))
      const k = s + (1 - s) * side
      return { transform: `translate(${a.x + (b.x - a.x) * side}px, ${a.y + (b.y - a.y) * drop - hop}px) scale(${k})` }
    })
    this.perch.style.opacity = 0
    await play(f, frames, { ...opts, easing: 'linear' })
    f.remove()
    this.perch.style.opacity = ''
  }

  // ── Keeping up with the agent ──────────────────────────────────────────

  async reconnect() {
    if (!this.id) return
    if (!this.agent) return this.removed(this.id)
    try { this.fill((await call('open', { id: this.id })).items) } catch {}
  }
  removed(id) { if (id === this.id) this.leave(); else this.rail.draw() }

  update(a) {
    this.rail.draw()
    if (a.id !== this.id) {
      const row = this.links?.get(a.id)
      if (row) row.dataset.status = { working: 'working', waiting: 'working' }[a.status] || a.status
      return
    }
    if (a.unseen) act('seen', { id: a.id })
    this.head()
    this.controls()
    this.working()
  }

  item(id, item) {
    if (id !== this.id) return
    const known = this.items.has(item.id)
    this.items.set(item.id, item)
    if (this.root.classList.contains('fresh')) this.begin()
    const old = this.rows.get(item.id)
    const row = this.render(item, old)
    if (!row) return
    if (old && old !== row) old.replaceWith(row)
    else if (!old) {
      const added = this.place(item, row)
      if (!known && item.type !== 'text' && added) play(added, [{ opacity: 0, translate: '0 6px' }, { opacity: 1, translate: '0 0' }], { duration: 200, easing: 'ease-out' })
    }
    if (item.type !== 'text') this.now.hidden = false
    if (item.type === 'tool' && !item.agent) this.sumUp(row.closest('.steps'))
    this.rows.set(item.id, row)
    if (item.type === 'user' && !item.from) this.stuck = true
    this.follow()
  }

  /** The first message: the greeting goes and the message box settles at the bottom. */
  begin() {
    const base = this.foot.parentNode, from = base.getBoundingClientRect().top
    $('.hello', this.col)?.remove()
    this.root.classList.remove('fresh')
    if (this.field) this.field.placeholder = this.asks()
    play(base, [{ translate: `0 ${from - base.getBoundingClientRect().top}px` }, { translate: '0 0' }], { duration: 300, easing: SURFACE })
  }

  asks() { const a = this.agent; return a.main ? 'Ask about the canvas, or hand out work' : `${this.items.size ? 'Reply to' : 'Message'} ${a.kind === 'codex' ? 'Codex' : 'Claude'}` }

  /** Put a new row in the conversation. Consecutive steps and helpers share one group. Returns what was added. */
  place(item, row) {
    const before = this.now.parentNode === this.col ? this.now : null
    let last = before ? before.previousElementSibling : this.col.lastElementChild
    while (last?.hidden) last = last.previousElementSibling
    const kind = item.type !== 'tool' ? null : item.agent ? 'team' : 'steps'
    if (!kind) { this.col.insertBefore(row, before); return row }
    if (last?.classList.contains(kind)) { (kind === 'team' ? last : $('.list', last)).append(row); return kind === 'team' ? row : null }
    const group = kind === 'team' ? el('div', { class: 'item team' }, row) : el('div', { class: 'item steps' },
      el('button', { 'aria-expanded': 'false', onclick: e => {
        const open = group.classList.toggle('open')
        e.currentTarget.setAttribute('aria-expanded', String(open))
        if (open) play($('.list', group), [{ opacity: 0, translate: '0 -4px' }, { opacity: 1, translate: '0 0' }], { duration: 170, easing: 'ease-out' })
      } }, el('span'), icon(CHEVRON)), el('div', { class: 'list' }, row), el('div', { class: 'made' }))
    this.col.insertBefore(group, before)
    return group
  }

  /** One line for a stretch of work: the current step while running, a tally once done. */
  sumUp(group) {
    if (!group) return
    const steps = [...group.querySelectorAll('.tool')].map(r => this.items.get(r.dataset.id)).filter(Boolean)
    const running = steps.findLast(t => t.status === 'running')
    // Things worth looking at stay in view even though the steps that made them are folded away.
    const made = [...new Set(steps.filter(t => t.status === 'done' && !/^Read$/.test(t.tool)).flatMap(t => [t.path, ...(t.paths || [])]).filter(p => p && MADE.test(p)))]
    if ($('.made', group).childElementCount !== made.length) $('.made', group).replaceChildren(...made.map(p => el('button', { class: 'mate', title: p, onclick: () => this.side.show({ file: p }) }, icon(PAGE), el('span', {}, p.split(/[\\/]/).pop()), el('small', {}, 'Preview'))))
    group.classList.toggle('one', steps.length === 1)
    group.classList.toggle('running', !!running)
    const count = { read: 0, edited: 0, ran: 0, searched: 0, other: 0 }
    for (const t of steps) count[/^Read /.test(t.title) ? 'read' : /^(Edit|Write) /.test(t.title) ? 'edited' : /^(Search|Find|List) /.test(t.title) ? 'searched' : /^(Bash|PowerShell|commandExecution)$/.test(t.tool) ? 'ran' : 'other']++
    const n = (c, one, many) => (c === 1 ? one : many.replace('#', c))
    const parts = [count.read && n(count.read, 'read a file', 'read # files'), count.searched && 'searched', count.edited && n(count.edited, 'edited a file', 'edited # files'),
      count.ran && n(count.ran, 'ran a command', 'ran # commands'), count.other && n(count.other, 'took another step', 'took # other steps')].filter(Boolean)
    const tally = parts.join(', ')
    $('button span', group).textContent = running ? running.title : tally[0].toUpperCase() + tally.slice(1)
  }

  delta(id, itemId, text) {
    const item = id === this.id && this.items.get(itemId)
    if (!item) return
    item.text += text
    const row = this.rows.get(itemId)
    if (row) this.stream(row, item.text)
    // While words are arriving they say enough; the working line returns if they pause.
    this.now.hidden = true
    clearTimeout(this.pause)
    this.pause = setTimeout(() => { this.now.hidden = false; this.glide() }, 1200)
  }

  /** Let a reply flow in. The view follows it smoothly for as long as you haven't scrolled away. */
  stream(row, text, done) {
    row.hidden = !text.trim()
    row.flow ||= new Flow($('.md', row), () => this.glide())
    row.flow.set(text, done)
  }

  follow() { if (this.stuck) this.toEnd() }
  toEnd() { this.scroller.scrollTop = this.scroller.scrollHeight; this.stuck = true; this.latest.hidden = true }

  /** Move to the newest words over a few frames, so lines slide up instead of jumping. */
  glide() {
    if (!this.stuck || this.gliding) return
    if (calm()) return this.toEnd()
    const step = () => {
      const s = this.scroller, left = s.scrollHeight - s.clientHeight - s.scrollTop
      this.gliding = null
      if (!this.stuck || left < 1) return
      s.scrollTop += Math.max(1, left * .22)
      this.gliding = requestAnimationFrame(step)
    }
    this.gliding = requestAnimationFrame(step)
  }

  fill(items) {
    for (const row of this.rows.values()) row.flow?.stop()
    this.rows.clear(); this.items.clear(); this.links = new Map()
    this.root.classList.toggle('fresh', !items.length)
    this.col.replaceChildren()
    for (const it of items) {
      this.items.set(it.id, it)
      const row = this.render(it)
      if (row) { this.rows.set(it.id, row); this.place(it, row) }
    }
    this.col.querySelectorAll('.steps').forEach(g => this.sumUp(g))
    this.wear()
    this.head(); this.footer(); this.working(); this.toEnd(); this.rail.draw()
    if (!items.length) this.col.append(el('div', { class: 'hello' }, el('span', { class: 'mini', html: portrait(this.agent) }), el('h2', {}, this.agent.main ? 'What should the team work on?' : 'What are we working on?')))
    this.side.switched()
    if (!this.agent.sub) this.side.getCommands().catch(() => {}) // so the list is ready by the time you type a slash
    this.screens.close(true)
  }

  wear() { const a = this.agent; this.perch.dataset.look = a.look || ''; this.perch.innerHTML = portrait(a); redraw(this.perch) }

  head() {
    const a = this.agent
    if (this.perch.dataset.look !== (a.look || '')) this.wear()
    const m = mood(a)
    direct(this.perch, m === 'sleep' ? 'rest' : m, { codex: a.kind === 'codex' }) // awake while you are talking to it
    this.root.dataset.kind = a.kind
    this.perch.dataset.status = a.status
    if (document.activeElement !== this.title) this.title.value = a.name
    this.title.readOnly = a.sub
    const team = a.main ? [...state.agents.values()].filter(x => x.lead === a.id).length : 0
    $('.path', this.root).textContent = !a.main ? a.folder : team ? `Main agent, looks after ${team} agent${team === 1 ? '' : 's'}` : 'Main agent'
    const box = $('.usage', this.root), full = usage(a, $('.meter', box))
    box.hidden = !a.context
    box.title = full.text
    $('.tokens', box).textContent = full.tokens
    this.side.update()
  }

  working() {
    const a = this.agent
    if (a.status !== 'working') { this.started?.delete(a.id); return this.now.remove() }
    const mini = $('.mini', this.now), key = a.id + a.look
    if (mini.dataset.key !== key) { mini.dataset.key = key; mini.innerHTML = portrait(a); redraw(mini) }
    direct(mini, mood(a), { codex: a.kind === 'codex' })
    $('.doing', this.now).textContent = a.activity || 'Thinking'
    this.clock()
    if (this.now.parentNode !== this.col) { this.col.append(this.now); this.follow() }
  }

  /** How long it has been at it, once that is worth knowing. */
  clock() {
    if (this.now.parentNode !== this.col) return
    const last = [...this.items.values()].findLast(i => i.type === 'user')
    const s = Math.floor((Date.now() - (last?.at || this.since(this.id))) / 1000)
    $('.time', this.now).textContent = s < 5 ? '' : s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`
  }
  /** When this agent was first seen working, for conversations whose messages carry no time. */
  since(id) {
    this.started ||= new Map()
    if (!this.started.has(id)) this.started.set(id, Date.now())
    return this.started.get(id)
  }

  // ── Transcript ─────────────────────────────────────────────────────────

  render(it, old) {
    switch (it.type) {
      case 'user': {
        if (/^\/[\w:-]+(\s.*)?$/.test(it.text) && !it.from) return el('div', { class: 'item command' }, it.text)
        const bubble = el('div', { class: 'bubble' + (it.text.length > 600 || it.text.split('\n').length > 9 ? ' long' : '') }, it.text)
        bubble.onclick = () => bubble.classList.add('all')
        return el('div', { class: 'item user' }, it.from && el('div', { class: 'from' }, `From ${it.from}`),
          it.images?.length > 0 && el('div', { class: 'pics' }, it.images.map(src => el('img', { src, alt: 'Attached image' }))),
          it.files?.length > 0 && el('div', { class: 'pics' }, it.files.map(f => fileChip(f))), it.text && bubble, it.text && el('div', { class: 'acts' }, copier(() => it.text, 'Copy message')))
      }
      case 'text': {
        const row = old || el('div', { class: 'item reply', hidden: !it.text.trim() }, el('div', { class: 'md' }), el('div', { class: 'acts' }, copier(() => this.items.get(it.id)?.text || '', 'Copy reply')))
        row.classList.toggle('output', !!it.lines)
        if (row.flow) this.stream(row, it.text, true) // finish the way it began
        else { row.hidden = !it.text.trim(); draw($('.md', row), it.text, it.lines) }
        return row
      }
      case 'notice': return el('div', { class: `item notice ${it.tone || ''}` }, it.text)
      case 'event': return el('div', { class: 'item event' }, it.text)
      case 'tool': return this.tool(it, old)
      case 'ask': return this.ask(it)
    }
  }

  tool(it, old) {
    if (it.agent) {
      const a = state.agents.get(it.agent)
      const row = el('button', { class: 'mate', 'data-status': a && ['working', 'waiting'].includes(a.status) ? 'working' : it.status, onclick: () => state.agents.get(it.agent) ? this.open(it.agent) : toast('That agent was removed from the canvas.') },
        el('span', { class: 'mini', html: portrait(a || this.agent) }), el('span', {}, it.title))
      this.links.set(it.agent, row)
      return row
    }
    const open = old?.classList.contains('open')
    const more = it.detail || it.output || it.diff || it.patch
    const row = el('div', { class: 'tool' + (open ? ' open' : ''), 'data-status': it.status, 'data-id': it.id })
    const show = () => {
      row.classList.add('open')
      if (it.diff || it.patch) row.append(diff(it))
      else if (it.detail && it.detail !== it.title) row.append(el('div', { class: 'block' }, it.detail))
      if (it.output && !/^(Read|Write|Edit)$/.test(it.tool)) row.append(el('div', { class: 'block' }, it.output))
      else if (it.output && it.status === 'error') row.append(el('div', { class: 'block' }, it.output))
    }
    row.append(el('button', {
      'aria-expanded': more ? String(!!open) : null,
      onclick: e => {
        if (!more) return
        if (row.classList.toggle('open')) { show(); row.querySelectorAll('.block').forEach(b => play(b, [{ opacity: 0, translate: '0 -4px' }, { opacity: 1, translate: '0 0' }], { duration: 160, easing: 'ease-out' })) }
        else row.querySelectorAll('.block').forEach(b => b.remove())
        e.currentTarget.setAttribute('aria-expanded', String(row.classList.contains('open')))
      },
    }, el('span', {}, it.title)))
    if (open) show()
    return row
  }

  ask(it) {
    const reply = answer => act('answer', { askId: it.askId, answer })
    const said = t => el('div', { class: 'item asked' }, t)
    const gone = it.answer === 'expired'

    if (it.kind === 'question') {
      if (it.answer) return said(gone ? 'This question was closed without an answer.' : Object.entries(it.answer.answers || {}).map(([q, a]) => `${q} ${a}`).join('\n') || 'You skipped this question.')
      const picked = {}
      const quick = it.questions.length === 1 && !it.questions[0].multiSelect && it.questions[0].options?.length > 0
      const card = el('div', { class: 'item ask' })
      const submit = () => {
        const answers = {}
        for (const q of it.questions) {
          const v = [...(picked[q.question] || [])], own = $(`[data-q="${it.questions.indexOf(q)}"]`, card).value.trim()
          if (own) v.push(own)
          if (!v.length) return toast('Answer every question first, or skip.')
          answers[q.question] = v.join(', ')
        }
        reply({ answers })
      }
      it.questions.forEach((q, n) => {
        const set = (picked[q.question] = new Set())
        const opts = (q.options || []).map(o => el('button', {
          class: 'opt', 'aria-pressed': quick ? null : 'false',
          onclick: e => {
            if (quick) return reply({ answers: { [q.question]: o.label } })
            if (!q.multiSelect) { set.clear(); opts.forEach(b => b.setAttribute('aria-pressed', 'false')) }
            const on = !set.has(o.label)
            on ? set.add(o.label) : set.delete(o.label)
            e.currentTarget.setAttribute('aria-pressed', String(on))
          },
        }, o.label, o.description && el('small', {}, o.description)))
        card.append(el('div', { class: 'q' }, el('h3', {}, q.question), el('div', { class: 'opts' }, opts,
          el('input', { class: 'other', type: q.isSecret ? 'password' : 'text', 'data-q': String(n), placeholder: 'Type your own answer', 'aria-label': 'Your own answer', onkeydown: e => { if (e.key === 'Enter') submit() } }))))
      })
      card.append(el('div', { class: 'row' }, el('button', { class: 'btn go', onclick: submit }, 'Send answer'), el('button', { class: 'btn', onclick: () => reply({ choice: 'skip' }) }, 'Skip')))
      return card
    }

    if (it.kind === 'plan') {
      const card = el('div', { class: 'item ask' }, el('h3', {}, 'Proposed plan'), el('div', { class: 'md', html: markdown(it.plan) }))
      if (it.answer) card.append(el('div', { class: 'why' }, gone ? 'Closed without a decision' : it.answer.choice === 'allow' ? 'Approved' : 'You asked it to keep planning'))
      else card.append(el('div', { class: 'row' }, el('button', { class: 'btn go', onclick: () => reply({ choice: 'allow' }) }, 'Approve plan'), el('button', { class: 'btn', onclick: () => reply({ choice: 'deny' }) }, 'Keep planning')))
      return card
    }

    if (it.answer) {
      const row = said(`${it.answer.choice === 'deny' ? 'You declined' : 'Closed without an answer'}: ${it.title}`)
      row.hidden = ['allow', 'session'].includes(it.answer.choice) // the step itself shows what happened
      return row
    }
    return el('div', { class: 'item ask' },
      el('h3', {}, it.title),
      (it.from || it.why) && el('div', { class: 'why' }, [it.from && `Asked by ${it.from}.`, it.why].filter(Boolean).join(' ')),
      it.path && el('div', { class: 'why' }, it.path),
      it.diff || it.patch ? diff(it) : it.detail && el('div', { class: 'block' }, it.detail),
      el('div', { class: 'row' },
        el('button', { class: 'btn go', onclick: () => reply({ choice: 'allow' }) }, 'Allow'),
        it.remember && el('button', { class: 'btn', onclick: () => reply({ choice: 'session' }) }, 'Allow for this session'),
        el('button', { class: 'btn', onclick: () => reply({ choice: 'deny' }) }, 'Deny')))
  }

  // ── Message box ────────────────────────────────────────────────────────

  keepDraft() { if (this.id && this.field) this.drafts.set(this.id, { text: this.field.value, pics: this.pics }) }

  footer() {
    const a = this.agent
    this.field = null
    if (a.sub) {
      const p = state.agents.get(a.parent)
      return this.foot.replaceChildren(el('div', { class: 'belongs' }, 'Works for ', el('button', { onclick: () => this.open(a.parent) }, p?.name || 'another agent')))
    }
    const draft = this.drafts.get(a.id)
    this.pics = draft?.pics || []
    this.field = el('textarea', { rows: 1, 'aria-label': 'Message', placeholder: this.asks() })
    this.field.value = draft?.text || ''
    this.field.oninput = () => { this.grow(); this.offer() }
    this.field.onkeydown = e => { if (this.suggestKey(e)) return e.preventDefault(); if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); this.send() } }
    this.field.onpaste = e => {
      const files = [...e.clipboardData.files]
      if (files.length) { e.preventDefault(); files.forEach(f => this.attach(f)) }
    }
    this.thumbs = el('div', { class: 'pics', hidden: true })
    this.row = el('div', { class: 'row' })
    this.suggest = el('div', { class: 'suggest', role: 'listbox', hidden: true })
    this.foot.replaceChildren(this.suggest, el('div', { class: 'composer' }, this.thumbs, this.field, this.row))
    this.box = this.foot.lastChild
    this.box.onclick = e => { if (e.target === e.currentTarget) this.field.focus() }
    this.controls(); this.drawPics(); this.grow()
  }

  modes(a) { return MODES[a.kind] }
  modeOf(a) { return MODES[a.kind].find(m => m[0] === a.mode) || MODES[a.kind][0] }
  modeMenu(at) {
    const a = this.agent
    openMenu(at, MODES[a.kind].map(([id, label, note]) => ({ label, note, on: id === this.modeOf(a)[0], run: () => act('mode', { id: a.id, mode: id }) })))
  }

  controls() {
    const a = this.agent
    if (!a || a.sub || !this.row) return
    this.side.update()
    const model = this.side.model(), busy = a.status === 'working' || a.status === 'waiting'
    const key = [a.id, a.mode, a.model, a.effort, model?.name, busy].join()
    if (this.row.dataset.key === key) return
    this.row.dataset.key = key
    const drop = (label, open) => el('button', { class: 'drop', 'aria-haspopup': 'menu', onclick: e => open(e.currentTarget) }, label, icon(DOWN))
    this.row.replaceChildren(...[
      el('button', { class: 'key attach', 'aria-label': 'Attach files', title: 'Attach files', html: PLUS, onclick: () => this.pick() }),
      drop(this.modeOf(a)[1], at => this.modeMenu(at)),
      el('span', { class: 'space' }),
      drop(model?.name.replace(/ \(recommended\)$/, ' model') || 'Default model', at => this.side.modelMenu(at)),
      (model?.efforts || []).length > 0 && drop(a.effort ? effortName(a.effort) : 'Default effort', at => this.side.effortMenu(at)),
      busy && el('button', { class: 'key stop', 'aria-label': 'Stop', title: 'Stop', html: STOP, onclick: () => act('stop', { id: a.id }) }),
      el('button', { class: 'key go-key', 'aria-label': 'Send', title: 'Send', html: SEND, onclick: () => this.send() }),
    ].filter(Boolean))
  }

  /** Put text in the message box, ready to finish and send. */
  prefill(text) {
    if (!this.field) return
    this.field.value = text
    this.field.focus()
    this.grow()
    this.closeSuggest()
  }

  // ── Slash commands, offered as you type ────────────────────────────────

  async offer() {
    const text = this.field?.value || '', typed = /^\/([\w:-]*)$/.exec(text), named = /^\/([\w:-]+) $/.exec(text)
    if (!typed && !named) return this.closeSuggest()
    let all
    try { all = await this.side.getCommands() } catch { return }
    if (this.field?.value !== text) return
    if (named) { // chosen, and it takes something: say what
      const c = all.find(c => c.name === named[1])
      if (!c?.hint) return this.closeSuggest()
      this.hits = []
      this.suggest.replaceChildren(el('p', {}, el('span', {}, `/${c.name}`), ` ${c.hint}`))
    } else {
      const q = typed[1].toLowerCase(), name = c => c.name.toLowerCase()
      const parts = c => name(c).split(/[:-]/).some(p => p.startsWith(q))
      this.hits = [...all.filter(c => name(c).startsWith(q)), ...all.filter(c => !name(c).startsWith(q) && parts(c)), ...all.filter(c => !name(c).startsWith(q) && !parts(c) && name(c).includes(q))]
      if (!this.hits.length) return this.closeSuggest()
      const mark = c => { const i = name(c).indexOf(q); return q && i >= 0 ? ['/' + c.name.slice(0, i), el('b', {}, c.name.slice(i, i + q.length)), c.name.slice(i + q.length)] : ['/' + c.name] }
      this.suggest.replaceChildren(...this.hits.map((c, i) => el('button', { role: 'option', tabIndex: -1, 'aria-selected': String(!i), onclick: () => this.run(c), onpointermove: () => this.pickHit(i) }, el('span', {}, mark(c)), el('small', {}, c.note))))
    }
    this.hit = 0
    this.suggest.hidden = false
    this.suggest.scrollTop = 0
  }

  pickHit(i) {
    if (i === this.hit) return
    this.suggest.children[this.hit]?.setAttribute('aria-selected', 'false')
    this.hit = i
    this.suggest.children[i].setAttribute('aria-selected', 'true')
  }

  closeSuggest() {
    if (!this.suggest || this.suggest.hidden) return false
    this.suggest.hidden = true
    return true
  }

  /** As in the command line: arrows move, Tab completes, Enter runs. Returns true if the key was used. */
  suggestKey(e) {
    if (!this.suggest || this.suggest.hidden || !this.hits.length) return false
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key], n = this.hits.length
    if (step) { this.pickHit((this.hit + step + n) % n); this.suggest.children[this.hit].scrollIntoView({ block: 'nearest' }); return true }
    if (e.key === 'Tab') { this.prefill(`/${this.hits[this.hit].name} `); this.offer(); return true }
    if (e.key === 'Enter' && !e.shiftKey) { this.run(this.hits[this.hit]); return true }
    return false
  }

  /** Run a command: open its screen, ask for what it needs, or send it. */
  run(c) {
    if (!this.field) return
    this.closeSuggest()
    this.field.value = ''
    this.grow()
    if (this.screens.open(c.name)) return
    if (/^<(?!optional)/.test(c.hint)) { this.prefill(`/${c.name} `); return this.offer() }
    this.field.value = `/${c.name}`
    this.send()
  }

  grow() {
    if (!this.field) return
    this.box.classList.toggle('blank', !this.field.value.trim() && !this.pics.length)
    this.field.style.height = 'auto'
    this.field.style.height = Math.min(this.field.scrollHeight, 320) + 'px'
    this.follow()
  }

  // ── Attachments ────────────────────────────────────────────────────────
  // `pics` holds both kinds: images pasted in as data, and files on this computer by their path.

  async pick() {
    const { id } = this
    try {
      const files = await call('pickFiles', { id })
      if (this.id === id && files.length) { this.pics.push(...files); this.drawPics() }
      this.field?.focus()
    } catch (err) { toast(err.message) }
  }

  attach(file) {
    if (/^image\/(png|jpeg|gif|webp)$/.test(file.type) && file.size <= 5e6) {
      const r = new FileReader()
      r.onload = () => { this.pics.push({ type: file.type, data: r.result.split(',')[1] }); this.drawPics() }
      return r.readAsDataURL(file)
    }
    const { id } = this, chip = { name: file.name, size: file.size, loading: true }
    this.pics.push(chip); this.drawPics()
    fetch(`/upload?name=${encodeURIComponent(file.name)}`, { method: 'POST', body: file })
      .then(async res => { const f = await res.json(); if (!res.ok) throw new Error(f.error); Object.assign(chip, f, { loading: false }) })
      .catch(err => { this.pics = this.pics.filter(p => p !== chip); toast(err.message || 'That file couldn’t be added.') })
      .finally(() => { if (this.id === id) this.drawPics() })
  }

  /** Drop files anywhere on the conversation. */
  takeDrops() {
    let depth = 0
    const mark = on => this.root.classList.toggle('dropping', on), has = e => [...(e.dataTransfer?.types || [])].includes('Files')
    this.root.addEventListener('dragenter', e => { if (has(e) && this.field) { e.preventDefault(); depth++; mark(true) } })
    this.root.addEventListener('dragover', e => { if (has(e)) e.preventDefault() })
    this.root.addEventListener('dragleave', e => { if (has(e) && --depth <= 0) { depth = 0; mark(false) } })
    this.root.addEventListener('drop', e => { if (!has(e)) return; e.preventDefault(); depth = 0; mark(false); if (this.field) [...e.dataTransfer.files].forEach(f => this.attach(f)) })
  }

  drawPics() {
    if (!this.thumbs) return
    this.thumbs.hidden = !this.pics.length
    this.box.classList.toggle('blank', !this.field.value.trim() && !this.pics.length)
    const drop = p => () => { this.pics = this.pics.filter(x => x !== p); this.drawPics() }
    this.thumbs.replaceChildren(...this.pics.map(p => p.data
      ? el('img', { src: `data:${p.type};base64,${p.data}`, alt: 'Attached image. Click to remove.', title: 'Remove', onclick: drop(p) })
      : fileChip(p, drop(p))))
  }

  async send() {
    const text = this.field.value.trim(), all = this.pics, { id, field } = this
    if (!text && !all.length) return
    if (all.some(p => p.loading)) return toast('Still adding a file. Try again in a moment.')
    const command = /^\/([\w:-]+)(?:\s+(.*))?$/.exec(text)
    if (command && !all.length) {
      if (this.screens.open(command[1], command[2])) {
        field.value = ''
        this.closeSuggest()
        return this.grow()
      }
      // Never let a mistyped or half-typed command reach the agent as if it were a message.
      const known = await this.side.getCommands().catch(() => null)
      if (this.id !== id || field.value.trim() !== text) return
      if (known && !known.some(c => c.name === command[1])) {
        const near = known.find(c => c.name.startsWith(command[1]))
        return near && !command[2] ? this.run(near) : toast(`There’s no /${command[1]} command. Type / to see them all.`)
      }
    }
    this.closeSuggest()
    field.value = ''
    this.pics = []
    this.drafts.delete(id)
    this.drawPics(); this.grow()
    try {
      await call('send', { id, text: text || 'Take a look at what I attached.', images: all.filter(p => p.data), files: all.filter(p => p.path) })
    } catch (err) {
      toast(err.message)
      if (this.id === id && !this.field.value) { this.field.value = text; this.pics = all; this.drawPics(); this.grow() }
    }
  }
}

const size = n => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`)
const fileChip = (f, remove) => el(remove ? 'button' : 'div', { class: 'file', title: remove ? 'Remove' : f.name, onclick: remove }, el('span', {}, f.name), el('small', {}, f.loading ? 'Adding…' : size(f.size)))
const icon = html => el('span', { html })

function diff(it) {
  const box = el('div', { class: 'block' })
  const line = (cls, t) => box.append(el('span', { class: cls || null }, t + '\n'))
  if (it.diff) {
    // Show only what differs: shared lines at the start and end are trimmed.
    const a = it.diff.old ? it.diff.old.split('\n') : [], b = it.diff.new ? it.diff.new.split('\n') : []
    while (a.length && b.length && a[0] === b[0]) { a.shift(); b.shift() }
    while (a.length && b.length && a.at(-1) === b.at(-1)) { a.pop(); b.pop() }
    a.forEach(t => line('del', '- ' + t)); b.forEach(t => line('add', '+ ' + t))
  } else for (const t of it.patch.split('\n')) line(/^\+(?!\+\+)/.test(t) ? 'add' : /^-(?!--)/.test(t) ? 'del' : '', t)
  return box
}
