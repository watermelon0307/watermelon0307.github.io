import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync, readFileSync, rmSync, existsSync, statSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { initHome, privatePath } from '../environment.ts'
import { openDatabase, workspace, workerLease } from '../store.ts'
import { snapshot } from '../admin.ts'

test('init is exclusive, snapshots include WAL, restoration cancels live actions, revokes access and keeps flows', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'w-admin-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  assert.throws(() => privatePath('.'))
  initHome(dir)
  const file = join(dir, 'gateway.env')
  const env = parseEnv(readFileSync(file, 'utf8'))
  assert.equal(env.WARMTH_TOKEN.length, 64)
  assert.throws(() => initHome(dir))
  assert.equal(statSync(file).mode & 0o077, 0)
  const master = Buffer.from(env.WARMTH_MASTER_KEY, 'base64')
  const from = join(dir, 'gateway.sqlite'),
    copy = join(dir, 'safe.sqlite'),
    next = join(dir, 'restored.sqlite')
  const db = openDatabase(from)
  t.after(() => db.close())
  workerLease(db).acquire()
  for (const owner of ['user1/main', 'user2/other']) {
    const w = workspace(db, owner, master)
    w.change('schedules', 's', () => ({ id: 's', on: true, pending: { action: 'daily' } }))
    w.change('flows', 'a', () => ({ id: 'a', name: '不能明文顯示的標題' }))
    w.change('runs', 'r', () => ({
      id: 'r',
      status: 'WaitingApproval',
      created: 1,
      updated: 2,
      history: [],
      steps: {},
    }))
    w.change('devices', 'p', () => ({ id: 'p', status: 'active' }))
    w.change('vault', 'auth', () => ({ token: 'never-in-plaintext' }))
  }
  await snapshot(from, copy, master)
  await assert.rejects(snapshot(from, copy, master))
  assert.ok(!readFileSync(copy).includes('不能明文顯示的標題'))
  assert.ok(!readFileSync(copy).includes('never-in-plaintext'))
  await assert.rejects(snapshot(copy, next, randomBytes(32), true))
  assert.equal(existsSync(next), false)
  await snapshot(copy, next, master, true)
  assert.equal(workspace(db, 'user1/main', master).get('schedules', 's').on, true)
  const restored = openDatabase(next)
  t.after(() => restored.close())
  workerLease(restored).acquire()
  for (const owner of ['user1/main', 'user2/other']) {
    const w = workspace(restored, owner, master)
    assert.equal(w.get('flows', 'a').name, '不能明文顯示的標題')
    assert.equal(w.get('runs', 'r').status, 'Cancelled')
    assert.equal(w.get('schedules', 's').on, false)
    assert.equal(w.active().length, 0)
    assert.equal(w.get('settings', 'stop').on, true)
    assert.equal(w.list('devices').length, 0)
    assert.equal(w.list('vault').length, 0)
  }
})
