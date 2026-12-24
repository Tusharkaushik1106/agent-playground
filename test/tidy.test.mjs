// Replies are drawn while they are still being written. Half-written marks must never show.
import test from 'node:test'
import assert from 'node:assert/strict'
import { tidy } from '../public/tidy.js'

test('bold and code are closed while half written, with no space before the closing marks', () => {
  assert.equal(tidy('This is **bo'), 'This is **bo**')
  assert.equal(tidy('This is **bold '), 'This is **bold**')
  assert.equal(tidy('Run `npm te'), 'Run `npm te`')
})

test('marks that have only just begun are held back', () => {
  assert.equal(tidy('This is **'), 'This is ')
  assert.equal(tidy('See [the guide](https://exa'), 'See the guide')
})

test('finished text and open code blocks are left alone', () => {
  assert.equal(tidy('All **done** with `it`.'), 'All **done** with `it`.')
  assert.equal(tidy('```js\nconst a = `x'), '```js\nconst a = `x')
})

test('only the paragraph being written is touched', () => {
  assert.equal(tidy('A stray ** here.\n\nNow **bo'), 'A stray ** here.\n\nNow **bo**')
})
