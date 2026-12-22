// Dream identity and grant tests against a disposable browser database.
// All endpoints are real local routes. No network provider or account.
import assert from 'node:assert/strict'
import { withAngel } from './angel-fixture.mjs'

const width = process.env.CHECK_WEBKIT ? 320 : 390
await withAngel(
  async (p) => {
    p.setDefaultTimeout(7000)
    const results = await p.evaluate(async () => {
      let count = 0
      function check(ok, reason) {
        if (!ok) throw Error(reason)
        count++
      }
      const { db } = YWVecMemApp,
        D = YWDream,
        cid = 'short_shadow',
        peer = 'short_shadows'
      sim.now = Date.now() - 3600000
      const birth = sim.now
      angelAdd(cid, { proactiveOff: true })
      angelAdd(peer, { proactiveOff: true })
      const role = (id = cid) => ({
        id,
        createdAt: db.get('SELECT created_at FROM characters WHERE id=?', id).created_at,
      })
      const at = Date.now() - 500
      const line = (id, owner, text) => ({
        id,
        cid: owner,
        cname: '小雨',
        at,
        upd: at,
        len: 'daily',
        world: { name: '海面', me: '遊客', ta: '旅人', tpl: 'custom', open: '潮聲' },
        msgs: [{ id: 'sentence', t: text + '_FULL', at, r: 'a' }],
        woke: { at, title: '昨日', ta: text, text: '一場夢', keep: false },
      })
      const raw = (id) => D.load().dreams.find((x) => x.id === id)
      const a = line('piece_weekend', cid, 'ONLY_FOR_RAIN'),
        b = line('piece_else', peer, 'ONLY_FOR_PEER')
      const world = async () =>
        (
          await fetch('/api/world-studio/dream', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ characterId: cid, dreamId: a.id, kind: 'custom', peek: true }),
          })
        ).status
      const routes = async () => JSON.stringify(await api('core/voyage')).includes(a.id)
      const storage = D.load()
      check(D.where() === 'db', 'SQLite required')
      check(D.attach(b, role(peer)) && !D.attach(b, role()), 'new source gets only its actual owner')
      storage.dreams.push(a, b)
      check(D.save(storage).ok && D.linked(a) && D.linked(b), 'legacy and stamped profiles')
      check((await world()) === 200 && (await routes()), 'world books and travel allowed before removal')
      check(!D.note(role()), 'no opt in by default')
      const trap = () =>
        db.run(
          "CREATE TRIGGER dream_meta_fault BEFORE INSERT ON settings WHEN NEW.key='dl:meta' BEGIN SELECT RAISE(ABORT,'disposable storage failure'); END",
        )
      const clear = () => db.run('DROP TRIGGER dream_meta_fault')
      trap()
      check(!D.setKeep(raw(a.id), true).ok, 'injected SQLite failure returned')
      clear()
      check(!raw(a.id).woke.keep && !D.load().mem[cid], 'no partial share after failure')
      check(D.setKeep(raw(a.id), true).ok && D.setKeep(raw(b.id), true).ok, 'grant both sources')
      check(!D.setKeep(a, true).ok, 'stale copy rejected')
      trap()
      check(
        !D.setKeep(raw(a.id), false).ok && !D.note(role()),
        'failed revoke reported and failed first counter closed',
      )
      clear()
      check(raw(a.id).woke.keep && D.remembered(cid, a.id), 'failed revoke left previous state intact')
      const realGet = YWDreamDB.storage.getItem,
        realAll = db.all,
        realQuery = db.get
      let whole = 0,
        msg = 0,
        heads = 0
      YWDreamDB.storage.getItem = function (...args) {
        whole++
        return realGet.apply(this, args)
      }
      db.all = function (sql, ...args) {
        if (/dl_msgs/.test(sql)) msg++
        return realAll.call(this, sql, ...args)
      }
      db.get = function (sql, ...args) {
        if (/dl_msgs/.test(sql)) msg++
        if (/SELECT data FROM dl_lines/.test(sql)) heads++
        return realQuery.call(this, sql, ...args)
      }
      let note
      try {
        note = D.note(role())
      } finally {
        YWDreamDB.storage.getItem = realGet
        db.all = realAll
        db.get = realQuery
      }
      check(
        note.includes(a.woke.ta) && !note.includes(b.woke.ta) && !note.includes('_FULL'),
        'bounded, isolated fragment',
      )
      check(!whole && !msg && heads === 1, 'one header, no transcripts and no full archive')
      check(!D.note({ id: cid, createdAt: birth + 1 }), 'stale character object')
      for (let i = 0; i < 2; i++) check(D.note(role()).includes(a.woke.ta), 'read active grant')
      const rev = db.getSetting('dl:rev', 0)
      check(
        D.load().mem[cid][0].turns === 3 &&
          D.note(role()).includes(a.woke.ta) &&
          db.getSetting('dl:rev', 0) === rev,
        'fourth prompt adds no write',
      )
      const stale = YWDreamDB.shareSlice(cid)
      check(
        D.setKeep(raw(a.id), false).ok && !stale.advance([a.id]) && !D.note(role()),
        'no stale counter replay after revoke',
      )
      check(D.setKeep(raw(a.id), true).ok, 'new grant')
      check(
        D.archive(a.id).moved === 1 && !D.note(role()) && (await world()) === 409,
        'archived grant inactive',
      )
      check(D.restore(a.id).moved === 1 && D.remembered(cid, a.id), 'owner restores same story')
      const roundtrip = D.load()
      const inspect = (field, value) => {
        const test = D.load()
        test.mem[cid][0][field] = value
        check(D.save(test).ok && !D.note(role()), 'invalid or expired fragment ' + field)
        check(D.save(roundtrip).ok && D.remembered(cid, a.id), 'restored verified fragment ' + field)
      }
      inspect('gist', 'UNAPPROVED')
      inspect('name', 'OTHER_WORLD')
      inspect('ta', 'OTHER_ROLE')
      inspect('lineAt', a.at + 1)
      inspect('wakeAt', a.woke.at - 1)
      inspect('at', Date.now() - 14 * 86400000)
      inspect('at', Date.now() + 86400000)
      const key = 'yowen_session',
        owner = localStorage.getItem(key)
      localStorage.setItem(key, JSON.stringify({ id: 'other', login: 'local' }))
      try {
        check(!D.note(role()) && !D.linked(a), 'session changed')
      } finally {
        localStorage.setItem(key, owner)
      }
      const original = raw(a.id)
      const foreign = structuredClone(original)
      foreign.roleStamp.profile = 'different-profile'
      check(!D.linked(foreign) && !D.attach(foreign, role()), 'same birth and id in another profile')
      check(!D.linked({ ...original, cid: peer }), 'role stamp cannot move between two roles')
      db.run(
        "CREATE TRIGGER dream_identity_fault BEFORE INSERT ON settings WHEN NEW.key LIKE 'dream:revision:v1:%' BEGIN SELECT RAISE(ABORT,'disposable storage failure'); END",
      )
      const failed = await fetch('/api/characters/' + cid, { method: 'DELETE' })
      db.run('DROP TRIGGER dream_identity_fault')
      check(
        !failed.ok && role().createdAt === birth && D.linked(original) && D.remembered(cid, a.id),
        'deletion rolled back',
      )
      await api('characters/' + cid, {}, 'DELETE')
      check(!D.note(cid) && D.lines(cid).count === 0, 'deleted role')
      sim.now = birth
      angelAdd(cid, { proactiveOff: true })
      db.run("UPDATE characters SET name='別的角色' WHERE id=?", cid)
      check(
        role().createdAt === birth && !D.linked(original) && !D.linked(a),
        'cannot recycle either id or birth stamp',
      )
      check(
        !D.attach(original, role()) && !D.setKeep(raw(a.id), true).ok && !D.note(role()),
        'no reattachment or reshare',
      )
      check(!(await routes()) && (await world()) === 409, 'no travel or world book through a stale line')
      check(
        !D.setMemo(a.id, { saga: { text: 'new text' } }).ok &&
          !D.setPersona(a.id, { ver: 'current' }).ok &&
          !D.mark(a.id).ok &&
          !raw(a.id).saga &&
          !raw(a.id).persona,
        'a past story cannot be edited from a stale menu',
      )
      check(
        D.lines(cid).count === 0 && D.note(role(peer)).includes(b.woke.ta),
        'distinct owner still active',
      )
      check(
        D.rollback().ok && D.where() === 'ls' && !D.note(role()) && D.note(role(peer)).includes(b.woke.ta),
        'legacy storage isolation',
      )
      check(
        D.move() === 'db' && D.where() === 'db' && !D.note(role()) && D.remembered(peer, b.id),
        'recovered database isolation',
      )
      const imported = { ...a, id: 'legacy_restored', woke: { ...a.woke, keep: true } }
      check(
        D.importData({
          app: 'warmth.dream',
          v: 1,
          dreams: [imported],
          archive: [],
          mem: { [cid]: [{ id: imported.id, gist: a.woke.ta, at }] },
        }).added === 1,
        'import preserved as text',
      )
      check(!D.linked(raw(imported.id)) && !D.note(role()), 'import is not a grant')
      const next = line('piece_new', cid, 'NEW_ROLE'),
        fresh = D.load()
      check(D.attach(next, role()), 'replacement gets fresh stamp')
      fresh.dreams.push(next)
      check(D.save(fresh).ok && D.setKeep(raw(next.id), true).ok, 'grant replacement own source')
      const recent = D.note(role())
      check(
        recent.includes('NEW_ROLE') && !recent.includes(a.woke.ta) && D.lines(cid).count === 1,
        'separate namespace for replacement',
      )
      check(
        D.exportData().dreams.find((d) => d.id === a.id)?.msgs[0].t === a.msgs[0].t,
        'original text retained',
      )
      const entry = (id, title, fields = {}) => ({
        id,
        title,
        content: title,
        category: '世界觀',
        enabled: true,
        constant: true,
        ...fields,
      })
      await api(
        'world-studio',
        {
          revision: 0,
          budget: 2048,
          books: [
            {
              id: 'scope_book',
              title: '角色核對',
              enabled: true,
              entries: [
                entry('bound', '原本的詞條', { dream: a.id, dreamName: a.world.name, dreamCid: cid }),
                entry('new', '新增詞條'),
              ],
            },
          ],
        },
        'PUT',
      )
      return { count, heads, whole, msg, calls: sim.calls }
    })
    console.log(results)
    assert.equal(results.calls, 0)
    await p.evaluate(() => WarmthOS.nav('Dream.html', {}))
    const frame = p.frameLocator('iframe[src*="Dream.html"]').last()
    // The old retry sheet held a complete snapshot and could inadvertently
    // bring back a permission revoked elsewhere after a failed save.
    await frame.locator('#drview [data-t=open][data-id=piece_new]').click()
    const revoke = frame.locator('#drview [data-t=keep][data-had="1"]')
    await revoke.waitFor()
    await p.evaluate(() =>
      YWVecMemApp.db.run(
        "CREATE TRIGGER draft_fault BEFORE INSERT ON settings WHEN NEW.key='dl:meta' BEGIN SELECT RAISE(ABORT,'quota'); END",
      ),
    )
    await revoke.click()
    await frame.locator('#drsheet button[data-s=retry]').waitFor()
    await p.evaluate(() => {
      YWVecMemApp.db.run('DROP TRIGGER draft_fault')
      const peer = YWDream.load().dreams.find((d) => d.id === 'piece_else')
      if (!YWDream.setKeep(peer, false).ok) throw Error('peer grant')
      const updated = YWDream.load()
      updated.dreams
        .find((d) => d.id === 'piece_new')
        .msgs.push({ id: 'more', r: 'u', at: Date.now(), t: '保留新內容' })
      if (!YWDream.save(updated).ok) throw Error('concurrent story')
    })
    await frame.locator('#drsheet button[data-s=retry]').click()
    assert.deepEqual(
      await p.evaluate(() => ({
        removed: !YWDream.remembered('short_shadows', 'piece_else'),
        original: YWDream.remembered('short_shadow', 'piece_new'),
        last: YWDream.load()
          .dreams.find((d) => d.id === 'piece_new')
          .msgs.at(-1).t,
      })),
      { removed: true, original: true, last: '保留新內容' },
    )
    await frame.getByText('存檔已有新變動').waitFor()
    await frame.locator('#drsheet button[data-s=export]').waitFor()
    assert.equal(await frame.locator('#drsheet button[data-s=retry]').count(), 0)
    await frame.locator('#drsheet button[data-s=x]').click()
    await frame.locator('button[data-t=back]').click()
    await frame.locator('#drview [data-t=open][data-id=piece_weekend]').click()
    const view = frame.locator('#drview')
    await view.getByText(/無法核對原角色/).waitFor()
    const body = await view.innerText()
    assert.match(body, /ONLY_FOR_RAIN_FULL/)
    assert.doesNotMatch(body, /別的角色|NEW_ROLE|ONLY_FOR_PEER/)
    assert.equal(await frame.locator('[data-t=keep],#drform,#drbar textarea').count(), 0)
    await frame.locator('#drside').click()
    for (const action of ['arc', 'export', 'del']) await frame.locator('[data-s=' + action + ']').waitFor()
    assert.equal(await frame.locator('[data-s=resume],[data-s=wb],[data-s=keep]').count(), 0)
    await p.evaluate(() => WarmthOS.nav('WorldBook.html', {}))
    const book = p.frameLocator('iframe[src*="WorldBook.html"]').last()
    await book.locator('.card').first().click()
    const row = book.locator('[data-action=edit]').filter({ hasText: '原本的詞條' }).first()
    await row.waitFor()
    assert.match(await row.innerText(), /只供回看/)
    await row.click()
    await book.locator('[data-action=tab][data-i="3"]').first().click()
    const opts = book.locator('#dreambind')
    assert.equal(await opts.inputValue(), 'id:piece_weekend')
    assert.match(await opts.locator('option:checked').textContent(), /只供回看/)
    assert.equal(await opts.locator('optgroup [value="id:piece_weekend"]').count(), 0)
    assert.equal(await opts.locator('optgroup [value="id:piece_new"]').count(), 1)
    assert.equal(await p.evaluate(() => sim.calls), 0)
    console.log(
      width,
      'px old story stays readable without replacement persona, editor or sharing controls',
    )
  },
  { width, height: 740 },
)
