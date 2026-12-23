/* Non-exportable, per-account device keys. The endpoint, account and transport
   are authenticated together so a restored configuration cannot redirect a token. */
;(function () {
  'use strict'
  if (window.WMCPVault) return
  const encoder = new TextEncoder(),
    decoder = new TextDecoder(),
    cache = new Map()
  function owner() {
    try {
      const cloud = JSON.parse(localStorage.getItem('yowen_supabase_auth_v1') || 'null')?.user?.id
      if (cloud) return String(cloud)
      const user = JSON.parse(localStorage.getItem('yowen_session') || 'null')?.id
      return user ? 'local:' + String(user) : 'guest'
    } catch {
      return null
    }
  }
  const initial = owner()
  // Keep the original installation's keys where they are. Other signed-in
  // accounts receive separate physical keys even on an origin identity, where
  // yw-idn would otherwise leave the same localStorage keys unprefixed.
  const marker = 'warmth.local.mcp-first-owner'
  const ownsKey = (k) =>
    /^warmth\.(connect\.(servers|perms|tasks|log)|mcp\.(roles|mem|chat|fav|flows|calls))$/.test(k)
  function prefix(user) {
    try {
      let first = localStorage.getItem(marker)
      if (user && !first) {
        localStorage.setItem(marker, user)
        first = localStorage.getItem(marker)
      }
      if (user && first === user) return ''
    } catch {
      /* Never fall through to the unscoped store on a storage error. */
    }
    return 'warmth.local.mcp-account.' + encodeURIComponent(user || 'locked') + '.'
  }
  const localPrefix = prefix(initial)
  const keyFor = (k) => (ownsKey(k) ? localPrefix + k : k)
  const storageKey = keyFor('warmth.connect.servers')
  // The cloud save service may finish logging in after this script loads.
  function logicalKey(k) {
    if (!ownsKey(k) && !k.startsWith('warmth.local.mcp-account.')) return k
    const p = prefix(owner())
    if (ownsKey(k)) return p ? null : k
    if (p && k.startsWith(p) && ownsKey(k.slice(p.length))) return k.slice(p.length)
    return k
  }
  const physicalKey = (k) => (ownsKey(k) ? prefix(owner()) + k : k)
  const read = () => JSON.parse(localStorage.getItem(storageKey) || '[]')
  // 純函式，供憑證庫、備份和回應遮蔽共用。不讀取任何已儲存的服務。
  function inspectUrl(raw) {
    if (typeof raw !== 'string' || !/^https?:\/\//i.test(raw.trim())) return null
    let u
    try { u = new URL(raw) } catch (_) { return null }
    const secrets = []
    function remember(text) {
      if (!text) return
      secrets.push(text)
      try {
        const decoded = decodeURIComponent(text)
        if (decoded !== text) secrets.push(decoded)
      } catch (_) { /* 原值仍會遮蔽 */ }
    }
    const login = !!(u.username || u.password)
    remember(u.username)
    remember(u.password)
    remember(u.hash.slice(1))
    u.username = u.password = u.hash = ''
    // 播放器現行的 /mcp-<鑰匙>/mcp 和較早的 /mcp/<鑰匙> 都將密碼藏在路徑。
    // 只匹配規定的 16–128 字元，避免遮掉名為 mcp-servers 的一般公開路徑。
    let path
    try { path = decodeURIComponent(u.pathname) } catch (_) { return null }
    const masked = path.replace(/\/mcp-([a-z0-9_-]{16,128})\/mcp(?=\/|$)/ig, (_, key) => {
      remember(key)
      return '/mcp-~device-key~/mcp'
    }).replace(/\/mcp\/([a-z0-9_-]{16,128})(?=\/|$)/ig, (_, key) => {
      remember(key)
      return '/mcp/~device-key~'
    })
    const changed = masked !== path
    if (changed) {
      if (/[?#\\]/.test(masked)) return null
      remember(u.pathname)
      u.pathname = masked
    }
    const publicBase = u.origin + u.pathname.replace(/\/+$/,'')
    const endpoint = login || changed ? u.origin + u.pathname : raw.split(/[?#]/)[0]
    const hidden = /^(?:(?:x[_-]?)?(?:api|app|access|secret|client)?[_-]?key|ak|(?:access|refresh|id|api|auth|bearer|session)?[_-]?token|auth(?:orization)?|(?:client|app|api)?[_-]?secret|password|passwd|pwd|passcode|credential|authorization[_-]?code|session(?:[_-]?id)?|sig(?:nature)?|x[_-]goog[_-]api[_-]key|x[_-]auth[_-]token|x-amz-(?:signature|security-token|credential))$/i
    const params = new URLSearchParams()
    for (const [name,value] of u.searchParams) {
      if (hidden.test(name)) {
        remember(value)
        params.append(name,'')
      } else {
        params.append(name,value)
      }
    }
    u.search = params.toString()
    return { publicUrl:u.href, endpoint, publicBase, secrets }
  }
  const legacyEndpoint = (s) => String(s.url || '').split(/[?#]/)[0]
  const endpoint = (s) => inspectUrl(s.url)?.endpoint || ''
  const binding = (s,legacy) => JSON.stringify([initial, s.id, legacy ? legacyEndpoint(s) : endpoint(s), s.via, s.transport, s.authType].concat(s.authName ? [s.authName] : []))
  function needsSeal(s) {
    return !!(s.auth || s.session || (s.url && endpoint(s) !== s.url))
  }
  let database,
    key,
    revision = 0
  function open() {
    if (!database)
      database = new Promise((ok, no) => {
        const r = indexedDB.open('warmth.mcp.vault.' + initial, 1)
        r.onupgradeneeded = () => r.result.createObjectStore('vault')
        r.onsuccess = () => {
          // 別的頁面要刪掉整個庫（清除資料）時讓開，下次用到再重開
          r.result.onversionchange = () => { r.result.close(); database = key = undefined }
          ok(r.result)
        }
        r.onerror = () => no(r.error)
      })
    return database
  }
  async function transaction(id, fn) {
    if (!initial || owner() !== initial) throw Error('帳號已切換')
    const db = await open()
    return new Promise((ok, no) => {
      const tx = db.transaction('vault', fn ? 'readwrite' : 'readonly'),
        store = tx.objectStore('vault'),
        r = store.get(id)
      let value
      r.onsuccess = () => {
        value = fn ? fn(r.result) : r.result
        if (fn) {
          if (value == null) store.delete(id)
          else store.put(value, id)
        }
      }
      tx.oncomplete = () => ok(value)
      tx.onabort = () => no(tx.error)
    })
  }
  async function deviceKey() {
    if (!key) {
      const candidate = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
        'encrypt',
        'decrypt',
      ])
      key = await transaction('deviceKey', (old) => old || candidate)
    }
    return key
  }
  async function seal(s) {
    if (String(s.url || '').includes('~device-key~')) throw Error('請先補上這台裝置的服務金鑰')
    if (s.url && !inspectUrl(s.url)) throw Error('服務網址格式錯誤')
    if (!needsSeal(s)) {
      delete s.vaultRef
      return
    }
    if (!crypto.subtle) throw Error('憑證加密需要 HTTPS 或 localhost')
    const id = crypto.randomUUID(),
      iv = crypto.getRandomValues(new Uint8Array(12))
    const data = { url: s.url, auth: s.auth || '', session: s.session || '' }
    const bound = binding(s)
    const cipher = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: encoder.encode(bound) },
      await deviceKey(),
      encoder.encode(JSON.stringify(data)),
    )
    if (owner() !== initial) throw Error('帳號已切換')
    await transaction(id, () => ({ iv, cipher, version:2 }))
    if (owner() !== initial) throw Error('帳號已切換')
    revision++
    cache.set(id, { data, bound })
    s.vaultRef = id
  }
  function restore(s) {
    if (!s.vaultRef) return
    const item = cache.get(s.vaultRef)
    if (item && owner() === initial && item.bound === binding(s,item.legacy)) Object.assign(s, item.data)
    else {
      s.err = '請在原帳號及裝置解鎖，或重新填入金鑰'
      s.auth = ''
      s.session = ''
      s.locked = true
    }
  }
  function strip(s) {
    if (!s.vaultRef) return s
    const item = cache.get(s.vaultRef)
    const data = item?.data
    if (data && s.url === data.url && s.auth === data.auth) data.session = s.session || ''
    return { ...s, url: item?.legacy ? legacyEndpoint(s) : endpoint(s), auth: '', session: '' }
  }
  async function remove(ref) {
    if (!/^[a-f0-9-]{36}$/i.test(ref || '')) return
    cache.delete(ref)
    revision++
    await transaction(ref, () => null)
  }
  // 不屬於任何萬物互聯服務的單獨金鑰（目前只有 os/GitHub.html 的 Token）。同一把裝置金鑰、同一個庫：
  // 只在這台的 IndexedDB，不進 localStorage，所以存檔、匯出、雲端同步都帶不走。用途名稱一起驗證，不能換給別的用途。
  const sealed = (name) => {
    if (!/^[a-z][a-z0-9-]{1,30}$/.test(name || '')) throw Error('金鑰名稱不對')
    return { id: 'secret:' + name, additionalData: encoder.encode(JSON.stringify([initial, 'secret', name])) }
  }
  async function putSecret(name, value) {
    const { id, additionalData } = sealed(name)
    if (!crypto.subtle) throw Error('憑證加密需要 HTTPS 或 localhost')
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData }, await deviceKey(), encoder.encode(JSON.stringify(value)))
    await transaction(id, () => ({ iv, cipher, version: 2 }))
  }
  async function getSecret(name) {
    const { id, additionalData } = sealed(name)
    const record = await transaction(id)
    if (!record) return null
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: record.iv, additionalData }, await deviceKey(), record.cipher)
    if (!here()) throw Error('帳號已切換')
    return JSON.parse(decoder.decode(plain))
  }
  const dropSecret = async (name) => { await transaction(sealed(name).id, () => null) }
  // 「清除全部資料」與刪除帳號用：整個庫連同裝置金鑰一起刪掉。只刪這一頁打開時的那個帳號。
  function wipe() {
    cache.clear()
    revision++
    if (initial) indexedDB.deleteDatabase('warmth.mcp.vault.' + initial)
  }
  function here() {
    return !!initial && owner() === initial && window.YWIdn?.isCurrent?.() !== false
  }
  // 舊版常把音樂金鑰留在網址，或用未遮蔽的路徑綁定密文。先存新密文，確認資料沒變再換參照。
  // 空間不足、身分改變、其他分頁剛編輯或解鎖失敗，一律保留原紀錄。
  async function upgrade(row) {
    if (!here() || !row?.id || !needsSeal(row) || !inspectUrl(row.url)) return
    const local = { ...row }
    if (local.vaultRef) restore(local)
    if (local.locked) return
    await seal(local)
    if (!local.vaultRef || local.vaultRef === row.vaultRef) return
    let saved = false
    try {
      if (!here()) return
      const list = read()
      const index = list.findIndex(x => x?.id === row.id)
      if (index < 0 || JSON.stringify(list[index]) !== JSON.stringify(row)) return
      list[index] = strip(local)
      localStorage.setItem(storageKey, JSON.stringify(list))
      saved = true
    } finally {
      const obsolete = saved ? row.vaultRef : local.vaultRef
      if (obsolete && here() && !read().some(x => x?.vaultRef === obsolete)) await remove(obsolete)
    }
  }
  async function load() {
    const all = read()
    if (!Array.isArray(all) || !here()) return
    const used = new Set(all.map(row => row?.vaultRef))
    for (const ref of cache.keys())
      if (!used.has(ref)) {
        cache.delete(ref)
        revision++
      }
    for (const s of all) {
      if (!s?.vaultRef || cache.has(s.vaultRef)) continue
      try {
        const record = await transaction(s.vaultRef)
        if (!record || !here()) continue
        const legacy = record.version !== 2
        const bound = binding(s,legacy)
        const plain = await crypto.subtle.decrypt(
          { name:'AES-GCM', iv:record.iv, additionalData:encoder.encode(bound) },
          await deviceKey(),
          record.cipher,
        )
        if (!here()) return
        cache.set(s.vaultRef, { bound, legacy, data:JSON.parse(decoder.decode(plain)) })
        revision++
      } catch {
        /* Invalid or stale credentials stay locked. */
      }
    }
    if (all.some(s => s?.id && needsSeal(s))) {
      const migrate = async () => {
        for (const row of all) {
          if (!here()) return
          try { await upgrade(row) } catch (_) { /* 下次啟動再試 */ }
        }
      }
      const locks = window.navigator?.locks
      if (locks) await locks.request('warmth.mcp.migrate.' + initial, migrate)
      else await migrate()
    }
  }
  let loading = Promise.resolve()
  function hydrate() {
    loading = loading.then(load,load)
    return loading
  }
  const ready = hydrate().catch(() => {})
  window.addEventListener('storage', (e) => {
    if (owner() !== initial) {
      cache.clear()
      revision++
      return
    }
    if (e.key?.endsWith(storageKey)) hydrate().catch(() => {})
  })
  window.WMCPVault = {
    owner,
    inspectUrl,
    needsSeal,
    keyFor,
    logicalKey,
    physicalKey,
    seal,
    restore,
    strip,
    remove,
    putSecret,
    getSecret,
    dropSecret,
    wipe,
    ready,
    hydrate,
    get revision() {
      return revision
    },
  }
})()
