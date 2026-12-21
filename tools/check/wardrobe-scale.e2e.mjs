// Count DB crossings. No network, personal assets or product SLA claims.
import assert from 'node:assert/strict'
import { withAngel } from './angel-fixture.mjs'
const size = 500
await withAngel(
  async (page) => {
    await page.evaluate(() => WarmthOS.nav('Avatar.html', {}))
    const f = page.frameLocator('iframe[src*="Avatar.html"]').last()
    await f.locator('.av-in').waitFor()
    const frame = page.frames().find((x) => x.url().includes('Avatar.html'))
    const info = await frame.evaluate((n) => {
      const { db } = top.YWVecMemApp,
        A = YWAvatars,
        all = {},
        born = Date.now() - 864e5
      const data = JSON.stringify({ proactiveOff: true, persona: '人物語氣'.repeat(1000) })
      db.tx(() => {
        for (let i = 0; i < n; i++) {
          const cid = 'actor_' + i
          db.run(
            "INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
            cid,
            '試演' + i,
            data,
            born,
            born,
          )
          const row = { at: born + 1, kind: 'vrm', model: 'model_' + (i % 13) }
          if (i % 2) row.roleStamp = top.YWRoleIdentity.get(cid)
          if (i % 10 === 0) row.at = born - 1
          if (i % 10 === 1) row.roleStamp.profile = 'other'
          all[cid] = row
        }
      })
      all.gone = all.actor_2
      localStorage.setItem('warmth.avatar.bind', JSON.stringify(all))
      const times = [],
        reads = [],
        get = db.get,
        list = db.all
      let count = 0,
        last
      db.get = function (...args) {
        count++
        return get.apply(this, args)
      }
      db.all = function (...args) {
        count++
        return list.apply(this, args)
      }
      try {
        for (let i = 0; i < 7; i++) {
          count = 0
          const start = performance.now()
          last = A.bindings()
          times.push(performance.now() - start)
          reads.push(count)
        }
      } finally {
        db.get = get
        db.all = list
      }
      return {
        median: Math.round(times.sort((a, b) => a - b)[3]),
        maxReads: Math.max(...reads),
        total: Object.keys(last).length,
        stale: Object.keys(last).some((k) => k === 'gone' || Number(k.slice(6)) % 10 < 2),
      }
    }, size)
    console.log(size, 'role wardrobe', info)
    assert.equal(info.total, 400)
    assert.equal(info.stale, false)
    assert.ok(info.maxReads <= Math.ceil((size + 1) / 128))
  },
  { width: 390, height: 844 },
)
