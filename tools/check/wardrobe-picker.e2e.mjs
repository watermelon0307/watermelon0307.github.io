// Exercise browser visibility event orderings around the real file chooser.
// Use a disposable local session and generated assets, never a device photo.
import assert from 'node:assert/strict'
import { withAngel } from './angel-fixture.mjs'
import { portrait, robot } from './stage-model.mjs'
const width = process.env.CHECK_WEBKIT ? 320 : 390
await withAngel(
  async (page) => {
    page.setDefaultTimeout(14000)
    const img = await portrait(page)
    await page.evaluate(() => {
      sim.now = Date.now() - 86400000
      angelAdd('vega', { proactiveOff: true })
      WarmthOS.nav('Avatar.html', {})
    })
    const f = page.frameLocator('iframe[src*="Avatar.html"]').last()
    await f.locator('[data-t=pick][data-id=vega]').click()
    const win = page.frames().find((x) => x.url().includes('Avatar.html'))
    const hidden = (on) =>
      win.evaluate((on) => {
        if (on) Object.defineProperty(document, 'hidden', { value: true, configurable: true })
        else delete document.hidden
        document.dispatchEvent(new Event('visibilitychange'))
      }, on)
    const profile = () => win.evaluate(() => YWAvatars.binding('vega'))
    const shelf = () => win.evaluate(() => YWAvatars.looks('vega'))
    const open = async (control) => {
      const [picker] = await Promise.all([page.waitForEvent('filechooser'), control.click()])
      return picker
    }
    const form = f.locator('dialog[open]')
    const action = (k) =>
      f
        .locator('[data-look="' + k + '"]')
        .first()
        .click()
    const file = form.locator('[name=image]')
    const submit = form.locator('[type=submit]')
    const modalHidden = async () => {
      await hidden(true)
      assert.equal(await form.count(), 1)
      assert.equal(await form.isVisible(), false)
    }
    const outside = () => f.locator('[data-t=tab][data-k=vrm]').click()
    const importModel = async (n, after) => {
      const choose = await open(f.locator('[data-t=addVrm]'))
      if (after) await after()
      await choose.setFiles({ name: 'pet.vrm', mimeType: 'model/gltf-binary', buffer: robot() })
      await f
        .locator('[data-t=more]')
        .nth(n - 1)
        .waitFor()
      if (await f.locator('.av-sheet').count()) await f.locator('.av-sheet [data-t=close]').click()
      assert.equal(await f.locator('[data-t=more]').count(), n)
      return profile()
    }
    try {
      await action('portrait')
      const title = form.locator('[name=title]')
      await title.fill('晴空')
      const first = await open(file)
      await modalHidden()
      await first.setFiles(img)
      assert.equal((await shelf()).items.length, 0)
      await hidden(false)
      await title.waitFor()
      assert.equal(await title.inputValue(), '晴空')
      await submit.click()
      await f.locator('#avlooks li').waitFor()
      const saved = await shelf()
      assert.equal(saved.items.length, 1)
      await action('manage')
      await action('update')
      const second = await open(file)
      await modalHidden()
      await hidden(false)
      await file.waitFor()
      await second.setFiles(img)
      await form.locator('img').waitFor()
      assert.ok(await submit.isEnabled())
      // Once the picker has returned, backgrounding must discard the preview.
      await hidden(true)
      await form.waitFor({ state: 'detached' })
      await hidden(false)
      assert.deepEqual(await shelf(), saved)
      await action('manage')
      await action('update')
      const stale = await open(file)
      await modalHidden()
      await win.evaluate(
        async (id) => YWAvatars.changeLook('vega', 1, 'rename', { id, name: '飛行船' }),
        saved.items[0].id,
      )
      await stale.setFiles(img)
      await hidden(false)
      await form.waitFor({ state: 'detached' })
      await f.locator('#avlooks li').filter({ hasText: '飛行船' }).waitFor()
      assert.equal((await shelf()).rev, 2)
      await outside()
      const keep = f.locator('#av-library-only')
      assert.equal(await keep.isChecked(), false)
      const original = await importModel(1)
      assert.equal(original.kind, 'vrm')
      await keep.check()
      await f.locator('[data-t=tab][data-k=live2d]').click()
      assert.ok(await keep.isChecked())
      await outside()
      const kept = await importModel(2)
      assert.deepEqual(kept, original)
      await keep.uncheck()
      let newer
      const retained = await importModel(3, async () => {
        newer = await win.evaluate(() => YWAvatars.update('vega', { scale: 0.73 }))
      })
      assert.deepEqual(retained, newer)
      const last = await importModel(4)
      assert.notEqual(last.model, newer.model)
      assert.equal((await shelf()).rev, 2)
      assert.equal(await page.evaluate(() => sim.calls), 0)
      console.log(
        'native chooser hide/show, stale/kept appearance, selection without automatic binding',
        width,
      )
    } catch (e) {
      console.error(
        await win.evaluate(() => [
          document.hidden,
          document.querySelector('dialog')?.outerHTML?.slice(0, 245),
          document.querySelector('#avtoast')?.innerText,
        ]),
      )
      throw e
    }
  },
  { width, height: 720 },
)
