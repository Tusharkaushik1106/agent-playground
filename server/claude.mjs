// Runs Claude Code agents through the official Agent SDK, using the installed `claude`
// program and whoever is signed in to it.
import { query, listSessions, getSessionMessages, forkSession } from '@anthropic-ai/claude-agent-sdk'
import { agentEnv, findClaude } from './env.mjs'
import { describeClaudeTool } from './describe.mjs'
import { brief, uid, NAMING } from './store.mjs'
import { modelName } from '../public/models.js'
import os from 'node:os'
import { openTerminal } from './files.mjs'

// Models that Claude Code runs but its older versions don't list yet.
const NEWER = [['claude-opus-5-6', 'Opus 5.6', 'opus'], ['claude-sonnet-5-6', 'Sonnet 5.6', 'sonnet']]
// These change things this page has its own controls for, or only make sense inside a terminal window.
const TERMINAL_ONLY = /^(__|color$|focus$|import$|heapdump$|list-agents$|workflow-launch-exec$|extra-usage$)/

const IDLE_MS = 10 * 60 * 1000 // free the process after this long with nothing to do; the session resumes on the next message

class Inbox {
  queue = []; wake = null; closed = false
  push(m) { this.queue.push(m); this.wake?.() }
  close() { this.closed = true; this.wake?.() }
  async *[Symbol.asyncIterator]() {
    for (;;) {
      while (this.queue.length) yield this.queue.shift()
      if (this.closed) return
      await new Promise(r => (this.wake = r))
      this.wake = null
    }
  }
}

const plainModel = name => name.replace(/\[.*\]$/, '')
const resultText = c => typeof c === 'string' ? c
  : Array.isArray(c) ? c.map(b => b.type === 'text' ? b.text : b.type === 'image' ? '[image]' : '').join('\n') : ''
const clip = (s, n = 6000) => (s.length > n ? s.slice(0, n) + `\n… ${s.length - n} more characters` : s)

export class ClaudeDriver {
  live = new Map() // agent id -> running session

  constructor(store, asks, hooks) { this.store = store; this.asks = asks; this.hooks = hooks }

  start(a) {
    const exe = findClaude()
    if (!exe) throw new Error('Claude Code isn’t installed on this computer.')
    const s = { a, inbox: new Inbox(), scopes: new Map(), subs: new Map(), tools: new Map(), stderr: '', stopping: false }
    this.live.set(a.id, s)
    const extra = a.main ? this.hooks.mainOptions(a) : {}
    s.q = query({
      prompt: s.inbox,
      options: {
        cwd: a.folder,
        pathToClaudeCodeExecutable: exe,
        env: { ...agentEnv(), CLAUDE_CODE_ENTRYPOINT: 'agent-playground' },
        resume: a.sessionId || undefined,
        model: a.model || undefined,
        effort: a.effort || undefined,
        permissionMode: a.mode,
        settingSources: ['user', 'project', 'local'],
        systemPrompt: { type: 'preset', preset: 'claude_code', append: extra.append },
        mcpServers: extra.mcpServers,
        allowedTools: extra.allowedTools,
        includePartialMessages: true,
        forwardSubagentText: true,
        canUseTool: (name, input, o) => this.permission(s, name, input, o),
        stderr: d => { s.stderr = (s.stderr + d).slice(-2000) },
      },
    })
    this.pump(s)
    this.learnModels(s)
    return s
  }

  async learnModels(s) {
    try {
      // A model it runs but doesn't list may come back under its bare id, for this session only.
      const bare = m => m.displayName === m.value, ours = m => NEWER.some(([id]) => id === m.value)
      const list = (await s.q.supportedModels()).filter(m => !(bare(m) && ours(m))).map(m => ({ id: m.value, real: m.resolvedModel, name: bare(m) ? modelName(m.value) : m.displayName, note: m.description, efforts: m.supportedEffortLevels || [], older: !!m.overflow }))
      if (!list.length) return
      for (const [id, name, family] of NEWER) {
        const at = list.findIndex(m => m.id === family)
        if (at < 0 || list.some(m => m.id !== 'default' && m.real === id)) continue
        const now = list[at]
        // The note can name the older version and its price: keep the part that says what it is for.
        list.splice(at, 0, { id, real: id, name, note: (now.note || '').split(' · ').find(x => !/\d/.test(x)) || '', efforts: now.efforts, older: false })
      }
      this.hooks.models('claude', list)
    } catch {}
  }

