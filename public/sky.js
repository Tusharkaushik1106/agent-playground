// The dust behind the canvas: two layers of faint specks that slide at different depths as you pan.
const sky = document.querySelector('#sky'), TILE = 720
const layers = [{ depth: .06, count: 95, size: [.5, 1], alpha: .28 }, { depth: .14, count: 34, size: [.8, 1.7], alpha: .42 }]

let seed = 7
const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) // the same sky every time

function paint(layer) {
  const c = layer.canvas ||= sky.appendChild(document.createElement('canvas')), px = Math.min(devicePixelRatio || 1, 2)
  layer.specks ||= Array.from({ length: layer.count }, () => [random() * TILE, random() * TILE, layer.size[0] + random() * (layer.size[1] - layer.size[0]), layer.alpha * (.35 + random() * .65)])
  const w = innerWidth + TILE, h = innerHeight + TILE, g = c.getContext('2d')
  c.width = w * px; c.height = h * px
  c.style.width = w + 'px'; c.style.height = h + 'px'
  g.scale(px, px)
  for (let ox = 0; ox < w; ox += TILE) for (let oy = 0; oy < h; oy += TILE) for (const [x, y, r, a] of layer.specks) {
    g.fillStyle = `rgb(250 249 246 / ${a})`
    g.beginPath(); g.arc(ox + x, oy + y, r / 2 + .15, 0, 7); g.fill()
  }
}

let at = [0, 0]
export function drift(x, y) {
  at = [x, y]
  const wrap = v => ((v % TILE) + TILE) % TILE - TILE
  for (const l of layers) if (l.canvas) l.canvas.style.transform = `translate(${wrap(x * l.depth)}px, ${wrap(y * l.depth)}px)`
}

const all = () => { layers.forEach(paint); drift(...at) }
all()
let later
addEventListener('resize', () => { clearTimeout(later); later = setTimeout(all, 150) })
