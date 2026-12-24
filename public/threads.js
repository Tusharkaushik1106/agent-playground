// Threads on the canvas: pulling one out of an agent, letting go of it on another agent or an empty spot,
// and the yarn that stays between two agents that share a context.
import { state, call, act, chat, picker } from './app.js'
import { $, el, openMenu, calm, toast } from './ui.js'

const NS = 'http://www.w3.org/2000/svg'
const LETTER = '<rect x="-8" y="-10" width="16" height="20" rx="1.5" fill="#faf9f6"/><path d="M-4.500-4.500h9M-4.500 0h9M-4.500 4.500h5" stroke="#d97757" stroke-width="1.500" stroke-linecap="round" fill="none"/>'
const svg = (tag, attrs, into) => { const x = document.createElementNS(NS, tag); for (const k in attrs) x.setAttribute(k, attrs[k]); into?.append(x); return x }
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const clock = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

export class Threads {
  yarns = new Map() // "from>to" -> its drawing
  pulling = null

  constructor(canvas) { this.canvas = canvas; this.svg = canvas.svg }

  // ── Threads that are tied ──────────────────────────────────────────────

  draw() {
    const { nodes } = this.canvas, seen = new Set()
    for (const n of nodes.values()) for (const t of n.a.threads || []) {
      const from = nodes.get(t.from)
      if (!from) continue
      const key = `${t.from}>${n.a.id}`, y = this.yarns.get(key) || this.tie(key)
      seen.add(key)
      const d = this.hang(from, n)
      if (y.d === d && y.state === t.state) continue
      y.d = d; y.state = t.state
      y.g.dataset.state = t.state
      for (const p of y.paths) p.setAttribute('d', d)
    }
    for (const [key, y] of this.yarns) if (!seen.has(key)) { y.g.remove(); this.yarns.delete(key) }
  }

  tie(key) {
    const y = this.strand(key)
    this.yarns.set(key, y)
    return y
  }

  strand(key) {
    const g = svg('g', { class: 'yarn' }, this.svg)
    if (key) g.dataset.yarn = key
    return { g, paths: ['grab', 'ply', 'twist'].map(c => svg('path', { class: c }, g)) }
  }

  hand(n, towards) {
    const w = parseFloat(n.node.style.getPropertyValue('--w')) || 70
    return { x: n.x + (towards >= n.x ? 1 : -1) * w * .46, y: n.y + w * .06 }
  }

  /** It hangs like yarn. Between far ends of a row it dips below the names in between. */
  hang(p, q) {
    const a = this.hand(p, q.x), b = this.hand(q, p.x), dx = b.x - a.x, dy = b.y - a.y, wide = Math.abs(dx), dir = dx >= 0 ? 1 : -1
    const level = 1 - smooth(70, 150, Math.abs(dy))
    const sag = 24 + Math.hypot(dx, dy) * .09 + smooth(240, 420, wide) * level * 105
    const out = Math.max(wide * .28, 46 * (1 - smooth(60, 200, wide)))
    return `M${a.x} ${a.y}C${a.x + dir * out} ${a.y + sag} ${b.x - dir * out} ${b.y + sag} ${b.x} ${b.y}`
  }

  menu(key, at) {
    const [from, to] = key.split('>').map(id => state.agents.get(id))
    if (!from || !to) return
    const t = to.threads.find(t => t.from === from.id)
    openMenu(at, [
      t.state === 'done' && { label: 'Pass along what’s new', note: `Last passed at ${clock(t.at)}`, run: () => this.connect(from, to) },
      t.state === 'waiting' && { label: `Waiting for ${from.name}`, note: 'Its context crosses when it finishes', run: () => {} },
      { label: `Open ${from.name}`, run: () => chat.open(from.id) },
      { label: `Open ${to.name}`, run: () => chat.open(to.id) },
      { label: 'Cut the thread', note: `${to.name} keeps what it already has`, danger: true, run: () => act('cut', { from: from.id, to: to.id }) },
    ].filter(Boolean))
  }

