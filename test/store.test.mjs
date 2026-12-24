import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

process.env.PLAYGROUND_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'playground-store-'))
const { Store, brief, tidyName, CONTEXT_LIMIT } = await import('../server/store.mjs')

test('brief keeps the first line of real words and cuts between words', () => {
  assert.equal(brief('```js\ncode\n```\n## Fixed the **login** bug'), 'Fixed the login bug')
  assert.equal(brief('one two three four', 11), 'one two…')
  assert.equal(brief(''), '')
})

test('tidyName accepts a short name and refuses an essay', () => {
  assert.equal(tidyName('"cart review."\nmore'), 'Cart review')
  assert.equal(tidyName('This is a very long answer that is not a name at all'), '')
})

test('a canvas survives a restart, and nothing is left looking busy', () => {
  const store = new Store()
  store.load()
  const a = store.add({ name: 'A', status: 'working' })
  store.item(a, { type: 'tool', status: 'running', title: 'Read x' })
  store.flush()
  const again = new Store()
  again.load()
  assert.equal(again.get(a.id).status, 'idle')
  assert.equal(again.get(a.id).items[0].status, 'stopped')
})

test('context is measured against the smaller of 700k and the model’s own window', () => {
  const store = new Store(), a = store.add({ name: 'A' })
  store.context(a, 1000, 2_000_000)
  assert.equal(a.context.limit, CONTEXT_LIMIT)
  store.context(a, 1000, 475_000)
  assert.equal(a.context.limit, 475_000)
  store.flush()
})
