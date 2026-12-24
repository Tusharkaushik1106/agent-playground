// Finds the Claude Code and Codex installs already on this computer and checks who is signed in.
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

const win = process.platform === 'win32'

/**
 * What agents are started with. Someone signed in to a Claude or ChatGPT plan stays on it: an API key left in the
 * environment would otherwise quietly switch them to pay-per-use billing. Without a plan, or with
 * PLAYGROUND_USE_API_KEY=1, keys are passed on. Claude Code's own session variables would make an agent think it
 * is nested inside another one, and Electron's belong to this app, so those are always left out.
 */
const KEYS = /^(ANTHROPIC_|OPENAI_API_KEY$|CODEX_API_KEY$)/i
let useKeys = process.env.PLAYGROUND_USE_API_KEY === '1'
export function agentEnv(keys = useKeys) {
  const env = {}
  for (const [k, v] of Object.entries(process.env)) {
    if (/^(CLAUDECODE$|CLAUDE_CODE_|CLAUDE_AGENT_|ELECTRON_|PLAYGROUND_)/i.test(k) || (!keys && KEYS.test(k))) continue
    env[k] = v
  }
  return env
}

function onPath(name) {
  const exts = win ? ['.exe', '.cmd', ''] : ['']
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    for (const ext of exts) {
      const file = path.join(dir, name + ext)
      try { if (dir && fs.statSync(file).isFile()) return fs.realpathSync(file) } catch {}
    }
  }
  return null
}

export function findClaude() {
  const local = path.join(os.homedir(), '.local', 'bin', win ? 'claude.exe' : 'claude')
  const hit = onPath('claude')
  if (hit && !/\.cmd$/i.test(hit)) return hit
  return fs.existsSync(local) ? local : null
}

/** Returns { cmd, args } so Codex can be started without going through a shell. */
export function findCodex() {
  const hit = onPath('codex')
  if (!hit) return null
  if (/\.(cmd|ps1)$/i.test(hit) || (win && !/\.exe$/i.test(hit))) {
    const home = path.join(path.dirname(hit), 'node_modules', '@openai', 'codex')
    // The program itself, rather than the script that would start it, saves a process and needs no Node.
    const inner = path.join(home, 'node_modules', '@openai', `codex-win32-${process.arch}`, 'vendor')
    const exe = fs.existsSync(inner) && fs.readdirSync(inner).map(d => path.join(inner, d, 'bin', 'codex.exe')).find(f => fs.existsSync(f))
    if (exe) return { cmd: exe, args: [] }
    const js = path.join(home, 'bin', 'codex.js'), node = process.versions.electron ? onPath('node') : process.execPath
    return node && fs.existsSync(js) ? { cmd: node, args: [js] } : null
  }
  if (/\.js$/i.test(hit)) return { cmd: process.versions.electron ? onPath('node') || 'node' : process.execPath, args: [hit] }
  return { cmd: hit, args: [] }
}

const run = (cmd, args) => new Promise(done =>
  execFile(cmd, args, { env: agentEnv(), timeout: 15000, windowsHide: true }, (err, out, errOut) => done({ err, out: String(out) + String(errOut) })))

export async function checkClaude() {
  const exe = findClaude()
  if (!exe) return { ok: false, label: 'Claude Code isn’t installed', help: 'Install Claude Code, then reopen this window.' }
  const { out } = await run(exe, ['auth', 'status'])
  const key = !!process.env.ANTHROPIC_API_KEY || !!process.env.ANTHROPIC_AUTH_TOKEN
  try {
    const s = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1))
    if (s.loggedIn) {
      const plan = s.subscriptionType ? s.subscriptionType[0].toUpperCase() + s.subscriptionType.slice(1) : ''
      return { ok: true, label: plan ? `Claude ${plan}` : 'Signed in' }
    }
  } catch {}
  if (key) { useKeys = true; return { ok: true, label: 'API key' } }
  return { ok: false, label: 'Not signed in', help: 'Run “claude auth login” in a terminal, then try again.' }
}

export async function checkCodex() {
  const c = findCodex()
  if (!c) return { ok: false, label: 'Codex isn’t installed', help: 'Run “npm i -g @openai/codex” in a terminal, then reopen this window.' }
  const { out } = await run(c.cmd, [...c.args, 'login', 'status'])
  if (/logged in/i.test(out) && !/not logged in/i.test(out)) return { ok: true, label: /chatgpt/i.test(out) ? 'ChatGPT plan' : 'Signed in' }
  return { ok: false, label: 'Not signed in', help: 'Run “codex login” in a terminal, then try again.' }
}