  // ── Passing context ────────────────────────────────────────────────────

  async connect(from, to) {
    try { this.say(await call('thread', { from: from.id, to: to.id }), from, to) } catch (err) { toast(err.message, 5000) }
  }

  say({ state: s }, from, to) {
    toast(s === 'waiting' ? `“${from.name}” is still working. “${to.name}” gets everything when it finishes.`
      : s === 'copied' ? `“${to.name}” now knows everything “${from.name}” does` : `“${to.name}” is reading everything “${from.name}” knows`, 5200)
  }

  /** Something crossed: a letter slides along the thread and is caught at the other end. */
  passed(from, to) {
    if (chat.id || calm() || document.hidden) return
    setTimeout(() => {
      const y = this.yarns.get(`${from}>${to}`)
      if (!y) return
      this.canvas.perform(from, 'give', 900)
      this.carry(y.paths[1], 1050).then(() => { this.canvas.perform(to, 'catch', 1100).then(() => this.canvas.perform(to, 'love', 2600)) })
    }, 90)
  }

  /** Slide a letter along any path. */
  carry(path, ms) {
    const len = path.getTotalLength?.()
    if (!len) return Promise.resolve()
    const g = svg('g', { class: 'letter' }, this.svg)
    g.innerHTML = LETTER
    const t0 = performance.now()
    return new Promise(done => {
      const step = now => {
        const t = Math.min((now - t0) / ms, 1), e = t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
        const p = path.getPointAtLength(len * e), size = Math.min(1, t * 7, (1 - t) * 9 + .25)
        g.setAttribute('transform', `translate(${p.x} ${p.y - 9}) rotate(${Math.sin(t * 9) * 9}) scale(${size})`)
        if (t < 1) return requestAnimationFrame(step)
        g.remove(); done()
      }
      requestAnimationFrame(step)
    })
  }

  // ── Pulling a new one ──────────────────────────────────────────────────

  /** `e` is where the pointer is. Without a press (from the menu or keyboard) it follows until you click. */
  pull(n, e, pressed) {
    this.letGo(true)
    const at = this.canvas.toWorld(e), hand = this.hand(n, at.x)
    const y = this.strand()
    y.g.classList.add('loose')
    this.pulling = { n, y, x: hand.x, y0: hand.y, end: { ...hand }, aim: at, mid: { x: hand.x, y: hand.y, vx: 0, vy: 0 }, pressed, sx: e.clientX, sy: e.clientY, target: null }
    this.hint = el('div', { class: 'thread-hint' })
    document.body.append(this.hint)
    this.canvas.stage.classList.add('threading')
    this.canvas.perform(n.a.id, 'give', 6e5)
    this.move(e)
    this.last = performance.now()
    this.raf = requestAnimationFrame(t => this.tug(t))
  }

  move(e) {
    const p = this.pulling
    if (!p || p.held) return
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.node')
    const t = this.canvas.nodes.get(over?.dataset.id)
    const target = t && t !== p.n && !t.a.sub ? t : null
    if (target !== p.target) {
      p.target?.node.classList.remove('reached')
      if (p.target) this.canvas.settleDown(p.target.a.id)
      p.target = target
      target?.node.classList.add('reached')
      if (target) this.canvas.perform(target.a.id, 'catch', 6e5)
    }
    p.aim = target ? this.hand(target, p.n.x) : this.canvas.toWorld(e)
    p.at = { x: e.clientX, y: e.clientY }
    this.hint.textContent = target ? `Give ${target.a.name} everything ${p.n.a.name} knows` : 'Let go for a new agent that knows it all'
    this.hint.style.translate = `${Math.min(e.clientX + 18, innerWidth - this.hint.offsetWidth - 12)}px ${Math.min(e.clientY + 20, innerHeight - 44)}px`
  }

