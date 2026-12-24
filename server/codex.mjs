// Runs Codex agents through one `codex app-server` process, the same interface Codex's own apps use.
import { spawn } from 'node:child_process'
import readline from 'node:readline'
import { agentEnv, findCodex } from './env.mjs'
import { describeCodexItem, plainCommand } from './describe.mjs'
import { brief, NAMING } from './store.mjs'
import { openTerminal } from './files.mjs'

const clip = (s, n = 6000) => (s && s.length > n ? s.slice(0, n) + `\n… ${s.length - n} more characters` : s || '')

/** The same choices as Claude, in Codex's own terms. The sandbox is what holds; asking is how it gets past it. */
function access(mode, folder) {
  if (mode === 'acceptEdits') return {
    approvalPolicy: 'on-request',
    sandboxPolicy: { type: 'workspaceWrite', writableRoots: [folder], networkAccess: false, excludeTmpdirEnvVar: false, excludeSlashTmp: false },
  }
  return { approvalPolicy: mode === 'plan' ? 'never' : 'on-request', sandboxPolicy: { type: 'readOnly', networkAccess: false } }
}

export class CodexDriver {
  naming = new Map() // throwaway naming threads: id -> { text, done }
  threads = new Map() // Codex thread id -> { a, items, turn }
  waiting = new Map()
  nextId = 0

  constructor(store, asks, hooks) { this.store = store; this.asks = asks; this.hooks = hooks }

  // ── Connection ─────────────────────────────────────────────────────────

  connect() {
    return (this.ready ||= this.boot().catch(err => { this.ready = null; throw err }))
  }