  /** Ask Claude Code something without starting a conversation. */
  async probe(folder, ask) {
    const exe = findClaude()
    if (!exe) throw new Error('Claude Code isn’t installed on this computer.')
    const inbox = new Inbox()
    const q = query({ prompt: inbox, options: { cwd: folder, pathToClaudeCodeExecutable: exe, env: agentEnv(), settingSources: ['user', 'project', 'local'], systemPrompt: { type: 'preset', preset: 'claude_code' }, persistSession: false } })
    try { return await ask(q) } finally { inbox.close(); q.close() }
  }

  refreshModels() { return this.probe(os.homedir(), q => this.learnModels({ q })) }

  /** The slash commands available in this agent's folder, including its skills and plugins. */
  async commands(a) {
    const list = q => q.supportedCommands()
    const live = this.live.get(a.id)
    const all = live ? await list(live.q) : (this.known ||= new Map()).get(a.folder) || await this.probe(a.folder, list)
    ;(this.known ||= new Map()).set(a.folder, all)
    return all.filter(c => !TERMINAL_ONLY.test(c.name)).map(c => ({ name: c.name, note: c.description, hint: c.argumentHint || '', builtin: !!c.builtin }))
  }

  /** A running session for this agent. Waking one up reads its saved conversation and uses no plan limits. */
  session(a) {
    const s = this.live.get(a.id) || this.start(a)
    if (a.status !== 'working' && a.status !== 'waiting') this.rest(s)
    return s.q
  }

  async contextAll(a) {
    const u = await this.session(a).getContextUsage()
    const windows = this.store.settings.windows
    this.store.context(a, u.totalTokens, Math.min(u.maxTokens, windows[plainModel(u.model)] || Infinity))
    return { total: u.totalTokens, max: a.context?.limit || u.maxTokens, parts: u.categories.filter(c => c.tokens > 0).map(c => ({ name: c.name, tokens: c.tokens, kind: c.kind })).sort((x, y) => y.tokens - x.tokens) }
  }

  async planUsage(a) {
    const u = await this.session(a).usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET({ skipBehaviors: true }), r = u.rate_limits || {}
    const plan = u.subscription_type ? u.subscription_type[0].toUpperCase() + u.subscription_type.slice(1) : ''
    // The full list includes limits that apply to one model only, such as Fable's.
    const label = l => (l.kind === 'session' ? 'This session' : l.scope?.model?.display_name ? `This week, ${l.scope.model.display_name}` : l.kind === 'weekly_all' ? 'This week' : l.group === 'weekly' ? 'This week, other' : brief(String(l.kind || 'Limit').replace(/_/g, ' '), 24))
    if (r.limits?.length) return { plan, limits: r.limits.filter(l => l.percent != null).map(l => ({ name: label(l), used: l.percent, resets: l.resets_at })) }
    const named = [['five_hour', 'This session'], ['seven_day', 'This week'], ['seven_day_opus', 'This week, Opus'], ['seven_day_sonnet', 'This week, Sonnet']]
    return { plan, limits: named.filter(([k]) => r[k]?.utilization != null).map(([k, name]) => ({ name, used: r[k].utilization, resets: r[k].resets_at })) }
  }

  /** A second, separate copy of an agent's conversation. Returns the new session's id. */
  async copy(a) { return (await forkSession(a.sessionId, { dir: a.folder, title: `${a.name} (thread)` })).sessionId }

  /** Only what the page shows. A server's settings can hold passwords and keys, so they never leave here. */
  async mcp(a) {
    const order = ['connected', 'needs-auth', 'failed', 'pending', 'disabled']
    return (await this.session(a).mcpServerStatus()).map(m => ({ name: m.name, status: m.status, tools: m.tools?.length || 0, error: m.status === 'failed' ? brief(m.error || '', 160) : '' })).sort((x, y) => order.indexOf(x.status) - order.indexOf(y.status) || x.name.localeCompare(y.name))
  }
  async mcpDo(a, name, what) {
    const q = this.session(a)
    if (what === 'reconnect') await q.reconnectMcpServer(name)
    else await q.toggleMcpServer(name, what === 'on')
  }

  async agentTypes(a) { return (await this.session(a).supportedAgents()).map(x => ({ name: x.name, note: brief(x.description, 140) })) }

