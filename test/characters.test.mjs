import test from 'node:test'
import assert from 'node:assert/strict'
import { LOOKS, ACTS, pick, mood, sprite } from '../public/sprites.js'

test('every outfit draws', () => {
  for (const look of Object.keys(LOOKS)) assert.match(sprite('claude', look), /^<svg class="sprite wearer"[\s\S]+<\/svg>$/)
  assert.match(sprite('codex'), /class="glyph cursor"/)
})

test('acts are never repeated back to back, and Codex only gets ones it can do', () => {
  for (const set of ['think', 'read', 'make', 'run', 'wait', 'cheer', 'idle']) {
    let last
    for (let i = 0; i < 60; i++) { const act = pick(set, { last }); assert.notEqual(act, last); last = act }
    const codex = pick(set, { codex: true })
    assert.ok(codex === 'rest' || ACTS[codex].any)
  }
})

test('what an agent is doing decides how it acts', () => {
  const now = Date.now(), at = { statusAt: now }
  assert.equal(mood({ ...at, status: 'waiting' }, now), 'wait')
  assert.equal(mood({ ...at, status: 'working', activity: 'Reading cart.js' }, now), 'read')
  assert.equal(mood({ ...at, status: 'working', activity: 'Editing cart.js' }, now), 'make')
  assert.equal(mood({ status: 'idle', statusAt: now - 20 * 60e3 }, now), 'sleep')
})
