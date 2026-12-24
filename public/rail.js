// The list of agents beside a conversation, for going from one to another without returning to the canvas.
import { state, chat, picker } from './app.js'
import { portrait } from './sprites.js'
import { $, el } from './ui.js'

const folder = p => p.replace(/[\\/]+$/, '').split(/[\\/]/).pop()
const NEEDS = { waiting: 'Needs you', error: 'Error' }

export class Rail {
  root = $('#chat .rail')
  list = $('#chat .agents')
  rows = new Map()

  constructor(owner) {
    this.chat = owner
    owner.root.classList.toggle('narrow', localStorage.getItem('rail') === 'off')
    $('#chat .new').onclick = e => { const r = e.currentTarget.getBoundingClientRect(); picker.open({ x: r.left + 40, y: r.bottom + 48, kind: 'claude' }) }
    $('#chat .to-canvas').onclick = () => owner.minimize()
    for (const b of owner.root.querySelectorAll('.fold')) b.onclick = () => this.fold()
  }

  fold(shut = !this.chat.root.classList.contains('narrow')) {
    localStorage.setItem('rail', shut ? 'off' : '')
    this.chat.root.classList.toggle('narrow', shut)
  }

  /** Main agents first, then the rest by project. The order holds still while you work. */
  draw() {
    if (!this.chat.id) return
    const all = [...state.agents.values()].filter(a => !a.sub).sort((a, b) => a.createdAt - b.createdAt)
    const groups = new Map([['Main agents', all.filter(a => a.main)]])
    for (const a of all) if (!a.main) { const f = folder(a.folder); groups.has(f) ? groups.get(f).push(a) : groups.set(f, [a]) }
    const key = JSON.stringify([...groups].map(([g, as]) => [g, as.map(a => a.id + a.look)]))
    if (key !== this.key) {
      this.key = key
      this.rows.clear()
      this.list.replaceChildren(...[...groups].filter(([, as]) => as.length).map(([g, as]) => el('div', { class: 'group' }, el('h4', {}, g), as.map(a => this.row(a)))))
    }
    const at = this.chat.agent?.sub ? this.chat.agent.parent : this.chat.id
    for (const [id, row] of this.rows) {
      const a = state.agents.get(id)
      row.name.textContent = a.name
      row.note.textContent = id === at ? '' : NEEDS[a.status] || (a.unseen && a.status !== 'working' ? 'New' : '')
      row.node.dataset.status = a.status
      row.node.setAttribute('aria-current', String(id === at))
      row.node.title = `${a.name}\n${a.folder}`
    }
  }

  row(a) {
    const name = el('span', { class: 'name' }), note = el('small')
    const node = el('button', { class: 'agent', onclick: () => chat.open(a.id) }, el('span', { class: 'mini', html: portrait(a) }), name, note)
    this.rows.set(a.id, { node, name, note })
    return node
  }
}
