import assert from 'node:assert/strict'
import { withAngel } from './angel-fixture.mjs'
import { robot } from './stage-model.mjs'

// Pause a real, local import after model validation but before returning
// to the editor. A new actor may reuse both this ID and its birth date.
await withAngel(
  async (page) => {
    page.setDefaultTimeout(12000)
    await page.evaluate(() => {
      sim.now = Date.now() - 3600000
      angelAdd('vega', { proactiveOff: true })
      WarmthOS.nav('Avatar.html', {})
    })
    const view = page.frameLocator('iframe[src*="Avatar.html"]').last()
    await view.locator('[data-t="pick"][data-id=vega]').click()
    const f = page.frames().find((fr) => fr.url().includes('Avatar.html'))
    await f.evaluate(() => {
      const A = YWAvatars,
        importModel = A.importVRM
      window.job = { captured: false, done: false }
      A.importVRM = async (...args) => {
        const model = await importModel(...args)
        job.id = model.id
        await new Promise((r) => {
          job.go = r
          job.captured = true
        })
        job.done = true
        return model
      }
    })
    await f
      .locator('#avf-vrm')
      .setInputFiles({ name: 'robot.vrm', mimeType: 'model/gltf-binary', buffer: robot() })
    await f.waitForFunction(() => job.captured)
    await page.evaluate(async () => {
      await api('characters/vega', {}, 'DELETE')
      angelAdd('vega', { proactiveOff: true })
    })
    await f.evaluate(() => job.go())
    await f.waitForFunction(() => job.done && document.getElementById('avbusy').hidden)
    const state = await f.evaluate(async () => {
      const A = YWAvatars
      return {
        bound: !!A.binding('vega'),
        models: (await A.list()).length,
        stale: !!document.querySelector('#avbody'),
        call: top.YWCallAvatar.claims('vega'),
      }
    })
    console.log('pending import', JSON.stringify(state))
    assert.deepEqual(state, { bound: false, models: 1, stale: false, call: false })
  },
  { width: process.env.CHECK_WEBKIT ? 320 : 390, height: 844 },
)
