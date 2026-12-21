// Local Notes, real task store, local OS navigation. No model or remote write.
import assert from 'node:assert/strict'
import { withAngel } from './angel-fixture.mjs'

const width = Number(process.env.NOTE_WIDTH || 390)
const height = Number(process.env.NOTE_HEIGHT || 844)
const shots = process.env.TASK_NOTE_SHOTS
const shotName = process.env.TASK_NOTE_LABEL || ''

await withAngel(
  async (page) => {
    const shot = async (name) => {
      if (shots)
        await page.screenshot({
          path: shots + '/' + shotName + name + '.png',
          animations: 'disabled',
          scale: 'css',
        })
    }
    page.setDefaultTimeout(12500)

    const id = 'street'
    const read = () => page.evaluate(() => api('todos'))
    const setup = await page.evaluate((id) => {
      const at = Date.now(),
        due = new Date(2027, 0, 8, 20).getTime()
      const blocks = [
        { t: 'todo', v: '取回印好的明信片', due },
        { t: 'todo', v: '把窗邊整理成閱讀角' },
        { t: 'todo', v: '把書店地圖貼在門口', due: due + 86400000 },
        { t: 'p', v: '問問鄰居，要不要一起辦交換書展。' },
        { t: 'todo', v: '準備兩盆薄荷', d: true },
        { t: 'p', v: '整理書目與活動簡介' },
        { t: 'p', v: '門口的盆栽\n別忘了澆水' },
        { t: 'h2', v: '書籤上的句子' },
        ...Array.from({ length: 21 }, (_, i) => ({ t: 'bul', v: '挑選書籤用紙 · ' + (i + 1) })),
        { t: 'p', v: '<b>測試純文字</b>' },
        { t: 'p', v: '摘'.repeat(120) },
        { t: 'p', v: '長'.repeat(121) },
        { t: 'todo', v: '跟志工確認開店時間' },
      ].map((b, i) => ({ ...b, id: 'book' + i }))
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
        smart: 'todo',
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
    }, id)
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
          ...visible.filter((e) => e.tagName === 'BUTTON').map((b) => b.getBoundingClientRect().height >= 44),
        ]
      })
      assert.ok(fit.every(Boolean), JSON.stringify({ step, width, height, fit }))
    }

    const start = role('從筆記加入待辦')
    const search = dialog.getByRole('searchbox')
    const scope = dialog.getByLabel('顯示項目')
    const menu = async () => {
      await role('更多').click()
      await start.waitFor()
    }
    const choose = async () => {
      await start.click()
      await state('choose')
      assert.equal(await dialog.locator('input:checked').count(), 0)
    }
    const arm = async () => {
      await button('核對待辦').click()
      await state('review')
    }
    const confirm = async (n) => {
      await button('加入 ' + n + ' 件').click()
      await state('done')
    }
    const back = async () => {
      await button('返回筆記').click()
      await dialog.waitFor({ state: 'detached' })
    }
    try {
      await f.locator('#ntitle').waitFor()
      assert.equal(await f.locator('#ntitle').inputValue(), setup.raw.notes[0].title)
      // First open adds the existing automatic version, before any action.
      await win.waitForFunction(() => WOS.instance().state.db.vers.street?.length && !WOS.instance()._dirty)
      const baseline = await page.evaluate(() => localStorage.getItem('warmth.notes'))
      assert.deepEqual(JSON.parse(baseline).notes, setup.raw.notes)
      await shot('editor')
      await menu()
      await shot('menu')
      await choose()
      assert.equal(await button('核對待辦').isEnabled(), false)
      assert.match(await dialog.innerText(), /已完成的方塊 1 件/)
      assert.match(await dialog.innerText(), /不適用的文字 2 件/)
      await scope.selectOption('boxes')
      await box(0).check()
      await box(1).check()
      await shot('choose')
      await scope.selectOption('text')
      await search.fill('交換')
      assert.equal(await dialog.getByRole('checkbox').count(), 1)
      await box(3).check()
      await shot('search')
      await arm()
      assert.match(await dialog.innerText(), /2027\/01\/08 20:00/)
      assert.equal((await read()).todos.length, 0)
      await button('返回修改').click()
      await state('choose')
      assert.equal(await search.inputValue(), '交換')
      assert.equal(await box(3).isChecked(), true)
      await arm()
      await shot('review')
      await confirm(3)
      await shot('done')
      assert.equal((await read()).todos.length, 3)
      await back()
      await menu()
      await choose()
      await scope.selectOption('linked')
      assert.equal(await dialog.getByRole('checkbox').count(), 0)
      await shot('linked')
      assert.equal(await page.evaluate(() => localStorage.getItem('warmth.notes')), baseline)
      await button('關閉').click()
      await menu()
      await choose()
      if (process.env.TASK_NOTE_STRESS === '1') {
        // Limit across three pages, with a subset left on the last one.
        await search.fill('書籤用紙')
        for (let i = 0; i < 2; i++) {
          await button('勾選本頁').click()
          await button('下一頁').click()
        }
        await button('勾選前 4 件').click()
        assert.match(await dialog.locator('.nr-status').innerText(), /已選 20 \/ 20 件/)
        assert.equal(await box(28).isEnabled(), false)
        await arm()
        assert.equal(await dialog.locator('.nr-review-row').count(), 20)
        await button('返回修改').click()
        await button('清除選取').click()
        assert.equal(await dialog.locator('input:checked').count(), 0)
        await search.fill('純文字')
        assert.equal(await dialog.locator('b').count(), 0)
        await box(29).check()
        await arm()
        assert.match(await dialog.innerText(), /<b>測試純文字<\/b>/)
        assert.equal(await dialog.locator('b').count(), 0)
        await button('返回修改').click()
        await search.fill('摘')
        await state('choose')
        await box(30).check()
        await arm()
        // Commit once, swallow the response and check again on the real store.
        await win.evaluate(() => {
          const call = WOS.api
          WOS.api = async (path, params) => {
            const result = await call(path, params)
            if (path === '/api/core/note-tasks' && params.body.op === 'add') {
              WOS.api = call
              throw Error('lost response')
            }
            return result
          }
        })
        await button('加入 2 件').click()
        await state('error')
        assert.match(await dialog.innerText(), /無法確認這次寫入結果/)
        assert.equal((await read()).todos.length, 5)
        await button('重新讀取').click()
        await state('choose')
        await scope.selectOption('linked')
        assert.equal(await dialog.locator('.nr-inactive').count(), 5)
        assert.equal(await dialog.locator('b').count(), 0)
        await scope.selectOption('boxes')
        await box(2).check()
        await arm()
        // Another window finishes the same item while the first is reviewing it.
        const submit = (b) => page.evaluate((b) => api('core/note-tasks', b), b)
        const snap = await submit({ op: 'read', id })
        const { ticket, proof } = await submit({ op: 'review', id, version: snap.version, chosen: [2] })
        await submit({ op: 'add', ticket, proof, confirm: true })
        await button('加入 1 件').click()
        await state('error')
        assert.match(await dialog.innerText(), /待辦已變更/)
        assert.equal((await read()).todos.length, 6)
        const items = (await read()).todos
        const task = items.find((r) => r.title === '把書店地圖貼在門口')
        const first = items.find((r) => r.title === '取回印好的明信片')
        const side = items.find((r) => r.title === '把窗邊整理成閱讀角')
        await page.evaluate(
          async ({ task, first, side }) => {
            await api('todos/' + task.id, { revision: task.revision }, 'DELETE')
            await api('todos/' + first.id, { revision: first.revision, done: true }, 'PUT')
            await api('todos/' + side.id, { revision: side.revision, title: '整理新書', due: null }, 'PUT')
          },
          { task, first, side },
        )
        await button('重新讀取').click()
        await state('choose')
        assert.match(await dialog.innerText(), /待辦已完成/)
        assert.match(await dialog.innerText(), /已加入，標題或時間有變/)
        assert.match(await dialog.innerText(), /先前刪除，可再加入/)
        await box(2).check()
        await arm()
        assert.match(await dialog.innerText(), /再次加入會使用目前的筆記/)
        await confirm(1)
        await back()
        assert.equal((await read()).todos.length, 6)
        await menu()
        await choose()
        await scope.selectOption('boxes')
        await dialog.getByRole('checkbox', { name: /志工/ }).check()
        await arm()
        await page.evaluate(() => WarmthOS.home())
        await win.waitForFunction(() => !document.querySelector('.nr-dialog') && !WOS.instance()._askLoad)
        assert.equal((await read()).todos.length, 6)
        assert.equal(await page.evaluate(() => sim.calls), 0)
        assert.deepEqual(
          await page.evaluate(() => JSON.parse(localStorage.getItem('warmth.notes')).notes),
          setup.raw.notes,
        )
        console.log(
          '✓ 20 limit, plain markup, lost response, crossed confirmation, completion, edits, deleted item, foreground cleanup',
        )
        return
      }
      await scope.selectOption('boxes')
      await box(2).check()
      await arm()
      await confirm(1)
      await button('查看待辦').click()
      const list = page.frameLocator('.wos-win.top.ready iframe[src*="Settings.dc.html"]').last()
      await list.locator('[data-todo]').filter({ hasText: '取回印好的明信片' }).waitFor()
      await shot('tasks')
      // Keep the opt-out when resolving an actual edit conflict via Settings.
      await list.getByRole('button', { name: '編輯 取回印好的明信片', exact: true }).click()
      const edit = list.getByRole('dialog', { name: '編輯待辦' })
      await edit.getByLabel('標題').fill('另存明信片草稿')
      assert.match(await edit.locator('.td-info').innerText(), /不會分享給角色/)
      const original = (await read()).todos.find((x) => x.title === '取回印好的明信片')
      await page.evaluate(
        (t) => api('todos/' + t.id, { revision: t.revision, title: '海報改到週六取件' }, 'PUT'),
        original,
      )
      await edit.getByRole('button', { name: '儲存', exact: true }).click()
      const copy = edit.getByRole('button', { name: '另存一份', exact: true })
      await copy.waitFor()
      for (const proceed of [false, true]) {
        const [text] = await Promise.all([
          page.waitForEvent('dialog').then(async (d) => {
            const q = d.message()
            if (proceed) await d.accept()
            else await d.dismiss()
            return q
          }),
          copy.click(),
        ])
        assert.match(text, /不分享給角色/)
        if (!proceed) assert.equal((await read()).todos.length, 4)
      }
      await edit.waitFor({ state: 'detached' })
      const saved = (await read()).todos
      assert.equal(saved.length, 5)
      assert.match(saved.find((r) => r.title === '另存明信片草稿').id, /^td_note_copy_/)
      assert.equal(saved.find((r) => r.id === original.id).title, '海報改到週六取件')
      assert.deepEqual(
        await page.evaluate(() => JSON.parse(localStorage.getItem('warmth.notes')).notes),
        setup.raw.notes,
      )
      console.log('✓ editing conflict preserved new value and protected copy after cancel, then approve')
      assert.equal(
        await page.evaluate(() => JSON.parse(localStorage.getItem('warmth.notes')).notes[0].blocks[0].v),
        '取回印好的明信片',
      )
      assert.equal(await page.evaluate(() => sim.calls), 0)
      console.log(
        '✓',
        width,
        height,
        'picker, mixed choices, source order and dates, persisted copy, untouched memo',
      )
    } catch (e) {
      await shot('error')
      throw e
    }
  },
  { width, height },
  undefined,
  { mobileTouch: true, timezoneId: 'Asia/Taipei' },
)
