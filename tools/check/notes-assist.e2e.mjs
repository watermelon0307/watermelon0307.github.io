// Local disposable profile, shared SQLite engine and Notes app. A real, local
// GGUF model exercises the optional metered-client path when configured.
import assert from 'node:assert/strict'
import { withAngel } from './angel-fixture.mjs'
import { withInference } from '../knowledge-test/inference.mjs'

const width = Number(process.env.NOTE_WIDTH || 390)
const height = Number(process.env.NOTE_HEIGHT || 844)
const shots = process.env.READING_SHOTS
const shotName = process.env.READING_LABEL || ''
async function run(inference) {
  await withAngel(
    async (page, base) => {
      const shot = async (name) => {
        if (shots)
          await page.screenshot({
            path: shots + '/' + shotName + name + '.png',
            animations: 'disabled',
            scale: 'css',
          })
      }
      page.setDefaultTimeout(12500)
      const call = (b) => page.evaluate((b) => api('core/note-assist', b), b)
      const book = () => page.evaluate(() => JSON.parse(localStorage.getItem('warmth.notes')))
      const setup = await page.evaluate((withMarkup) => {
        const db = YWVecMemApp.db
        const at = Date.now() - 3000,
          id = 'tea'
        const role = (id, name, extra = {}) => {
          angelAdd(id, {
            speech: { length: 'short', callUser: '筆友' },
            persona: 'PRIVATE_PERSONA',
            relation: 'PRIVATE_RELATION',
            secrets: [{ text: 'PRIVATE_SECRET' }],
            ...extra,
          })
          db.run('UPDATE characters SET name=? WHERE id=?', name, id)
        }
        role('sora', '小空')
        role('sketch', '小空')
        role('frost', '白霜')
        role('blocked', '封鎖角色', { blocked: { at } })
        role('muted', '靜音角色', { rel: { mute: true } })
        role('hidden', '隱藏角色', { rel: { hidden: true } })
        role('paused', '暫停角色', { rel: { pause: { at, autoResume: false } } })
        role('restricted', '限制角色', { rel: { restrict: { dm: false } } })
        const blocks = [
          '書店的第一個週末',
          '週五傍晚，舊書店的鄰居送來兩盆薄荷。',
          '開店日，門口想放一小籃給讀者的明信片。',
          '和大家一起把窗邊整理成閱讀角，在牆上掛一張書店地圖。',
          '想找幾本適合第一次來訪的客人閱讀的書。',
          '晚點再看看音樂清單。',
          '這裡留給週六活動的預算。',
          '週日記得去公園畫樹。',
          withMarkup ? '<b>純文字</b>' : '下週一和鄰居討論交換書展。',
        ].map((v, i) => ({ id: 'para' + i, t: i ? 'p' : 'h2', v }))
        if (withMarkup) blocks.push({ id: 'ref', t: 'link', ref: 'm2', v: 'PRIVATE_DOC' })
        const note = {
          id,
          title: '街角書店 · 開幕準備',
          del: 0,
          arch: false,
          lock: false,
          at,
          made: at,
          order: 1,
          pin: false,
          folder: '',
          smart: '',
          paper: 'cream',
          remind: 0,
          tags: [],
          decos: [],
          blocks,
          share: {},
          cmts: [],
          sugs: [],
        }
        const raw = {
          v: 2,
          notes: [
            note,
            { ...note, id: 'm2', title: 'PRIVATE_TITLE', lock: true },
            { ...note, id: 'journal', smart: 'diary', title: '只留給自己' },
          ],
          folders: [],
          tags: [],
          tpls: [],
          sort: {},
          sampleV: 1,
          view: 'grid',
          budget: 6000,
          pass: '',
          vers: { tea: [] },
        }
        localStorage.setItem('warmth.notes', JSON.stringify(raw))
        return { id, raw }
      }, !inference)
      const { id } = setup
      await assert.rejects(call({ op: 'read', id: 'm2' }), /source_changed/)
      await assert.rejects(call({ op: 'read', id: 'journal' }), /source_changed/)
      const input = await call({ op: 'read', id })
      assert.equal(input.items.length, 9)
      assert.deepEqual(input.readers.filter((r) => ['sora', 'sketch'].includes(r.id)).length, 2)
      for (const name of ['blocked', 'muted', 'hidden', 'paused', 'restricted'])
        assert.ok(!input.readers.some((r) => r.id === name), name)
      const reader = input.readers.find((r) => r.id === 'frost')
      const command = {
        op: 'review',
        id,
        reader: reader.id,
        voice: reader.key,
        version: input.version,
        mode: 'review',
        chosen: [1],
      }
      await assert.rejects(call(command), /model_off/)
      if (inference) await inference.connect(page)
      const open = async (id) =>
        page.evaluate((id) => {
          sessionStorage.setItem('warmth.notes.open', JSON.stringify({ id, at: Date.now() }))
          WarmthOS.nav('Notes.dc.html')
        }, id)
      await open(id)
      const f = page.frameLocator('.wos-win.top.ready[data-page="Notes"] iframe')
      const win = await (
        await page.locator('.wos-win.top.ready[data-page="Notes"] iframe').elementHandle()
      ).contentFrame()
      const role = (name, scope = f) => scope.getByRole('button', { name, exact: true })
      const dialog = f.locator('.nr-dialog')
      const button = (name) => role(name, dialog)
      const box = (i) => dialog.locator('input[type=checkbox][value="' + i + '"]')
      const state = async (step) => {
        await f
          .locator('.nr-dialog[data-step="' + step + '"]')
          .waitFor({ timeout: step === 'answer' ? 90000 : 11000 })
        const fit = await dialog.evaluate((el) => {
          const visible = [
            el,
            ...el.querySelectorAll('.nr-top,.nr-foot,.nr-body,button,select,.nr-search'),
          ].filter((b) => b.getClientRects().length)
          const r = el.getBoundingClientRect()
          return [
            ...visible
              .filter((b) => b.matches('.nr-primary'))
              .map((b) => getComputedStyle(b).color !== getComputedStyle(b).backgroundColor),
            r.x >= -1,
            r.right <= innerWidth + 1,
            r.top >= -1,
            r.bottom <= innerHeight + 1,
            ...visible.map((b) => b.scrollWidth <= b.clientWidth + 1),
            ...visible
              .filter((e) => e.tagName === 'BUTTON')
              .map((b) => b.getBoundingClientRect().height >= 44),
          ]
        })
        assert.ok(fit.every(Boolean), JSON.stringify({ step, width, height, fit }))
      }
      const menu = async () => {
        await role('WARMTH AI 整理').click()
        const action = role('選段請 AI 或角色幫忙')
        await action.waitFor()
        assert.ok(
          await action.evaluate((b) => getComputedStyle(b).color !== getComputedStyle(b).backgroundColor),
        )
      }
      const panel = async () => {
        await role('選段請 AI 或角色幫忙').click()
        await state('choose')
        assert.equal(await dialog.getByLabel('請誰來讀').inputValue(), '')
        assert.equal(await dialog.locator('input:checked').count(), 0)
        assert.equal(await button('核對內容').isEnabled(), false)
      }
      try {
        await f.locator('#ntitle').waitFor()
        assert.equal(await f.locator('#ntitle').inputValue(), setup.raw.notes[0].title)
        await shot('editor')
        await menu()
        await shot('menu')
        await panel()
        const drop = dialog.getByLabel('請誰來讀')
        const labels = await drop.locator('option').allTextContents()
        assert.equal(new Set(labels.filter((n) => n.startsWith('小空'))).size, 2)
        await drop.selectOption('frost')
        await box(1).check()
        await box(2).check()
        await shot('select')
        await button('下一頁').click()
        assert.equal(await dialog.locator('b').count(), 0)
        assert.match(await dialog.innerText(), inference ? /交換書展/ : /<b>純文字<\/b>/)
        await box(8).check()
        await dialog.getByRole('searchbox').fill('音樂')
        await box(5).check()
        await dialog.getByRole('searchbox').fill('')
        assert.ok(await box(0).isDisabled())
        await button('清除選取').click()
        assert.ok(await button('核對內容').isDisabled())
        await box(1).check()
        await box(2).check()
        if (!inference) {
          await button('核對內容').click()
          await state('error')
          assert.match(await dialog.innerText(), /尚未連接/)
          await button('返回備忘錄').click()
          await dialog.waitFor({ state: 'detached' })
          await menu()
          await panel()
          await box(1).check()
          await page.evaluate(() => WarmthOS.home())
          await win.waitForFunction(() => !document.querySelector('.nr-dialog') && !WOS.instance()._askLoad)
          assert.equal(await page.evaluate(() => sim.calls), 0)
          assert.deepEqual((await book()).notes, setup.raw.notes)
          console.log(
            '✓ Eligible speakers, diary exclusion, paged plain text, edits without a model and hide',
            width,
            height,
          )
          return
        }
        await button('核對內容').click()
        await state('review')
        const text = await dialog.innerText()
        assert.match(text, /白霜/)
        assert.match(text, /筆友/)
        assert.match(text, /Local Lab/)
        assert.doesNotMatch(text, /PRIVATE|公園畫樹|街角書店|音樂/)
        await shot('review')
        await button('返回調整').click()
        await state('choose')
        assert.equal(await dialog.locator('input:checked').count(), 2)
        assert.equal(inference.requests.length, 0)
        const ticket = await call(command)
        await page.evaluate(() => {
          const db = YWVecMemApp.db
          db.run("UPDATE characters SET name='冬天' WHERE id='frost'")
        })
        await assert.rejects(
          call({ op: 'ask', ticket: ticket.ticket, proof: ticket.proof, confirm: true }),
          /role_changed/,
        )
        await page.evaluate(() => YWVecMemApp.db.run("UPDATE characters SET name='白霜' WHERE id='frost'"))
        await button('核對內容').click()
        await state('review')
        assert.equal(inference.requests.length, 0)
        await button('只送出這一次').click()
        await state('answer')
        await shot('answer')
        assert.equal(inference.requests.length, 1)
        const req = JSON.stringify(inference.requests)
        assert.doesNotMatch(req, /PRIVATE|公園畫樹|街角書店|音樂|書店的第一個週末|小空|u_angel|local-only/)
        for (const t of ['週五傍晚', '明信片', '白霜', '筆友', 'strictly as family'])
          assert.ok(req.includes(t), t)
        const answer = inference.answers[0].trim()
        assert.equal(await dialog.locator('.nr-answer').textContent(), answer)
        assert.deepEqual((await book()).notes, setup.raw.notes)
        await button('另存新筆記').click()
        await dialog.waitFor({ state: 'detached' })
        const db = await book(),
          saved = db.notes.shift()
        assert.deepEqual(db.notes, setup.raw.notes)
        assert.equal(saved.title, '白霜 · 讀後建議（AI）')
        assert.ok(saved.blocks.length && saved.blocks.every((b) => b.t === 'p'))
        assert.equal(
          saved.blocks
            .map((b) => b.v)
            .join('\n')
            .replace(/\s/g, ''),
          answer.replace(/\s/g, ''),
        )
        await win.waitForFunction((id) => WOS.instance().state.nid === id, saved.id)
        await shot('saved')
        // First open creates its own local revision on the editor's debounce.
        // Wait for it before comparing the entire store across cancellation.
        await win.waitForFunction((id) => {
          const e = WOS.instance()
          return e.state.db.vers?.[id]?.length === 1 && !e._dirty && !e.state.noteIssue
        }, saved.id)
        const beforeCancel = await book()
        assert.equal(beforeCancel.vers[saved.id][0].why, '第一次打開')
        let release, started
        const slow = new Promise((resolve) => {
          release = resolve
        })
        const ready = new Promise((resolve) => {
          started = resolve
        })
        inference.hold(() => {
          started()
          return slow
        })
        await menu()
        await panel()
        await box(0).check()
        await button('核對內容').click()
        await state('review')
        const ids = await dialog.innerText()
        assert.doesNotMatch(ids, /角色設定|私密角色/)
        let timeout
        try {
          await button('只送出這一次').click()
          await Promise.race([
            ready,
            new Promise((_, reject) => {
              timeout = setTimeout(() => reject(Error('No local response')), 70000)
            }),
          ])
          await button('停止等待').click()
          await dialog.waitFor({ state: 'detached' })
        } finally {
          clearTimeout(timeout)
          release()
        }
        assert.equal(inference.requests.length, 2)
        assert.equal(inference.answers.length, 2)
        const follow = JSON.parse(inference.requests[1].messages.find((m) => m.role === 'user').content)
        assert.deepEqual(Object.keys(follow), ['段落'])
        await menu()
        await panel()
        assert.equal(await dialog.locator('.nr-answer').count(), 0)
        assert.equal(await dialog.locator('input:checked').count(), 0)
        await button('關閉').click()
        assert.deepEqual(await book(), beforeCancel)
        assert.equal(inference.requests.length, 2)
        await page.goto(base + '/index.html?from=intro', { waitUntil: 'domcontentloaded' })
        await page.waitForFunction(() => window.WarmthOS?.homeReady)
        await open(saved.id)
        await f.locator('#ntitle').waitFor()
        assert.equal(await f.locator('#ntitle').inputValue(), saved.title)
        assert.deepEqual((await book()).notes[0], saved)
        assert.equal(inference.requests.length, 2)
        console.log('✓ A separate late answer was discarded without writes or retries')
        console.log(
          '✓ Real model read two passages in character, only a confirmed new note persisted across reload',
          width,
          height,
          answer.length,
        )
      } catch (e) {
        console.error(
          'Reading stage',
          await dialog.getAttribute('data-step', { timeout: 700 }).catch(() => null),
          await dialog
            .locator('.nr-status')
            .textContent({ timeout: 400 })
            .catch(() => null),
        )
        await shot('error')
        throw e
      }
    },
    { width, height },
    inference?.intercept,
    { mobileTouch: true, timezoneId: 'Asia/Taipei' },
  )
}
if (process.env.KNOWLEDGE_MODEL_FILE) await withInference(run, { maxTokens: 190 })
else await run(null)
