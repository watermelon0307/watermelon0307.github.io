// Large, private catalog, real SQLite. Only anonymized timings leave the page.
import assert from 'node:assert/strict'
import { withAngel } from './angel-fixture.mjs'
const size = 500
await withAngel(
  async (p) => {
    const metrics = await p.evaluate(async (size) => {
      const { db } = YWVecMemApp,
        D = YWDream,
        now = Date.now(),
        born = now - 70 * 864e5,
        at = now - 864e5
      D.load()
      if (D.where() !== 'db') throw Error('storage')
      const mem = {}
      db.tx(() => {
        for (let i = 0; i < size; i++) {
          const id = 'dream_' + i,
            cid = 'actor_' + i
          const data = {
            proactiveOff: true,
            persona: '角色設定'.repeat(1000),
            memoryPrefs: { longTerm: i % 7 !== 0 },
          }
          db.run(
            "INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
            cid,
            '同行 ' + i,
            JSON.stringify(data),
            born,
            born,
          )
          const owner = YWDreamDB.roleScope(cid)
          const story = {
            id,
            cid,
            at,
            upd: at,
            world: { name: '世界 ' + i, me: '訪客', ta: '店員' },
            roleStamp: owner,
            woke: { text: 'UNSHARED_BODY', ta: 'FRAGMENT_' + i, keep: true, at },
          }
          db.run(
            'INSERT INTO dl_lines(id,cid,arc,ord,at,upd,data) VALUES(?,?,?,?,?,?,?)',
            id,
            cid,
            i < 40 ? null : now,
            i,
            at,
            at,
            JSON.stringify(story),
          )
          mem[cid] = [
            {
              id,
              at,
              name: story.world.name,
              me: '訪客',
              ta: '店員',
              turns: 0,
              grant: 'grant_' + i,
              roleStamp: owner,
              gist: story.woke.ta,
              lineAt: at,
              wakeAt: at,
            },
          ]
        }
        db.setSetting('dl:meta', { v: 1, mem })
        db.setSetting('dl:rev', 1 + db.getSetting('dl:rev', 0))
      })
      const list = [],
        review = [],
        read = [],
        catalog = [],
        detailCalls = [],
        root = 'dream/sharing',
        sum = { groups: 0, active: 0, calls: 0, details: 0 }
      const saved = {}
      let calls = 0
      try {
        for (const name of ['get', 'all']) {
          saved[name] = db[name]
          db[name] = function (sql, ...args) {
            if (/\b(?:FROM|JOIN)\s+dl_msgs\b/i.test(sql)) throw Error('transcript read')
            calls++
            return saved[name].call(this, sql, ...args)
          }
        }
        for (let i = 0; i < 12; i++) {
          calls = 0
          const start = performance.now()
          const { groups } = await api(root)
          const end = performance.now()
          list.push(end - start)
          const chosen = groups.find((g) => g.name === '同行 ' + (size - 1))
          if (
            !chosen ||
            groups.length !== size ||
            /FRAGMENT|UNSHARED|actor_|角色設定/.test(JSON.stringify(groups))
          )
            throw Error('overview')
          catalog.push(calls)
          sum.groups = groups.length
          sum.active = groups.reduce((a, g) => a + g.active, 0)
          calls = 0
          const before = performance.now()
          const result = await api(root + '/review', { group: chosen.group })
          review.push(performance.now() - before)
          detailCalls.push(calls)
          if (
            result.items[0].status !== 'archived' ||
            result.items[0].name !== '世界 ' + (size - 1) ||
            /FRAGMENT|UNSHARED|actor_|角色設定/.test(JSON.stringify(result))
          )
            throw Error('detail')
          const began = performance.now()
          const granted = D.prompt({ id: 'actor_1', createdAt: born })
          if (!granted?.current() || !granted.text.includes('FRAGMENT_1')) throw Error('valid prompt')
          read.push(performance.now() - began)
        }
      } finally {
        Object.assign(db, saved)
      }
      const stats = (data) => {
        const sample = data.slice(2).sort((a, b) => a - b)
        return [+sample[4].toFixed(2), +sample[9].toFixed(2)]
      }
      return {
        ...sum,
        calls: stats(catalog)[0],
        details: stats(detailCalls)[0],
        list: stats(list),
        review: stats(review),
        read: stats(read),
      }
    }, size)
    console.log('dream-sharing large archive', JSON.stringify(metrics))
    assert.equal(metrics.groups, size)
    assert.equal(metrics.active, 34)
    assert.ok(metrics.calls <= 14 && metrics.details <= 10)
    const ui = p.frameLocator('iframe[src*="Dream.html"]').last()
    await p.evaluate(() => WarmthOS.nav('Dream.html', {}))
    const open = ui.locator('#drview [data-t=sharing]').first()
    await open.click()
    const card = ui.locator('#drsheet .dr-sheet')
    const search = card.getByRole('searchbox', { name: '搜尋角色名稱' })
    const count = card.locator('#drGrantCount')
    const action = (key) => card.locator('[data-s="' + key + '"]')
    await search.waitFor({ timeout: 15000 })
    const displayed = card.locator('[data-s^="group-"]')
    assert.equal(await displayed.count(), 8)
    assert.match(await count.textContent(), /共 500 組/)
    await action('next').click()
    assert.equal(await action('group-8').count(), 1)
    assert.equal(await action('group-0').count(), 0)
    await action('prev').click()
    assert.equal(await action('group-0').count(), 1)
    await search.fill('沒有這個人')
    assert.equal(await displayed.count(), 0)
    assert.match(await count.textContent(), /找不到/)
    await search.fill('同行 ４９９')
    assert.equal(await displayed.count(), 1)
    await displayed.click()
    await action('one-0').waitFor({ timeout: 5500 })
    assert.match(await card.innerText(), /世界 499/)
    assert.doesNotMatch(await card.innerText(), /FRAGMENT|UNSHARED|actor_|角色設定/)
    await action('list').click()
    await search.waitFor()
    assert.equal(await search.inputValue(), '同行 ４９９')
    assert.equal(await displayed.count(), 1)
    assert.ok(await card.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    await action('x').click()
    await open.click()
    await search.waitFor()
    assert.equal(await search.inputValue(), '')
    assert.equal(await displayed.count(), 8)
    assert.deepEqual(
      await p.evaluate(() => ({ live: YWDream.remembered('actor_1', 'dream_1'), calls: sim.calls })),
      { live: true, calls: 0 },
    )
    console.log('eight visible rows, next, previous, search, review, clear on close')
  },
  { width: process.env.CHECK_WEBKIT ? 320 : 390, height: 844 },
)
