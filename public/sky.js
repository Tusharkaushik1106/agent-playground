// The snow behind everything: small pixel crystals that sway as they fall, and slide at different depths as you pan.
// The conversation covers the canvas, so the same snow is painted behind it too, flake for flake.
const CRYSTALS = [
  ['.#.', '###', '.#.'],
  ['..#..', '..#..', '##.##', '..#..', '..#..'],
  ['..#.#..', '...#...', '#..#..#', '.#####.', '#..#..#', '...#...', '..#.#..'],
]
const EDGE = 20 // how far out of sight a flake goes before it comes round again
const chat = document.querySelector('#chat'), still = matchMedia('(prefers-reduced-motion: reduce)')
const [sky, sheet] = ['#sky', '.sheet'].map(s => {
  const c = document.createElement('canvas')
  c.className = 'snowfall'
  c.ariaHidden = true
  document.querySelector(s).prepend(c)
  return c.getContext('2d')
})

let seed = 7
const random = (from = 0, to = 1) => from + (seed = (seed * 16807) % 2147483647) / 2147483647 * (to - from) // the same sky every time

// Every flake repeats over a stretch of its own, so no two ever line up again and any window size is already full.
const flakes = Array.from({ length: 72 }, () => {
  const near = random() ** 1.7, w = random(1000, 1600), h = random(800, 1200)
  return {
    art: near < .5 ? 0 : near < .82 ? 1 : 2, near, alpha: random(.08, .14) + near * .16,
    x: random(0, w), y: random(0, h), w, h,
    fall: random(11, 16) + near * 20, wind: random(1, 4) + near * 3,
    sway: random(4, 8) + near * 9, pace: random(.35, .75), phase: random(0, 7),
  }
})

let w, h, px, art, at = [0, 0], t = 0, last, frame

const scale = () => Math.min(devicePixelRatio || 1, 2)
function fit() {
  px = scale(); w = innerWidth; h = innerHeight
  for (const { canvas: c } of [sky, sheet]) {
    c.width = Math.ceil(w * px); c.height = Math.ceil(h * px)
    c.style.width = c.width / px + 'px'; c.style.height = c.height / px + 'px'
  }
  const cell = Math.round(1.8 * px) // whole screen pixels keep them crisp
  art = CRYSTALS.map(rows => {
    const c = document.createElement('canvas'), g = c.getContext('2d')
    c.width = c.height = rows.length * cell
    g.fillStyle = '#faf9f6'
    rows.forEach((row, y) => [...row].forEach((on, x) => { if (on === '#') g.fillRect(x * cell, y * cell, cell, cell) }))
    return c
  })
  draw()
}

const wrap = (v, size) => ((v % size) + size) % size - EDGE

function paint(g) {
  g.clearRect(0, 0, g.canvas.width, g.canvas.height)
  for (const f of flakes) {
    const a = t * f.pace + f.phase, depth = .04 + f.near * .12
    const x = wrap(f.x + f.wind * t + f.sway * (Math.sin(a) + .35 * Math.sin(a * 2.3)) + at[0] * depth, f.w)
    const y = wrap(f.y + f.fall * t + at[1] * depth, f.h)
    g.globalAlpha = f.alpha
    for (let i = x; i < w; i += f.w) for (let j = y; j < h; j += f.h) g.drawImage(art[f.art], i * px, j * px)
  }
}
/** Only what can be seen, unless nothing will come along to paint the other one later. */
function draw() {
  if (px !== scale()) return fit() // moved to another screen, which need not count as a resize
  if (!frame || !document.body.classList.contains('chatting')) paint(sky)
  if (!frame || !chat.hidden) paint(sheet)
}

function step(now) {
  t += Math.min(now - (last ?? now), 50) / 1000 // after a pause it carries on from where it was
  last = now
  frame = requestAnimationFrame(step)
  draw()
}
function wake() {
  cancelAnimationFrame(frame)
  frame = last = undefined
  if (still.matches) draw()
  else if (!document.hidden) frame = requestAnimationFrame(step)
}

export function drift(x, y) { at = [x, y]; if (!frame) draw() }

fit()
wake()
addEventListener('resize', fit)
document.addEventListener('visibilitychange', wake)
still.addEventListener('change', wake)