  /** The rope has weight: its middle swings behind the end you are holding. */
  tug(now) {
    const p = this.pulling
    if (!p) return
    const dt = Math.min((now - this.last) / 1000, 1 / 30)
    this.last = now
    const hand = this.hand(p.n, p.aim.x), aim = p.back ? hand : p.aim, k = calm() ? 1 : 1 - Math.exp(-dt * (p.back ? 16 : 26))
    p.end.x += (aim.x - p.end.x) * k; p.end.y += (aim.y - p.end.y) * k
    const d = Math.hypot(p.end.x - hand.x, p.end.y - hand.y), sag = Math.max(8, 74 - d * .11) * Math.min(d / 60, 1)
    const m = p.mid, tx = (hand.x + p.end.x) / 2, ty = (hand.y + p.end.y) / 2 + sag
    m.vx += ((tx - m.x) * 210 - m.vx * 13) * dt; m.vy += ((ty - m.y) * 210 - m.vy * 13) * dt
    if (calm()) { m.x = tx; m.y = ty } else { m.x += m.vx * dt; m.y += m.vy * dt }
    const cx = 2 * m.x - (hand.x + p.end.x) / 2, cy = 2 * m.y - (hand.y + p.end.y) / 2
    for (const path of p.y.paths) path.setAttribute('d', `M${hand.x} ${hand.y}Q${cx} ${cy} ${p.end.x} ${p.end.y}`)
    if (p.back && d < 6) return this.clear()
    this.raf = requestAnimationFrame(t => this.tug(t))
  }

  /** The pointer was released, or clicked while the thread was following it. */
  drop(e) {
    const p = this.pulling
    if (!p || p.held) return
    if (p.pressed && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) < 14) { p.pressed = false; return } // a click on the loose end: let it follow
    if (p.target) {
      const { n, target } = p
      this.clear()
      return this.connect(n.a, target.a)
    }
    if (document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.node')) return this.letGo()
    this.offer(e)
  }

  /** Let go over an empty spot: who should be at the other end? */
  offer(e) {
    const p = this.pulling, from = p.n.a, at = { x: e.clientX, y: e.clientY }, spot = this.canvas.clearSpot(this.canvas.toWorld(e))
    p.held = true
    this.hint.hidden = true
    const folder = from.folder.split(/[\\/]/).filter(Boolean).pop()
    const add = kind => async () => {
      try {
        const r = await call('extend', { from: from.id, kind, ...spot })
        this.clear()
        this.say(r, from, state.agents.get(r.id) || { name: 'The new agent' })
      } catch (err) { this.letGo(); toast(err.message, 5000) }
    }
    openMenu(at, [
      { label: 'New Claude agent', note: `Carries on in ${folder}`, run: add('claude') },
      { label: 'New Codex agent', note: `Carries on in ${folder}`, run: add('codex') },
      { label: 'In another folder', run: () => { this.letGo(); picker.open({ ...at, kind: from.kind, spot, after: id => this.connect(from, state.agents.get(id) || { id, name: 'The new agent' }) }) } },
    ], () => this.letGo())
  }

  /** Not connecting after all: the thread springs back. */
  letGo(now) {
    const p = this.pulling
    if (!p) return false
    if (now || calm()) { this.clear(); return true }
    p.back = p.held = true
    p.target?.node.classList.remove('reached')
    if (p.target) this.canvas.settleDown(p.target.a.id)
    p.target = null
    this.hint.hidden = true
    this.canvas.stage.classList.remove('threading')
    this.canvas.settleDown(p.n.a.id)
    return true
  }

  clear() {
    const p = this.pulling
    if (!p) return
    cancelAnimationFrame(this.raf)
    this.pulling = null
    p.y.g.remove()
    this.hint.remove()
    this.canvas.stage.classList.remove('threading')
    p.target?.node.classList.remove('reached')
    if (p.target) this.canvas.settleDown(p.target.a.id)
    this.canvas.settleDown(p.n.a.id)
  }
}
