import { calendarAccess } from './calendar-access.mjs'
import { modelTask } from './structured.mjs'
import { subscribeToApps } from './events.mjs'
import { personal, scopePolicy, readTheme, agenda, vocabulary, studyProgress } from './personal.mjs'
import { gameSelection } from './applications.mjs'
import { skillVersion } from './skills.mjs'
import { planPrompt, parsePlan, naturalDraft } from './planner.mjs'
import { Runtime } from './runtime.mjs'
import { check, external, newId, templates, compile, safeData } from './graph.mjs'
import { browserStore, account } from './store.mjs'
import { bind, tools, validate, identity } from './registry.mjs'

const M = window.WMCP
const topWindow = window.top
const owner = account()
const identityAtOpen = window.YWIdn?.scope
export function currentOwner() {
  try {
    return (
      owner === account() && window.YWIdn?.scope === identityAtOpen && window.YWIdn?.isCurrent?.() !== false
    )
  } catch {
    return false
  }
}
export async function api(path, signal, body) {
  check(currentOwner(), '帳號已切換')
  const r = await topWindow.fetch('/api/' + path, {
    signal,
    cache: 'no-store',
    ...(body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
  })
  const data = await r.json().catch(() => null)
  check(currentOwner(), '帳號已切換')
  if (!r.ok || !data)
    throw Object.assign(Error(data?.error || '請在 WARMTH OS 登入並開啟這個功能'), { receipt: data?.receipt })
  return data
}
const calendar = calendarAccess({
  allowed: () => currentOwner() && !!topWindow.WarmthOS && !M.stopped() && M.gate('read').ok,
  route: () => M.routingState(),
  api,
})
export const previewCalendar = calendar.preview

function archiveGate() {
  check(currentOwner() && topWindow.WarmthOS, '請在 WARMTH OS 的原帳號使用戰役助理')
  check(!M.stopped() && M.gate('read').ok, '請先在萬物互聯允許本機唯讀存取')
}
export async function archiveAPI(path, signal, body) {
  check(/^core\/table-archives(?:\?|$)/.test(path), '無法讀取其他資料')
  archiveGate()
  const result = await api(path, signal, body)
  archiveGate()
  return result
}
export async function previewBrief(config, keyword, signal = AbortSignal.timeout(10000)) {
  archiveGate()
  const { readBrief } = await import('./table-brief.mjs')
  const report = await readBrief(config, keyword, archiveAPI, signal)
  archiveGate()
  return report
}
function source(c) {
  const s = M.server(c.server)
  check(s?.on && !s.err && M.gate('read').ok, '服務已停用或沒有讀取權限')
  check(c.origin === identity(s), '服務來源已變更')
  return s
}
function policy(n, g, c) {
  if (!external.has(n.type)) return
  check(currentOwner(), '帳號已切換')
  check(!M.stopped(), '裝置 MCP 已停用')
  const cfg = c || n.config
  if (personal.has(n.type)) {
    check(M.gate('read').ok, '未開放讀取資料')
    if (g.character) check(M.chatOn(g.character), '所選角色未啟用工具')
    if (c) check(JSON.stringify(c) === JSON.stringify(n.config), '個人資料選項不能動態改變')
    return {
      confirm: scopePolicy(n.type, cfg, g),
      ...(n.type === 'calendar' ? { selection: 'calendar' } : {}),
    }
  }
  if (n.type === 'table') {
    archiveGate()
    check(JSON.stringify(cfg) === JSON.stringify(n.config), '不能動態切換戰役來源')
    return { confirm: '使用選取的公開段落，在本機整理並把結果寫入工作流紀錄。不會傳給模型或對外發送。' }
  }
  if (n.type === 'game') {
    check(cfg.save === n.config.save, '不允許動態選擇存檔')
    const summary = gameSelection(g, cfg.save)
    return { confirm: '讀取「' + summary.title + '」的跑團進度與統計' }
  }
  if (n.type === 'mcp') {
    check(cfg.tool === n.config.tool && cfg.signature === n.config.signature, '不能動態切換工具')
    const { server, t, args } = bind(M, cfg, g)
    if (c) validate(args, t.schema)
    return { confirm: '傳送至 ' + server.name + ' · ' + t.name + '，請確認參數' }
  }
  if (['resource', 'prompt'].includes(n.type)) {
    check(!g.character, '角色請透過已授權的 MCP 工具讀取')
    check(cfg.server === n.config.server && cfg.origin === n.config.origin, '不允許動態切換服務')
    source(cfg)
  }
  if (['character', 'memory', 'remember', 'world'].includes(n.type)) {
    const actor = (n.type === 'character' && cfg.actor) || g.character
    check(actor && M.chatOn(actor), '請選擇已開啟工具的角色')
    if (n.type === 'character') {
      check(cfg.actor === n.config.actor, '不允許動態切換角色')
      check(actor === g.character || cfg.share === true, '跨角色輸入需要開啟明確分享')
    }
    if (n.type === 'world') check(M.gate('read').ok, '未允許讀取世界書')
    if (['memory', 'remember'].includes(n.type)) {
      if (c && n.type === 'remember')
        check(
          typeof c.content === 'string' && c.content.trim() && c.content.length <= 300,
          '要保存的記憶須為 1–300 字元',
        )
      if (c && n.type === 'memory')
        check(
          typeof c.query === 'string' && c.query.trim() && c.query.length <= 120,
          '記憶查詢須為 1–120 字元',
        )
      const t = M.MEM.tools.find((t) => t.name === (n.type === 'memory' ? 'memory.search' : 'memory.add'))
      check(
        M.MEM.on() && M.role.gate(g.character, M.MEM.id, t).ok && (n.type !== 'memory' || M.gate('read').ok),
        '記憶工具未授權',
      )
    }
  }
  if (['model', 'character', 'planner'].includes(n.type)) {
    check(cfg.provider === n.config.provider, '不允許動態切換提供者')
    check(
      cfg.wallet === n.config.wallet && cfg.cost === n.config.cost && cfg.cost >= (cfg.wallet ? 1 : 100),
      '請檢查模型費率及預留金額',
    )
    if (cfg.wallet && cfg.destination)
      check(
        cfg.destination.rate?.id === cfg.wallet && cfg.destination.rate?.rc === cfg.cost,
        '官方費率已變更',
      )
    if (n.type === 'planner') planPrompt(cfg)
    return {
      confirm:
        (n.type === 'character' ? '分享本次輸入給角色 ' + (cfg.actor || g.character) + ' · ' : '') +
        '傳送給模型 ' +
        (c?.destination?.model || '') +
        ' · ' +
        (c?.destination?.host || '') +
        ' · 預留 ' +
        cfg.cost +
        (cfg.wallet
          ? ' 虹幣 · 官方錢包將預扣此上限，按回覆字數結算。若格式不符，仍可能收費。'
          : ' 虹幣估算額度，實際費率依模型而定'),
    }
  }
  if (n.type === 'sendDevice') throw Error('傳送到裝置需要背景主機')
  if (n.type === 'subflow') throw Error('請先將子工作流展開到畫布')
  return { confirm: '請確認本次資料存取與輸入內容' }
}
async function invoke(n, c, env, g, signal, approved, grant) {
  const before = M.routingState()
  const result = await execute(n, c, env, g, signal, approved, grant)
  signal.throwIfAborted()
  const after = M.routingState()
  check(
    currentOwner() && !M.stopped() && before.every((v, i) => v === after[i]),
    '帳號、服務或權限已變更，已捨棄回應，請先核對結果',
  )
  policy(n, g, c)
  return result
}
async function execute(n, c, env, g, signal, approved, grant) {
  switch (n.type) {
    case 'mcp': {
      check(approved === true, '此工具尚未確認')
      const { server, t, args } = bind(M, c, g)
      try {
        const r = await M.callVia(server, t.name, args, {
          signal,
          ms: (n.timeout || 30) * 1000,
          cid: g.character || undefined,
          chat: !!g.character,
          confirmed: approved,
        })
        check(r.ok, '服務回報執行失敗')
        if (t.outputSchema) validate(r.structured, t.outputSchema, '輸出')
        M.log({
          kind: 'call',
          sid: server.id,
          tool: t.name,
          need: t.need,
          ok: true,
          note: 'Flow Studio · ' + env.workflow.run_id,
        })
        return r.structured ?? r.text
      } catch (e) {
        M.log({ kind: 'call', sid: server.id, tool: t.name, ok: false, note: '工作流調用失敗' })
        throw e
      }
    }
    case 'resource':
      return (await M.rpc(source(c), 'resources/read', { uri: c.uri }, { signal })).contents
    case 'prompt':
      return (await M.rpc(source(c), 'prompts/get', { name: c.name, arguments: c.args || {} }, { signal }))
        .messages
    case 'memory':
    case 'remember': {
      const r = await M.MEM.run(
        n.type === 'memory' ? 'memory.search' : 'memory.add',
        n.type === 'memory' ? { query: c.query } : { content: c.content },
        g.character,
        { localOnly: true, includeChats: false, signal },
      )
      check(r.ok, '無法存取記憶')
      return { source: g.character, result: r.structured || r.text }
    }
    case 'world': {
      const { worldEntries } = await import('./memory.mjs')
      return worldEntries(api, g.character, c.query, c.book, signal)
    }
    case 'model':
    case 'character':
    case 'planner': {
      let paymentId
      if (c.wallet) {
        const material = new TextEncoder().encode(JSON.stringify([env.workflow.run_id, n.id]))
        paymentId =
          'wf' +
          Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', material)).slice(0, 16), (v) =>
            v.toString(16).padStart(2, '0'),
          ).join('')
        check(currentOwner() && c.destination.rate?.rc === c.cost, '登入或費率已變更')
      }
      const result = await api('flow/generate', signal, {
        ...(paymentId ? { paymentId, wallet: c.wallet, cost: c.cost, confirmed: true } : {}),
        character: n.type === 'character' ? c.actor || g.character : '',
        prompt: n.type === 'planner' ? planPrompt(c) : modelTask(c),
        input: env.input,
        provider: c.provider,
        binding: c.destination.binding,
        temperature: c.temperature,
        maxTokens: c.maxTokens,
      })
      if (n.type === 'planner') {
        try {
          return {
            kind: 'plan',
            model: result.model,
            usage: result.usage,
            receipt: result.receipt,
            graph: parsePlan(result.answer, c, tools(M)),
          }
        } catch (error) {
          throw Object.assign(error, { receipt: result.receipt })
        }
      }
      return result
    }
    case 'plans':
      return agenda(await api('life/plans', signal), g.character, c.days)
    case 'vocabulary':
      return vocabulary(await api('life/vocab', signal), c.limit)
    case 'theme':
      return readTheme()
    case 'academy':
      return studyProgress(c.language)
    case 'calendar':
      policy(n, g, c)
      return calendar.read(c, signal, approved, grant)
    case 'table':
      check(approved === true, '戰役助理需要逐次確認')
      return previewBrief(c, env.trigger.message, signal)
    case 'game':
      return gameSelection(g, c.save)
    case 'device':
      return {
        language: navigator.language,
        online: navigator.onLine,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      }
    case 'network': {
      check(
        Number.isFinite(c.latitude) &&
          Math.abs(c.latitude) <= 90 &&
          Number.isFinite(c.longitude) &&
          Math.abs(c.longitude) <= 180,
        '座標錯誤',
      )
      const r = await fetch(
        'https://api.open-meteo.com/v1/forecast?current=temperature_2m,weather_code&latitude=' +
          c.latitude +
          '&longitude=' +
          c.longitude,
        { signal, redirect: 'error', credentials: 'omit' },
      )
      if (!r.ok) throw Object.assign(Error('Open-Meteo HTTP ' + r.status), { transient: r.status >= 500 })
      const result = await r.json()
      check(result.current, '沒有即時天氣')
      return { source: 'Open-Meteo', ...result.current, units: result.current_units }
    }
    case 'media':
      return new Promise((ok, no) => {
        const speech = new SpeechSynthesisUtterance(String(c.value ?? env.input).slice(0, 1000))
        speech.onend = () => ok({ spoken: true })
        speech.onerror = () => no(Error('無法朗讀'))
        signal.addEventListener('abort', () => speechSynthesis.cancel(), { once: true })
        speechSynthesis.speak(speech)
      })
    default:
      throw Error('不支援的節點')
  }
}
export const db = await browserStore()
let timer
function wake() {
  clearTimeout(timer)
  timer = setTimeout(tick, 40)
}
function modelSpec(n, c, g) {
  return {
    character: n.type === 'character' ? c.actor || g.character : '',
    provider: c.provider,
    wallet: c.wallet,
    cost: c.cost,
  }
}
async function prepare(n, c, g) {
  const quote = await api('flow/quote', AbortSignal.timeout(10000), { ...modelSpec(n, c, g), preview: true })
  check(quote.target && !quote.reason, quote.reason || '請先設定模型')
  return { ...c, destination: quote.target }
}
async function preflight(n, c, g) {
  const quote = await api('flow/quote', AbortSignal.timeout(10000), modelSpec(n, c, g))
  return (
    quote.reason || (quote.target?.binding !== c.destination.binding ? '模型或角色已變更，請重新確認' : '')
  )
}
const identityScope = db.scope + ':' + (window.YWIdn?.scope || 'origin')
const channel =
  typeof BroadcastChannel === 'function' ? new BroadcastChannel(identityScope + ':control') : null
