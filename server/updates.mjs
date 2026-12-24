// Notices when a newer Claude Code or Codex can be installed, the same way each was installed here.
import { execFile, spawn } from 'node:child_process'
import path from 'node:path'
import { agentEnv, findClaude, findCodex } from './env.mjs'

const run = (cmd, args) => new Promise(done => execFile(cmd, args, { env: agentEnv(), timeout: 30000, windowsHide: true }, (_, out) => done(String(out))))
const version = s => /\d+\.\d+\.\d+/.exec(s)?.[0]
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false }
const published = async name => { const r = await fetch(`https://registry.npmjs.org/${name}/latest`, { signal: AbortSignal.timeout(15000) }); return r.ok ? version((await r.json()).version) : null }

async function claude() {
  const exe = findClaude()
  if (!exe) return null
  const base = { id: 'claude', name: 'Claude Code' }
  if (/[\\/]WinGet[\\/]/i.test(exe)) { // winget says both what is installed and what it can offer
    const found = /(\d+\.\d+\.\d+)\s+(\d+\.\d+\.\d+)\s+winget/.exec(await run('winget', ['list', '--id', 'Anthropic.ClaudeCode', '-e', '--disable-interactivity']))
    return found && { ...base, current: found[1], latest: found[2], command: 'winget upgrade --id Anthropic.ClaudeCode -e' }
  }
  return { ...base, current: version(await run(exe, ['--version'])), latest: await published('@anthropic-ai/claude-code'), command: 'claude update' }
}

async function codex() {
  const c = findCodex()
  if (!c) return null
  return { id: 'codex', name: 'Codex', current: version(await run(c.cmd, [...c.args, '--version'])), latest: await published('@openai/codex'), command: 'npm install -g @openai/codex@latest' }
}

/** Anything that can be updated. Offline, or no answer, counts as nothing to report. */
export async function findUpdates() {
  const all = await Promise.all([claude, codex].map(f => f().catch(() => null)))
  return all.filter(u => u?.current && u.latest && newer(u.latest, u.current))
}

/** Install in a window you can watch. `command` is always one of the fixed ones above. */
export function install(u) {
  spawn('cmd.exe', ['/d', '/c', `start "Update ${u.name}" cmd /k "${u.command}"`], { cwd: path.parse(process.cwd()).root, env: agentEnv(), windowsVerbatimArguments: true, detached: true, stdio: 'ignore', windowsHide: true }).unref()
}