  async sessions(a) {
    const mine = new Set([...this.store.agents.values()].map(x => x.sessionId))
    return (await listSessions({ dir: a.folder, limit: 40 })).filter(x => !mine.has(x.sessionId) && !x.archived)
      .map(x => ({ id: x.sessionId, title: brief(x.customTitle || x.summary || x.firstPrompt || 'Untitled', 70), at: x.lastModified })).slice(0, 25)
  }

  /** An earlier conversation, as transcript items. */
  async history(a, session) {
    const items = []
    for (const m of await getSessionMessages(session, { dir: a.folder })) {
      const c = m.message?.content, blocks = typeof c === 'string' ? [{ type: 'text', text: c }] : Array.isArray(c) ? c : []
      for (const b of blocks) {
        if (b.type === 'text' && b.text.trim() && !/^<(command-|local-command|system-reminder)/.test(b.text.trim())) items.push({ id: uid(), type: m.type === 'user' ? 'user' : 'text', text: b.text })
        else if (b.type === 'tool_use') { const d = describeClaudeTool(b.name, b.input); if (!d.quiet) items.push({ id: uid(), type: 'tool', tool: b.name, status: 'done', title: d.title, now: d.now, path: d.path }) }
      }
    }
    return items.slice(-400)
  }

  async setEffort(a, effort) { await this.live.get(a.id)?.q.applyFlagSettings({ effortLevel: effort || null }) }

  terminal(a) {
    this.close(a)
    openTerminal(findClaude(), a.sessionId ? ['--resume', a.sessionId] : [], a.folder, agentEnv())
  }

  async pump(s) {
    const { a } = s
    let failure = null
    try {
      for await (const m of s.q) this.message(s, m)
    } catch (err) {
      failure = err
    }
    if (this.live.get(a.id) === s) this.live.delete(a.id)
    clearTimeout(s.idle)
    this.asks.cancelFor(a.id)
    if (s.stopping || !this.store.get(a.id)) return
    if (failure || a.status === 'working' || a.status === 'waiting') {
      const why = (failure?.message || s.stderr || 'Claude Code closed unexpectedly.').trim()
      this.store.item(a, { type: 'notice', tone: 'error', text: brief(why, 300) + ' Send a message to continue from here.' })
      this.endSubs(s, 'stopped')
      this.store.patch(a, { status: 'error', activity: 'Stopped with an error', unseen: true })
    }
  }

  send(a, text, images = []) {
    let s = this.live.get(a.id)
    s ||= this.start(a)
    clearTimeout(s.idle)
    const content = [
      ...images.map(i => ({ type: 'image', source: { type: 'base64', media_type: i.type, data: i.data } })),
      { type: 'text', text },
    ]
    s.inbox.push({ type: 'user', message: { role: 'user', content }, parent_tool_use_id: null })
    if (a.status !== 'waiting') this.store.patch(a, { status: 'working', activity: 'Thinking' })
  }

  /** One small, tool-free request to the fastest model. Nothing is saved to the session history. */
  async suggestName(task) {
    const abort = new AbortController()
    const timer = setTimeout(() => abort.abort(), 20000)
    try {
      const q = query({
        prompt: `Task:\n${task.slice(0, 1500)}`,
        options: {
          cwd: os.homedir(), pathToClaudeCodeExecutable: findClaude(), env: { ...agentEnv(), CLAUDE_CODE_ENTRYPOINT: 'agent-playground' },
          model: 'haiku', systemPrompt: NAMING, tools: [], maxTurns: 1, settingSources: [], persistSession: false, abortController: abort,
        },
      })
      for await (const m of q) if (m.type === 'result') return m.is_error ? '' : m.result
    } finally { clearTimeout(timer) }
  }

  async interrupt(a) {
    const s = this.live.get(a.id)
    if (!s) return
    s.interrupted = true
    this.asks.cancelFor(a.id)
    await s.q.interrupt()
  }

  /** Claude Code's own /compact: summarizes the conversation and continues from the summary. */
  freeUp(a) { this.send(a, '/compact') }

  async setMode(a, mode) { await this.live.get(a.id)?.q.setPermissionMode(mode) }
  async setModel(a, model) { await this.live.get(a.id)?.q.setModel(model || undefined) }

