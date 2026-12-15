// Local WARMTH OS event adapters. The subscription contains only a source and,
// for personal conversations, a character and explicit literal prefix. The
// public events endpoint can never impersonate a native event.
import { check, safeData, size, validId } from './graph.mjs'

export const eventSources = Object.freeze({
  start: '餘溫啟動',
  chat: '指定角色收到文字',
  plans: '生活助手新增或編輯行程',
  world: '世界書已儲存',
  vocab: '單字本新增項目',
  academy: '語伴學院進度已儲存',
  theme: '系統配色已更新',
})
export function checkSubscription(c, graph) {
  check(c.event === 'warmth' && Object.hasOwn(eventSources, c.source), '應用事件類型錯誤')
  if (c.source === 'chat' || c.source === 'plans') {
    check(graph.character && c.actor === graph.character, '此事件需要先指定執行角色並發布')
  } else check(!c.actor, '這個來源不支援指定角色')
  if (c.source === 'chat') {
    check(
      typeof c.phrase === 'string' && /^#[\p{L}\p{N}_-]{1,30}$/u.test(c.phrase),
      '請用 # 開頭的口令，例如 #複習',
    )
    check(typeof c.forward === 'boolean', '請設定訊息共享範圍')
  } else check(!c.forward && !c.phrase, '只允許聊天口令轉交輸入')
}

export function matches(c, event) {
  if (!c.source || c.source !== event.source) return false
  if (c.source === 'plans') return !!event.actor && c.actor === event.actor
  if (c.source !== 'chat') return true
  return (
    typeof event.text === 'string' &&
    !!event.actor &&
    c.actor === event.actor &&
    event.text.trim().split(/\s+/, 1)[0] === c.phrase
  )
}

async function eventKey(source, ref) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source + '\n' + ref))
  return (
    'evt' + Array.from(new Uint8Array(digest).slice(0, 24), (b) => b.toString(16).padStart(2, '0')).join('')
  )
}
export async function emitNative(runtime, event, allowed) {
  check(
    runtime.host.nativeEvents && Object.hasOwn(eventSources, event.source) && validId(event.id),
    '應用事件無效',
  )
  return runtime.serial(async () => {
    if (!allowed() || (await runtime.db.get('settings', 'stop'))?.on) return []
    const launched = []
    for (const s of await runtime.db.list('schedules')) {
      const c = s.config
      if (!s.on || !matches(c, event) || !allowed(c.actor)) continue
      const flow = await runtime.db.get('flows', s.flow)
      const graph = flow?.versions?.[s.version - 1]?.graph
      if (!graph) continue
      checkSubscription(c, graph)
      const body = c.forward ? event.text.trim().slice(c.phrase.length).trim() : c.message || ''
      check(size(safeData(body)) <= 32768, '觸發內容過長')
      if (!allowed(c.actor)) continue
      const key = s.id + '_' + event.id
      const id = await runtime.scheduled(s.id, key, body)
      if (id) launched.push(id)
    }
    return launched
  })
}

export function subscribeToApps({ runtime, api, scope, allowed, lock, notify }) {
  const subscriptions = () => runtime.db.list('schedules')
  let watched = new Set(),
    commands = new Set(),
    serial = 0
  async function refresh() {
    const current = ++serial
    const rows = await subscriptions()
    if (serial !== current) return
    const on = rows.filter((s) => s.on && s.config.source).map((s) => s.config)
    watched = new Set(on.map((c) => c.source))
    commands = new Set(on.filter((c) => c.source === 'chat').map((c) => c.phrase))
  }
  const handle = async (source, ref, details = {}) => {
    if (!watched.has(source) || !ref || !allowed(details.actor)) return
    const id = await eventKey(source, ref)
    const results = await lock(() => emitNative(runtime, { source, id, ...details }, allowed))
    if (results.length) await refresh()
  }
  const failure = () => notify('工作流事件未完成', '請檢查排程與授權')
  const onEvent = async (e) => {
    if (!allowed()) return
    if (e?.type === 'flow_source' && ['vocab', 'world', 'plans'].includes(e.source)) {
      return handle(e.source, e.ref, { actor: e.actor })
    }
    if (!watched.has('chat') || e?.type !== 'message') return
    const m = e.message
    if (
      m?.sender !== 'user' ||
      m.kind !== 'text' ||
      !m.id ||
      !m.conversationId ||
      !Number.isFinite(m.createdAt) ||
      Math.abs(Date.now() - m.createdAt) > 60000 ||
      typeof m.content !== 'string' ||
      !m.content.trimStart().startsWith('#') ||
      !commands.has(m.content.trim().split(/\s+/, 1)[0])
    )
      return
    const rows = await api('conversations', AbortSignal.timeout(7000))
    const thread = rows.find((r) => r.id === m.conversationId && r.type === 'direct')
    const actor = thread?.members?.[0]
    if (!actor || !allowed(actor)) return
    return handle('chat', JSON.stringify([thread.id, m.id]), { actor, text: m.content })
  }
  const onStorage = (e) => {
    const strip = window.YWIdn?.scope ? 'idn:' + window.YWIdn.scope + ':' : ''
    const key = e.key
    if (!key || e.newValue == null) return
    const source = key === strip + 'warmth.academy.v1' ? 'academy' : key === 'warmth.ui.tone' ? 'theme' : ''
    if (source && watched.has(source)) {
      // No contents of a settings file appear in the task input or audit log.
      handle(
        source,
        JSON.stringify([Math.floor(Date.now() / 1000), e.newValue.length, e.newValue.slice(-256)]),
      ).catch(failure)
    }
  }
  const init = async () => {
    await refresh()
    window.WarmthOS.subscribe((e) => {
      onEvent(e).catch(failure)
    })
    window.addEventListener('storage', onStorage)
    await handle('start', scope + '.' + performance.timeOrigin)
  }
  init().catch(failure)
  return () => refresh().catch(failure)
}
