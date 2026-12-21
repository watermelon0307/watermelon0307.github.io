// Real IndexedDB and SQLite. Keep the same stage look id through updates,
// swaps, storage failure and explicit repair with a local test model.
import assert from 'node:assert/strict'
import { withAngel } from './angel-fixture.mjs'
import { robot, portrait } from './stage-model.mjs'
await withAngel(
  async (page) => {
    const png = await portrait(page)
    await page.evaluate(() => {
      sim.now = Date.now() - 86400000
      for (const cid of ['port', 'port-2']) angelAdd(cid, { proactiveOff: true })
      WarmthOS.nav('Avatar.html', {})
    })
    await page
      .frameLocator('iframe[src*="Avatar.html"]')
      .last()
      .locator('[data-t=pick][data-id=port]')
      .click()
    const frame = page.frames().find((fr) => fr.url().includes('Avatar.html'))
    const checks = await frame.evaluate(
      async ({ bytes, icon }) => {
        const A = YWAvatars,
          cid = 'port',
          peer = 'port-2',
          tests = {}
        const decode = (x) => Uint8Array.from(atob(x), (c) => c.charCodeAt(0))
        const file = new File([decode(bytes)], 'port.vrm')
        const first = await A.importVRM(file)
        const read = () => A.looks(cid),
          call = () => JSON.stringify(A.binding(cid))
        const denied = async (fn, code = 'lookChanged') => {
          try {
            await fn()
            return false
          } catch (e) {
            return e.code === code
          }
        }
        A.bind(cid, first, { scale: 0.75, bg: 'night', tone: { sat: 0.7, hue: 2 } })
        const start = await A.changeLook(cid, 0, 'capture', { name: '夏日', expected: call() })
        const id = start.items[0].id
        const item = async () => (await read()).items.find((q) => q.id === id)
        const edit = async (op, params = {}, rev) =>
          A.changeLook(cid, rev ?? (await read()).rev, op, { id, ...params })
        const current = async (previous = false) => (await A.look(cid, id, { previous })).cfg
        tests.stable = (await current()).scale === 0.75
        tests.unchanged = await denied(() => edit('update', { expected: call() }), 'lookUnchanged')
        const dup = await edit('capture', { name: 'Winter', expected: call() })
        tests.normalize = await denied(() => edit('rename', { name: 'ＷＩＮＴＥＲ' }), 'lookName')
        tests.name = await denied(() => edit('rename', { name: '\u202b' }), 'lookName')
        const a = await edit('rename', { name: '  海邊  ' })
        tests.rename =
          (await item()).name === '海邊' &&
          (await item()).at === start.items[0].at &&
          !('previousAt' in (await item()))
        tests.stale = await denied(() => edit('rename', { name: '碰撞' }, dup.rev))
        tests.peer = await denied(() => A.changeLook(peer, 0, 'rename', { name: '另一位', id }))
        const prior = call()
        A.update(cid, { scale: 1.3, bg: 'sun' })
        const expected = call()
        tests.changed = await denied(() => edit('update', { expected: prior }))
        const preview = await A.proposedLook(cid, 'vrm', expected)
        tests.preview = preview.cfg.scale === 1.3 && !('bg' in preview.cfg)
        const revised = await edit('update', { expected })
        tests.reused =
          (await current()).scale === 1.3 &&
          (await current(true)).scale === 0.75 &&
          (await item()).name === '海邊'
        tests.isolated =
          call() === expected &&
          !(await current()).bg &&
          !(await current(true)).bg &&
          (await A.list()).length === 1
        tests.stalePreview =
          (await denied(() => A.wearLook(cid, id, expected, () => true, a.rev))) && call() === expected
        tests.staleRestore = await denied(() => edit('restore', {}, a.rev))
        await edit('restore')
        tests.restored =
          (await current()).scale === 0.75 && (await current(true)).scale === 1.3 && call() === expected
        await edit('restore')
        tests.redo = (await current()).scale === 1.3
        const race = (await read()).rev
        const operations = await Promise.allSettled(
          ['新月', '滿月'].map((name) => edit('rename', { name }, race)),
        )
        tests.race =
          operations.filter((x) => x.status === 'fulfilled').length === 1 &&
          operations.filter((x) => x.reason?.code === 'lookChanged').length === 1
        const last = await read()
        const put = IDBObjectStore.prototype.put
        let abort = false
        try {
          IDBObjectStore.prototype.put = function (v) {
            if (v?.items && v.rev === last.rev + 1)
              throw new DOMException('simulated storage fault', 'QuotaExceededError')
            return put.call(this, v)
          }
          await edit('restore')
        } catch {
          abort = true
        } finally {
          IDBObjectStore.prototype.put = put
        }
        tests.rollback =
          abort &&
          (await read()).rev === last.rev &&
          (await current()).scale === 1.3 &&
          (await current(true)).scale === 0.75
        await edit('forget')
        tests.forgotten =
          !(await item()).previousAt &&
          (await denied(() => current(true), 'lookMissing')) &&
          (await current()).scale === 1.3
        A.update(cid, { scale: 1.4 })
        await edit('update', { expected: call() })
        const second = await A.importVRM(file)
        tests.inUse = await denied(() => edit('relink', { model: second }))
        await A.remove(first.id)
        tests.missing = (await denied(() => current(), 'lookMissing')) && !A.binding(cid)
        tests.unavailable = await denied(() => edit('restore'), 'lookMissing')
        tests.badModel = await denied(() => edit('relink', { model: { ...second, at: second.at + 1 } }))
        const replacement = await A.look(cid, id, { relink: second })
        tests.repairPreview =
          replacement.cfg.scale === 1.4 &&
          replacement.cfg.model === second.id &&
          (await denied(() => current(), 'lookMissing'))
        await edit('relink', { model: second })
        tests.relinked =
          (await current()).model === second.id && (await current()).scale === 1.4 && !A.binding(cid)
        await edit('relink', { model: second, previous: true })
        await edit('restore')
        tests.oldRepair = (await current()).scale === 1.3 && (await current(true)).scale === 1.4
        const raw = decode(icon).buffer
        const portrait = (await edit('portrait', { name: '風浪', portrait: raw })).items[0].id
        const newTile = document.createElement('canvas')
        newTile.width = 30
        newTile.height = 30
        const tile = await (await new Promise((ok) => newTile.toBlob(ok))).arrayBuffer()
        await edit('update', { id: portrait, portrait: tile })
        const image = async (previous = false) => (await A.look(cid, portrait, { previous })).portrait.size
        tests.picture =
          (await image()) === tile.byteLength &&
          (await image(true)) === raw.byteLength &&
          tile.byteLength !== raw.byteLength
        await edit('restore', { id: portrait })
        tests.pictureRestored = (await image()) === raw.byteLength
        tests.badImage = await denied(
          () => edit('update', { id: portrait, portrait: new ArrayBuffer(55) }),
          'lookImage',
        )
        const stamp = top.YWRoleIdentity.get(cid)
        const base = ['looks.v2', cid, stamp.profile, stamp.born, stamp.revision]
        const key = [...base, portrait, 'previous']
        tests.physicalBefore = !!(await A.data(key))
        await edit('remove', { id: portrait })
        tests.removed =
          !(await A.data(key)) &&
          !(await A.data([...base, portrait])) &&
          (await denied(() => image(true), 'lookMissing'))
        tests.newRole = await top.api('characters/' + cid, {}, 'DELETE').then(async () => {
          top.angelAdd(cid, { proactiveOff: true })
          return (await denied(() => current(true), 'lookMissing')) && (await read()).items.length === 0
        })
        tests.noModel = top.sim.calls === 0
        return tests
      },
      { bytes: robot().toString('base64'), icon: png.buffer.toString('base64') },
    )
    console.log(
      'wardrobe versions',
      Object.keys(checks).length,
      JSON.stringify(Object.keys(checks).filter((k) => !checks[k])),
    )
    assert.deepEqual(
      Object.keys(checks).filter((k) => !checks[k]),
      [],
    )
  },
  { width: process.env.CHECK_WEBKIT ? 320 : 390, height: 844 },
)
