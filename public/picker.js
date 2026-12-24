// The panel behind the plus button: choose Claude or Codex, choose a folder, and the agent starts.
import { call, chat } from './app.js'
import { sprite, anyLook } from './sprites.js'
import { $, el, play, toast } from './ui.js'

const ARROW = '<svg viewBox="0 0 20 20"><path d="M8 5l5 5-5 5"/></svg>'
const UP = '<svg viewBox="0 0 20 20"><path d="M10 15V5M5.5 9.5L10 5l4.5 4.5"/></svg>'
const last = p => p.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || p
const isPath = s => /^([a-z]:[\\/]|[\\/]|~)/i.test(s)

export class Picker {
  kind = 'claude'
  root = $('#picker')
  plus = $('#plus')

  constructor() {
    this.kinds = el('div', { class: 'kinds', role: 'radiogroup', 'aria-label': 'Agent' })
    this.input = el('input', { 'aria-label': 'Folder', placeholder: 'Search or paste a folder path', spellcheck: 'false', autocomplete: 'off' })
    this.up = el('button', { class: 'icon', 'aria-label': 'Up one folder', title: 'Up one folder', html: UP, onclick: () => this.dir?.up && this.browse(this.dir.up) })
    this.list = el('div', { class: 'folders' })
    this.root.append(this.kinds, el('div', { class: 'where' }, this.input, this.up), this.list)

    this.input.oninput = () => this.typed()
    this.input.onkeydown = e => {
      const rows = [...this.list.querySelectorAll('.folder')], at = rows.findIndex(r => r.classList.contains('at'))
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        rows[at]?.classList.remove('at')
        const next = rows[(at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length]
        next?.classList.add('at')
        next?.scrollIntoView({ block: 'nearest' })
      } else if (e.key === 'Enter') { e.preventDefault(); $('.use', rows[Math.max(at, 0)] || this.list)?.click() }
    }
    addEventListener('pointerdown', e => { if (!this.root.hidden && !this.root.contains(e.target) && !this.plus.contains(e.target)) this.close() })
  }

  toggle() { this.root.hidden ? this.open() : this.close() }

  /** From the plus button, or at a point on the canvas: { kind, x, y (screen), spot (canvas position) }. */
  async open(at) {
    if (!this.root.hidden) return
    this.at = at
    if (at) this.kind = at.kind
    this.look = anyLook()
    this.root.hidden = false
    this.place(at)
    if (!at) this.plus.setAttribute('aria-expanded', 'true')
    this.input.value = ''
    this.dir = null
    this.drawKinds()
    this.input.focus()
    play(this.root, [{ opacity: 0, transform: 'scale(.93) translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'cubic-bezier(.2,0,0,1)' })
    call('accounts').then(a => { this.accounts = a; this.drawKinds() }).catch(() => {})
    try {
      const { recents, home } = await call('folders')
      this.home = home
      this.recents = recents
      if (recents.length) this.show(recents, true)
      else await this.browse(home)
    } catch (err) { this.list.replaceChildren(el('p', {}, err.message)) }
  }

  place(at) {
    const s = this.root.style
    s.left = s.top = s.bottom = s.transformOrigin = ''
    if (!at) return
    const { offsetWidth: w, offsetHeight: h } = this.root
    const left = Math.max(16, Math.min(at.x - 40, innerWidth - w - 16)), top = Math.max(16, Math.min(at.y - 40, innerHeight - h - 16))
    s.left = left + 'px'; s.top = top + 'px'; s.bottom = 'auto'
    s.transformOrigin = `${at.x - left}px ${at.y - top}px`
  }

  close() {
    if (this.root.hidden) return false
    this.plus.setAttribute('aria-expanded', 'false')
    play(this.root, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.95) translateY(6px)' }], { duration: 120, easing: 'ease-in' })
      .then(() => { this.root.hidden = true })
    return true
  }

  drawKinds() {
    this.kinds.replaceChildren(...[['claude', 'Claude'], ['codex', 'Codex']].map(([kind, name]) => {
      const acc = this.accounts?.[kind]
      return el('button', {
        class: 'kind', role: 'radio', 'aria-checked': String(this.kind === kind), title: acc?.help,
        onclick: () => { this.kind = kind; this.drawKinds(); this.input.focus() },
      }, el('span', { class: 'art', html: sprite(kind, this.look) }),
      el('span', {}, name, el('small', { class: acc && !acc.ok ? 'bad' : null }, acc?.label || 'Checking sign-in…')))
    }))
  }

  show(folders, full) {
    this.up.style.visibility = this.dir?.up ? '' : 'hidden'
    this.list.replaceChildren(...folders.map(f => el('div', { class: 'folder' },
      el('button', { class: 'use', title: `Start here: ${f}`, onclick: () => this.start(f) },
        el('span', {}, last(f)), full && el('span', { class: 'in' }, f)),
      el('button', { class: 'icon into', 'aria-label': `Look inside ${last(f)}`, title: 'Look inside', html: ARROW, onclick: () => this.browse(f) }))))
    if (!folders.length) this.list.append(el('p', {}, 'No folders match.'))
    this.list.scrollTop = 0
  }

  async browse(dir) {
    try {
      this.dir = await call('browse', { dir })
      this.input.value = this.dir.dir
      this.input.focus()
      this.show([this.dir.dir, ...this.dir.folders])
    } catch (err) { toast(err.message) }
  }

  typed() {
    const q = this.input.value.trim()
    clearTimeout(this.timer)
    if (!q) { this.dir = null; return this.show(this.recents || [], true) }
    if (!isPath(q)) { this.dir = null; return this.show((this.recents || []).filter(f => f.toLowerCase().includes(q.toLowerCase())), true) }
    this.timer = setTimeout(async () => {
      const path = q.replace(/^~/, this.home || '~'), cut = Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/')) + 1
      try { this.dir = await call('browse', { dir: path }); this.show([this.dir.dir, ...this.dir.folders]) }
      catch {
        try {
          this.dir = await call('browse', { dir: path.slice(0, cut) })
          this.show(this.dir.folders.filter(f => last(f).toLowerCase().startsWith(path.slice(cut).toLowerCase())))
        } catch { this.show([]) }
      }
    }, 120)
  }

  async start(folder) {
    const acc = this.accounts?.[this.kind]
    if (acc && !acc.ok) return toast(`${acc.label}. ${acc.help}`, 7000)
    try {
      const { id } = await call('create', { kind: this.kind, folder, ...this.at?.spot })
      const from = this.at ? undefined : this.plus.getBoundingClientRect()
      const after = this.at?.after
      this.close()
      after ? after(id) : chat.open(id, from)
    } catch (err) { toast(err.message) }
  }
}
