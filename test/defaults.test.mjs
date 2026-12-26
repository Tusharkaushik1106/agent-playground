import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const DATA = process.env.PLAYGROUND_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'playground-defaults-'))
const { Store, carried } = await import('../server/store.mjs')
const { ClaudeDriver, Asks } = await import('../server/claude.mjs')
const { modelName, findModel, withModel } = await import('../public/models.js')

const set = ({ model, effort, mode }) => [model, effort, mode]
const START = ['claude-opus-5-6', 'high', 'auto'], PLAIN = ['', '', 'default']

test('a new Claude chat starts on Opus 5.6, High and Auto, main agent or not', () => {
  const store = new Store()
  assert.deepEqual(set(store.add({ kind: 'claude' })), START)
  assert.deepEqual(set(store.add({ kind: 'claude', main: true })), START)
})

test('Codex and subagents start plain', () => {
  const store = new Store(), a = store.add({ kind: 'claude' })
  assert.deepEqual(set(store.add({ kind: 'codex' })), PLAIN)
  assert.deepEqual(set(store.add({ kind: 'codex', sub: true, parent: a.id })), PLAIN)
  assert.deepEqual(set(store.add({ kind: 'claude', sub: true, parent: a.id })), PLAIN)
})

test('what you choose wins, and survives a restart', () => {
  const store = new Store()
  assert.deepEqual(set(store.add({ model: 'sonnet', effort: 'low', mode: 'plan' })), ['sonnet', 'low', 'plan'])
  const a = store.add({ kind: 'claude' })
  store.patch(a, { model: '', effort: '', mode: 'default' })
  store.flush()
  const again = new Store()
  again.load()
  assert.deepEqual(set(again.get(a.id)), PLAIN)
})

test('chats saved before are left as they are', () => {
  const old = { id: 'old', kind: 'claude', name: 'Old', folder: '', mode: 'default', model: '', effort: '', status: 'idle', items: [] }
  fs.writeFileSync(path.join(DATA, 'canvas.json'), JSON.stringify({ settings: {}, agents: [old] }))
  const store = new Store()
  store.load()
  assert.deepEqual(store.get('old'), old)
})

test('a chat that carries on from another keeps its choices, and gets the defaults for what was never chosen', () => {
  const store = new Store(), next = from => { const b = store.add({ kind: 'claude' }); store.patch(b, carried(from)); return set(b) }
  assert.deepEqual(next({ model: '', effort: '', mode: 'default' }), START) // from before there were defaults
  assert.deepEqual(next({ model: 'sonnet', effort: '', mode: 'plan' }), ['sonnet', 'high', 'plan'])
  const asks = store.add({ kind: 'claude' })
  store.patch(asks, { model: '', mode: 'default' })
  assert.deepEqual(next(asks), ['', 'high', 'default']) // here “Ask first” was a choice
  store.flush()
})

test('where Auto is turned off, the chat says so and shows what really applies', () => {
  const store = new Store(), driver = new ClaudeDriver(store, new Asks(store), {}), a = store.add({ kind: 'claude' })
  const init = permissionMode => driver.message({ a }, { type: 'system', subtype: 'init', session_id: 's', permissionMode })
  init('auto'); init('plan')
  assert.equal(a.mode, 'auto')
  assert.equal(a.items.length, 0)
  init('default'); init('default')
  assert.equal(a.mode, 'default')
  assert.equal(a.items.length, 1)
  store.flush()
})

test('approving a plan returns to Auto, unless you had chosen to plan', async () => {
  const store = new Store(), asks = new Asks(store), driver = new ClaudeDriver(store, asks, {})
  for (const [mode, after] of [['auto', 'auto'], ['plan', 'acceptEdits']]) {
    const a = store.add({ kind: 'claude', mode }), done = driver.permission({ a, subs: new Map() }, 'ExitPlanMode', { plan: 'Do it' }, {})
    asks.answer(a.items[0].askId, { choice: 'allow' })
    assert.equal((await done).updatedPermissions[0].mode, after)
    assert.equal(a.mode, after)
  }
  store.flush()
})

test('the model in use has its proper name and entry, listed or not', () => {
  const id = 'claude-opus-5-6', name = list => findModel(withModel(list, id), id).name
  const usual = { id: 'default', real: id, name: 'Default (recommended)' }
  assert.equal(name([]), 'Opus 5.6') // before the list loads
  assert.equal(name([usual, { id: 'opus', real: 'claude-opus-5-5', name: 'Opus 5.5' }]), 'Opus 5.6')
  const listed = [usual, { id: 'opus', real: id, name: 'Opus 5.6' }]
  assert.equal(findModel(withModel(listed, id), id).id, 'opus')
  assert.equal(withModel(listed, id).length, 2)
  assert.equal(findModel(listed, '').id, 'default')
  assert.equal(modelName('claude-haiku-4-5-20251001'), 'Haiku 4.5')
  assert.equal(modelName('claude-sonnet-5'), 'Sonnet 5')
  assert.equal(modelName('gpt-6.3-astra'), 'gpt-6.3-astra')
})

test('Opus 5.6 is offered when only the recommended choice leads to it', async () => {
  let list
  const driver = new ClaudeDriver(new Store(), null, { models: (_, l) => { list = l } })
  const m = (value, resolvedModel, displayName) => ({ value, resolvedModel, displayName, supportedEffortLevels: ['high'] })
  await driver.learnModels({ q: { supportedModels: async () => [m('default', 'claude-opus-5-6', 'Default (recommended)'), m('opus', 'claude-opus-5-5', 'Opus 5.5')] } })
  assert.deepEqual(list.map(x => x.id), ['default', 'claude-opus-5-6', 'opus'])
  // Claude Code lists a model it doesn't know under its bare id, while a session uses it.
  await driver.learnModels({ q: { supportedModels: async () => [{ ...m('opus', 'claude-opus-5-5', 'Opus'), description: 'Opus 5.5 · For complex work · $4/$20 per Mtok' }, m('claude-opus-5-6', 'claude-opus-5-6', 'claude-opus-5-6')] } })
  assert.deepEqual(list.map(x => x.name), ['Opus 5.6', 'Opus'])
  assert.equal(list[0].note, 'For complex work')
})
