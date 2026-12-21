// Hold a real local VRM read across role deletion. The viewer is shared by
// the wardrobe, the theatre and the video-call overlay. No live call or mic.
import assert from 'node:assert/strict'
import { withAngel } from './angel-fixture.mjs'
import { robot } from './stage-model.mjs'

await withAngel(
  async (page) => {
    await page.evaluate(() => {
      sim.now = Date.now() - 60000
      angelAdd('vega', { proactiveOff: true })
      const f = document.createElement('iframe')
      f.src = 'os/avatar-stage.html'
      f.id = 'viewer'
      document.body.appendChild(f)
    })
    await page.waitForFunction(() => document.querySelector('#viewer')?.contentWindow?.YWAvatarStage)
    const result = await page.evaluate(async (b64) => {
      const w = document.querySelector('#viewer').contentWindow
      const A = w.YWAvatars,
        view = w.YWAvatarStage,
        cid = 'vega',
        opts = { charId: cid }
      const model = await A.importVRM(
        new w.File([Uint8Array.from(atob(b64), (v) => v.charCodeAt(0))], 'local.vrm'),
      )
      const original = A.bind(cid, model, { bg: 'night', scale: 0.81 })
      const row = await A.changeLook(cid, 0, 'capture', {
        name: '藍鯨',
        expected: JSON.stringify(original),
      })
      const look = await A.look(cid, row.items[0].id)
      const reborn = async () => {
        const { born } = YWDreamDB.roleScope(cid)
        await api('characters/' + cid, {}, 'DELETE')
        sim.now = born
        angelAdd(cid, { proactiveOff: true })
        return A.bind(cid, model, { bg: 'none', scale: 1.12 })
      }
      const states = []
      view.onstate = (e) => states.push(e.state)
      const read = A.data
      let release
      A.data = (...args) =>
        new Promise((resolve) => {
          release = () => resolve(read(...args))
        })
      const waiting = view.open(model.id, original, opts)
      if (typeof release !== 'function') throw new Error('viewer did not start the load')
      const fresh = await reborn()
      release()
      const late = await waiting
      const after = states.slice()
      A.data = read
      const noCanvas = () => !w.document.querySelector('canvas')
      const staleRead = noCanvas() && !view.snapshot()
      const prior = await view.open(model.id, original, opts)
      const saved = await view.open(model.id, look.cfg, opts)
      const staleLook = noCanvas() && !view.snapshot()
      const newer = await view.open(model.id, fresh, opts)
      const visible = !noCanvas() && view.state.state === 'ready'
      await reborn()
      const closed = noCanvas() && !view.snapshot() && !view.state.cfg
      view.destroy()
      return { late, after, staleRead, prior, saved, staleLook, newer, visible, closed }
    }, robot().toString('base64'))
    console.log('viewer lifecycle', JSON.stringify(result))
    assert.ok(!result.after.includes('ready'))
    delete result.after
    assert.deepEqual(result, {
      late: false,
      staleRead: true,
      prior: false,
      saved: false,
      staleLook: true,
      newer: true,
      visible: true,
      closed: true,
    })
  },
  { width: 390, height: 844 },
)
