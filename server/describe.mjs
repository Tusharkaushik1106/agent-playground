// Turns a raw tool call into the short line people read in the chat and under an agent.
import path from 'node:path'

const base = p => (p ? path.basename(String(p).replace(/[\\/]+$/, '')) : 'a file')
const clip = (s, n = 90) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s }

/** { now: shown while running, title: shown in the chat, detail: opened on click } */
export function describeClaudeTool(name, input = {}) {
  switch (name) {
    case 'Read': return { now: `Reading ${base(input.file_path)}`, title: `Read ${base(input.file_path)}`, detail: input.file_path }
    case 'Write': return { now: `Writing ${base(input.file_path)}`, title: `Write ${base(input.file_path)}`, detail: input.content, path: input.file_path }
    case 'Edit': return { now: `Editing ${base(input.file_path)}`, title: `Edit ${base(input.file_path)}`, diff: { old: input.old_string || '', new: input.new_string || '' }, path: input.file_path }
    case 'NotebookEdit': return { now: `Editing ${base(input.notebook_path)}`, title: `Edit ${base(input.notebook_path)}`, detail: input.new_source }
    case 'Bash': case 'PowerShell': return { now: clip(input.description || 'Running a command', 48), title: clip(input.description || input.command), detail: input.command }
    case 'Glob': return { now: 'Looking for files', title: `Find ${clip(input.pattern, 60)}` }
    case 'Grep': return { now: 'Searching the code', title: `Search for ${clip(input.pattern, 60)}` }
    case 'WebSearch': return { now: 'Searching the web', title: `Search the web for ${clip(input.query, 60)}` }
    case 'WebFetch': return { now: 'Reading a web page', title: `Read ${clip(input.url, 70)}` }
    case 'Agent': case 'Task': return { now: 'Working with its agents', title: clip(input.description || 'Agent'), detail: input.prompt }
    case 'TodoWrite': case 'TaskCreate': case 'TaskUpdate': case 'TaskList': return { now: 'Planning', title: 'Update the plan', quiet: true }
    case 'ToolSearch': return { now: 'Getting its tools ready', title: 'Load tools', quiet: true }
    case 'Skill': return { now: `Using ${input.skill || 'a skill'}`, title: `Use the ${input.skill || ''} skill` }
    case 'AskUserQuestion': return { now: 'Asking you something', title: 'Ask a question', quiet: true }
    case 'ExitPlanMode': return { now: 'Showing you its plan', title: 'Propose a plan', quiet: true }
    case 'EnterPlanMode': return { now: 'Planning', title: 'Start planning', quiet: true }
    case 'mcp__canvas__list_agents': return { now: 'Looking over the canvas', title: 'Look over the canvas' }
    case 'mcp__canvas__read_agent': return { now: 'Reading an agent’s work', title: 'Read an agent’s work' }
    case 'mcp__canvas__message_agent': return { now: 'Messaging an agent', title: 'Message an agent', detail: input.message }
    case 'mcp__canvas__start_agent': return { now: 'Starting an agent', title: `Start ${input.name || 'an agent'}`, detail: input.task }
    case 'mcp__canvas__pass_context': return { now: 'Connecting a thread', title: 'Connect a thread' }
    case 'mcp__canvas__stop_agent': return { now: 'Stopping an agent', title: 'Stop an agent' }
  }
  const mcp = /^mcp__(.+?)__(.+)$/.exec(name)
  const label = (mcp ? mcp[2] : name).replace(/[_-]+/g, ' ')
  return { now: `Using ${clip(label, 40)}`, title: clip(label), detail: JSON.stringify(input, null, 2) }
}

/** Unwrap `powershell.exe -Command '…'` so people see exactly the command that will run. */
export function plainCommand(cmd = '') {
  const m = /^(?:"[^"]*"|\S+)\s+(?:-(?:NoProfile|NonInteractive|NoLogo|l|i)\s+)*(?:-Command|-c|-lc|\/c)\s+([\s\S]+)$/i.exec(cmd)
  if (!m || !/(powershell|pwsh|cmd|bash|zsh|sh)(\.exe)?"?\s/i.test(cmd)) return cmd.trim()
  // The script may be written as several quoted pieces joined together: 'a'"'b'"'c'
  const rest = m[1].trim()
  let out = '', at = 0
  const piece = /'([^']*)'|"((?:[^"\\]|\\[\s\S])*)"/y
  while (at < rest.length) {
    piece.lastIndex = at
    const p = piece.exec(rest)
    if (!p) return rest // not fully quoted: show it untouched
    out += p[1] ?? p[2].replace(/\\(["\\$`])/g, '$1')
    at = piece.lastIndex
  }
  return out
}

export function describeCodexItem(it) {
  switch (it.type) {
    case 'commandExecution': {
      const cmd = plainCommand(it.command)
      const a = it.commandActions?.length === 1 ? it.commandActions[0] : null
      if (a?.type === 'read') return { now: `Reading ${a.name}`, title: `Read ${a.name}`, detail: cmd }
      if (a?.type === 'search') return { now: 'Searching the code', title: `Search for ${clip(a.query || cmd, 60)}`, detail: cmd }
      if (a?.type === 'listFiles') return { now: 'Looking at files', title: 'List files', detail: cmd }
      return { now: 'Running a command', title: clip(cmd), detail: cmd }
    }
    case 'fileChange': {
      const n = it.changes?.length || 0
      const one = n === 1 ? base(it.changes[0].path) : `${n} files`
      return { now: `Editing ${one}`, title: `Edit ${one}`, paths: (it.changes || []).map(c => c.path), patch: (it.changes || []).map(c => (n > 1 ? `${c.path}\n` : '') + c.diff).join('\n') }
    }
    case 'mcpToolCall': return { now: `Using ${it.tool}`, title: `${it.tool} (${it.server})`, detail: JSON.stringify(it.arguments, null, 2) }
    case 'dynamicToolCall': return { now: `Using ${it.tool}`, title: it.tool, detail: JSON.stringify(it.arguments, null, 2) }
    case 'webSearch': return { now: 'Searching the web', title: it.query ? `Search the web for ${clip(it.query, 60)}` : 'Search the web' }
    case 'imageView': return { now: 'Looking at an image', title: `Look at ${base(it.path)}` }
    case 'imageGeneration': return { now: 'Making an image', title: 'Make an image' }
    case 'contextCompaction': return { now: 'Summarizing the conversation', title: 'Summarize the conversation' }
  }
  return null
}
