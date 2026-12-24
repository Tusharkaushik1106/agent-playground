// The wardrobe: every outfit, worn and moving, to try on an agent. It stays open while you try things.
import { act, state } from './app.js'
import { sprite, show, direct, LOOKS, KINDS } from './sprites.js'
import { $, el, play } from './ui.js'

export class Wardrobe {
  root = $('#wardrobe')

  constructor() {
    addEventListener('pointerdown', e => { if (!this.root.hidden && !this.root.contains(e.target)) this.close() }, true)
  }

  open(a, at) {
    this.id = a.id
    this.kind = LOOKS[a.look]?.kind || KINDS[0]
    this.root.hidden = false
    this.draw()
    const { offsetWidth: w, offsetHeight: h } = this.root, x = at?.x ?? innerWidth / 2 - w / 2, y = at?.y ?? innerHeight / 2 - h / 2
    this.root.style.left = Math.max(16, Math.min(x, innerWidth - w - 16)) + 'px'
    this.root.style.top = Math.max(16, Math.min(y, innerHeight - h - 16)) + 'px'
    play(this.root, [{ opacity: 0, scale: .96 }, { opacity: 1, scale: 1 }], { duration: 160, easing: 'cubic-bezier(.2,.8,.2,1)' })
    $('[aria-checked=true]', this.root)?.focus({ preventScroll: true })
  }

  close() {
    if (this.root.hidden) return false
    this.root.hidden = true
    this.root.replaceChildren()
    return true
  }

  wear(look) { act('look', { id: this.id, look }); this.worn = look; for (const b of this.root.querySelectorAll('.outfit')) b.setAttribute('aria-checked', String(b.dataset.look === look)) }

  draw() {
    this.worn = state.agents.get(this.id)?.look
    const tab = k => el('button', { role: 'tab', 'aria-selected': String(k === this.kind), onclick: () => { this.kind = k; this.draw() } }, k)
    const surprise = () => { const all = Object.keys(LOOKS).filter(l => l !== 'plain' && l !== this.worn), look = all[Math.floor(Math.random() * all.length)]; this.kind = LOOKS[look].kind; this.wear(look); setTimeout(() => this.draw(), 120) }
    const rack = el('div', { class: 'rack', role: 'radiogroup', 'aria-label': 'Outfits' }, Object.entries(LOOKS).filter(([, l]) => l.kind === this.kind).map(([look, l]) => {
      const art = el('span', { class: 'art', html: sprite('claude', look) })
      return el('button', { class: 'outfit', role: 'radio', 'aria-checked': String(look === this.worn), 'data-look': look, onclick: () => this.wear(look),
        onpointerenter: () => direct(art, 'greet', { again: true }), onpointerleave: () => show(art, 'rest') }, art, l.name)
    }))
    this.root.replaceChildren(el('header', {}, el('div', { class: 'tabs', role: 'tablist' }, KINDS.map(tab)), el('button', { class: 'text', onclick: surprise }, 'Surprise me')), rack)
  }
}
