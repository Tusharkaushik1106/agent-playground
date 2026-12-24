// The line to the desktop app this server runs inside. In a plain browser there is none, and nothing here does anything.
const port = process.parentPort
export const inApp = !!port

const handlers = {}, waiting = new Map()
let n = 0
port?.on('message', ({ data: m }) => {
  if (m.reply) { waiting.get(m.reply)?.(m.result); waiting.delete(m.reply) } else handlers[m.do]?.(m)
})

export const tell = (what, args = {}) => port?.postMessage({ do: what, ...args })
export const hear = (what, fn) => { handlers[what] = fn }
export const ask = (what, args = {}) => new Promise(done => { waiting.set(++n, done); port.postMessage({ do: what, ask: n, ...args }) })
