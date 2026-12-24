// The canvas: agents as characters, branches to their subagents, panning, zooming and dragging.
import { state, act, call, chat, picker, wardrobe, mains, talkTo } from './app.js'
import { drift } from './sky.js'
import { portrait, mood, direct, redraw, show, pick } from './sprites.js'
import { Threads } from './threads.js'
import { $, el, openMenu, calm, toast, usage } from './ui.js'

const SIZE = { main: 104, top: 70, sub: 32 }
const SPACING = { x: 440, y: 350 }
const SPRING = { stiffness: 300, damping: 24 } // damping ratio 0.7: a small visible overshoot when branches spring out
const TRAIL = { stiffness: 230, damping: 24 } // softer, so a branch trails behind the agent being dragged
const STROLL = { stiffness: 46, damping: 13 } // walking pace, for lining up
const GAP = 106 // room for a subagent's label beside its neighbour's
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const LOOSE_END = '<svg viewBox="0 0 30 22"><path class="ply" d="M1 9c5-6 8 7 13 3s2-10 7-8 3 9-1 10"/><path class="twist" d="M1 9c5-6 8 7 13 3s2-10 7-8 3 9-1 10"/></svg>'
const NS = 'http://www.w3.org/2000/svg'

export class Canvas {
  nodes = new Map() // id -> { a, node, x, y, tx, ty, vx, vy, delay }
  edges = new Map() // child id -> its stem
  view = { x: innerWidth / 2, y: innerHeight * 0.44, k: 1 }

  constructor() {
    this.stage = $('#stage'); this.world = $('#world'); this.svg = $('#edges')
    this.threads = new Threads(this)
    this.pointer()
    this.wheel()
    addEventListener('resize', () => this.offscreen())
    $('#fit').onclick = () => this.fit()
    $('#sort').onclick = () => this.sort()
    this.live()
    this.apply()
  }

  // ── Agents ─────────────────────────────────────────────────────────────

  reset() {
    for (const n of this.nodes.values()) n.node.remove()
    for (const id of [...this.edges.keys()]) this.cutEdge(id)
    this.nodes.clear()
    for (const a of state.agents.values()) this.update(a, true)
    this.layout()
    for (const n of this.nodes.values()) { n.x = n.tx; n.y = n.ty; n.delay = 0 }
    this.draw()
    this.fit(true)
    $('#empty').hidden = state.agents.size > 0
  }

  update(a, quiet) {
    if (a.hidden) return this.remove(a.id)
    let n = this.nodes.get(a.id)
    const fresh = !n
    if (fresh) {
      const from = this.nodes.get(a.parent)
      if (!a.sub && a.x == null) this.settle(a)
      n = { a, x: from?.x ?? a.x ?? 0, y: from?.y ?? a.y ?? 0, vx: 0, vy: 0, delay: 0 }
      n.node = el('button', { class: 'node', 'data-id': a.id },
        el('span', { class: 'body', html: portrait(a) }),
        el('span', { class: 'label' }, el('span', { class: 'name' }), el('span', { class: 'doing' })),
        el('span', { class: 'meter' }, el('i')),
        !a.sub && el('span', { class: 'tug', title: 'Pull a thread to share everything it knows', html: LOOSE_END }))
      this.nodes.set(a.id, n)
      this.world.append(n.node)
      if (!quiet && !calm() && !chat.id) $('.body', n.node).animate([{ scale: 0 }, { scale: 1 }], { duration: 380, easing: 'cubic-bezier(.2,1.3,.4,1)' })
    }
    const before = n.node.dataset.status
    const promoted = !fresh && a.main && !n.a.main
    if (promoted && mains().length === 1) this.settle(a) // further main agents stay where you put them
    n.a = a
    const { node } = n
    if (n.look !== a.look) { if (!fresh) { $('.body', node).innerHTML = portrait(a); redraw(node) } n.look = a.look }
    if (!fresh && before === 'working' && (a.status === 'done' || a.status === 'idle') && a.activity !== 'Stopped') this.swell(n)
    node.className = ['node', a.kind, a.sub && 'sub', a.main && 'main', a.unseen && 'unseen'].filter(Boolean).join(' ')
    node.dataset.status = a.status
    this.mind(n)
    node.style.setProperty('--w', (a.main ? SIZE.main : a.sub ? SIZE.sub : SIZE.top) * (a.kind === 'codex' ? .86 : 1) + 'px')
    const doing = a.main && a.status === 'idle' ? '' : a.activity || (a.status === 'idle' ? a.folder.split(/[\\/]/).filter(Boolean).pop() : '')
    $('.name', node).textContent = a.name
    $('.doing', node).textContent = doing
    const full = usage(a, $('.meter', node))
    node.classList.toggle('full', full >= .9)
    node.title = a.context ? full.text : ''
    node.setAttribute('aria-label', `${a.name}. ${doing}${a.context ? `. ${full.text}` : ''}`)
    $('#empty').hidden = state.agents.size > 0
    if (quiet) return
    this.layout(); this.run(); this.offscreen()
    if ((fresh || promoted) && !chat.id && !this.held) this.reframe()
  }

