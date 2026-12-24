import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'playground-safety-'))
process.env.PLAYGROUND_DATA = path.join(root, 'data')
process.env.ANTHROPIC_API_KEY = 'test-value'
process.env.ELECTRON_RUN_AS_NODE = '1'
const { inside } = await import('../server/preview.mjs')
const { agentEnv } = await import('../server/env.mjs')
const { plainCommand } = await import('../server/describe.mjs')

test('previews never leave the agent’s folder or show hidden files', () => {
  const folder = path.join(root, 'work')
  fs.mkdirSync(folder)
  for (const f of ['page.html', '.env']) fs.writeFileSync(path.join(folder, f), 'x')
  fs.writeFileSync(path.join(root, 'secret.txt'), 'x')
  assert.ok(inside(folder, 'page.html'))
  assert.equal(inside(folder, '../secret.txt'), null)
  assert.equal(inside(folder, '.env'), null)
  assert.equal(inside(folder, path.join(root, 'secret.txt')), null)
})

test('agents stay on the signed-in plan unless keys are asked for', () => {
  assert.equal(agentEnv(false).ANTHROPIC_API_KEY, undefined)
  assert.equal(agentEnv(true).ANTHROPIC_API_KEY, 'test-value')
  assert.equal(agentEnv(true).ELECTRON_RUN_AS_NODE, undefined)
})

test('people see the command that will really run', () => {
  assert.equal(plainCommand(`powershell.exe -NoProfile -Command 'npm test'`), 'npm test')
  assert.equal(plainCommand('npm test'), 'npm test')
})
