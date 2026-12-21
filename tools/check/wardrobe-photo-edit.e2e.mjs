// Replacing a portrait with a full shelf reuses the original id. A failed
// upload, duplicate submission or revoked role must leave both copies intact.
import assert from 'node:assert/strict'
import { withAngel } from './angel-fixture.mjs'
import { portrait } from './stage-model.mjs'
const width = process.env.CHECK_WEBKIT ? 320 : 390
await withAngel(
  async (page) => {
    page.setDefaultTimeout(15000)
    await page.evaluate(() => {
      sim.now = Date.now() - 86400000
      angelAdd('vega', { proactiveOff: true, persona: 'PRIVATE_PERSONA', notes: 'PRIVATE_HISTORY' })
      angelAdd('spare', { proactiveOff: true, sandbox: true })
      angelAdd('kepler', {
        blockedMe: { at: sim.now - 60000, until: sim.now + 60000, reason: 'PRIVATE_REASON' },
      })
      angelAdd('ghost')
      YWVecMemApp.db.run("UPDATE characters SET kind='npc' WHERE id='ghost'")
      WarmthOS.nav('Avatar.html', {})
    })
    const f = page.frameLocator('iframe[src*="Avatar.html"]').last()
    await f.locator('[data-t=pick][data-id=vega]').click()
    const win = page.frames().find((x) => x.url().includes('Avatar.html'))
    const form = f.locator('dialog[open]')
    const op = (k) => form.locator('[data-look="' + k + '"]').click()
    const list = f.locator('#avlooks li')
    const click = (k) =>
      list
        .first()
        .locator('[data-look="' + k + '"]')
        .click()
    const edit = async (k) => {
      await click('manage')
      await op(k)
    }
    const submit = form.locator('button[type=submit]')
    const input = form.locator('input[name=image]')
    const error = form.locator('[role=alert]')
    const save = async () => {
      await submit.click()
      await form.waitFor({ state: 'detached' })
    }
    const read = () =>
      win.evaluate(async () => {
        const A = YWAvatars,
          { rev, items } = await A.looks('vega'),
          item = items[0]
        const png = async (previous) => {
          const value = await A.look('vega', item.id, { rev, previous })
          const img = new Image()
          img.src = URL.createObjectURL(value.portrait)
          try {
            await img.decode()
            return img.naturalWidth
          } finally {
            URL.revokeObjectURL(img.src)
          }
        }
        return {
          rev,
          id: item.id,
          name: item.name,
          size: items.length,
          picture: await png(false),
          previous: item.previousAt ? await png(true) : null,
          bound: A.binding('vega'),
        }
      })
    try {
      const reviews = await page.evaluate(async () => {
        const response = await fetch('/api/characters?view=avatar')
        const people = await response.json()
        const probe = (who) => api('characters?view=avatar&who=' + who)
        const a = await probe('vega'),
          b = await probe('kepler')
        sim.now += 120000
        return {
          status: response.status,
          cache: response.headers.get('cache-control'),
          fields: Object.keys(people.find((x) => x.id === 'vega')).sort(),
          one: Object.keys(a).sort(),
          redacted: !JSON.stringify([a, b, people]).includes('PRIVATE'),
          sandbox: people.find((x) => x.id === 'spare').canDress,
          blocked: b.canDress,
          expired: (await probe('kepler')).canDress,
          npc: await probe('ghost'),
          missing: await probe('unknown'),
        }
      })
      assert.deepEqual(reviews, {
        status: 200,
        cache: 'no-store',
        fields: ['avatar', 'canDress', 'createdAt', 'id', 'kind', 'name'],
        one: ['builtin', 'canDress', 'createdAt', 'id', 'kind', 'name'],
        redacted: true,
        sandbox: false,
        blocked: false,
        expired: true,
        npc: null,
        missing: null,
      })
      const image = await portrait(page)
      const next = {
        name: 'wide.png',
        mimeType: 'image/png',
        buffer: Buffer.from(
          await page.evaluate(() => {
            const canvas = document.createElement('canvas')
            canvas.width = 1800
            canvas.height = 800
            const ctx = canvas.getContext('2d')
            ctx.fillStyle = '#4173bc'
            ctx.fillRect(0, 0, 1800, 800)
            ctx.fillStyle = '#63ecc3'
            ctx.fillRect(190, 0, 600, 800)
            return canvas.toDataURL().split(',')[1]
          }),
          'base64',
        ),
      }
      await win.evaluate(async (bytes) => {
        const A = YWAvatars
        const portrait = Uint8Array.from(atob(bytes), (x) => x.charCodeAt(0)).buffer
        for (let i = 1; i <= 23; i++)
          await A.changeLook('vega', i - 1, 'portrait', { name: 'v' + i, portrait })
      }, image.buffer.toString('base64'))
      await f.locator('[data-t=tab][data-k=vrm]').click()
      await f.locator('#avlooks li').nth(22).waitFor()
      await f.locator('[data-look=portrait]').click()
      await form.locator('[name=title]').fill('星港')
      await input.setInputFiles(image)
      await save()
      await list.first().getByText('星港', { exact: true }).waitFor()
      const before = await read()
      assert.deepEqual(before, {
        rev: 24,
        id: before.id,
        name: '星港',
        size: 24,
        picture: 72,
        previous: null,
        bound: null,
      })
      await edit('rename')
      const name = form.locator('input[name=title]')
      await name.fill('Ｖ２３')
      await submit.click()
      await error.filter({ hasText: /36/ }).waitFor()
      assert.deepEqual(await read(), before)
      await name.fill('燈船')
      await save()
      await list.first().getByText('燈船', { exact: true }).waitFor()
      await edit('update')
      assert.equal(await submit.isDisabled(), true)
      await input.setInputFiles(next)
      await form.locator('img').waitFor()
      await input.setInputFiles({ ...image, buffer: Buffer.from('not an image') })
      await error.filter({ hasText: '圖片' }).waitFor()
      assert.equal(await form.locator('img').count(), 0)
      assert.equal(await submit.isDisabled(), true)
      await input.setInputFiles(next)
      await form.locator('img').waitFor()
      await save()
      const edited = { ...before, rev: 26, name: '燈船', picture: 1024, previous: 72 }
      assert.deepEqual(await read(), edited)
      await edit('update')
      await input.setInputFiles(next)
      await submit.click()
      await error.filter({ hasText: '相同' }).waitFor()
      assert.deepEqual(await read(), edited)
      await op('close')
      await edit('restore')
      await form.locator('img').waitFor()
      await save()
      assert.deepEqual(await read(), { ...edited, picture: 72, previous: 1024, rev: 27 })
      await edit('forget')
      await save()
      const clean = { ...edited, rev: 28, picture: 72, previous: null }
      assert.deepEqual(await read(), clean)
      await edit('update')
      await input.setInputFiles(next)
      await form.locator('img').waitFor()
      await page.evaluate(() => {
        YWVecMemApp.db.run(
          "UPDATE characters SET data=json_set(data,'$.blocked',json_object('at',?)) WHERE id='vega'",
          sim.now,
        )
      })
      await submit.click()
      await error.filter({ hasText: '角色有變動' }).waitFor()
      assert.ok(await submit.isDisabled())
      assert.deepEqual(await read(), clean)
      assert.equal(await page.evaluate(() => sim.calls), 0)
      console.log(
        'portrait full shelf, redacted avatar roster, rename collision, decode, replace, restore, revoked actor',
        width,
      )
    } catch (e) {
      console.error(
        (
          await win
            .locator('dialog')
            .innerText()
            .catch(() => '')
        )?.slice(-320),
      )
      throw e
    }
  },
  { width, height: 724 },
)