  // ── Acting ─────────────────────────────────────────────────────────────

  /** Act out what the agent is doing, unless it is in the middle of a reaction. */
  mind(n, again) { if (!n.until) direct(n.node, mood(n.a), { again, codex: n.a.kind === 'codex', small: n.a.sub }) }

  /** A reaction, for a while. Then it goes back to what it was doing. */
  perform(id, name, ms) {
    const n = this.nodes.get(id)
    if (!n) return Promise.resolve()
    clearTimeout(n.timer)
    n.until = Date.now() + ms
    show(n.node, name)
    return new Promise(done => { n.timer = setTimeout(() => { this.settleDown(id); done() }, ms) })
  }

  settleDown(id) {
    const n = this.nodes.get(id)
    if (!n?.until) return
    clearTimeout(n.timer)
    n.until = 0
    redraw(n.node)
    this.mind(n)
  }

  react(n, set, ms) { return this.perform(n.a.id, pick(set, { last: n.node.dataset.act, codex: n.a.kind === 'codex', small: n.a.sub }), ms) }

  /** Every few seconds somebody with nothing to do finds something, and busy ones change what they are at. */
  live() {
    setTimeout(() => {
      this.live()
      const all = [...this.nodes.values()]
      for (const n of all) this.mind(n) // agents left alone for a while doze off
      if (document.hidden || chat.id || this.held || this.threads.pulling || calm()) return
      const free = all.filter(n => !n.until && !n.a.sub && mood(n.a) === 'rest')
      const n = free[Math.floor(Math.random() * free.length)]
      if (n) this.react(n, 'idle', 5200 + Math.random() * 4200)
      const busy = all.filter(n => !n.until && n.a.status === 'working')
      if (busy.length) this.mind(busy[Math.floor(Math.random() * busy.length)], true)
    }, 3200 + Math.random() * 4200)
  }

  /** Those with nothing to do watch the pointer when it comes near. */
  gaze(e) {
    this.eye = e
    this.gazing ||= requestAnimationFrame(() => {
      this.gazing = null
      const { x, y, k } = this.view
      for (const n of this.nodes.values()) {
        if (n.node.dataset.act !== 'rest' || n.a.kind === 'codex') continue
        const dx = this.eye.clientX - (n.x * k + x), dy = this.eye.clientY - (n.y * k + y), d = Math.hypot(dx, dy)
        const eyes = n.eyes?.isConnected ? n.eyes : (n.eyes = $('.eyes', n.node))
        if (eyes) eyes.style.transform = d > 420 || d < 1 ? '' : `translate(${(dx / d * 1.3).toFixed(2)}px, ${(dy / d * 1).toFixed(2)}px)`
      }
    })
  }

  /** Point at an agent and it greets you, or wakes. Stroke it back and forth and it is delighted. */
  touch(e) {
    const n = this.nodes.get(e.target.closest?.('.node')?.dataset.id), was = this.over
    if (n !== was?.n) {
      this.over = n && { n, x: e.clientX, turns: 0, dir: 0, at: Date.now() }
      if (n && !n.until && !calm()) { const m = mood(n.a); if (m === 'sleep' && n.a.kind !== 'codex') this.perform(n.a.id, 'yawn', 2200); else if (m === 'rest') this.react(n, 'greet', 1500) }
      return
    }
    if (!n) return
    const step = e.clientX - was.x, dir = Math.sign(step)
    if (Math.abs(step) < 7) return
    was.x = e.clientX
    if (dir !== was.dir) { was.dir = dir; if (Date.now() - was.at > 1600) { was.turns = 0; was.at = Date.now() } was.turns++ }
    if (was.turns >= 5) { was.turns = 0; this.perform(n.a.id, 'love', 2600) }
  }

  /** Finished: the light underneath swells once, then settles. */
  swell(n) {
    if (calm() || chat.id || document.hidden) return
    n.node.animate([{ '--glow': 'rgb(250 249 246 / .6)' }, {}], { duration: 900, easing: 'ease-out' })
  }

  remove(id) {
    const n = this.nodes.get(id)
    if (n) {
      this.nodes.delete(id)
      const gone = () => n.node.remove()
      if (calm() || chat.id) gone()
      else { $('.body', n.node).animate([{ scale: 1, opacity: 1 }, { scale: .4, opacity: 0 }], { duration: 160, easing: 'ease-in', fill: 'both' }); $('.label', n.node).remove(); setTimeout(gone, 160) }
      this.cutEdge(id)
    }
    $('#empty').hidden = state.agents.size > 0
    this.layout(); this.run(); this.offscreen()
  }

