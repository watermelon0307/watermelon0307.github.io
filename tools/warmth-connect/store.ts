import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { createHmac, createCipheriv, createDecipheriv, randomBytes, hkdfSync, randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'

const tables = {
  flows: 'workflows',
  runs: 'workflow_runs',
  schedules: 'workflow_schedules',
  settings: 'workflow_settings',
  skills: 'skills',
  audit: 'audit_logs',
  servers: 'mcp_servers',
  vault: 'credential_refs',
  devices: 'device_registry',
}
type Table = keyof typeof tables
export function openDatabase(path: string) {
  const db = new DatabaseSync(path)
  if (Number(db.prepare('PRAGMA user_version').get()?.user_version) > 4) throw Error('資料庫版本較新')
  db.exec(readFileSync(new URL('./migration.sql', import.meta.url), 'utf8'))
  return db
}
export function workerLease(db: DatabaseSync) {
  const holder = randomUUID()
  const period = 20000
  let owned = false
  function acquire() {
    const at = Date.now()
    const result = db
      .prepare(
        'INSERT INTO worker_lease(slot,holder,expires) VALUES(1,?,?) ON CONFLICT(slot) DO UPDATE SET holder=excluded.holder,expires=excluded.expires WHERE worker_lease.expires<=?',
      )
      .run(holder, at + period, at)
    if (!result.changes) throw Error('另一台背景主機正在執行。若剛中斷，請等候 20 秒再啟動。')
    owned = true
  }
  function release() {
    if (owned) db.prepare('DELETE FROM worker_lease WHERE holder=?').run(holder)
    owned = false
  }
  function assertOwner() {
    if (
      !owned ||
      db.prepare('SELECT holder FROM worker_lease WHERE slot=1 AND expires>?').get(Date.now())?.holder !==
        holder
    )
      throw Error('背景主機已失去執行鎖')
  }
  function renew() {
    if (
      !owned ||
      !db
        .prepare('UPDATE worker_lease SET expires=? WHERE slot=1 AND holder=?')
        .run(Date.now() + period, holder).changes
    )
      throw Error('無法更新執行鎖')
  }
  return { acquire, release, assertOwner, renew }
}
export function workspace(db: DatabaseSync, owner: string, key: Buffer, guard = () => {}) {
  if (key.byteLength !== 32) throw Error('需要 32 位元組主密鑰')
  const secret = Buffer.from(hkdfSync('sha256', key, Buffer.from(owner), 'warmth.connect.v1', 32))
  const bindingKey = Buffer.from(hkdfSync('sha256', key, Buffer.from(owner), 'warmth.bindings.v1', 32))
  const fingerprint = (v: unknown) => createHmac('sha256', bindingKey).update(JSON.stringify(v)).digest('hex')
  const events = new EventEmitter()
  function table(t: Table) {
    if (!Object.hasOwn(tables, t)) throw Error('資料表錯誤')
    return tables[t]
  }
  const aad = (t: Table, id: string) => Buffer.from(JSON.stringify([owner, t, id]))
  function decrypt(t: Table, row: any) {
    if (!row) return
    const blob = Buffer.from(row.payload)
    const cipher = createDecipheriv('aes-256-gcm', secret, blob.subarray(0, 12))
    cipher.setAAD(aad(t, row.id))
    cipher.setAuthTag(blob.subarray(12, 28))
    return JSON.parse(Buffer.concat([cipher.update(blob.subarray(28)), cipher.final()]).toString())
  }
  function put(t: Table, id: string, value: any) {
    if (value === undefined) {
      db.prepare('DELETE FROM ' + table(t) + ' WHERE owner=? AND id=?').run(owner, id)
      return
    }
    const iv = randomBytes(12),
      cipher = createCipheriv('aes-256-gcm', secret, iv)
    cipher.setAAD(aad(t, id))
    const data = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()])
    const blob = Buffer.concat([iv, cipher.getAuthTag(), data])
    db.prepare('INSERT OR REPLACE INTO ' + table(t) + '(owner,id,payload,updated) VALUES (?,?,?,?)').run(
      owner,
      id,
      blob,
      Date.now(),
    )
  }
  const get = (t: Table, id: string) =>
    decrypt(t, db.prepare('SELECT id,payload FROM ' + table(t) + ' WHERE owner=? AND id=?').get(owner, id))
  function list(t: Table) {
    return db
      .prepare(
        'SELECT id,payload FROM ' +
          table(t) +
          ' WHERE owner=? ORDER BY updated DESC' +
          (t === 'audit' ? ' LIMIT 200' : ''),
      )
      .all(owner)
      .map((r) => decrypt(t, r))
      .filter((row) => t !== 'runs' || !row.erased)
  }
  function updateIndex(id: string, value: any) {
    if (!value || value.erased) {
      db.prepare('DELETE FROM workflow_queue WHERE owner=? AND id=?').run(owner, id)
      return
    }
    const active = Number(['Queued', 'Running', 'Paused', 'WaitingApproval'].includes(value.status))
    db.prepare('INSERT OR REPLACE INTO workflow_queue(owner,id,active,created) VALUES (?,?,?,?)').run(
      owner,
      id,
      active,
      value.created,
    )
  }
  function summaries(pending: boolean) {
    const rows = db
      .prepare(
        'SELECT r.id,r.payload FROM workflow_queue q JOIN workflow_runs r ON q.owner=r.owner AND q.id=r.id WHERE q.owner=? ' +
          (pending ? 'AND q.active=1' : 'ORDER BY q.created DESC LIMIT 60'),
      )
      .all(owner)
    return rows.map((row) => {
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
      } = decrypt('runs', row)
      const states = Object.values<any>(steps)
      return {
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
        completed: states.filter((s) => s.status === 'Completed').length,
        uncertain: states.some((s) => s.uncertain),
        retryable: status === 'Failed' && states.some((s) => s.status === 'Failed'),
      }
    })
  }
  function audit(action: string, ref: string) {
    guard()
    const id = randomUUID()
    put('audit', id, { id, action, ref, at: Date.now() })
  }
  function change(t: Table, id: string, fn: (old: any) => any) {
    db.exec('BEGIN IMMEDIATE')
    let value
    try {
      guard()
      const old = get(t, id),
        prior = old?.status
      value = fn(old)
      put(t, id, value)
      if (t === 'runs') updateIndex(id, value)
      if (t !== 'runs' || prior !== value?.status)
        audit(t + '.' + (value?.status || (value ? 'save' : 'delete')), id)
      db.exec('COMMIT')
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
    events.emit('change', t, id, value)
    return value
  }
  if (!get('settings', 'key-check')) put('settings', 'key-check', { v: 1 })
  for (const row of db
    .prepare(
      'SELECT id,payload FROM workflow_runs r WHERE owner=? AND NOT EXISTS (SELECT 1 FROM workflow_queue q WHERE q.owner=r.owner AND q.id=r.id)',
    )
    .all(owner))
    updateIndex(String(row.id), decrypt('runs', row))
  return {
    get,
    list,
    change,
    audit,
    events,
    fingerprint,
    guard,
    active: () => summaries(true),
    recent: () => summaries(false),
  }
}
export type Store = ReturnType<typeof workspace>
