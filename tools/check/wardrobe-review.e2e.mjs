// Original test robot, an empty local save and the real UI. No external
// requests, live phone calls, account data, photos, camera or microphone.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { withAngel } from './angel-fixture.mjs'
import { robot } from './stage-model.mjs'
const shots = process.env.WARDROBE_SHOTS
const width = process.env.CHECK_WEBKIT ? 320 : 390
await withAngel(
  async (page) => {
    page.setDefaultTimeout(12000)
    const photo = async (tag) => {
      if (shots) {
        mkdirSync(shots, { recursive: true })
        await page.screenshot({ path: shots + '/' + tag + '.png', animations: 'disabled' })
      }
    }
    await page.evaluate(() => {
      sim.now = Date.now() - 3600000
      window.performer = () => {
        angelAdd('vega', { proactiveOff: true })
        YWVecMemApp.db.run("UPDATE characters SET name='青禾' WHERE id='vega'")
      }
      performer()
      angelAdd('lyra', { proactiveOff: true })
      YWVecMemApp.db.run("UPDATE characters SET name='千帆' WHERE id='lyra'")
      WarmthOS.nav('Avatar.html', {})
    })
    const f = page.frameLocator('iframe[src*="Avatar.html"]').last()
    const btn = (t) => f.locator('[data-t="' + t + '"]').first()
    const tap = (k) =>
      f
        .locator('[data-look="' + k + '"]')
        .first()
        .click()
    await f.locator('[data-t=pick][data-id=vega]').click()
    const win = page.frames().find((fr) => fr.url().includes('Avatar.html'))
    try {
      await f.locator('[data-t=tab][data-k=vrm]').click()
      await btn('addVrm').waitFor()
      await photo('import')
      const chooser = page.waitForEvent('filechooser')
      await btn('addVrm').click()
      await (await chooser).setFiles({ name: '潮汐號.vrm', mimeType: 'model/gltf-binary', buffer: robot() })
      await f.locator('[data-look=capture]').waitFor()
      if (await f.locator('#avsheet .av-sheet').isVisible())
        await f.locator('#avsheet .av-btn').first().click()
      const info = await win.evaluate(() => YWAvatars.binding('vega'))
      assert.equal(info.kind, 'vrm')
      const model = info.model
      await f.locator('[data-t=framing][data-k=full]').click()
      await f.locator('#avr-scale').fill('0.86')
      if (shots) await f.locator('#avtoast.on').waitFor({ state: 'hidden' })
      await tap('capture')
      await f.locator('dialog [name=title]').fill('巡航裝')
      await photo('capture')
      await f.locator('dialog [type=submit]').click()
      await f.getByText('巡航裝', { exact: true }).waitFor()
      await tap('preview')
      await f.locator('dialog [type=submit]:enabled').waitFor({ timeout: 23000 })
      await photo('preview')
      await f.locator('dialog [type=submit]').click()
      await f.locator('dialog').waitFor({ state: 'hidden' })
      const look = await win.evaluate(async () => (await YWAvatars.looks('vega')).items[0].id)
      const confirm = async () => {
        await btn('more').click()
        await btn('del').click()
        await btn('delYes').waitFor()
      }
      await confirm()
      // A second role starts using the model while the first confirmation is open.
      await win.evaluate(async (id) => YWAvatars.bind('lyra', await YWAvatars.get(id)), model)
      await btn('delYes').click()
      await f.locator('#avtoast').filter({ hasText: '請重新確認' }).waitFor()
      assert.equal(
        await win.evaluate(
          async (id) => !!(await YWAvatars.get(id)) && YWAvatars.boundTo(id).length,
          model,
        ),
        2,
      )
      await confirm()
      await f.locator('#avsheet').filter({ hasText: '千帆' }).waitFor()
      if (shots)
        await f.locator('#avtoast').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
      await photo('review')
      await f.locator('#avsheet .av-ghost').last().click()
      await page.evaluate(() => WarmthOS.nav('Stage.html', {}))
      const st = page.frameLocator('iframe[src*="Stage.html"]').last()
      const key = (k) => st.locator('[data-key="' + k + '"]').first()
      const done = () => st.locator('#desk[aria-busy=false]').waitFor({ state: 'attached' })
      const action = async (k) => {
        await st
          .locator('[data-op="' + k + '"]')
          .first()
          .click()
        await done()
      }
      const select = async (k, v) => {
        await key(k).selectOption(v)
        await done()
      }
      await action('new')
      await key('project').fill('燈塔來信')
      await action('add-role')
      await select('cast', 'vega')
      await key('name').fill('報時員')
      await key('part').fill('守在海邊，替返航的船隻報時。')
      await select('look', look)
      await action('save')
      await st.locator('#status').filter({ hasText: '已儲存' }).waitFor()
      await photo('cast')
      await key('part').fill('正在修改，暫時還沒有儲存。')
      const id = await page.evaluate(async () => (await api('core/stage')).items[0].id)
      await page.evaluate(async () => {
        await api('characters/vega', {}, 'DELETE')
        performer()
      })
      const state = await page.evaluate((id) => api('core/stage/' + id), id)
      assert.equal(state.cast.length, 0)
      assert.equal(state.missing, 1)
      assert.equal(state.script.roles[0].name, '報時員')
      const stagePage = page.frames().find((fr) => fr.url().includes('Stage.html'))
      await stagePage.waitForFunction(() => document.querySelector('[data-key=cast]')?.value === '', null, {
        timeout: 5000,
      })
      assert.equal(await key('part').inputValue(), '正在修改，暫時還沒有儲存。')
      assert.equal(await key('look').count(), 0)
      await photo('again')
      assert.equal(
        await win.evaluate(
          async (id) => !!(await YWAvatars.get(id)) && YWAvatars.boundTo(id).join(','),
          model,
        ),
        'lyra',
      )
      const review = await win.evaluate(async (id) => {
        const A = YWAvatars
        const meta = await A.get(id),
          plan = { ...A.removalPlan(id), name: meta.name }
        await A.rename(id, '新名字')
        const denied = await A.remove(id, plan).then(
          () => false,
          (e) => e.code === 'lookChanged',
        )
        const valid = !!(await A.get(id))
        const next = { ...A.removalPlan(id), name: '新名字' }
        const removed = await A.remove(id, next)
        // One live assignment is shown. Successful *model* deletion unlinks
        // both the current assignment and the inert, superseded row.
        const raw = JSON.parse(localStorage.getItem('warmth.avatar.bind'))
        return [denied, valid, next.roles, removed, !(await A.get(id)), !raw.lyra && !raw.vega]
      }, model)
      assert.deepEqual(review, [true, true, ['lyra'], 2, true, true])
      console.log('wardrobe review + stage', width)
    } catch (e) {
      console.error(
        (
          await win
            .locator('body')
            .innerText()
            .catch(() => '')
        ).slice(0, 240),
      )
      await photo('error')
      throw e
    }
  },
  { width, height: 844 },
)
