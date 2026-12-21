import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { withAngel } from './angel-fixture.mjs'

// Offline local profile only. The simulated interruption below drops the
// response after the app has committed the real SQLite transaction.
const width = Number(process.env.SHARING_WIDTH || 390)
const mode = process.env.SHARING_MODE || 'normal',
  shots = process.env.SHARING_SHOTS
await withAngel(
  async (p) => {
    p.setDefaultTimeout(11000)
    await p.evaluate((mode) => {
      const d = YWDream,
        db = YWVecMemApp.db,
        cid = 'test_dream'
      sim.now = Date.now() - 30 * 86400000
      angelAdd(cid, { proactiveOff: true })
      db.run("UPDATE characters SET name='小雨' WHERE id=?", cid)
      const role = { id: cid, createdAt: sim.now }
      d.load()
      if (mode === 'legacy' && !d.rollback().ok) throw Error('legacy')
      const names = ['海邊車站', '清晨的花市', '紙飛機俱樂部']
      if (mode === 'twins') names.fill(names[2])
      const raw = (id) => d.load().dreams.find((x) => x.id === id)
      for (let i = 0; i < names.length; i++) {
        const at = Date.now() - (4 - i) * 86400000
        const item = {
          id: 'day_' + i,
          cid,
          cname: '小雨',
          at,
          upd: at,
          len: 'daily',
          world: { name: names[i], me: '訪客', ta: '店員', tpl: 'custom', open: '今天去哪裡走走？' },
          msgs: [{ id: 'm1', r: 'a', t: '只有藍色那架飛過了花圃。', at }],
          woke: {
            at,
            title: ['等海風的月台', '清晨的筆記', '紙翼'][i],
            text: '放學後，窗外起了風。',
            ta: '私人夢境片段' + i,
            keep: false,
          },
        }
        const main = d.load()
        if (!d.attach(item, role)) throw Error('attach')
        main.dreams.push(item)
        if (!d.save(main).ok || !d.setKeep(item, true).ok) throw Error('seed')
      }
      const current = d.load(),
        resume = current.dreams.find((x) => x.id === 'day_2')
      resume.wakes = [{ ...resume.woke, n: 1 }]
      delete resume.woke
      if (!d.save(current).ok) throw Error('resume')
      window.grantProbe = {
        cid,
        raw,
        sent: 0,
        reviews: 0,
        pause: false,
        state: () => ({
          grants: d.load().mem[cid]?.length || 0,
          remaining: d.load().dreams.map((x) => x.msgs[0]?.t),
          sent: grantProbe.sent,
          model: sim.calls,
          turns: (d.load().mem[cid] || []).map((x) => x.turns),
        }),
      }
      const actual = window.fetch
      window.fetch = async function (url, opts) {
        const path = typeof url === 'string' ? url : url.url
        if (path?.endsWith('/api/dream/sharing/review')) {
          grantProbe.reviews++
          const result = await actual.call(this, url, opts)
          if (grantProbe.pause) await new Promise((resolve) => (grantProbe.release = resolve))
          return result
        }
        if (path?.endsWith('/api/dream/sharing/revoke')) {
          grantProbe.sent++
          if (mode === 'stale') {
            const list = d.load()
            const pick = list.mem[cid][0]
            const data = db.getSetting('dl:meta', {})
            data.mem[cid][0] = { ...pick, grant: 'new-grant' }
            db.setSetting('dl:meta', data)
            db.setSetting('dl:rev', db.getSetting('dl:rev', 0) + 1)
          }
          const response = await actual.call(this, url, opts)
          if (mode === 'lost') throw Error('interrupted acknowledgement')
          return response
        }
        return actual.call(this, url, opts)
      }
      WarmthOS.nav('Dream.html', {})
    }, mode)
    const ui = p.frameLocator('iframe[src*="Dream.html"]').last()
    const action = (key) => ui.locator('#drsheet [data-s="' + key + '"]').first()
    const open = ui.locator('#drview [data-t=sharing]').first()
    const card = ui.locator('#drsheet .dr-sheet')
    const state = async () => p.evaluate(() => grantProbe.state())
    const picture = async (tag) => {
      if (shots) {
        mkdirSync(shots, { recursive: true })
        await p.screenshot({ path: shots + '/' + tag + '.png', animations: 'disabled' })
      }
    }
    const see = async (pattern, tag) => {
      await card.getByText(pattern).first().waitFor()
      await card.evaluate(async (d) => {
        await Promise.all(d.getAnimations().map((a) => a.finished.catch(() => {})))
      })
      const layout = await card.evaluate((d) => ({
        bad: d.scrollWidth > d.clientWidth + 1,
        text: d.innerText,
        small: [...d.querySelectorAll('button')]
          .filter((x) => x.getBoundingClientRect().height < 43.5)
          .map((x) => [
            x.innerText,
            x.getBoundingClientRect().height,
            getComputedStyle(x).height,
            x.offsetHeight,
          ]),
      }))
      assert.equal(layout.bad, false, tag)
      assert.deepEqual(layout.small, [], tag + ' small tap targets')
      assert.doesNotMatch(
        layout.text,
        /PRIVATE|私人夢境片段|放學後，窗外起了風。|只有藍色那架飛過了花圃。|test_dream/,
      )
      await picture(tag)
    }
    await open.waitFor()
    await p.waitForFunction(() => !document.querySelector('.wos-moving,.wos-slash'))
    if (mode === 'retry' || mode === 'quota') {
      await ui.locator('[data-t=open][data-id=day_1]').click()
      const keep = ui.locator('#drview [data-t=keep][data-had="1"]')
      await keep.waitFor()
      await p.evaluate(() =>
        YWVecMemApp.db.run(
          "CREATE TRIGGER delay_save BEFORE INSERT ON settings WHEN NEW.key='dl:meta' BEGIN SELECT RAISE(ABORT,'quota'); END",
        ),
      )
      await keep.click()
      await action('retry').waitFor()
      await p.evaluate(() => YWVecMemApp.db.run('DROP TRIGGER delay_save'))
      assert.equal((await state()).grants, 3)
      if (mode === 'retry') {
        await p.evaluate(async () => {
          const [{ group }] = (await api('dream/sharing')).groups
          const { items, revision } = await api('dream/sharing/review', { group })
          await api('dream/sharing/revoke', { group, revision, target: items[2].token, confirm: true })
          const fresh = YWDream.load()
          fresh.dreams
            .find((d) => d.id === 'day_2')
            .msgs.push({ id: 'extra', t: '保留另一個視窗後來寫的話', r: 'u', at: Date.now() })
          if (!YWDream.save(fresh).ok) throw Error('newer snapshot')
        })
      }
      await action('retry').click()
      const after = await p.evaluate(() => ({
        old: YWDream.remembered(grantProbe.cid, 'day_0'),
        middle: YWDream.remembered(grantProbe.cid, 'day_1'),
        n: grantProbe.raw('day_2').msgs.length,
        calls: sim.calls,
      }))
      assert.deepEqual(
        after,
        mode === 'retry'
          ? { old: false, middle: true, n: 2, calls: 0 }
          : { old: true, middle: false, n: 1, calls: 0 },
      )
      if (mode === 'retry') {
        await card.getByText('存檔已有新變動').waitFor()
        assert.equal(await action('retry').count(), 0)
        await action('export').waitFor()
      }
      console.log(mode, 'preserved current authorisations and story')
      return
    }
    if (mode === 'twins' || mode === 'expires') {
      await ui.locator('[data-t=open][data-id=day_2]').click()
      await ui.locator('#drside[data-t=menu]').click()
      await action('sharing').click()
      await see(/目前可讀取 2 筆/, 'overview')
      await action('group-0').click()
      await see(/正在看的夢/, 'twins')
      if (mode === 'expires') {
        // A confirmation opened near expiry cannot restart a two-minute timer.
        await card.evaluate((d) => {
          const win = d.ownerDocument.defaultView,
            clock = win.Date.now
          win.Date.now = () => clock() + 130000
        })
        await action('one-0').click()
        await card.waitFor({ state: 'hidden', timeout: 1800 })
        assert.equal((await state()).sent, 0)
        console.log('confirmation kept the review deadline')
        return
      }
      const selected = await action('one-0').innerText()
      assert.match(selected, /紙飛機俱樂部」（1） · 正在看的夢/)
      assert.match(await action('one-1').innerText(), /紙飛機俱樂部」（2）/)
      assert.doesNotMatch(await action('one-1').innerText(), /正在看的夢/)
      await action('one-1').click()
      await see(/停止分享這一筆/, 'other')
      assert.doesNotMatch(await card.innerText(), /正在看的夢/)
      await action('cancel').click()
      await action('one-0').click()
      await see(/停止分享這一筆/, 'this-one')
      assert.match(await card.innerText(), /正在看的夢/)
      await action('stop-sharing').click()
      await see(/已撤回 1 筆/, 'singled')
      assert.deepEqual(
        await p.evaluate(() => [0, 1, 2].map((i) => YWDream.remembered(grantProbe.cid, 'day_' + i))),
        [true, true, false],
      )
      assert.equal((await state()).sent, 1)
      await action('list').click()
      await action('group-0').click()
      await see(/全部停止分享/, 'remaining')
      assert.doesNotMatch(await card.innerText(), /正在看的夢/)
      console.log('same title, only the resumed story revoked')
      return
    }
    await picture('entry')
    await open.click()
    await see(/目前可讀取 2 筆/, 'overview')
    assert.doesNotMatch(await card.innerText(), /紙飛機|花市|車站/)
    if (mode === 'hidden') {
      await p.evaluate(() => (grantProbe.pause = true))
      await action('group-0').click()
      await p.waitForFunction(() => !!grantProbe.release)
      await ui.locator('body').evaluate((el) => el.ownerDocument.dispatchEvent(new Event('wos:hidden')))
      await card.waitFor({ state: 'hidden' })
      await p.evaluate(() => grantProbe.release())
      await ui.locator('body').evaluate((el) => el.ownerDocument.dispatchEvent(new Event('wos:shown')))
      assert.equal(await card.count(), 0)
      assert.equal((await state()).sent, 0)
      console.log('retired pending review')
      return
    }
    await action('group-0').click()
    await see(/已回到夢裡/, 'items')
    assert.match(await card.innerText(), /候補中/)
    assert.match(await card.innerText(), /到期/)
    assert.deepEqual((await state()).turns, [0, 0, 0])
    await action('one-0').click()
    await see(/停止分享這一筆/, 'confirm')
    await action('cancel').click()
    await see(/已回到夢裡/, 'again')
    assert.equal((await state()).sent, 0)
    await action('one-0').click()
    await action('stop-sharing').dispatchEvent('click')
    assert.equal((await state()).sent, 0)
    await action('stop-sharing').click()
    if (mode === 'lost' || mode === 'stale') {
      await see(mode === 'lost' ? /尚未確認撤回結果/ : /分享設定已變動/, 'retry')
      await action('reload').click()
      const count = mode === 'lost' ? 2 : 3
      await see(new RegExp(count + ' 筆紀錄'), 'reloaded')
      assert.equal((await state()).sent, 1)
      assert.equal((await state()).grants, count)
      assert.equal((await state()).model, 0)
      console.log('acknowledgement', mode, count)
      return
    }
    await see(/已撤回 1 筆/, 'done')
    assert.equal((await state()).grants, 2)
    await action('list').click()
    await action('group-0').click()
    await see(/全部停止分享/, 'pair')
    assert.doesNotMatch(await card.innerText(), /候補中/)
    await action('all').click()
    await see(/停止這 2 筆分享/, 'both')
    await action('stop-sharing').click()
    await see(/已撤回 2 筆/, 'final')
    await action('list').click()
    await see(/沒有分享紀錄/, 'empty')
    await ui.locator('#drsheet button[data-s=x]').click()
    await ui.locator('[data-t=open][data-id=day_2]').click()
    await ui.locator('#drside[data-t=menu]').click()
    await action('sharing').click()
    await see(/沒有分享紀錄/, 'from-menu')
    const final = await state()
    assert.equal(final.sent, 2)
    assert.equal(final.model, 0)
    assert.equal(final.grants, 0)
    assert.deepEqual(final.remaining, [
      '只有藍色那架飛過了花圃。',
      '只有藍色那架飛過了花圃。',
      '只有藍色那架飛過了花圃。',
    ])
    console.log(mode, width, 'px, 3 removed, all source text preserved, no model traffic')
  },
  { width, height: width >= 800 ? 980 : 844 },
)
