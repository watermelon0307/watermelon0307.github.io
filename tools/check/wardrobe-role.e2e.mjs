// Entirely local. The robot and the two-colour test tile are original
// fixtures. No camera, microphone, real call, live account or model service.
import assert from 'node:assert/strict'
import { withAngel } from './angel-fixture.mjs'
import { robot, portrait } from './stage-model.mjs'

const width = Number(process.env.CHECK_WEBKIT ? 320 : 390)
await withAngel(
  async (page) => {
    const testPhoto = await portrait(page)
    await page.evaluate(() => {
      sim.now = Date.now() - 1000 * 60 * 60
      for (const cid of ['vega', 'vega_2']) angelAdd(cid, { proactiveOff: true })
      WarmthOS.nav('Avatar.html', {})
    })
    const view = page.frameLocator('iframe[src*="Avatar.html"]').last()
    await view.locator('[data-t="pick"][data-id=vega]').click()
    const frame = page.frames().find((fr) => fr.url().includes('Avatar.html'))
    const results = await frame.evaluate(
      async ({ tile, bytes }) => {
        const A = YWAvatars,
          id = 'vega',
          peer = 'vega_2',
          checks = {}
        const file = (raw, name, type) =>
          new File([Uint8Array.from(atob(raw), (v) => v.charCodeAt(0))], name, { type })
        const photo = file(tile, 'blue.png', 'image/png')
        const model = await A.importVRM(file(bytes, 'robot.vrm', 'model/gltf-binary'))
        const add = async (cid, name) => {
          A.bind(cid, model, { scale: 0.7, framing: 'half', bg: 'none' })
          await A.setBgImage(cid, photo)
          A.update(cid, { bg: 'image' })
          const r = await A.changeLook(cid, 0, 'portrait', { name, portrait: await photo.arrayBuffer() })
          const status = await A.changeLook(cid, r.rev, 'capture', {
            name: '模型',
            expected: JSON.stringify(A.binding(cid)),
          })
          return status.items
        }
        const saved = await add(id, '藍色'),
          other = await add(peer, '相同前綴')
        const { db } = top.YWVecMemApp
        const scope = top.YWDreamDB.roleScope(id)
        function call(role) {
          return top.YWCallAvatar.claims(role)
        }
        const visible = async (role) => {
          return [
            (await A.looks(role)).items.length,
            !!A.binding(role),
            !!(await A.bgImage(role)),
            call(role),
            A.boundTo(model.id).includes(role),
          ]
        }
        const expectOld = (r) => r.join(',') === '2,true,true,true,true'
        const expectEmpty = (r) => r.join(',') === '0,false,false,false,false'
        const denied = async (cb) => {
          try {
            return !(await cb())
          } catch (e) {
            return e.code === 'lookMissing' || e.code === 'lookChanged'
          }
        }
        checks.old = expectOld(await visible(id))
        checks.photo = !!(await A.look(id, saved[1].id)).portrait
        checks.model = (await A.look(id, saved[0].id)).cfg.model === model.id
        db.run(
          "CREATE TRIGGER rollback_delete BEFORE INSERT ON settings WHEN NEW.key LIKE 'dream:revision:v1:%' BEGIN SELECT RAISE(ABORT,'test'); END",
        )
        const failure = await top.fetch('/api/characters/' + id, { method: 'DELETE' })
        db.run('DROP TRIGGER rollback_delete')
        checks.rollback = !failure.ok && expectOld(await visible(id))
        await top.api('characters/' + id, {}, 'DELETE')
        checks.deleted =
          (await denied(async () => (await A.looks(id)).items.length)) && !A.binding(id) && !call(id)
        top.sim.now = scope.born
        top.angelAdd(id, { proactiveOff: true })
        const fresh = top.YWDreamDB.roleScope(id)
        checks.recreated = fresh.born === scope.born && fresh.revision !== scope.revision
        const state = await visible(id)
        checks.noShelf = state[0] === 0
        checks.noBinding = !state[1]
        checks.noBackground = !state[2]
        checks.noCall = !state[3]
        checks.noAssociation = !state[4]
        checks.noOldModel = await denied(() => A.look(id, saved[0].id))
        checks.noOldPhoto = await denied(() => A.look(id, saved[1].id))
        checks.cannotWear = await denied(() => A.wearLook(id, saved[0].id, JSON.stringify(A.binding(id))))
        checks.peer = expectOld(await visible(peer)) && !!(await A.look(peer, other[1].id)).portrait
        checks.library = (await A.list()).some((m) => m.id === model.id)
        if (expectEmpty(state)) {
          const replacement = await add(id, '藍色')
          checks.independent =
            replacement.every((e) => !saved.some((s) => s.id === e.id)) && expectOld(await visible(id))
        }
        return { checks, state }
      },
      { tile: testPhoto.buffer.toString('base64'), bytes: robot().toString('base64') },
    )
    const bad = Object.entries(results.checks)
      .filter(([k, v]) => v !== true)
      .map(([k]) => k)
    console.log(
      'wardrobe identity',
      width,
      Object.keys(results.checks).length,
      JSON.stringify(bad),
      JSON.stringify(results.state),
    )
    assert.deepEqual(bad, [])
  },
  { width, height: 844 },
)