  /** Close the process. The conversation is kept and resumes with the next message. */
  close(a) {
    const s = this.live.get(a.id)
    if (!s) return
    s.stopping = true
    this.live.delete(a.id)
    clearTimeout(s.idle)
    this.asks.cancelFor(a.id)
    this.endSubs(s, 'stopped')
    s.inbox.close()
    s.q.close()
  }

  closeAll() { for (const s of [...this.live.values()]) this.close(s.a) }

  rest(s) {
    clearTimeout(s.idle)
    s.idle = setTimeout(() => {
      const busy = [...s.subs.values()].some(x => x.status === 'working' || x.status === 'waiting')
      if (s.a.status === 'idle' && !busy && !s.background) this.close(s.a)
      else this.rest(s)
    }, IDLE_MS)
    s.idle.unref?.()
  }

  endSubs(s, status) {
    for (const sub of s.subs.values())
      if (sub.status === 'working' || sub.status === 'waiting') this.store.patch(sub, { status, activity: status === 'stopped' ? 'Stopped' : '' })
  }

  // ── Messages from Claude Code ──────────────────────────────────────────

  /** The agent a message belongs to: the main conversation, or the subagent it was started as. */
  scope(s, toolUseId) { return (toolUseId && s.subs.get(toolUseId)) || (toolUseId ? null : s.a) }

