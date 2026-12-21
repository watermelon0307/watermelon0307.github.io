// Storage fault injection on a disposable profile only. Removal must not
// claim failure and still discard the original bytes.
import assert from 'node:assert/strict'
import { withAngel } from './angel-fixture.mjs'
import { robot } from './stage-model.mjs'
await withAngel(
  async (page) => {
    await page.evaluate(() => {
      sim.now = Date.now() - 86400000
      angelAdd('vega')
      angelAdd('lyra')
      WarmthOS.nav('Avatar.html', {})
    })
    await page
      .frameLocator('iframe[src*="Avatar.html"]')
      .last()
      .locator('[data-t=pick][data-id=vega]')
      .waitFor()
    const frame = page.frames().find((x) => x.url().includes('Avatar.html'))
    const result = await frame.evaluate(async (b64) => {
      const A = YWAvatars,
        key = 'warmth.avatar.bind',
        checks = {}
      const file = new File([Uint8Array.from(atob(b64), (v) => v.charCodeAt(0))], 'sample.vrm')
      const add = () => A.importVRM(file)
      const denied = async (fn) => {
        try {
          await fn()
          return false
        } catch {
          return true
        }
      }
      const other = await add()
      A.bind('lyra', other)
      const peer = JSON.stringify(A.binding('lyra'))
      for (const fault of ['malformed', 'quota', 'logout', 'abort']) {
        const meta = await add(),
          id = meta.id
        A.bind('vega', meta)
        const before = localStorage.getItem(key),
          owner = YWIdn.isCurrent
        const proto = Storage.prototype,
          set = proto.setItem
        const source = IDBObjectStore.prototype,
          del = source.delete
        let failed
        try {
          if (fault === 'malformed') localStorage.setItem(key, '{broken')
          if (fault === 'quota')
            proto.setItem = function (k, v) {
              if (k === key) throw new DOMException('test', 'QuotaExceededError')
              return set.call(this, k, v)
            }
          if (fault === 'logout') YWIdn.isCurrent = () => false
          if (fault === 'abort')
            source.delete = function (item) {
              const rq = del.call(this, item),
                tx = this.transaction
              if (item === id && this.name === 'data')
                rq.addEventListener('success', () => queueMicrotask(() => tx.abort()))
              return rq
            }
          failed = await denied(() => A.remove(id))
          checks[fault + 'Raw'] = localStorage.getItem(key) === (fault === 'malformed' ? '{broken' : before)
        } finally {
          proto.setItem = set
          source.delete = del
          YWIdn.isCurrent = owner
          localStorage.setItem(key, before)
        }
        checks[fault] =
          failed && !!(await A.get(id)) && !!(await A.data(id)) && A.binding('vega')?.model === id
      }
      const meta = await add()
      A.bind('vega', meta)
      const removed = await A.remove(meta.id)
      checks.removed =
        removed === 1 && !A.binding('vega') && !(await A.get(meta.id)) && !(await A.data(meta.id))
      checks.peer = peer === JSON.stringify(A.binding('lyra')) && !!(await A.data(other.id))
      return checks
    }, robot().toString('base64'))
    console.log('model storage faults', JSON.stringify(result))
    assert.deepEqual(
      Object.keys(result).filter((k) => result[k] !== true),
      [],
    )
  },
  { width: 390, height: 844 },
)
