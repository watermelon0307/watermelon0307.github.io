import { check } from './graph.mjs'
export const tables = ['flows', 'runs', 'schedules', 'settings', 'skills', 'audit']
export function account() {
  try {
    const user = globalThis.WMCP?.owner
      ? globalThis.WMCP.owner()
      : JSON.parse(localStorage.getItem('yowen_supabase_auth_v1') || 'null')?.user?.id || 'guest'
    check(
      user && globalThis.YWIdn?.isCurrent?.() !== false && globalThis.WOS?.isCurrentProfile?.() !== false,
      '帳號已切換',
    )
    return user
  } catch {
    throw Error('目前帳號資料無效，請重新登入')
  }
}
export async function browserStore() {
  const user = account(),
    identity = globalThis.YWIdn?.scope,
    scope = 'warmth.flow.v1.' + user
  const db = await new Promise((yes, no) => {
    const req = indexedDB.open(scope, 2)
    req.onupgradeneeded = () => {
      for (const t of tables) if (!req.result.objectStoreNames.contains(t)) req.result.createObjectStore(t)
      const runs = req.transaction.objectStore('runs')
      runs.createIndex('status', 'status')
      runs.createIndex('created', 'created')
    }
    req.onsuccess = () => yes(req.result)
    req.onerror = () => no(req.error)
    req.onblocked = () => no(Error('其他視窗正在使用舊資料庫'))
  })
  db.onversionchange = () => db.close()
  function ensureOwner() {
    check(user === account() && identity === globalThis.YWIdn?.scope, '帳號已變更，請重新載入')
  }
  function operation(table, key, fn) {
    ensureOwner()
    return new Promise((ok, no) => {
      const tx = db.transaction(table, fn ? 'readwrite' : 'readonly'),
        store = tx.objectStore(table)
      const req = key === undefined ? store.getAll() : store.get(key)
      let value
      req.onsuccess = () => {
        try {
          ensureOwner()
          value = fn ? fn(req.result) : req.result
          if (fn) {
            if (value === undefined) store.delete(key)
            else store.put(value, key)
          }
        } catch (e) {
          tx.abort()
          no(e)
        }
      }
      tx.oncomplete = () => {
        try {
          ensureOwner()
          ok(value)
        } catch (e) {
          no(e)
        }
      }
      tx.onabort = () => no(tx.error || Error('無法儲存'))
    })
  }
  function query(index, value, limit = 1000) {
    ensureOwner()
    return new Promise((ok, no) => {
      const rows = [],
        tx = db.transaction('runs'),
        cursor = tx.objectStore('runs').index(index).openCursor(value, 'prev')
      cursor.onsuccess = () => {
        const c = cursor.result
        if (!c || rows.length === limit) {
          try {
            ensureOwner()
            return ok(rows)
          } catch (e) {
            return no(e)
          }
        }
        const {
          id,
          flow,
          status,
          version,
          updated,
          created,
          priority,
          nextWake,
          expiresAt,
          name,
          steps,
          error,
        } = c.value
        rows.push({
          id,
          flow,
          status,
          version,
          updated,
          created,
          priority,
          nextWake,
          expiresAt,
          name,
          error,
          completed: Object.values(steps).filter((s) => s.status === 'Completed').length,
          uncertain: Object.values(steps).some((s) => s.uncertain),
          retryable: status === 'Failed' && Object.values(steps).some((s) => s.status === 'Failed'),
        })
        c.continue()
      }
      cursor.onerror = () => no(cursor.error)
    })
  }
  const active = async () =>
    (
      await Promise.all(['Queued', 'Running', 'Paused', 'WaitingApproval'].map((s) => query('status', s)))
    ).flat()
  return {
    scope,
    active,
    recent: () => query('created', null, 60),
    change: operation,
    get: (t, k) => operation(t, k),
    list: (t) => operation(t),
  }
}