  message(s, m) {
    const { a } = s
    const store = this.store
    switch (m.type) {
      case 'system': return this.system(s, m)

      case 'stream_event': {
        const who = this.scope(s, m.parent_tool_use_id)
        if (!who) return
        const key = m.parent_tool_use_id || 'main'
        const e = m.event
        if (e.type === 'message_start') this.busy(who)
        else if (e.type === 'content_block_start') {
          if (e.content_block.type === 'text') s.scopes.set(key, store.item(who, { type: 'text', text: '', streaming: true }))
          else if (e.content_block.type === 'thinking') store.patch(who, { activity: 'Thinking' })
        } else if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') {
          const it = s.scopes.get(key)
          if (it) store.delta(who, it, e.delta.text)
        }
        return
      }

      case 'assistant': {
        const who = this.scope(s, m.parent_tool_use_id)
        if (!who) return
        const key = m.parent_tool_use_id || 'main'
        this.busy(who)
        this.measure(who, m.message)
        for (const b of m.message.content) {
          if (b.type === 'text') {
            const open = s.scopes.get(key)
            s.scopes.delete(key)
            if (open) { delete open.streaming; open.text = b.text; store.item(who, open) }
            else if (b.text.trim()) store.item(who, { type: 'text', text: b.text, lines: m.message.model === '<synthetic>' || undefined }) // command output is laid out line by line
          } else if (b.type === 'tool_use') {
            const d = describeClaudeTool(b.name, b.input)
            const it = { type: 'tool', tool: b.name, status: 'running', ...d }
            if (it.detail) it.detail = clip(String(it.detail))
            s.tools.set(b.id, { who, item: it })
            if (!d.quiet) store.item(who, it)
            store.patch(who, { activity: d.now })
          }
        }
        return
      }

      case 'user': {
        const who = this.scope(s, m.parent_tool_use_id)
        const content = m.message?.content
        if (!Array.isArray(content)) return
        for (const b of content) {
          if (b.type === 'tool_result') {
            const t = s.tools.get(b.tool_use_id)
            if (!t) continue
            s.tools.delete(b.tool_use_id)
            t.item.status = b.is_error ? 'error' : 'done'
            // A subagent's report is in its own transcript; repeating the wrapped copy here is noise.
            if (t.item.tool !== 'Agent' && t.item.tool !== 'Task') t.item.output = clip(resultText(b.content))
            if (!t.item.quiet) store.item(t.who, t.item)
          } else if (b.type === 'text' && who?.sub && !who.items.length) {
            store.item(who, { type: 'user', text: b.text, from: a.name })
          }
        }
        return
      }

      case 'result': {
        this.learnWindows(m.modelUsage)
        for (const it of s.scopes.values()) { delete it.streaming }
        s.scopes.clear()
        const stopped = s.interrupted
        s.interrupted = false
        if (m.is_error && !stopped) {
          const why = m.result || m.errors?.join(' ') || 'Something went wrong.'
          if (store.lastText(a) !== why) store.item(a, { type: 'notice', tone: 'error', text: brief(why, 400) })
          store.patch(a, { status: 'error', activity: brief(why, 44), unseen: true })
        } else {
          if (stopped) {
            store.item(a, { type: 'notice', text: 'You stopped this.' })
            this.endSubs(s, 'stopped')
          }
          for (const [id, t] of s.tools) if (t.who === a && t.item.status === 'running') {
            t.item.status = 'stopped'; s.tools.delete(id)
            if (!t.item.quiet) store.item(a, t.item)
          }
          store.patch(a, { status: 'idle', activity: stopped ? 'Stopped' : brief(store.lastText(a), 44), unseen: !stopped })
        }
        this.rest(s)
        if (!m.local_command) this.hooks.finished(a, { stopped, error: m.is_error && !stopped })
        return
      }

      case 'conversation_reset':
        store.patch(a, { sessionId: m.new_conversation_id })
        a.context = null
        store.emit('agent', a)
        store.item(a, { type: 'notice', text: 'Fresh start. Claude no longer sees anything above this line.' })
        return

      case 'rate_limit_event': {
        const r = m.rate_limit_info
        if (r?.status === 'rejected') {
          const at = r.resetsAt ? ` It resets at ${new Date(r.resetsAt * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.` : ''
          store.item(a, { type: 'notice', tone: 'error', text: `Your Claude plan’s limit is reached.${at}` })
        }
        return
      }
    }
  }

  /** Everything sent to and written by the model in its latest reply is what its context now holds. */
  measure(who, { model, usage: u }) {
    if (!u || !model || model === '<synthetic>') return
    who.modelName = plainModel(model)
    this.store.context(who, (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.output_tokens || 0), this.store.settings.windows[who.modelName])
  }

  /** Each model's real window is reported at the end of a turn; correct any agent measured without it. */
  learnWindows(models = {}) {
    for (const [name, { contextWindow }] of Object.entries(models)) if (contextWindow) this.store.settings.windows[plainModel(name)] = contextWindow
    for (const x of this.store.agents.values()) if (x.context && x.kind === 'claude') this.store.context(x, x.context.used, this.store.settings.windows[x.modelName])
  }

  busy(who) { if (who.status !== 'working' && who.status !== 'waiting') this.store.patch(who, { status: 'working', activity: 'Thinking' }) }

  system(s, m) {
    const { a } = s
    const store = this.store
    switch (m.subtype) {
      case 'init':
        store.patch(a, { sessionId: m.session_id })
        // Where Auto is turned off, Claude Code quietly asks first instead. Show what it really does.
        if (a.mode === 'auto' && m.permissionMode === 'default') {
          store.patch(a, { mode: 'default' })
          store.item(a, { type: 'notice', tone: 'warn', text: 'Auto isn’t available here, so Claude will ask first.' })
        }
        return
      case 'compact_boundary':
        store.context(a, m.compact_metadata?.post_tokens, a.context?.limit)
        store.item(a, { type: 'notice', text: 'Earlier messages were summarized to make room.' })
        return
      case 'task_started': {
        if (m.task_type && m.task_type !== 'local_agent') return
        if (!m.tool_use_id || s.subs.has(m.tool_use_id)) return
        // A finished helper that is messaged again starts a new task under the same id: bring the same one back.
        const again = [...store.agents.values()].find(x => x.sub && x.taskId === m.task_id && store.root(x) === a)
        if (again) {
          s.subs.set(m.tool_use_id, again)
          return store.patch(again, { status: 'working', activity: 'Starting', hidden: false })
        }
        const parent = [...s.subs.values()].find(x => x.taskId === m.parent_task_id) || a
        const sub = store.add({
          kind: 'claude', sub: true, parent: parent.id, look: a.look, folder: a.folder, taskId: m.task_id,
          name: brief(m.description || 'Agent', 40), status: 'working', activity: 'Starting',
        })
        s.subs.set(m.tool_use_id, sub)
        const t = s.tools.get(m.tool_use_id)
        if (t) { t.item.agent = sub.id; store.item(t.who, t.item) }
        return
      }
      case 'task_progress': {
        const sub = s.subs.get(m.tool_use_id)
        if (sub?.status === 'working' && m.description) store.patch(sub, { activity: brief(m.description, 44) })
        return
      }
      case 'task_updated': case 'task_notification': {
        const sub = [...s.subs.values()].find(x => x.taskId === m.task_id)
        const st = m.status || m.patch?.status
        if (!sub || !['completed', 'failed', 'stopped', 'killed'].includes(st)) return
        const status = { completed: 'done', failed: 'error', stopped: 'stopped', killed: 'stopped' }[st]
        store.patch(sub, { status, activity: status === 'done' ? brief(store.lastText(sub), 44) : status === 'error' ? 'Failed' : 'Stopped' })
        return
      }
      case 'background_tasks_changed':
        s.background = (m.tasks || []).length > 0
        return
    }
  }

  // ── Approvals and questions ────────────────────────────────────────────

  async permission(s, name, input, o) {
    const { a } = s
    const sub = o.agentID ? [...s.subs.values()].find(x => x.taskId === o.agentID) : null
    const targets = sub ? [a, sub] : [a]

    if (name === 'AskUserQuestion') {
      const answer = await this.asks.ask(targets, { kind: 'question', questions: input.questions }, o.signal)
      if (!answer?.answers) return { behavior: 'deny', message: 'The user dismissed the question without answering.' }
      return { behavior: 'allow', updatedInput: { ...input, answers: answer.answers } }
    }

    if (name === 'ExitPlanMode') {
      const answer = await this.asks.ask(targets, { kind: 'plan', plan: input.plan || '' }, o.signal)
      if (answer?.choice !== 'allow') return { behavior: 'deny', message: answer?.note || 'The user wants to keep planning. Wait for their feedback.' }
      const mode = a.mode === 'auto' ? 'auto' : 'acceptEdits' // Claude can choose to plan by itself; that doesn't end Auto
      this.store.patch(a, { mode })
      return { behavior: 'allow', updatedInput: input, updatedPermissions: [{ type: 'setMode', mode, destination: 'session' }] }
    }

    // You attached it, so reading it needs no further permission.
    if (name === 'Read' && a.attached?.includes(input.file_path)) return { behavior: 'allow', updatedInput: input }

    const d = describeClaudeTool(name, input)
    const remember = !o.suppressAlwaysAllowRule && o.suggestions?.length > 0
    const answer = await this.asks.ask(targets, {
      kind: 'permission', title: d.title, detail: d.detail ? clip(String(d.detail)) : '', diff: d.diff, path: d.path || o.blockedPath,
      why: o.decisionReason || '', remember, from: sub?.name,
    }, o.signal)
    if (answer?.choice === 'allow') return { behavior: 'allow', updatedInput: input }
    // "Allow for this session" stays in this session: nothing is written to the project's settings.
    if (answer?.choice === 'session') {
      const rules = o.suggestions.map(x => ({ ...x, destination: 'session' }))
      const mode = rules.find(x => x.type === 'setMode')?.mode
      if (mode) this.store.patch(a, { mode })
      return { behavior: 'allow', updatedInput: input, updatedPermissions: rules }
    }
    return { behavior: 'deny', message: answer ? 'The user declined this.' : 'The request was cancelled.' }
  }
}

