// Shows what agents make: pages, images, documents and videos from their folders.
// It runs on its own port so that a page an agent wrote is a stranger to the playground:
// browsers keep the two apart, and the playground's connection refuses anyone but itself.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { randomBytes } from 'node:crypto'

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.pdf': 'application/pdf', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.csv': 'text/plain; charset=utf-8',
}
const token = randomBytes(16).toString('hex') // changes every start, so other pages can't guess an address

/** `file` as a path inside `folder`, or null if it points anywhere else or at something hidden. */
export function inside(folder, file) {
  const root = path.resolve(folder), full = path.resolve(root, file), rel = path.relative(root, full)
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || rel.split(path.sep).some(p => p.startsWith('.'))) return null
  try {
    const real = path.relative(fs.realpathSync(root), fs.realpathSync(full))
    if (real.startsWith('..') || path.isAbsolute(real)) return null
  } catch { return null }
  return { full, rel }
}

export function startPreviews(port, store) {
  const host = `localhost:${port}`
  const server = http.createServer((req, res) => {
    const no = code => { res.writeHead(code); res.end() }
    if (req.headers.host !== host) return no(403)
    let parts
    try { parts = decodeURIComponent(new URL(req.url, `http://${host}`).pathname).split('/').slice(1) } catch { return no(400) }
    const [key, id, ...rest] = parts, a = key === token && store.get(id)
    const hit = a && inside(a.folder, rest.join('/'))
    if (!hit) return no(404)
    fs.stat(hit.full, (err, st) => {
      if (err || !st.isFile()) return no(404)
      const head = { 'content-type': TYPES[path.extname(hit.full).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'accept-ranges': 'bytes', 'referrer-policy': 'no-referrer', 'cross-origin-resource-policy': 'same-origin' }
      // Video players ask for pieces of a file
      const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '')
      if (r && (r[1] || r[2])) {
        const from = r[1] ? +r[1] : Math.max(0, st.size - +r[2]), to = r[1] && r[2] ? Math.min(+r[2], st.size - 1) : st.size - 1
        if (from > to) return no(416)
        res.writeHead(206, { ...head, 'content-range': `bytes ${from}-${to}/${st.size}`, 'content-length': to - from + 1 })
        return fs.createReadStream(hit.full, { start: from, end: to }).pipe(res)
      }
      res.writeHead(200, { ...head, 'content-length': st.size })
      fs.createReadStream(hit.full).pipe(res)
    })
  })
  server.on('error', err => console.error('Previews are off:', err.message))
  server.listen(port, '127.0.0.1')
  return {
    url(a, file) {
      const hit = inside(a.folder, file)
      if (!hit || !fs.existsSync(hit.full)) throw new Error('That file isn’t in the agent’s folder any more.')
      return `http://${host}/${token}/${a.id}/${hit.rel.split(path.sep).map(encodeURIComponent).join('/')}`
    },
  }
}

/** Many sites forbid being shown inside another app. Ask first, so the panel never opens onto a blank page. */
export async function canEmbed(address) {
  const url = new URL(address)
  if (!/^https?:$/.test(url.protocol)) return false
  if (['localhost', '127.0.0.1'].includes(url.hostname)) return true
  if (url.protocol === 'http:') return false
  try {
    const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(7000) })
    res.body?.cancel()
    const csp = /frame-ancestors([^;]*)/i.exec(res.headers.get('content-security-policy') || '')
    return !res.headers.get('x-frame-options') && (!csp || /(^|\s)\*(\s|$)/.test(csp[1]))
  } catch { return true } // let the browser show its own error
}
