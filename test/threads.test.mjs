import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

process.env.PLAYGROUND_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'playground-threads-'))
const { Store } = await import('../server/store.mjs')
const { Threads } = await import('../server/threads.mjs')

function setUp() {
  const store = new Store(), sent = [], driver = { copy: async () => 'copied-session', close() {} }
  const threads = new Threads(store, { claude: driver, codex: driver }, { send: (a, text) => sent.push({ a, text }) }, () => {})
  const from = store.add({ kind: 'claude', name: 'First', folder: os.tmpdir(), sessionId: 's1' })
  store.item(from, { type: 'user', text: 'The word is pelican' })
  store.item(from, { type: 'text', text: 'Noted.' })
  return { store, threads, sent, from }
}

test('a new agent gets an exact copy and no message is sent', async () => {
  const { store, threads, sent, from } = setUp(), to = store.add({ kind: 'claude', name: 'Second', folder: os.tmpdir() })
  assert.equal((await threads.connect(from, to)).state, 'copied')
  assert.equal(to.sessionId, 'copied-session')
  assert.equal(to.items.filter(i => i.type === 'user').length, 1)
  assert.equal(sent.length, 0)
})

test('an agent that has been talking is handed the conversation, then only what is new', async () => {
  const { store, threads, sent, from } = setUp(), to = store.add({ kind: 'codex', name: 'Second', folder: os.tmpdir() })
  store.item(to, { type: 'user', text: 'A thread is coming' })
  assert.equal((await threads.connect(from, to)).state, 'told')
  assert.match(sent[0].text, /pelican/)
  await assert.rejects(threads.connect(from, to), /anything new/)
  store.item(from, { type: 'text', text: 'Now it is walrus' })
  await threads.connect(from, to)
  assert.match(sent[1].text, /walrus/)
  assert.doesNotMatch(sent[1].text, /pelican/)
})

test('a thread from a busy agent waits', async () => {
  const { store, threads, from } = setUp(), to = store.add({ kind: 'claude', name: 'Second', folder: os.tmpdir() })
  store.patch(from, { status: 'working' })
  assert.equal((await threads.connect(from, to)).state, 'waiting')
  store.patch(from, { status: 'idle' })
  await new Promise(r => setTimeout(r, 700))
  assert.equal(to.threads[0].state, 'done')
})