/** Open approvals and questions, shown in one or more transcripts until answered. */
export class Asks {
  open = new Map()
  constructor(store) { this.store = store }

  ask(targets, body, signal) {
    const id = uid()
    const items = targets.map(t => this.store.item(t, { id: `${id}-${t.id}`, type: 'ask', askId: id, ...body }))
    const label = { question: 'Has a question for you', plan: 'Has a plan to approve', permission: 'Needs your approval' }[body.kind]
    for (const t of targets) this.store.patch(t, { status: 'waiting', activity: label })
    return new Promise(resolve => {
      this.open.set(id, { targets, items, resolve })
      signal?.addEventListener('abort', () => this.answer(id, null), { once: true })
    })
  }

  answer(id, answer) {
    const q = this.open.get(id)
    if (!q) return false
    this.open.delete(id)
    q.targets.forEach((t, i) => {
      if (!this.store.get(t.id)) return
      q.items[i].answer = answer || 'expired'
      this.store.item(t, q.items[i])
      const more = [...this.open.values()].some(o => o.targets.includes(t))
      if (!more && t.status === 'waiting') this.store.patch(t, { status: 'working', activity: 'Continuing' })
    })
    q.resolve(answer)
    return true
  }

  cancelFor(agentId) {
    for (const [id, q] of [...this.open]) if (q.targets.some(t => t.id === agentId)) this.answer(id, null)
  }
}