const lock = (key, run) =>
  navigator.locks.request(identityScope + ':run:' + key, { ifAvailable: true }, (lease) =>
    lease ? run() : null,
  )
function notify(kind, name) {
  if (!currentOwner()) return
  if (topWindow.WarmthOS?.toast) topWindow.WarmthOS.toast(kind + ' · ' + name)
  else window.dispatchEvent(new CustomEvent('warmth:flow-notice', { detail: kind + ' · ' + name }))
}
export const runtime = new Runtime(db, {
  nativeEvents: true,
  bindSelection: calendar.bind,
  localArchives: true,
  policy,
  invoke,
  wake,
  prepare,
  preflight,
  notify,
  lock,
  cancel: (key) => channel?.postMessage({ cancel: key }),
})
let updateSubscriptions
const serialLocal = (fn) => navigator.locks.request(identityScope + ':runner', fn)
async function notifySchedules(job) {
  const result = await job
  channel?.postMessage({ schedules: true })
  updateSubscriptions?.()
  return result
}
channel?.addEventListener('message', (e) => {
  if (e.data?.schedules) updateSubscriptions?.()
  if (e.data?.cancel) runtime.controllers.get(e.data.cancel)?.abort()
})
window.addEventListener('storage', () => {
  if (!currentOwner() || M.stopped()) for (const task of runtime.controllers.values()) task.abort()
})
async function tick() {
  if (!currentOwner() || !navigator.locks) return
  try {
    await navigator.locks.request(identityScope + ':runner', { ifAvailable: true }, (lock) =>
      lock ? runtime.tick({ background: true }) : null,
    )
  } catch (e) {
    console.warn('Flow Studio', e.message)
  }
}
// A host can finish booting after its editor. Only yield the recurring
// scan to an active scheduler for the very same account and local identity.
// A standalone editor, or a shell that failed to load, keeps its own timer.
const hostScheduler = Symbol.for('warmth.flow.host-scheduler')
function hosted() {
  if (window === topWindow || !window.WOS?.live) return false
  try {
    return topWindow[hostScheduler]?.(identityScope) === true
  } catch {
    return false
  }
}
export function boot() {
  if (!navigator.locks) throw Error('瀏覽器缺少 Web Locks，請使用 HTTPS 或 localhost')
  if (hosted()) return
  if (!window.warmthFlowTimer) {
    if (window === topWindow && window.WarmthOS?.subscribe)
      updateSubscriptions = subscribeToApps({
        runtime,
        api,
        scope: identityScope,
        allowed: (actor) => currentOwner() && !M.stopped() && (!actor || M.chatOn(actor)),
        lock: serialLocal,
        notify,
      })
    window.warmthFlowTimer = setInterval(() => {
      if (!currentOwner() || hosted()) {
        clearInterval(window.warmthFlowTimer)
        window.warmthFlowTimer = null
        return
      }
      tick()
    }, 1800)
    if (window === topWindow && window.WarmthOS)
      window[hostScheduler] = scope => scope === identityScope && !!window.warmthFlowTimer && currentOwner()
    wake()
  }
}
export const local = {
  active: () => db.active(),
  recent: () => db.recent(),
  tools: () => tools(M),
  list: (t) => db.list(t),
  get: (t, k) => db.get(t, k),
  patch: (...args) => runtime.patch(...args),
  save: (...args) => runtime.save(...args),
  publish: (...args) => runtime.publish(...args),
  start: (...args) => runtime.start(...args),
  review: (...args) => runtime.review(...args),
  control: (...args) => runtime.control(...args),
  schedule: (...args) => notifySchedules(runtime.schedule(...args)),
  stop: (on) => runtime.stop(on),
  emit: (...a) => serialLocal(() => runtime.emit(...a)),
  toggle: (key) => notifySchedules(runtime.toggle(key)),
  remove: async (table, key) => {
    check(['flows', 'schedules', 'skills', 'runs'].includes(table), '不允許刪除')
    if (table === 'flows') {
      check(
        !(await db.list('runs')).some(
          (r) => r.flow === key && !['Cancelled', 'Completed', 'Expired'].includes(r.status),
        ),
        '此工作流仍有執行記錄待處理',
      )
      check(!(await db.list('schedules')).some((s) => s.flow === key), '請先移除相關排程')
    }
    if (table === 'runs') return runtime.erase(key)
    if (table === 'schedules') return notifySchedules(db.change(table, key, () => undefined))
    return db.change(table, key, () => undefined)
  },
  budget: (limit) => db.change('settings', 'budget', (b) => ({ ...b, limit })),
  skill: (key, pack, base) => db.change('skills', key, (old) => skillVersion(key, pack, old, base)),
}
export async function chatCommand(message, cid, allowed) {
  check(
    message?.sender === 'user' &&
      message?.kind === 'text' &&
      message?.meta?.flowCommand &&
      /^m_[\w-]{1,112}$/.test(message.id),
    '請在私聊中直接輸入指令',
  )
  const match = String(message.content || '').match(
    /^\/(工作流|執行流程|建立流程)\s+(?:「([^」]+)」|"([^"]+)"|(\S+))(?:\s+([\s\S]*))?$/,
  )
  check(match && cid && currentOwner() && M.chatOn(cid) && allowed(), '對話已變更或工具已停用')
  const [, action, zh, quoted, word, input = ''] = match,
    name = zh || quoted || word
  if (action === '建立流程') {
    const choice = templates().find((g) => g.name === name)
    const description = [name, input].filter(Boolean).join(' ')
    const graph = choice
      ? { ...choice, character: cid, name: input || name }
      : { ...naturalDraft(description), character: cid }
    const id = 'draft_' + message.id
    const previous = await db.get('flows', id)
    check(allowed() && currentOwner() && M.chatOn(cid), '對話或角色授權已變更')
    if (!previous) await runtime.save(id, graph)
    else check(previous.graph.character === cid, '草稿角色已變更')
    return { kind: 'draft', id }
  }
  const options = (await db.list('flows')).filter(
    (f) => f.versions.at(-1)?.graph.character === cid && f.versions.at(-1).graph.name === name,
  )
  check(options.length === 1, '請確認已發布、名稱唯一，且已分配給本角色')
  const flow = options[0]
  check(allowed() && currentOwner() && M.chatOn(cid), '對話或角色授權已變更')
  const run = await runtime.start(flow.id, flow.versions.length, input, 'chat_' + message.id)
  return { kind: 'run', id: run.id }
}
