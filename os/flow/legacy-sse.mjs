// Legacy HTTP+SSE, for browser-direct services only. The POST URL can carry a
// session secret. Keep it in this module, never persist or log it.
const channels = new Map()
const versions = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']
const limit = 2 * 1024 * 1024
function deferred() {
  let resolve, reject
  const promise = new Promise((yes, no) => {
    resolve = yes
    reject = no
  })
  return { resolve, reject, promise }
}
function stopped() {
  return Error('SSE 連線已停止，請重新測試')
}
function checkedUrl(url, base) {
  const dest = new URL(url, base)
  if (
    dest.username ||
    dest.password ||
    dest.hash ||
    dest.origin !== new URL(base).origin ||
    !(
      dest.protocol === 'https:' ||
      (dest.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(dest.hostname))
    )
  )
    throw Error('拒絕不安全或跨站的 SSE 端點')
  return dest.href
}
class Channel {
  controller = new AbortController()
  pending = new Map()
  endpoint = deferred()
  sequence = 0
  constructor(key, s, changed) {
    this.key = key
    this.changed = changed
    this.origin = checkedUrl(s.url, s.url)
    this.headers = {}
    if (s.authType === 'apikey') this.headers['X-API-Key'] = s.auth
    else if (s.auth)
      this.headers.Authorization = /^(Bearer|Basic|Token)\s/i.test(s.auth) ? s.auth : 'Bearer ' + s.auth
    this.read().catch((e) => this.close(e))
    this.ready = this.initialize().catch((e) => {
      this.close(e)
      throw e
    })
  }
  close(error = stopped()) {
    if (this.controller.signal.aborted) return
    if (channels.get(this.key) === this) channels.delete(this.key)
    clearTimeout(this.idle)
    this.controller.abort()
    this.endpoint.reject(error)
    for (const q of this.pending.values()) q.reject(error)
    this.pending.clear()
  }
  refresh() {
    clearTimeout(this.idle)
    if (!this.pending.size) this.idle = setTimeout(() => this.close(), 90000)
  }
  async initialize() {
    this.post = await this.endpoint.promise
    const result = await this.send('initialize', {
      protocolVersion: versions[0],
      capabilities: {},
      clientInfo: { name: 'warmth-connect', version: '2.0.0' },
    })
    if (!versions.includes(result?.protocolVersion) || !result.capabilities)
      throw Error('不支援的 SSE 協議版本')
    await this.send('notifications/initialized', {}, true)
    return result
  }
  async read() {
    const response = await fetch(this.origin, {
      headers: { ...this.headers, Accept: 'text/event-stream' },
      credentials: 'omit',
      redirect: 'error',
      signal: this.controller.signal,
    })
    if (
      !response.ok ||
      !response.body ||
      !/text\/event-stream/i.test(response.headers.get('content-type') || '')
    )
      throw Error('SSE 握手失敗 · HTTP ' + response.status)
    const reader = response.body.getReader(),
      decoder = new TextDecoder()
    let buffer = ''
    try {
      while (true) {
        const { value, done } = await reader.read()
        if (done) throw stopped()
        buffer += decoder.decode(value, { stream: true })
        if (buffer.length > limit) throw Error('SSE 事件超過上限')
        let split
        while ((split = /\r?\n\r?\n/.exec(buffer))) {
          const event = buffer.slice(0, split.index)
          buffer = buffer.slice(split.index + split[0].length)
          const lines = event.split(/\r?\n/)
          const type =
            lines
              .find((l) => l.startsWith('event:'))
              ?.slice(6)
              .trim() || 'message'
          const data = lines
            .filter((l) => l.startsWith('data:'))
            .map((l) => l.slice(5).replace(/^ /, ''))
            .join('\n')
          if (!data) continue
          if (type === 'endpoint') {
            if (this.post) throw Error('SSE 端點已變更')
            this.endpoint.resolve(checkedUrl(data, this.origin))
          } else if (type === 'message') {
            const msg = JSON.parse(data)
            if (msg.jsonrpc !== '2.0') throw Error('SSE 訊息格式無效')
            if (/^notifications\/(tools|resources|prompts)\/list_changed$/.test(msg.method)) {
              this.changed?.(msg.method)
              continue
            }
            const reply = this.pending.get(msg.id)
            if (!reply || msg.method) continue
            if (msg.error) reply.reject(Error('SSE 工具服務回報錯誤 ' + Number(msg.error.code)))
            else if (msg.result == null) reply.reject(Error('SSE 回應缺少結果'))
            else reply.resolve(msg.result)
          }
        }
      }
    } finally {
      reader.cancel().catch(() => {})
    }
  }
  async send(method, params, notify = false) {
    if (this.controller.signal.aborted) throw stopped()
    const msg = { jsonrpc: '2.0', method, params }
    const reply = deferred()
    if (!notify) {
      msg.id = ++this.sequence
      this.pending.set(msg.id, reply)
    }
    clearTimeout(this.idle)
    try {
      const transmit = fetch(this.post, {
        method: 'POST',
        credentials: 'omit',
        redirect: 'error',
        signal: this.controller.signal,
        headers: { ...this.headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(msg),
      }).then((r) => {
        r.body?.cancel().catch(() => {})
        if (!r.ok) throw Error('SSE 傳送失敗 · HTTP ' + r.status)
      })
      if (notify) {
        await transmit
        return null
      }
      return (await Promise.all([transmit, reply.promise]))[1]
    } finally {
      this.pending.delete(msg.id)
      if (!this.controller.signal.aborted) this.refresh()
    }
  }
}
export function disconnectAll() {
  for (const client of channels.values()) client.close()
}
globalThis.addEventListener?.('pagehide', disconnectAll)
export async function legacyRequest(s, method, params, { signal, notify, changed } = {}) {
  if (s.via !== 'direct') throw Error('舊版 SSE 僅支援直連')
  if (signal?.aborted) throw stopped()
  const key = JSON.stringify([s.id, s.url, s.authType, s.auth])
  let client = channels.get(key)
  if (!client) {
    if (channels.size >= 6) {
      const idle = [...channels.values()].find((c) => !c.pending.size && c.post)
      if (idle) idle.close()
      else throw Error('SSE 連線已達上限')
    }
    client = new Channel(key, s, changed)
    channels.set(key, client)
  }
  const abort = () => client.close(Error('SSE 請求已取消或逾時'))
  signal?.addEventListener('abort', abort, { once: true })
  try {
    const hello = await client.ready
    if (signal?.aborted) throw stopped()
    if (method === 'initialize') return hello
    if (method === 'notifications/initialized') return null
    return await client.send(method, params, notify)
  } finally {
    signal?.removeEventListener('abort', abort)
  }
}
