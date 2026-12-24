// Small shared pieces: element helpers, safe markdown, menus, toasts and animation.
import { marked } from '/lib/marked.js'
import DOMPurify from '/lib/purify.js'

export const $ = (sel, root = document) => root.querySelector(sel)

export function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue
    if (k === 'class') e.className = v
    else if (k === 'html') e.innerHTML = v
    else if (k.startsWith('on')) e[k] = v
    else if (k in e && typeof v !== 'string') e[k] = v
    else e.setAttribute(k, v === true ? '' : v)
  }
  e.append(...kids.flat().filter(k => k != null && k !== false))
  return e
}

marked.setOptions({ gfm: true, breaks: false })
DOMPurify.addHook('afterSanitizeAttributes', n => {
  if (n.tagName === 'A') { n.setAttribute('target', '_blank'); n.setAttribute('rel', 'noopener noreferrer') }
})
/** Agents write markdown, and can be made to repeat hostile text, so it is always sanitized. */
export const markdown = (text, breaks = false) => DOMPurify.sanitize(marked.parse(text, { breaks }), { FORBID_TAGS: ['style', 'form', 'input', 'button'], FORBID_ATTR: ['style', 'id', 'class'] })

/** Markdown to one plain paragraph, for previews. */
export function plain(text) {
  const d = new DOMParser().parseFromString(markdown(text || ''), 'text/html')
  d.querySelectorAll('pre').forEach(p => p.remove())
  return [...d.body.querySelectorAll('p, li, h1, h2, h3, h4, td')].filter(n => !n.querySelector('p, li')).map(n => n.textContent.trim()).filter(Boolean).join(' ')
}

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Run an animation and wait for it. Pass `track` (an array) to be able to reverse it partway. */
export async function play(node, frames, opts) {
  if (calm()) return
  const a = node.animate(frames, { fill: 'both', ...opts })
  opts.track?.push(a)
  // Frames stop while the window is hidden; finish at once instead of waiting for them.
  const hide = () => { if (document.hidden) a.finish() }
  document.addEventListener('visibilitychange', hide)
  hide()
  await a.finished.catch(() => {})
  document.removeEventListener('visibilitychange', hide)
  // Pieces of a larger move hold their last frame until the whole move is over; see release().
  if (!opts.track) a.cancel()
}

/** End a tracked move: let go of every piece in the same frame, so nothing snaps back early. */
export const release = track => { for (const a of track.splice(0)) a.cancel() }

let toastTimer
/** `action` is an optional { label, run }. */
export function toast(text, ms = 4200, action) {
  const t = $('#toast')
  t.replaceChildren(text, ...(action ? [el('button', { onclick: () => { t.hidden = true; action.run() } }, action.label)] : []))
  if (t.hidden) { t.hidden = false; play(t, [{ opacity: 0, translate: '0 -8px' }, { opacity: 1, translate: '0 0' }], { duration: 200, easing: 'ease-out' }) }
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { t.hidden = true }, ms)
}

// ── Context meter ────────────────────────────────────────────────────────

export const short = n => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n))

/** How full an agent's context is, from 0 to 1, with `.text` to read. Fills `meter` in if given. */
export function usage(a, meter) {
  const { used = 0, limit = 1 } = a.context || {}
  const share = Math.min(used / limit, 1)
  if (meter) {
    meter.firstElementChild.style.transform = `scaleX(${share})`
    meter.dataset.level = share >= .9 ? 'high' : share >= .7 ? 'warm' : ''
  }
  const n = new Number(share)
  n.text = a.context ? `${short(used)} of ${short(limit)} context used (${Math.round(share * 100)}%)` : 'Nothing in context yet'
  n.tokens = `${short(used)} of ${short(limit)}`
  return n
}

// ── Menus ────────────────────────────────────────────────────────────────

const menu = $('#menu')
let menuOwner = null, onDismiss = null

export function closeMenu() {
  if (menu.hidden) return false
  menu.hidden = true
  menuOwner?.focus?.({ preventScroll: true })
  menuOwner = null
  const gone = onDismiss
  onDismiss = null
  gone?.()
  return true
}

/** choices: [{ label, note, on, danger, run }]. Opens above or below `at` (an element or a point). `dismissed` runs if nothing is picked. */
export function openMenu(at, choices, dismissed) {
  const again = menuOwner && menuOwner === at
  closeMenu()
  if (again) return
  menuOwner = at instanceof Element ? at : null
  onDismiss = dismissed
  const picks = choices.some(c => 'on' in c)
  menu.replaceChildren(...choices.map(c => el('button', {
    role: picks ? 'menuitemradio' : 'menuitem', 'aria-checked': picks ? String(!!c.on) : null, class: c.danger ? 'danger' : null,
    onclick: () => { onDismiss = null; closeMenu(); c.run() },
  }, c.art && el('span', { class: 'art', html: c.art }), c.label, c.note && el('small', {}, c.note))))
  menu.hidden = false
  const r = at instanceof Element ? at.getBoundingClientRect() : { left: at.x, top: at.y, bottom: at.y }
  const { offsetWidth: w, offsetHeight: h } = menu
  const up = r.bottom + h + 12 > innerHeight
  menu.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px'
  menu.style.top = (up ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px'
  menu.style.transformOrigin = up ? '20px 100%' : '20px 0'
  play(menu, [{ opacity: 0, scale: .96 }, { opacity: 1, scale: 1 }], { duration: 130, easing: 'cubic-bezier(.2,.8,.2,1)' })
  ;(menu.querySelector('[aria-checked=true]') || menu.firstChild)?.focus({ preventScroll: true })
}
menu.addEventListener('keydown', e => {
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
  if (!step) return
  e.preventDefault()
  const all = [...menu.children]
  all[(all.indexOf(document.activeElement) + step + all.length) % all.length].focus()
})
addEventListener('pointerdown', e => {
  if (!menu.hidden && !menu.contains(e.target) && !menuOwner?.contains(e.target)) closeMenu()
}, true)