  async boot() {
    const c = findCodex()
    if (!c) throw new Error('Codex isn’t installed on this computer.')
    const p = spawn(c.cmd, [...c.args, 'app-server'], { env: agentEnv(), stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
    this.proc = p
    let err = ''
    p.stderr.on('data', d => { err = (err + d).slice(-2000) })
    p.stdin.on('error', () => {})
    p.on('error', e => this.lost(p, e.message))
    p.on('exit', () => this.lost(p, err.trim()))
    readline.createInterface({ input: p.stdout }).on('line', line => {
      let m
      try { m = JSON.parse(line) } catch { return }
      if (m.method && m.id !== undefined) this.serverRequest(m).catch(e => this.write({ id: m.id, error: { code: -32000, message: e.message } }))
      else if (m.method) this.notification(m.method, m.params || {})
      else {
        const w = this.waiting.get(m.id)
        this.waiting.delete(m.id)
        m.error ? w?.reject(new Error(m.error.message)) : w?.resolve(m.result)
      }
    })
    await this.call('initialize', {
      clientInfo: { name: 'agent-playground', title: 'Agent Playground', version: '0.1.0' },
      capabilities: { experimentalApi: true, requestAttestation: false },
    })
    this.write({ method: 'initialized' })
    this.call('model/list', {}).then(r =>
      this.hooks.models('codex', r.data.filter(m => !m.hidden).map((m, i) => ({ id: m.id, name: m.displayName, note: m.description, efforts: m.supportedReasoningEfforts.map(e => e.reasoningEffort), older: i > 4 })))).catch(() => {})
  }

  write(m) { this.proc?.stdin.write(JSON.stringify(m) + '\n') }

  call(method, params) {
    const id = ++this.nextId
    return new Promise((resolve, reject) => { this.waiting.set(id, { resolve, reject }); this.write({ id, method, params }) })
  }

  lost(p, why) {
    if (this.proc !== p) return
    this.proc = null
    this.ready = null
    for (const w of this.waiting.values()) w.reject(new Error(why || 'Codex closed unexpectedly.'))
    this.waiting.clear()
    for (const { a } of this.threads.values()) {
      this.asks.cancelFor(a.id)
      if (this.store.get(a.id) && (a.status === 'working' || a.status === 'waiting')) {
        if (!a.sub) this.store.item(a, { type: 'notice', tone: 'error', text: 'Codex closed unexpectedly. Send a message to continue from here.' })
        this.store.patch(a, { status: 'error', activity: 'Stopped with an error' })
      }
    }
    this.threads.clear()
  }

  closeAll() { const p = this.proc; this.proc = null; p?.stdin.end(); p?.kill() }

  // ── Things you do to an agent ──────────────────────────────────────────

  thread(a) { return this.threads.get(a.sessionId) }

  async send(a, text, images = []) {
    this.store.patch(a, { status: a.status === 'waiting' ? 'waiting' : 'working', activity: 'Thinking' })
    try {
      await this.connect()
      const model = a.model || undefined
      await this.load(a)
      const t = this.thread(a)
      const input = [
        ...images.map(i => ({ type: 'image', url: `data:${i.type};base64,${i.data}` })),
        { type: 'text', text, text_elements: [] },
      ]
      if (t.turn) {
        try { await this.call('turn/steer', { threadId: a.sessionId, input, expectedTurnId: t.turn }); return } catch { /* the turn just ended; start a new one */ }
      }
      const r = await this.call('turn/start', { threadId: a.sessionId, input, model, effort: a.effort || undefined, ...access(a.mode, a.folder) })
      t.turn = r.turn.id
    } catch (err) {
      this.store.item(a, { type: 'notice', tone: 'error', text: brief(err.message, 400) })
      this.store.patch(a, { status: 'error', activity: brief(err.message, 44), unseen: true })
    }
  }

  /** Codex names its own agents, in a temporary thread that can't touch anything. */
  async suggestName(task) {
    await this.connect()
    const { thread } = await this.call('thread/start', { ephemeral: true, approvalPolicy: 'never', sandbox: 'read-only', baseInstructions: NAMING })
    try {
      return await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('took too long')), 25000)
        this.naming.set(thread.id, { text: '', done: t => { clearTimeout(timer); resolve(t) } })
        this.call('turn/start', { threadId: thread.id, effort: 'low', input: [{ type: 'text', text: `Task:\n${task.slice(0, 1500)}`, text_elements: [] }] }).catch(reject)
      })
    } finally {
      this.naming.delete(thread.id)
      this.call('thread/unsubscribe', { threadId: thread.id }).catch(() => {})
    }
  }

  async interrupt(a) {
    const t = this.thread(a)
    this.asks.cancelFor(a.id)
    if (t?.turn) await this.call('turn/interrupt', { threadId: a.sessionId, turnId: t.turn })
  }

  /** Start this agent's thread, or pick up the one it had before the playground closed. */
  async load(a) {
    await this.connect()
    const model = a.model || undefined
    if (!a.sessionId) {
      const r = await this.call('thread/start', { cwd: a.folder, model, approvalPolicy: 'on-request', sandbox: 'read-only' })
      this.store.patch(a, { sessionId: r.thread.id })
    } else if (!this.thread(a)) await this.call('thread/resume', { threadId: a.sessionId, cwd: a.folder, model, excludeTurns: true })
    if (!this.thread(a)) this.threads.set(a.sessionId, { a, items: new Map(), turn: null })
  }

  /** A second, separate copy of an agent's conversation. Returns the new thread's id; it is loaded when first used. */
  async copy(a) {
    await this.connect()
    const { thread } = await this.call('thread/fork', { threadId: a.sessionId, cwd: a.folder, approvalPolicy: 'on-request', sandbox: 'read-only', excludeTurns: true })
    return thread.id
  }

  async freeUp(a) { await this.load(a); await this.call('thread/compact/start', { threadId: a.sessionId }) }

  refreshModels() { return this.connect() }
  setEffort() {}
  async contextAll(a) {
    if (!a.context) throw new Error('Codex reports its context once it has answered something.')
    return { total: a.context.used, max: a.context.limit, parts: [{ name: 'Conversation', tokens: a.context.used, kind: 'used' }] }
  }
  async planUsage() {
    await this.connect()
    const { rateLimits: r } = await this.call('account/rateLimits/read', {})
    const name = w => (w.windowDurationMins >= 1440 ? (w.windowDurationMins >= 10080 ? 'This week' : 'Today') : 'This session')
    return { plan: 'ChatGPT', limits: [r?.primary, r?.secondary].filter(Boolean).map(w => ({ name: name(w), used: w.usedPercent, resets: w.resetsAt ? w.resetsAt * 1000 : null })) }
  }
  async commands() { return [{ name: 'review', note: 'Review the uncommitted changes in this folder', hint: '', builtin: true }, { name: 'compact', note: 'Free up context by summarizing the conversation so far', hint: '', builtin: true }] }

  async review(a) {
    await this.load(a)
    this.store.patch(a, { status: 'working', activity: 'Reviewing' })
    const r = await this.call('review/start', { threadId: a.sessionId, target: { type: 'uncommittedChanges' }, delivery: 'inline' })
    this.thread(a).turn = r.turn.id
  }

  terminal(a) {
    const c = findCodex()
    openTerminal(c.cmd, [...c.args, ...(a.sessionId ? ['resume', a.sessionId] : [])], a.folder, agentEnv())
  }

  setMode() {} // both are read at the start of each turn
  setModel() {}

  close(a) {
    this.interrupt(a).catch(() => {})
    for (const [id, t] of this.threads) if (t.a.id === a.id || t.a.parent === a.id) this.threads.delete(id)
  }

  // ── Messages from Codex ────────────────────────────────────────────────

  notification(method, p) {
    const store = this.store
    const quick = this.naming.get(p.threadId)
    if (quick) {
      if (method === 'item/completed' && p.item.type === 'agentMessage') quick.text = p.item.text
      if (method === 'turn/completed') quick.done(quick.text)
      return
    }
    const t = this.threads.get(p.threadId)
    if (!t || !store.get(t.a.id)) return
    const { a } = t
    switch (method) {
      case 'turn/started':
        t.turn = p.turn.id
        store.patch(a, { status: 'working', activity: 'Thinking' })
        return
      case 'item/reasoning/summaryPartAdded':
        store.patch(a, { activity: 'Thinking' })
        return
      case 'item/agentMessage/delta': {
        const it = t.items.get(p.itemId)
        if (it) store.delta(a, it, p.delta)
        return
      }
      case 'thread/tokenUsage/updated':
        return store.context(a, p.tokenUsage.last.totalTokens, p.tokenUsage.modelContextWindow)
      case 'item/started': return this.item(t, p.item, false)
      case 'item/completed': return this.item(t, p.item, true)
      case 'error':
        if (!p.willRetry) store.item(a, { type: 'notice', tone: 'error', text: brief(p.error.message, 400) })
        return
      case 'turn/completed': {
        t.turn = null
        t.items.clear()
        const st = p.turn.status
        if (st === 'failed') store.patch(a, { status: 'error', activity: brief(p.turn.error?.message || 'Something went wrong', 44), unseen: true })
        else if (a.sub) store.patch(a, { status: st === 'interrupted' ? 'stopped' : 'done', activity: st === 'interrupted' ? 'Stopped' : brief(store.lastText(a), 44) })
        else {
          const stopped = st === 'interrupted'
          if (stopped) store.item(a, { type: 'notice', text: 'You stopped this.' })
          store.patch(a, { status: 'idle', activity: stopped ? 'Stopped' : brief(store.lastText(a), 44), unseen: !stopped })
        }
        if (!a.sub) this.hooks.finished(a, { stopped: st === 'interrupted', error: st === 'failed' })
        return
      }
    }
  }

  item(t, it, done) {
    const { a } = t
    const store = this.store
    if (it.type === 'agentMessage') {
      const row = t.items.get(it.id) || { type: 'text', text: '', streaming: true }
      if (done) { delete row.streaming; row.text = it.text }
      if (!done || row.text) t.items.set(it.id, store.item(a, row))
      return
    }
    if (it.type === 'userMessage') {
      if (a.sub && !a.items.length) store.item(a, { type: 'user', text: it.content.map(c => c.text || '').join('\n'), from: store.get(a.parent)?.name })
      return
    }
    if (it.type === 'plan') {
      if (done && it.text) store.item(a, { type: 'text', text: it.text })
      return
    }
    if (it.type === 'subAgentActivity') {
      if (it.kind === 'started') this.sub(t, it.agentThreadId, (it.agentPath || '').split('/').pop())
      return
    }
    if (it.type === 'collabAgentToolCall') {
      if (it.tool === 'spawnAgent') for (const id of it.receiverThreadIds || []) this.sub(t, id, brief(it.prompt || '', 40))
      else if (!done) store.patch(a, { activity: 'Working with its agents' })
      return
    }
    const d = describeCodexItem(it)
    if (!d) return
    const row = t.items.get(it.id) || { type: 'tool', tool: it.type }
    Object.assign(row, d)
    row.detail = clip(row.detail)
    row.patch = clip(row.patch, 12000)
    const bad = ['failed', 'declined'].includes(it.status) || (it.exitCode != null && it.exitCode !== 0)
    row.status = !done ? 'running' : bad ? 'error' : 'done'
    if (done) row.output = clip(it.aggregatedOutput || it.error?.message || '')
    t.items.set(it.id, store.item(a, row))
    if (!done) store.patch(a, { activity: d.now })
  }

  /** Codex gives each subagent its own thread. Show it as a small agent on its parent's branch. */
  sub(t, threadId, name) {
    if (this.threads.has(threadId)) return
    const label = brief((name || 'Agent').replace(/[_-]+/g, ' ').replace(/^./, c => c.toUpperCase()), 40)
    const sub = this.store.add({
      kind: 'codex', sub: true, parent: t.a.id, folder: t.a.folder, sessionId: threadId,
      name: label, status: 'working', activity: 'Starting',
    })
    this.threads.set(threadId, { a: sub, items: new Map(), turn: null })
    this.store.item(t.a, { type: 'tool', tool: 'Agent', title: label, agent: sub.id, status: 'done' })
  }

  // ── Approvals and questions ────────────────────────────────────────────

  async serverRequest(m) {
    const p = m.params || {}
    const t = this.threads.get(p.threadId)
    const reply = result => this.write({ id: m.id, result })
    if (!t) return this.write({ id: m.id, error: { code: -32000, message: 'Unknown thread' } })
    const root = this.store.root(t.a)
    const targets = root === t.a ? [t.a] : [root, t.a]
    const from = root === t.a ? undefined : t.a.name

    switch (m.method) {
      case 'item/commandExecution/requestApproval': {
        const cmd = plainCommand(p.command || '')
        const net = p.networkApprovalContext
        const ans = await this.asks.ask(targets, {
          kind: 'permission', title: net ? `Connect to ${net.host || 'the internet'}` : 'Run this command', detail: cmd, why: p.reason || '', remember: true, from,
        })
        return reply({ decision: { allow: 'accept', session: 'acceptForSession' }[ans?.choice] || 'decline' })
      }
      case 'item/fileChange/requestApproval': {
        const row = t.items.get(p.itemId)
        const ans = await this.asks.ask(targets, {
          kind: 'permission', title: row?.title || 'Change files', patch: row?.patch, why: p.reason || '', remember: true, from,
        })
        return reply({ decision: { allow: 'accept', session: 'acceptForSession' }[ans?.choice] || 'decline' })
      }
      case 'item/permissions/requestApproval': {
        const ans = await this.asks.ask(targets, {
          kind: 'permission', title: 'Give Codex more access', detail: JSON.stringify(p.permissions, null, 2), why: p.reason || '', remember: true, from,
        })
        const yes = ans?.choice === 'allow' || ans?.choice === 'session'
        return reply({ permissions: yes ? p.permissions : {}, scope: ans?.choice === 'session' ? 'session' : 'turn' })
      }
      case 'item/tool/requestUserInput': {
        const ans = await this.asks.ask(targets, { kind: 'question', questions: p.questions.map(q => ({ ...q, options: q.options || [] })) })
        const answers = {}
        for (const q of p.questions) answers[q.id] = { answers: ans?.answers?.[q.question] ? [ans.answers[q.question]] : [] }
        return reply({ answers })
      }
      case 'mcpServer/elicitation/request':
        return reply({ action: 'decline', content: null, _meta: null })
    }
    this.write({ id: m.id, error: { code: -32601, message: 'Not supported here' } })
  }
}
