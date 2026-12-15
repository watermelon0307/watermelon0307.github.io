// One foreground peer and one role per grant. Realtime is an untrusted relay:
// never send the pairing secret, account ID, clipboard, tool output or conversation.
;(function (root, factory) {
  'use strict'
  const api = factory()
  if (typeof module !== 'undefined' && module.exports) module.exports = api
  else root.YWRemoteLink = api
})(globalThis, function () {
  'use strict'
  const enc = new TextEncoder(),
    dec = new TextDecoder()
  const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
  const random = () =>
    Array.from(crypto.getRandomValues(new Uint8Array(26)), (n) => alphabet[n & 31]).join('')
  const valid = (s) => typeof s === 'string' && /^[0-9A-HJKMNP-TV-Z]{26}$/.test(s)
  const hash = (s) => crypto.subtle.digest('SHA-256', enc.encode('warmth.remote.v1:' + s))
  const hex = (bytes) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
  const devices = ['電腦', 'Android', 'iPhone', 'iPad', '手機']
  const actions = new Map([
    ['file.saveText', '文字檔=今天的複習清單'],
    ['clipboard.writeText', '複製=要複製的文字'],
    ['display.awake', '常亮=10'],
    ['timer.start', '系統計時=10'],
    ['media.play', '音樂=播放'],
    ['media.pause', '音樂=暫停'],
    ['media.next', '音樂=下一首'],
    ['media.previous', '音樂=上一首'],
    ['media.setVolume', '音量=35'],
    ['system.vibrate', '震動'],
  ])
  const descriptions = {
    done: '接收裝置已確認完成',
    sent: '已交給接收裝置的系統處理，尚未確認完成',
    declined: '已拒絕，沒有執行',
    blocked: '權限或參數不符，沒有執行',
    failed: '接收裝置無法完成操作',
    unknown: '未能確認結果，請直接查看接收裝置，勿重複操作',
  }
  function result(code) {
    return {
      code,
      ok: code === 'done' || code === 'sent',
      verified: code === 'done',
      text: descriptions[code],
    }
  }
  function device(d) {
    return d.os === 'desktop'
      ? '電腦'
      : d.os === 'android'
        ? 'Android'
        : d.os === 'ios'
          ? d.device === 'tablet'
            ? 'iPad'
            : 'iPhone'
          : '手機'
  }
  function actor(a) {
    if (
      !a ||
      typeof a.id !== 'string' ||
      !a.id ||
      a.id.length > 128 ||
      typeof a.name !== 'string' ||
      !a.name.trim() ||
      a.name.length > 60 ||
      /[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(a.name)
    )
      return null
    return { id: a.id, name: a.name }
  }
  // Only bounded scalars, no arbitrary tool names, URLs, file paths or output fields.
  function params(T, id, p) {
    if (
      typeof id !== 'string' ||
      !actions.has(id) ||
      !p ||
      typeof p !== 'object' ||
      Array.isArray(p) ||
      T.setting(id) === 'off'
    )
      return null
    const fields = Object.keys(p)
    if (id === 'timer.start' || id === 'media.setVolume') {
      const k = id === 'timer.start' ? 'minutes' : 'level'
      if (
        !/^\d{1,3}$/.test(String(p[k])) ||
        !['number', 'string'].includes(typeof p[k]) ||
        +p[k] > (k === 'level' ? 60 : 120) ||
        fields.some((f) => f !== k && !(id === 'timer.start' && f === 'label' && p.label === ''))
      )
        return null
    } else if (id === 'display.awake') {
      if (fields.length !== 1 || !['number', 'string'].includes(typeof p.minutes)) return null
    } else if (id === 'clipboard.writeText' || id === 'file.saveText') {
      if (
        fields.length !== 1 ||
        typeof p.text !== 'string' ||
        /(?:\b(?:sk-|gh[pousr]_|sb_secret_|github_pat_|eyJ)[a-zA-Z0-9._-]{12,}|-----BEGIN .*PRIVATE KEY)/.test(
          p.text,
        )
      )
        return null
    } else if (fields.length) return null
    const v = T.validate(id, p)
    return v.error || T.haltCheck(id, v.params, null) ? null : v.params
  }

  async function codec(owner, secret, side) {
    const seed = JSON.stringify([owner, secret])
    const topic = 'yw-remote-' + hex(await hash('topic:' + seed))
    const key = await crypto.subtle.importKey('raw', await hash('key:' + seed), 'AES-GCM', false, [
      'encrypt',
      'decrypt',
    ])
    const alg = (iv, source) => ({ name: 'AES-GCM', iv, additionalData: enc.encode(source) })
    return {
      topic,
      async seal(packet) {
        const iv = crypto.getRandomValues(new Uint8Array(12))
        const encrypted = await crypto.subtle.encrypt(alg(iv, side), key, enc.encode(JSON.stringify(packet)))
        return btoa(String.fromCharCode(...iv, ...new Uint8Array(encrypted)))
      },
      async read(data) {
        if (typeof data !== 'string' || data.length > 8192) return null
        try {
          const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
          const raw = await crypto.subtle.decrypt(
            alg(bytes.slice(0, 12), side === 'sender' ? 'receiver' : 'sender'),
            key,
            bytes.slice(12),
          )
          return JSON.parse(dec.decode(raw))
        } catch {
          return null
        }
      },
    }
  }
  // Isolate the public broadcast client from the application's persisted Auth session.
  function relay(sdk, config, topic, receive, lost) {
    const client = sdk.createClient(config.supabaseUrl, config.supabasePublishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: topic },
    })
    const channel = client.channel(topic, { config: { broadcast: { ack: true, self: false } } })
    let closed = false
    channel.on('broadcast', { event: 'frame' }, ({ payload }) => {
      if (!closed) receive(payload?.data)
    })
    const ready = new Promise((resolve, reject) => {
      channel.subscribe((status) => {
        if (closed) return
        if (status === 'SUBSCRIBED') resolve()
        else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) {
          reject(Error('即時服務無法連線'))
          lost()
        }
      })
    })
    return {
      ready,
      async send(data) {
        if (closed || (await channel.send({ type: 'broadcast', event: 'frame', payload: { data } })) !== 'ok')
          throw Error('無法送達')
      },
      close() {
        closed = true
        client
          .removeChannel(channel)
          .catch(() => {})
          .finally(() => client.realtime.disconnect())
      },
    }
  }

  function create({ tools: T, owner, verify, open, ask, notify, visible, now = Date.now }) {
    let live = null,
      message = ''
    const listeners = new Set()
    const update = () => listeners.forEach((fn) => fn())
    const allowed = () =>
      Array.from(actions.keys()).filter((id) => T.setting(id) !== 'off' && T.available(id))
    const usable = (s) =>
      !!s &&
      s === live &&
      !T.stopped &&
      s.owner === owner() &&
      s.deadline > now() &&
      (!s.paired || now() - s.last < 30000)
    const linked = (s) => usable(s) && s.paired
    function state() {
      const s = live
      if (!s) return { phase: 'idle', message }
      return {
        phase: s.phase,
        side: s.side,
        peer: s.peer,
        code: s.phase === 'waiting' ? s.code : '',
        check: s.check,
        actor: s.actor?.name,
        deadline: s.deadline,
        remaining: T.MAX_STEPS - s.steps,
        tools: s.paired ? s.caps.map((id) => T.get(id).name) : [],
        busy: !!s.pending,
      }
    }
    function write(s, type, body = {}) {
      const frame = { type, from: s.id, to: s.other, seq: ++s.seq, at: now(), body }
      // Preserve ordering even when WebCrypto resolves out of order. Never retry.
      s.out = s.out
        .then(async () => {
          const data = await s.codec.seal(frame)
          if (type === 'bye' || usable(s)) await s.channel.send(data)
        })
        .catch(() => {
          if (s === live) close('連線中斷，請重新配對', false)
        })
      return s.out
    }
    function close(reason = '已中斷配對', tell = true) {
      const s = live
      if (!s) return
      live = null
      message = reason
      clearInterval(s.timer)
      if (s.pending) {
        const r = result(s.pending.sent ? 'unknown' : 'declined')
        T.recordLink(s.actor, '跨裝置', s.pending.tool, r)
        s.pending.cancel.abort()
        s.pending.finish?.(r)
      }
      if (s.channel) {
        if (tell && s.other) {
          const timer = setTimeout(() => s.channel.close(), 1500)
          write(s, 'bye').finally(() => {
            clearTimeout(timer)
            s.channel.close()
          })
        } else s.channel.close()
      }
      update()
    }
    const drop = (s, reason) => {
      if (s === live) close(reason)
    }
    function tick(s) {
      if (!usable(s)) return drop(s, '配對已過期、授權已變更或另一台裝置離線')
      if (s.pending && now() >= s.pending.until) return drop(s, '操作逾時，請到接收裝置確認')
      if (!s.paired) return
      if (now() - s.ping >= 8000) {
        s.ping = now()
        if (s.side === 'receiver') {
          // Pairing grants a snapshot. Installing a new capability must not extend it.
          const available = allowed()
          const next = s.granted.filter((id) => available.includes(id))
          if (next.join() !== s.caps.join()) {
            s.caps = next
            update()
          }
        }
        write(s, 'ping', s.side === 'receiver' ? { caps: s.caps } : {})
      }
    }
    function paired(s, caps) {
      s.phase = 'active'
      s.paired = true
      s.caps = caps
      s.granted = caps.slice()
      s.deadline = now() + 900000
      s.ping = s.last = now()
      update()
    }
    function accept() {
      const s = live
      if (!usable(s) || s.phase !== 'review' || !visible()) return
      const caps = allowed()
      if (!caps.length) return close('沒有可供配對的工具')
      paired(s, caps)
      write(s, 'accept', { caps })
    }
    function checkCaps(caps) {
      return Array.isArray(caps) && caps.length <= actions.size && caps.every((id) => actions.has(id))
        ? [...new Set(caps)]
        : []
    }
    function settle(s, p, code) {
      if (s !== live || s.pending !== p) return
      s.pending = null
      const r = result(code)
      T.recordLink(s.actor, s.side === 'sender' ? '送往' + s.peer : '來自' + s.peer, p.tool, r)
      if (s.side === 'receiver') write(s, 'result', { ref: p.ref, code })
      p.finish?.(r)
      notify(s.actor, r, p.tool)
      update()
    }
    async function incoming(s, b) {
      if (s.pending || !valid(b.ref) || s.used.has(b.ref) || s.steps >= T.MAX_STEPS) return
      s.steps++
      s.used.add(b.ref)
      const p = (s.pending = {
        ref: b.ref,
        tool: b.tool,
        cancel: new AbortController(),
        until: now() + 45000,
      })
      const value = params(T, b.tool, b.params)
      if (!actions.has(b.tool)) return drop(s, '不支援的裝置動作')
      if (!value || !visible() || !s.caps.includes(b.tool)) return settle(s, p, 'blocked')
      const g = T.gate({ origin: 'ta', authorized: true, tool: b.tool, params: value })
      if (!g.ok || !g.tool.blind || g.status.state !== 'ready') return settle(s, p, 'blocked')
      update()
      const yes = await ask({
        actor: s.actor,
        title: '來自' + s.peer + '，在這台' + device(T.device) + '執行',
        line: g.line,
        preview: value.text,
        sub: g.status.reason,
        signal: p.cancel.signal,
        button: '允許一次',
      })
      if (!linked(s) || s.pending !== p) return drop(s, '授權已失效')
      if (!yes) return settle(s, p, 'declined')
      if (!visible() || now() >= p.until || !allowed().includes(b.tool)) return settle(s, p, 'blocked')
      p.sent = true
      p.until = now() + 22000
      const r = await T.runConfirmed(b.tool, value, s.actor, g.status.via)
      if (linked(s))
        settle(
          s,
          p,
          r.ok ? (r.verified === true ? 'done' : 'sent') : r.code === 'timeout' ? 'unknown' : 'failed',
        )
    }
    async function receive(s, data) {
      const f = await s.codec.read(data)
      if (
        !usable(s) ||
        !f ||
        !valid(f.from) ||
        !Number.isSafeInteger(f.seq) ||
        f.seq <= s.read ||
        !Number.isSafeInteger(f.at) ||
        Math.abs(f.at - now()) > 30000 ||
        !f.body ||
        typeof f.body !== 'object'
      )
        return
      const b = f.body
      if (
        f.type === 'hello' &&
        s.phase === 'waiting' &&
        !f.to &&
        actor(b.actor) &&
        devices.includes(b.device)
      ) {
        s.actor = actor(b.actor)
        s.other = f.from
        s.peer = b.device
        s.read = f.seq
        s.code = ''
        s.check = hex(await hash(s.id + f.from))
          .slice(0, 6)
          .toUpperCase()
        if (!usable(s)) return
        s.phase = 'review'
        update()
        return write(s, 'review', { device: device(T.device) })
      }
      if (f.to !== s.id || (s.other && f.from !== s.other)) return
      if (f.type === 'review' && s.phase === 'joining' && devices.includes(b.device)) {
        s.other = f.from
        s.peer = b.device
        s.read = f.seq
        s.check = hex(await hash(f.from + s.id))
          .slice(0, 6)
          .toUpperCase()
        s.phase = 'confirming'
        update()
        return
      }
      if (!s.other) return
      s.read = f.seq
      s.last = now()
      if (f.type === 'bye') return close('另一台裝置已中斷配對', false)
      if (f.type === 'accept' && s.phase === 'confirming') return paired(s, checkCaps(b.caps))
      if (!linked(s)) return
      if (f.type === 'ping' && s.side === 'sender') {
        const next = checkCaps(b.caps).filter((id) => s.granted.includes(id))
        if (next.join() !== s.caps.join()) {
          s.caps = next
          update()
        }
      }
      if (f.type === 'request' && s.side === 'receiver') incoming(s, b).catch(() => drop(s, '無法處理請求'))
      if (
        f.type === 'result' &&
        s.side === 'sender' &&
        s.pending?.sent &&
        b.ref === s.pending.ref &&
        typeof b.code === 'string' &&
        Object.hasOwn(descriptions, b.code)
      )
        settle(s, s.pending, b.code)
    }
    async function begin(input, character) {
      if (live) return
      const side = input === undefined ? 'receiver' : 'sender'
      const code = side === 'receiver' ? random() : String(input).replace(/[\s-]/g, '').toUpperCase()
      const s = (live = {
        side,
        owner: owner(),
        phase: 'opening',
        actor: actor(character),
        code,
        id: random(),
        other: '',
        peer: '',
        seq: 0,
        read: 0,
        last: now(),
        deadline: now() + 15000,
        steps: 0,
        used: new Set(),
        out: Promise.resolve(),
        in: Promise.resolve(),
      })
      if (!s.owner || T.stopped) return close('請先登入餘溫，並確認裝置操作未暫停')
      if (!valid(code) || (side === 'sender' && !s.actor))
        return close('請選擇角色，並輸入完整的 26 碼配對碼')
      s.timer = setInterval(() => tick(s), 1000)
      update()
      try {
        await verify(s.owner)
        s.codec = await codec(s.owner, code, side)
        if (!usable(s)) return drop(s, '認證已過期')
        s.channel = open(
          s.codec.topic,
          (data) => {
            s.in = s.in.then(() => receive(s, data)).catch(() => drop(s, '無法處理裝置回應'))
          },
          () => drop(s, '即時連線已中斷，請重新配對'),
        )
        await s.channel.ready
        if (!usable(s)) return drop(s, '連線已過期')
        s.deadline = now() + (side === 'receiver' ? 180000 : 60000)
        s.phase = side === 'receiver' ? 'waiting' : 'joining'
        if (side === 'sender') {
          s.code = ''
          write(s, 'hello', { actor: s.actor, device: device(T.device) })
        }
        update()
      } catch {
        drop(s, '無法驗證帳號或建立即時連線，請確認網路並重新登入')
      }
    }
    function canSend(s, by) {
      return linked(s) && s.side === 'sender' && s.actor.id === by && !s.pending && s.steps < T.MAX_STEPS
    }
    function note(by) {
      const s = live
      if (!canSend(s, by)) return ''
      const list = s.caps
        .filter((id) => T.setting(id) !== 'off')
        .map((id) => '[[手機 跨機 ' + actions.get(id) + ']]')
      if (!list.length) return ''
      return (
        ' 【跨裝置】只有使用者明確要求在另一台' +
        s.peer +
        '上動作，才能在回覆最後加一個跨機標記。不要以本機操作代替。雙方都要確認，等收到執行回報後才說結果。只可用' +
        list.join('、') +
        '。純文字限 800 字，常亮 0–30 分鐘，計時 1–120 分鐘，音量上限 60%。'
      )
    }
    async function send(by, tool, raw) {
      const s = live
      if (!canSend(s, by) || !visible()) return result('blocked')
      const value = params(T, tool, raw)
      if (!value || !s.caps.includes(tool)) return result('blocked')
      const p = (s.pending = { ref: random(), tool, cancel: new AbortController(), until: now() + 45000 })
      s.steps++
      update()
      const yes = await ask({
        actor: s.actor,
        title: '將請求送往另一台' + s.peer,
        line: T.describe(tool, value),
        preview: value.text,
        sub: '接收端仍須確認。只傳送上方動作及內容。',
        button: '送出請求',
        signal: p.cancel.signal,
      })
      if (!linked(s) || s.pending !== p) {
        drop(s, '授權已失效')
        return result('unknown')
      }
      if (!yes || !visible() || now() >= p.until || !s.caps.includes(tool) || T.setting(tool) === 'off') {
        const code = yes ? 'blocked' : 'declined'
        settle(s, p, code)
        return result(code)
      }
      p.sent = true
      p.until = now() + 75000
      const done = new Promise((resolve) => {
        p.finish = resolve
      })
      write(s, 'request', { ref: p.ref, tool, params: value })
      return done
    }
    T.on((type) => {
      if (type === 'stop') close('已停止所有操作')
      if (type === 'status' && live?.pending && T.setting(live.pending.tool) === 'off') close('工具已關閉')
    })
    return {
      state,
      begin,
      accept,
      close,
      send,
      note,
      active: (by) => linked(live) && live.actor.id === by,
      on(fn) {
        listeners.add(fn)
        return () => listeners.delete(fn)
      },
    }
  }
  function browser(callbacks) {
    const config = window.YOWEN_AUTH_CONFIG
    function session() {
      try {
        return JSON.parse(localStorage.getItem('yowen_supabase_auth_v1'))
      } catch {
        return null
      }
    }
    function owner() {
      const s = session(),
        id = s?.user?.id
      if (
        !id ||
        !s.access_token ||
        !s.expires_at ||
        s.expires_at * 1000 <= Date.now() ||
        window.YWDevice?.privacy?.paused
      )
        return ''
      return JSON.stringify([id, window.YWIdn?.scope || ''])
    }
    const initial = owner()
    async function verify(identity) {
      if (identity !== initial || !crypto.subtle || !config) throw Error('登入已變更')
      const s = session()
      const res = await fetch(config.supabaseUrl + '/auth/v1/user', {
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(10000),
        headers: { apikey: config.supabasePublishableKey, Authorization: 'Bearer ' + s.access_token },
      })
      if (!res.ok || (await res.json()).id !== s.user.id || owner() !== identity) throw Error('請重新登入')
      if (!window.supabase?.createClient)
        await new Promise((ok, no) => {
          const lib = document.createElement('script')
          lib.src = new URL('vendor/supabase-js.2.119.2.js', document.baseURI).href
          lib.onload = ok
          lib.onerror = no
          document.head.appendChild(lib)
        })
    }
    const link = create({
      ...callbacks,
      tools: window.YWPhoneTools,
      owner,
      verify,
      visible: () => !document.hidden,
      open: (...args) => relay(window.supabase, config, ...args),
    })
    window.addEventListener('pagehide', () => link.close())
    window.addEventListener('offline', () => link.close('網路已中斷'))
    window.addEventListener('storage', (e) => {
      if (
        !e.key ||
        initial !== owner() ||
        e.key.endsWith('yw.phonetools.v1') ||
        e.key.includes('warmth.local.remote-grants.')
      )
        link.close('帳號或裝置權限已變更')
    })
    window.YWDevice?.on('privacy', () => {
      if (!owner()) link.close('裝置操作已暫停')
    })
    return link
  }
  return { create, relay, codec, browser }
})
