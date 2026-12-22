// End-to-end edit and recovery using a locally generated model, hardware-free.
// Optional documentation images are screenshots of the actual editing surface.
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { withAngel } from './angel-fixture.mjs'
import { robot } from './stage-model.mjs'
const width = Number(process.env.LOOK_WIDTH || (process.env.CHECK_WEBKIT ? 320 : 390))
const shots = process.env.LOOK_SHOTS
await withAngel(
  async (page) => {
    page.setDefaultTimeout(17500)
    await page.evaluate(() => {
      sim.now = Date.now() - 86400000
      angelAdd('vega', { proactiveOff: true })
      YWVecMemApp.db.run("UPDATE characters SET name='青禾' WHERE id='vega'")
      WarmthOS.nav('Avatar.html', {})
    })
    const f = page.frameLocator('iframe[src*="Avatar.html"]').last()
    const pick = f.locator('[data-t=pick][data-id=vega]')
    await pick.waitFor()
    const win = page.frames().find((x) => x.url().includes('Avatar.html'))
    const form = f.locator('dialog[open]')
    const key = (name) => '[data-look="' + name + '"]'
    const op = (k) => form.locator(key(k)).click()
    const list = f.locator('#avlooks li')
    const open = (k) => list.locator(key(k)).click()
    const submit = form.locator('button[type=submit]')
    const apply = async () => {
      await submit.click()
      await form.waitFor({ state: 'detached' })
    }
    const pictured = async (tag) => {
      const root = await win.evaluate(() => [document.documentElement.scrollWidth, innerWidth])
      assert.ok(root[0] <= root[1], JSON.stringify(root))
      if (await form.count()) {
        const size = await form.evaluate((el) => [el.scrollWidth, el.clientWidth])
        assert.ok(size[0] <= size[1], tag + JSON.stringify(size))
      }
      if (shots) {
        mkdirSync(shots, { recursive: true })
        await f.locator('#avtoast.on').waitFor({ state: 'hidden' })
        await page.screenshot({ path: shots + '/' + tag + '.png', animations: 'disabled' })
      }
    }
    const read = () =>
      win.evaluate(async () => {
        const A = YWAvatars,
          shelf = await A.looks('vega'),
          item = shelf.items[0]
        const actual = await A.look('vega', item.id)
        return {
          name: item.name,
          look: item.id,
          model: actual.cfg.model,
          scale: actual.cfg.scale,
          previous: !!item.previousAt,
          binding: A.binding('vega'),
          rev: shelf.rev,
        }
      })
    try {
      const origin = await win.evaluate(async (data) => {
        const A = YWAvatars
        const file = () => new File([Uint8Array.from(atob(data), (s) => s.charCodeAt(0))], 'Vega.vrm')
        const meta = await A.importVRM(file())
        A.bind('vega', meta, { scale: 0.84, framing: 'full', bg: 'night' })
        const look = (
          await A.changeLook('vega', 0, 'capture', {
            name: '巡航裝',
            expected: JSON.stringify(A.binding('vega')),
          })
        ).items[0].id
        const a = (await top.api('core/stage/actors')).find((c) => c.id === 'vega')
        const script = {
          format: 'warmth.stage/1',
          roles: [{ id: 'a', name: '報時員', part: '守望港口' }],
          scenes: [
            {
              id: 'port',
              title: '船鳴',
              set: 'coast',
              exit: 'end',
              choices: [],
              lines: [{ role: 'a', text: '海面很平靜。', feeling: 'happy' }],
            },
          ],
        }
        const row = await top.api('core/stage', {
          id: crypto.randomUUID(),
          rev: 0,
          version: 0,
          title: '燈塔來信',
          script,
          cast: [{ role: 'a', cid: a.id, name: a.name, created: a.createdAt, actorKey: a.actorKey, look }],
        })
        const started = await top.api('core/stage/' + row.id + '/step', {
          rev: row.rev,
          version: 0,
          action: 'start',
          key: crypto.randomUUID(),
        })
        const change = A.update('vega', { scale: 0.69, tone: { sat: 0.7, hue: 54, bri: 1 } })
        top.localStorage.setItem('warmth.avatar.rev', 'first')
        return { id: row.id, rev: row.rev, position: started.position, actor: meta.id, look, change }
      }, robot().toString('base64'))
      await pick.click()
      await list.getByText('巡航裝', { exact: true }).waitFor()
      await list.scrollIntoViewIfNeeded()
      await pictured('list')
      await open('manage')
      await pictured('menu')
      await op('rename')
      const name = form.locator('input[name=title]')
      assert.equal(await name.inputValue(), '巡航裝')
      await name.fill('海風巡航')
      await form.locator('.av-refs').filter({ hasText: '燈塔來信' }).waitFor()
      await pictured('rename')
      // The set of affected scripts changed in another window after review.
      await page.evaluate(
        ({ id, rev }) => api('core/files', { op: 'rename', id, rev, title: '燈塔來信・序幕' }),
        origin,
      )
      await submit.click()
      await form.locator('[role=alert]').filter({ hasText: '劇本有變動' }).waitFor()
      assert.equal((await read()).name, '巡航裝')
      assert.ok(await submit.isDisabled())
      await op('reload')
      await open('manage')
      await op('rename')
      await form.locator('.av-refs').filter({ hasText: '燈塔來信・序幕' }).waitFor()
      await form.locator('input[name=title]').fill('海風巡航')
      await apply()
      assert.equal((await read()).name, '海風巡航')
      await open('manage')
      await op('update')
      await form.locator('button[type=submit]:enabled').waitFor()
      await pictured('update')
      await apply()
      const edited = await read()
      assert.equal(edited.look, origin.look)
      assert.equal(edited.scale, 0.69)
      assert.equal(edited.previous, true)
      assert.deepEqual(edited.binding, origin.change)
      await open('manage')
      await op('restore')
      await form.locator('button[type=submit]:enabled').waitFor()
      await pictured('restore')
      await apply()
      const restored = await read()
      assert.equal(restored.scale, 0.84)
      assert.deepEqual(restored.binding, origin.change)
      // Delete a test model and repair both versions without restoring an
      // old call binding. The reference in the saved stage must stay valid.
      await win.evaluate(async (old) => {
        await YWAvatars.remove(old)
        top.localStorage.setItem('warmth.avatar.rev', 'removed')
      }, origin.actor)
      await f.locator('[data-t=more]').waitFor({ state: 'detached' })
      const keep = f.locator('#av-library-only')
      await keep.check()
      await keep.scrollIntoViewIfNeeded()
      await pictured('library')
      const [chooser] = await Promise.all([
        page.waitForEvent('filechooser'),
        f.locator('[data-t=addVrm]').click(),
      ])
      await chooser.setFiles({ name: 'Vega.vrm', mimeType: 'model/gltf-binary', buffer: robot() })
      await f.locator('[data-t=more]').waitFor()
      if (await f.locator('.av-sheet').count()) await f.locator('.av-sheet [data-t=close]').click()
      assert.ok(await keep.isChecked())
      const replacement = await win.evaluate(async () => {
        const [meta] = await YWAvatars.list()
        await YWAvatars.rename(meta.id, '巡航機器人')
        top.localStorage.setItem('warmth.avatar.rev', 'reimport')
        return meta.id
      })
      assert.equal(await win.evaluate(() => YWAvatars.binding('vega')), null)
      await f.getByText('巡航機器人', { exact: true }).first().waitFor()
      for (const previous of [false, true]) {
        if (previous) {
          await open('manage')
          await op('restore')
        } else await open('preview')
        await op('relink')
        await form.locator('select[name=model]').selectOption(replacement)
        await form.locator('button[type=submit]:enabled').waitFor()
        if (!previous) await pictured('repair')
        await apply()
        const state = await read()
        assert.equal(state.binding, null)
        assert.equal(state.scale, 0.84)
        assert.equal(state.model, replacement)
      }
      await open('manage')
      await op('restore')
      await apply()
      assert.equal((await read()).scale, 0.69)
      await open('manage')
      await op('forget')
      await apply()
      assert.equal((await read()).previous, false)
      const saved = await page.evaluate((id) => api('core/stage/' + id), origin.id)
      assert.equal(saved.cast[0].look, origin.look)
      assert.deepEqual(saved.position, origin.position)
      assert.equal(await page.evaluate(() => sim.calls), 0)
      console.log('wardrobe editor, stale script review, update, restore, repair and progress', width)
    } catch (e) {
      console.error(
        (
          await win
            .locator('body')
            .innerText()
            .catch(() => '')
        ).slice(-520),
      )
      if (shots) await page.screenshot({ path: shots + '/error.png' })
      throw e
    }
  },
  { width, height: 844 },
)
