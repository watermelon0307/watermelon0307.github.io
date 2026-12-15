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
  const endpoint = (s) => String(s.url || '').split(/[?#]/)[0]
  const binding = (s) => JSON.stringify([initial, s.id, endpoint(s), s.via, s.transport, s.authType])
  let database,
    revision = 0
  function open() {
    if (!database)
      database = new Promise((ok, no) => {
        const r = indexedDB.open('warmth.mcp.vault.' + initial, 1)
        r.onupgradeneeded = () => r.result.createObjectStore('vault')
        r.onsuccess = () => ok(r.result)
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
  let key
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
    if (!s.auth && !s.session && endpoint(s) === s.url) {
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
    await transaction(id, () => ({ iv, cipher }))
    revision++
    cache.set(id, { data, bound })
    s.vaultRef = id
  }
  function restore(s) {
    if (!s.vaultRef) return
    const item = cache.get(s.vaultRef)
    if (item && owner() === initial && item.bound === binding(s)) Object.assign(s, item.data)
    else {
      s.err = '請在原帳號及裝置解鎖，或重新填入金鑰'
      s.auth = ''
      s.session = ''
      s.locked = true
    }
  }
  function strip(s) {
    if (!s.vaultRef) return s
    const data = cache.get(s.vaultRef)?.data
    if (data && s.url === data.url && s.auth === data.auth) data.session = s.session || ''
    return { ...s, url: endpoint(s), auth: '', session: '' }
  }
  async function remove(ref) {
    if (!/^[a-f0-9-]{36}$/i.test(ref || '')) return
    cache.delete(ref)
    revision++
    await transaction(ref, () => null)
  }
  async function hydrate() {
    const all = read()
    for (const ref of cache.keys())
      if (!all.some((row) => row.vaultRef === ref)) {
        cache.delete(ref)
        revision++
      }
    for (const s of all) {
      if (!s.vaultRef || cache.has(s.vaultRef)) continue
      try {
        const record = await transaction(s.vaultRef),
          bound = binding(s)
        if (!record) continue
        const plain = await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: record.iv, additionalData: encoder.encode(bound) },
          await deviceKey(),
          record.cipher,
        )
        cache.set(s.vaultRef, { bound, data: JSON.parse(decoder.decode(plain)) })
        revision++
      } catch {
        /* Invalid or stale credentials stay locked. */
      }
    }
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
    keyFor,
    logicalKey,
    physicalKey,
    seal,
    restore,
    strip,
    remove,
    ready,
    hydrate,
    get revision() {
      return revision
    },
  }
})()