  /** Give an agent its place: the main agent below everyone it looks after, others wherever is open. */
  settle(a) {
    const others = [...this.nodes.values()].filter(n => !n.a.sub && n.a.id !== a.id)
    Object.assign(a, a.main && others.length
      ? { x: Math.round((Math.min(...others.map(n => n.a.x)) + Math.max(...others.map(n => n.a.x))) / 2), y: Math.round(Math.max(...others.map(n => n.a.y)) + 300) }
      : this.freeSpot(a.id))
    act('move', { id: a.id, x: a.x, y: a.y })
  }

  /** Newcomers may land out of sight. Once the burst is over, ease the view back to include everyone. */
  reframe() {
    clearTimeout(this.framing)
    this.framing = setTimeout(() => { if (!chat.id && !this.held && !$('#fit').hidden) this.fit() }, 120)
  }

  /** The open spot nearest the middle of the view, so new agents never land on others. */
  freeSpot(id) {
    let cx = (innerWidth / 2 - this.view.x) / this.view.k, cy = (innerHeight * .44 - this.view.y) / this.view.k
    const taken = [...this.nodes.values()].filter(n => !n.a.sub && n.a.id !== id)
    const main = this.nodes.get(state.agents.get(id)?.lead)
    if (main) { cx = main.a.x; cy = main.a.y - SPACING.y }
    if (!taken.length) return { x: Math.round(cx), y: Math.round(cy) }
    let best = null
    for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) {
      const x = taken[0].a.x + i * SPACING.x + (j % 2 ? SPACING.x / 2 : 0), y = taken[0].a.y + j * SPACING.y
      if (taken.some(t => Math.hypot((t.a.x - x) / SPACING.x, (t.a.y - y) / SPACING.y) < .85)) continue
      if (main && y > main.a.y - 200) continue // keep a team above its main agent
      const d = Math.hypot(x - cx, (y - cy) * 1.5)
      if (!best || d < best.d) best = { x: Math.round(x), y: Math.round(y), d }
    }
    return best ? { x: best.x, y: best.y } : { x: Math.round(cx), y: Math.round(cy) }
  }

  children(id) { return [...this.nodes.values()].filter(n => n.a.parent === id).sort((p, q) => p.a.createdAt - q.a.createdAt) }

  /** Where everyone belongs. Subagents fan out above their parent, leaving room for its label. */
  layout() {
    const place = (n, kids, heading, r, step, depth, shift = 0) => kids.forEach((c, i) => {
      const angle = heading + (i - (kids.length - 1) / 2 + shift) * step
      c.tx = n.tx + Math.cos(angle * Math.PI / 180) * r
      c.ty = n.ty + Math.sin(angle * Math.PI / 180) * r
      fan(c, angle, depth + 1)
    })
    const fan = (n, heading, depth) => {
      const kids = this.children(n.a.id)
      if (!kids.length) return
      if (depth) return place(n, kids, heading, 105, Math.min(40, 150 / kids.length), depth)
      // One wide arc keeps every branch clear of its neighbours. A big team gets a second arc,
      // set half a step over so its branches pass between the first row.
      const near = kids.length > 7 ? kids.filter((_, i) => i % 2 === 0) : kids
      const far = kids.length > 7 ? kids.filter((_, i) => i % 2) : []
      const step = Math.min(38, 126 / Math.max(near.length - 1, 1))
      const r = Math.max(n.a.main ? 205 : 172, GAP / (step * Math.PI / 180))
      place(n, near, heading, r, step, depth)
      place(n, far, heading, r + 120, step, depth, near.length > far.length ? 0 : .5)
    }
    for (const n of this.nodes.values()) if (!n.a.sub) { n.tx = n.a.x; n.ty = n.a.y; fan(n, -90, 0) }
    for (const n of this.nodes.values()) { n.tx ??= n.x; n.ty ??= n.y }
  }

  /** Tuck an agent's branch in at its own position, ready to spring out. */
  gather(id) {
    const root = this.nodes.get(id)
    const go = n => this.children(n.a.id).forEach(c => { c.x = root.x; c.y = root.y; c.vx = c.vy = 0; c.delay = 1e6; c.node.style.opacity = 0; go(c) })
    if (root) { go(root); this.draw() }
  }

  /** Let a tucked-in branch spring out, one character after another. */
  unfurl(id) {
    const root = this.nodes.get(id)
    if (!root) return
    const go = (n, i = 0) => this.children(n.a.id).forEach(c => {
      c.x = root.x; c.y = root.y; c.vx = c.vy = 0; c.node.style.opacity = ''; c.delay = calm() ? 0 : Math.min(45 * i++, 250)
      go(c, i)
    })
    go(root)
    this.draw(); this.run()
  }

  /** A letter runs up the link when the main agent hands someone a message. */
  message(fromId, toId) {
    const edge = this.edges.get(toId)
    if (!edge || state.agents.get(toId)?.lead !== fromId || calm() || document.hidden || chat.id) return
    this.threads.carry(edge.base, 900).then(() => this.perform(toId, 'catch', 900))
  }

  // ── Movement ───────────────────────────────────────────────────────────

  run() {
    if (this.raf) return
    if (calm() || document.hidden) {
      for (const n of this.nodes.values()) { n.x = n.tx; n.y = n.ty; n.vx = n.vy = 0 }
      return this.draw()
    }
    let last = performance.now()
    const tick = now => {
      const dt = Math.min((now - last) / 1000, 1 / 30)
      last = now
      let moving = false
      for (const n of this.nodes.values()) {
        if (n.delay > 0) { n.delay -= dt * 1000; moving = true; continue }
        if (this.held && !n.a.sub) { n.x = n.tx; n.y = n.ty; continue }
        const s = this.held ? TRAIL : n.stroll ? STROLL : SPRING
        n.vx += (s.stiffness * (n.tx - n.x) - s.damping * n.vx) * dt
        n.vy += (s.stiffness * (n.ty - n.y) - s.damping * n.vy) * dt
        n.x += n.vx * dt; n.y += n.vy * dt
        if (Math.abs(n.tx - n.x) + Math.abs(n.ty - n.y) + Math.abs(n.vx) + Math.abs(n.vy) > .3) moving = true
        else { n.x = n.tx; n.y = n.ty; n.vx = n.vy = 0; n.stroll = false }
      }
      this.draw()
      this.raf = moving ? requestAnimationFrame(tick) : null
    }
    this.raf = requestAnimationFrame(tick)
  }

  draw() {
    for (const n of this.nodes.values()) {
      n.node.style.transform = `translate(${n.x}px, ${n.y}px)`
      const from = this.nodes.get(n.a.sub ? n.a.parent : n.a.lead)
      if (!from) { this.cutEdge(n.a.id); continue }
      const e = this.edges.get(n.a.id) || this.addEdge(n.a.id)
      const live = n.a.status === 'working'
      e.g.setAttribute('class', [!n.a.sub && 'reach', live && 'live', n.a.status === 'done' && 'done'].filter(Boolean).join(' '))
      const c = this.stem(from, n), key = c.d + n.a.status
      if (e.key === key) continue
      e.key = key
      e.base.setAttribute('d', c.d); e.glint.setAttribute('d', c.d)
      for (const k of ['x1', 'y1', 'x2', 'y2']) e.grad.setAttribute(k, c[k])
      // Stems fade out of the parent and brighten toward the child, in the color of its state.
      const tone = { working: '#faf9f6', waiting: '#e5a01a', error: '#ea7467', done: '#a9aba6' }[n.a.status] || '#8b8d8a'
      e.stops[0].setAttribute('stop-color', tone); e.stops[1].setAttribute('stop-color', tone)
    }
    this.threads.draw()
  }

  addEdge(id) {
    const make = (tag, attrs, into) => { const x = document.createElementNS(NS, tag); for (const k in attrs) x.setAttribute(k, attrs[k]); into.append(x); return x }
    const grad = make('linearGradient', { id: `stem-${id}`, gradientUnits: 'userSpaceOnUse' }, $('defs', this.svg))
    const stops = [make('stop', { offset: 0, 'stop-opacity': .06 }, grad), make('stop', { offset: 1, 'stop-opacity': .75 }, grad)]
    const g = make('g', {}, this.svg)
    const e = { g, grad, stops, base: make('path', { class: 'stem', stroke: `url(#stem-${id})` }, g), glint: make('path', { class: 'glint', pathLength: 1 }, g) }
    this.edges.set(id, e)
    return e
  }

  cutEdge(id) {
    const e = this.edges.get(id)
    e?.g.remove(); e?.grad.remove()
    this.edges.delete(id)
  }

  /** A stem that leaves the top of one character and rises into the base of another. */
  stem(p, q) {
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1
    const top = p.a.main ? 50 : p.a.sub ? 40 : 36, base = q.a.sub ? 22 : 92 // below a full-size agent is its label
    const y1 = p.y - top, y2 = q.y + base
    if (y1 - y2 > 14) {
      const x1 = p.x + dx * .07, h = y1 - y2
      return { d: `M${x1} ${y1}C${x1 + dx * .06} ${y1 - h * .55} ${q.x} ${y2 + h * .6} ${q.x} ${y2}`, x1, y1, x2: q.x, y2 }
    }
    // Side by side or below: a plain gentle curve that stops short of both.
    const a = p.a.main ? 84 : p.a.sub ? 26 : 56, b = q.a.sub ? 26 : 62
    if (d < a + b + 4) return { d: '', x1: 0, y1: 0, x2: 0, y2: 1 }
    const ux = dx / d, uy = dy / d, bend = Math.min(d * .1, 34) * (dx >= 0 ? 1 : -1)
    const s = { x1: p.x + ux * a, y1: p.y + uy * a, x2: q.x - ux * b, y2: q.y - uy * b }
    const mx = (s.x1 + s.x2) / 2 + uy * bend, my = (s.y1 + s.y2) / 2 - ux * bend
    let c = [s.x1, s.y1, s.x1 + (mx - s.x1) * 2 / 3, s.y1 + (my - s.y1) * 2 / 3, s.x2 + (mx - s.x2) * 2 / 3, s.y2 + (my - s.y2) * 2 / 3, s.x2, s.y2]
    // Along a row it passes under everyone in between instead of through them.
    const under = q.a.sub ? 0 : (1 - smooth(70, 130, Math.abs(dy))) * smooth(260, 420, Math.abs(dx))
    if (under) {
      const y1 = p.y + (p.a.main ? 122 : 98), y2 = q.y + (q.a.main ? 122 : 98), dip = Math.min(38 + Math.abs(dx) * .06, 116)
      const low = [p.x, y1, p.x + dx * .12, y1 + dip, q.x - dx * .12, y2 + dip, q.x, y2]
      c = c.map((v, i) => v + (low[i] - v) * under)
    }
    return { x1: c[0], y1: c[1], x2: c[6], y2: c[7] + .01, d: `M${c[0]} ${c[1]}C${c[2]} ${c[3]} ${c[4]} ${c[5]} ${c[6]} ${c[7] + .01}` }
  }

  // ── Lining up ──────────────────────────────────────────────────────────

  /** Everyone walks into a line, each main agent followed by its team. Only more than fit comfortably start another. */
  sort() {
    const tops = [...this.nodes.values()].filter(n => !n.a.sub)
    if (tops.length < 2 || chat.id) return
    this.layout()
    const byAge = (p, q) => p.a.createdAt - q.a.createdAt
    const leads = tops.filter(n => n.a.main).sort(byAge), rest = tops.filter(n => !n.a.main).sort(byAge)
    const groups = [...leads.map(m => [m, ...rest.filter(n => n.a.lead === m.a.id)]), rest.filter(n => !leads.some(m => m.a.id === n.a.lead))].filter(g => g.length)

    // How much room each needs, including any helpers fanned out above it.
    const slot = n => {
      const box = { n, l: 122, r: 122, up: n.a.main ? 90 : 70 }
      const grow = p => this.children(p.a.id).forEach(c => { box.l = Math.max(box.l, n.tx - c.tx + 66); box.r = Math.max(box.r, c.tx - n.tx + 66); box.up = Math.max(box.up, n.ty - c.ty + 76); grow(c) })
      grow(n)
      return box
    }
    const widest = (innerWidth - 48) / .58, rows = [[]]
    let used = 0
    for (const g of groups) g.map(slot).forEach((s, i) => {
      s.gap = rows.at(-1).length && !i ? 74 : 0
      if (rows.at(-1).length && used + s.gap + s.l + s.r > widest) { rows.push([]); used = 0; s.gap = 0 }
      rows.at(-1).push(s); used += s.gap + s.l + s.r
    })

    const before = tops.map(n => ({ id: n.a.id, x: n.a.x, y: n.a.y }))
    const cx = tops.reduce((t, n) => t + n.a.x, 0) / tops.length
    let y = tops.reduce((t, n) => t + n.a.y, 0) / tops.length
    rows.forEach((row, i) => {
      if (i) y += 215 + Math.max(...row.map(s => s.up))
      let x = cx - row.reduce((t, s) => t + s.gap + s.l + s.r, 0) / 2
      for (const s of row) { x += s.gap + s.l; Object.assign(s.n.a, { x: Math.round(x), y: Math.round(y) }); x += s.r }
    })
    const places = tops.map(n => ({ id: n.a.id, x: n.a.x, y: n.a.y }))
    if (places.every((p, i) => p.x === before[i].x && p.y === before[i].y)) return this.fit()
    this.walk(places)
    toast('Lined up', 7000, { label: 'Undo', run: () => this.walk(before) })
  }

  /** Send agents to new places on foot, one setting off after another. */
  walk(places) {
    places.forEach((p, i) => {
      const n = this.nodes.get(p.id)
      if (!n) return
      Object.assign(n.a, { x: p.x, y: p.y })
      const go = m => { m.stroll = !calm(); m.delay = calm() ? 0 : i * 45; this.children(m.a.id).forEach(go) }
      go(n)
      if (!calm()) this.perform(p.id, 'stroll', 1150 + i * 45)
    })
    act('arrange', { places })
    this.layout(); this.run(); this.fit()
  }

  /** The nearest place to a point where nobody's character or name would be covered. */
  clearSpot({ x, y }) {
    const taken = [...this.nodes.values()], free = (px, py) => taken.every(n => Math.abs(n.tx - px) > (n.a.sub ? 130 : 225) || Math.abs(n.ty - py) > (n.a.sub ? 110 : 185))
    for (let d = 0; d < 1600; d += 40) for (let i = 0; i < 16; i++) {
      const px = x + Math.cos(i * Math.PI / 8) * d, py = y + Math.sin(i * Math.PI / 8) * d
      if (free(px, py)) return { x: Math.round(px), y: Math.round(py) }
    }
    return { x, y }
  }

  pullFrom(id) {
    const n = this.nodes.get(id)
    if (!n || chat.id) return
    const { x, y, k } = this.view
    this.threads.pull(n, { clientX: n.x * k + x + 90, clientY: n.y * k + y })
  }

  // ── View ───────────────────────────────────────────────────────────────

  toWorld(e) { return { x: (e.clientX - this.view.x) / this.view.k, y: (e.clientY - this.view.y) / this.view.k } }

  apply() {
    const { x, y, k } = this.view
    this.world.style.transform = `translate(${x}px, ${y}px) scale(${k})`
    drift(x, y)
  }

  moved() {
    this.apply()
    clearTimeout(this.still)
    this.still = setTimeout(() => this.offscreen(), 200)
  }

  glide(to, now) {
    cancelAnimationFrame(this.gliding)
    if (now || calm() || document.hidden) { this.view = to; this.apply(); return this.offscreen() }
    const from = { ...this.view }, t0 = performance.now()
    const step = t => {
      const p = Math.min((t - t0) / 420, 1), e = 1 - (1 - p) ** 4
      for (const key of ['x', 'y', 'k']) this.view[key] = from[key] + (to[key] - from[key]) * e
      this.apply()
      if (p < 1) this.gliding = requestAnimationFrame(step)
      else this.offscreen()
    }
    this.gliding = requestAnimationFrame(step)
  }

  /** The top of the message box and whatever the main agent is saying above it. */
  floor() { return $('#dock').getBoundingClientRect().top - 12 }

  bounds() {
    const ns = [...this.nodes.values()]
    if (!ns.length) return null
    const pad = n => (n.a.sub ? 60 : n.a.main ? 125 : 105)
    return {
      l: Math.min(...ns.map(n => n.tx - pad(n))), r: Math.max(...ns.map(n => n.tx + pad(n))),
      t: Math.min(...ns.map(n => n.ty - pad(n))), b: Math.max(...ns.map(n => n.ty + pad(n))),
    }
  }

  fit(now) {
    const b = this.bounds()
    if (!b) return this.glide({ x: innerWidth / 2, y: innerHeight * .44, k: 1 }, now)
    const w = innerWidth - 48, h = this.floor() - 48
    const k = Math.min(1, Math.max(.2, Math.min(w / (b.r - b.l), h / (b.b - b.t))))
    this.glide({ x: innerWidth / 2 - (b.l + b.r) / 2 * k, y: 24 + h / 2 - (b.t + b.b) / 2 * k, k }, now)
  }

  /** Offer "show all" only when someone is out of sight. */
  offscreen() {
    const { x, y, k } = this.view
    this.world.classList.toggle('crowd', this.nodes.size > 18) // reflections are the first thing to go when it gets busy
    $('#sort').hidden = [...this.nodes.values()].filter(n => !n.a.sub).length < 2
    $('#fit').hidden = ![...this.nodes.values()].some(n => {
      const sx = n.tx * k + x, sy = n.ty * k + y
      const edge = (n.a.sub ? 30 : 70) * k
      return sx < edge || sy < edge || sx > innerWidth - edge || sy > this.floor() - edge * (n.a.main ? 1.5 : 1)
    })
  }

  /** Make sure an agent is in view before the chat falls back onto it. */
  reveal(id) {
    const n = this.nodes.get(id)
    if (!n) return
    const { x, y, k } = this.view, sx = n.tx * k + x, sy = n.ty * k + y
    if (sx < 90 || sy < 90 || sx > innerWidth - 90 || sy > this.floor() - 90)
      this.glide({ x: innerWidth / 2 - n.tx * k, y: innerHeight * .44 - n.ty * k, k }, true)
  }

  spriteRect(id) { return this.nodes.get(id) && $('.sprite', this.nodes.get(id).node).getBoundingClientRect() }

  // ── Input ──────────────────────────────────────────────────────────────

  pointer() {
    let drag = null
    this.stage.addEventListener('pointerdown', e => {
      if (e.target.closest('#empty, .naming')) return
      if (e.button !== 0 && e.button !== 1) return
      picker.close()
      if (this.threads.pulling) return e.preventDefault() // the thread is following the pointer; the click lets go of it
      const n = this.nodes.get(e.target.closest('.node')?.dataset.id)
      if (n && e.button === 0 && e.target.closest('.tug')) { e.preventDefault(); this.stage.setPointerCapture(e.pointerId); return this.threads.pull(n, e, true) }
      const holdable = n && !n.a.sub && e.button === 0
      drag = { id: e.pointerId, n, holdable, yarn: e.target.closest('.yarn')?.dataset.yarn, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false }
      this.stage.setPointerCapture(e.pointerId)
      cancelAnimationFrame(this.gliding)
    })
    this.stage.addEventListener('pointermove', e => {
      if (this.threads.pulling) return this.threads.move(e)
      if (!drag) { this.gaze(e); return this.touch(e) }
      if (drag.id !== e.pointerId) return
      if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4) return
      if (!drag.moved) { drag.moved = true; this.stage.classList.add('panning'); if (drag.holdable) this.perform(drag.n.a.id, 'held', 6e5) }
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y
      drag.x = e.clientX; drag.y = e.clientY
      if (drag.holdable) {
        this.held = drag.n
        drag.n.a.x += dx / this.view.k; drag.n.a.y += dy / this.view.k
        this.layout(); this.run()
      } else { this.view.x += dx; this.view.y += dy; this.moved() }
    })
    const end = e => {
      if (this.threads.pulling && !this.threads.pulling.back) return e.type === 'pointerup' ? this.threads.drop(e) : this.threads.letGo()
      if (!drag || drag.id !== e.pointerId) return
      const d = drag
      drag = null; this.held = null
      this.stage.classList.remove('panning')
      if (d.moved && d.holdable) this.land(d.n)
      if (d.moved && d.holdable) act('move', { id: d.n.a.id, x: d.n.a.x, y: d.n.a.y })
      else if (!d.moved && d.n && e.type === 'pointerup') chat.open(d.n.a.id)
      else if (!d.moved && d.yarn && e.type === 'pointerup') this.threads.menu(d.yarn, { x: e.clientX, y: e.clientY })
      this.offscreen()
    }
    this.stage.addEventListener('pointerup', end)
    this.stage.addEventListener('pointercancel', end)
    this.stage.addEventListener('keydown', e => {
      const id = e.target.closest('.node')?.dataset.id
      if (id && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); chat.open(id) }
    })
    this.stage.addEventListener('dblclick', e => { if (!e.target.closest('.node, #empty, .yarn') && !this.threads.pulling) this.fit() })
    this.stage.addEventListener('contextmenu', e => {
      e.preventDefault()
      if (e.target.closest('.naming')) return
      const n = this.nodes.get(e.target.closest('.node')?.dataset.id), at = { x: e.clientX, y: e.clientY }
      if (this.threads.letGo()) return
      const yarn = e.target.closest('.yarn')?.dataset.yarn
      n ? this.menu(n.a, at) : yarn ? this.threads.menu(yarn, at) : this.addMenu(at)
    })
  }

  /** Set down after being carried: it gives at the knees. */
  land(n) {
    this.settleDown(n.a.id)
    if (!calm()) $('.sprite', n.node).animate([{ transform: 'translateY(-7px)' }, { transform: 'scale(1.1, .84)', offset: .45 }, { transform: 'scale(.97, 1.04)', offset: .72 }, { transform: 'none' }], { duration: 320, easing: 'ease-out' })
  }

  // ── Adding agents where you point ──────────────────────────────────────

  addMenu(at) {
    const spot = { x: (at.x - this.view.x) / this.view.k, y: (at.y - this.view.y) / this.view.k }
    const add = kind => () => picker.open({ ...at, kind, spot: { ...spot, lead: this.nearestMain(spot) } })
    openMenu(at, [
      { label: 'New main agent', note: 'Directs other agents on the canvas', run: () => this.nameMain(spot) },
      { label: 'New Claude agent', run: add('claude') },
      { label: 'New Codex agent', run: add('codex') },
      this.nodes.size > 1 && { label: 'Sort into a line', run: () => this.sort() },
      this.nodes.size > 0 && { label: 'Show everyone', run: () => this.fit() },
      { label: state.nudges ? 'Turn off laptop notifications' : 'Turn on laptop notifications', run: () => { state.nudges = !state.nudges; act('nudges', { on: state.nudges }); toast(state.nudges ? 'You’ll get a notification when an agent needs you or finishes' : 'Laptop notifications are off') } },
    ].filter(Boolean))
  }

  nearestMain(p) {
    const near = m => Math.hypot(m.x - p.x, m.y - p.y)
    return mains().sort((a, b) => near(a) - near(b))[0]?.id
  }

  /** A faint character appears where you clicked and asks for its name; Enter brings it to life. */
  nameMain(spot) {
    this.stopNaming()
    const input = el('input', { 'aria-label': 'Name for the main agent', placeholder: 'Name this main agent', maxlength: 40, spellcheck: 'false' })
    const ghost = this.ghost = el('div', { class: 'node main naming' }, el('span', { class: 'body', html: portrait({ kind: 'claude', look: 'plain' }) }), input)
    direct(ghost, 'greet')
    ghost.style.setProperty('--w', SIZE.main + 'px')
    ghost.style.transform = `translate(${spot.x}px, ${spot.y}px)`
    input.style.scale = 1 / this.view.k // readable however far out the canvas is zoomed
    this.world.append(ghost)
    $('#empty').hidden = true
    const create = async () => {
      const name = input.value.trim()
      if (!name) return this.stopNaming()
      input.onblur = null
      input.disabled = true
      try { const { id } = await call('createMain', { name, ...spot }); this.stopNaming(); talkTo(id) }
      catch (err) { this.stopNaming(); toast(err.message) }
    }
    input.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') create(); if (e.key === 'Escape') this.stopNaming() }
    input.onblur = create
    if (!calm()) $('.body', ghost).animate([{ scale: .6, opacity: 0 }, { scale: 1, opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.2,1.2,.4,1)' })
    input.focus({ preventScroll: true })
  }

  stopNaming() {
    const g = this.ghost
    if (!g) return false
    this.ghost = null
    const input = $('input', g)
    input.onblur = null
    g.remove()
    $('#empty').hidden = state.agents.size > 0
    return true
  }

  /** Mark which main agent the message bar is talking to. */
  listening(id) { for (const n of this.nodes.values()) n.node.classList.toggle('listening', n.a.id === id) }

  menu(a, at) {
    const busy = a.status === 'working' || a.status === 'waiting'
    openMenu(at, [
      { label: 'Open', run: () => chat.open(a.id) },
      { label: 'Pull a thread', note: 'Give another agent everything it knows', run: () => this.threads.pull(this.nodes.get(a.id), { clientX: at.x + 40, clientY: at.y }) },
      busy && !a.sub && { label: 'Stop', run: () => act('stop', { id: a.id }) },
      a.main && mains().length > 1 && state.active !== a.id && { label: 'Talk to this one', note: 'The message bar will go to it', run: () => talkTo(a.id) },
      !a.sub && !a.main && mains().length > 0 && { label: 'Change team', run: () => openMenu(at, [...mains().map(m => ({ label: m.name, art: portrait(m), on: a.lead === m.id, run: () => act('lead', { id: a.id, lead: m.id }) })), { label: 'No team', on: !a.lead, run: () => act('lead', { id: a.id, lead: null }) }]) },
      a.kind === 'claude' && !a.sub && !a.main && { label: 'Make main agent', note: 'Directs other agents on the canvas', run: () => act('main', { id: a.id }) },
      !a.sub && !busy && a.context && { label: 'Free up context', note: usage(a).text, run: () => act('freeUp', { id: a.id }) },
      a.main && { label: a.quiet ? 'Resume updates' : 'Pause updates', note: a.quiet ? 'Not reporting right now' : 'Now reports when its team finishes', run: () => act('quiet', { id: a.id, on: !a.quiet }) },
      a.main && { label: 'Make a regular agent', run: () => act('main', { id: a.id, on: false }) },
a.kind === 'claude' && !a.sub && { label: 'Change outfit', run: () => wardrobe.open(a, at) },
      { label: 'Remove from canvas', danger: true, run: () => act('remove', { id: a.id }) },
    ].filter(Boolean))
  }

  wheel() {
    this.stage.addEventListener('wheel', e => {
      e.preventDefault()
      cancelAnimationFrame(this.gliding)
      // A mouse wheel zooms; a trackpad pans with two fingers and zooms with a pinch.
      const mouse = e.deltaMode === 1 || (e.deltaX === 0 && Math.abs(e.deltaY) >= 80)
      if (e.ctrlKey || mouse) {
        const f = Math.exp(-e.deltaY * (e.ctrlKey && !mouse ? .01 : .0016) * (e.deltaMode === 1 ? 33 : 1))
        const k = Math.min(2, Math.max(.2, this.view.k * f)), s = k / this.view.k
        this.view.x = e.clientX - (e.clientX - this.view.x) * s
        this.view.y = e.clientY - (e.clientY - this.view.y) * s
        this.view.k = k
      } else { this.view.x -= e.deltaX; this.view.y -= e.deltaY }
      this.moved()
    }, { passive: false })
  }
}
