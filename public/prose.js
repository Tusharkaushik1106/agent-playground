// How replies are shown: markdown drawn block by block, code in colour, and words that arrive at an even pace
// however unevenly the model sends them.
import { marked } from '/lib/marked.js'
import hljs from '/lib/highlight.js'
import { tidy } from './tidy.js'
import { el, markdown, calm } from './ui.js'

const COPY = '<svg viewBox="0 0 20 20"><rect x="7" y="7" width="9" height="9" rx="2"/><path d="M13 4.5H6A1.5 1.5 0 0 0 4.5 6v7"/></svg>'
const CHECK = '<svg viewBox="0 0 20 20"><path d="M4.5 10.5l3.500 3.500 7.500-8"/></svg>'
const NAMES = { js: 'JavaScript', javascript: 'JavaScript', jsx: 'JSX', ts: 'TypeScript', typescript: 'TypeScript', tsx: 'TSX', py: 'Python', python: 'Python', sh: 'Shell', bash: 'Shell', shell: 'Shell', powershell: 'PowerShell', json: 'JSON', html: 'HTML', css: 'CSS', sql: 'SQL', yaml: 'YAML', yml: 'YAML', md: 'Markdown', cs: 'C#', csharp: 'C#', cpp: 'C++', php: 'PHP', xml: 'XML' }

/** A button that copies what `text()` returns and says so for a moment. */
export function copier(text, label = 'Copy') {
  const b = el('button', { class: 'icon copy', 'aria-label': label, title: label, html: COPY })
  b.onclick = async () => {
    await navigator.clipboard.writeText(text())
    b.innerHTML = CHECK
    setTimeout(() => { b.innerHTML = COPY }, 1400)
  }
  return b
}

function codeBlock(token) {
  const lang = (token.lang || '').trim().split(/\s/)[0].toLowerCase(), code = el('code')
  if (hljs.getLanguage(lang) && token.text.length < 60000) code.innerHTML = hljs.highlight(token.text, { language: lang, ignoreIllegals: true }).value // it escapes the code itself
  else code.textContent = token.text
  return el('div', { class: 'code' }, el('div', { class: 'code-head' }, el('span', {}, NAMES[lang] || lang || 'Text'), copier(() => token.text, 'Copy code')), el('pre', {}, code))
}

/** Draw markdown into `box`, touching only the blocks that changed. */
export function draw(box, text, breaks) {
  const tokens = marked.lexer(text, { breaks }).filter(t => t.type !== 'space')
  tokens.forEach((t, i) => {
    const old = box.children[i]
    if (old?.raw === t.raw) return
    const block = t.type === 'code' ? codeBlock(t) : el('div', { html: markdown(t.raw, breaks) })
    block.classList.add('b')
    block.dataset.type = t.type
    block.raw = t.raw
    old ? old.replaceWith(block) : box.append(block)
  })
  while (box.children.length > tokens.length) box.lastElementChild.remove()
}

/** Reveals a growing text a little on every frame: faster when it falls behind, never in jumps. */
export class Flow {
  shown = 0
  constructor(box, paint) { this.box = box; this.after = paint; this.text = '' }
  set(text, done) {
    this.text = text
    this.done = done
    if (calm() || document.hidden) { this.shown = text.length; return this.paint() }
    if (!this.frame) { this.last = performance.now(); this.frame = requestAnimationFrame(t => this.step(t)) }
  }
  step(now) {
    const behind = this.text.length - this.shown, ms = Math.min(now - this.last, 60)
    this.last = now
    this.shown = Math.min(this.text.length, this.shown + Math.max(ms * .12, behind * ms / (this.done ? 170 : 380)))
    this.paint()
    this.frame = this.shown < this.text.length ? requestAnimationFrame(t => this.step(t)) : null
  }
  paint() {
    let n = Math.floor(this.shown)
    if (n < this.text.length) { const gap = this.text.lastIndexOf(' ', n); if (n - gap < 24) n = gap + 1 } // whole words only
    if (n !== this.at || this.text.length === n) { this.at = n; draw(this.box, n < this.text.length || !this.done ? tidy(this.text.slice(0, n)) : this.text) }
    this.after()
  }
  stop() { cancelAnimationFrame(this.frame); this.frame = null }
}
