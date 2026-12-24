// 區塊編輯器：整塊選取、把手與拖曳、選單、收合、待辦同步、鎖定、尋找取代、外面換內容、唯讀（真的瀏覽器）
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { lab } from './editor-lab.mjs';

const P = (content, more) => ({ type: 'paragraph', content, ...more }), L = (content, indent = 0) => ({ type: 'bullet', content, indent });
test('區塊操作', { timeout: 200000 }, async (t) => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'desktop' }), key = (k) => page.keyboard.press(k);
    const start = async (blocks, props) => { await page.evaluate(() => { document.querySelector('#lab')?.remove(); }); return lab(page, { blocks, props }); };

    await t.test('Esc 選整塊：多選、搬移、複製一份、刪除、縮排', async () => {
      const ed = await start([P('甲'), P('乙'), P('丙'), P('丁')]);
      await ed.caret(1, 1); await key('Escape'); assert.equal(await ed.sel(), 'pick 1'); await key('Shift+ArrowDown'); assert.equal(await ed.sel(), 'pick 1,2');
      await key('Control+Shift+ArrowUp'); assert.equal(await ed.md(), 'paragraph:乙\nparagraph:丙\nparagraph:甲\nparagraph:丁'); assert.equal(await ed.sel(), 'pick 0,1');
      await key('Control+d'); assert.equal((await ed.md()).replace(/paragraph:/g, ''), '乙\n丙\n乙\n丙\n甲\n丁'); assert.equal(await ed.sel(), 'pick 2,3');
      await key('Delete'); assert.equal((await ed.md()).replace(/paragraph:/g, ''), '乙\n丙\n甲\n丁'); await key('Control+z'); assert.equal((await ed.blocks()).length, 6);
      await ed.caret(0, 0); await key('Escape'); await key('ArrowDown'); await key('ArrowDown'); await key('Enter'); await ed.type('x'); assert.equal((await ed.blocks())[2].content, '乙x');
    });

    await t.test('把手：按一下開選單，拖曳搬移並改縮排，Esc 取消', async () => {
      const ed = await start([L('一'), L('二'), L('二之一', 1), L('三')]);
      const row = (i) => page.locator('#lab .ed-b').nth(i).boundingBox(), grip = page.locator('#lab .ed-hd button').last();
      const grab = async (i) => { const r = await row(i); await page.mouse.move(r.x + 60, r.y + 12); await page.waitForTimeout(60); const g = await grip.boundingBox(); await page.mouse.move(g.x + 10, g.y + 13); await page.mouse.down(); return g; };
      let g = await grab(1), to = await row(0); await page.mouse.move(g.x + 12, to.y + 20, { steps: 4 }); await page.mouse.move(g.x + 10, to.y + 2, { steps: 4 }); await page.mouse.up();
      assert.equal(await ed.md(), 'bullet:二\n  bullet:二之一\nbullet:一\nbullet:三');
      g = await grab(3); to = await row(2); await page.mouse.move(g.x + 34, to.y + 24, { steps: 5 }); await page.mouse.move(g.x + 38, g.y + 4, { steps: 3 }); await page.mouse.up(); assert.equal((await ed.md()).split('\n').pop(), '  bullet:三');
      const same = await ed.md(); g = await grab(0); await page.mouse.move(g.x, g.y + 80, { steps: 4 }); await key('Escape'); await page.mouse.up(); assert.equal(await ed.md(), same);
      const r = await row(2); await page.mouse.move(r.x + 60, r.y + 12); await page.waitForTimeout(60); await grip.click(); await page.waitForTimeout(80); await page.click('.cz-menu button:has-text("複製一份")'); await page.waitForTimeout(80); assert.deepEqual((await ed.blocks()).map((b) => b.content), ['二', '二之一', '一', '三', '一', '三']);        // 底下的跟著一起複製
    });

    await t.test('轉成待辦：兩邊同步勾選，復原也一起', async () => {
      const ed = await start([P('明天交報告'), P('別的')]);
      const task = (f) => page.evaluate(async (f) => { const { store } = await import('/chizu/core/store.mjs'), id = window.lab.blocks[0].taskId, t = store.peek(id); if (f) { const a = await import('/chizu/core/agenda.mjs'); a.setTaskDone(id, f === 'done'); } return { title: t?.title, status: store.peek(id)?.status, due: t?.due, at: t?.plannedAt?.slice(0, 16) }; }, f);
      await ed.caret(0, 1); await key('Control+/'); await page.waitForTimeout(80); await page.click('.cz-menu button:has-text("轉成待辦")'); await page.waitForTimeout(80);
      assert.equal((await ed.blocks())[0].type, 'checkbox'); const made = await task(); assert.equal(made.title, '交報告'); assert.ok(made.due); assert.equal((await ed.blocks())[0].content, '明天交報告');        // 筆記那一行的字不動
      await page.click('#lab .ed-mk'); assert.equal((await task()).status, 'done'); assert.equal((await ed.blocks())[0].checked, true);
      await task('todo'); await page.waitForTimeout(40); assert.equal(await page.locator('#lab .ed-mk').getAttribute('aria-checked'), 'false');
      await page.click('#lab .ed-mk'); await ed.caret(1, 1); await key('Control+z'); assert.equal((await task()).status, 'todo');
      await ed.caret(0, 5); await ed.type('A'); await page.waitForTimeout(850); assert.equal((await task()).title, '交報告A'); assert.equal(await page.locator('#lab .ed-due').innerText(), '明天');          // 筆記裡改了字，待辦的名稱也跟著改
      const two = await start([P('交設計稿 明天下午三點')]); await two.caret(0, 1); await key('Control+/'); await page.waitForTimeout(80); await page.click('.cz-menu button:has-text("轉成待辦")'); await page.waitForTimeout(80);
      const got = await task(); assert.deepEqual([got.title, got.at], ['交設計稿', made.due + 'T15:00']); assert.equal(await page.locator('#lab .ed-due').innerText(), '明天 15:00');       // 幾點也帶過去
      await two.caret(0, 12); await key('Backspace'); await key('Backspace'); await two.type('四點'); await page.waitForTimeout(850); assert.deepEqual([(await task()).at, (await task()).title], [made.due + 'T16:00', '交設計稿']);          // 改了時間，待辦也跟著改
    });

    await t.test('放在面板裡：Esc 先收小選單、再選整塊，Tab 是縮排，都不會關掉面板', async () => {
      await page.evaluate(() => { document.querySelector('#lab')?.remove(); });
      await page.evaluate(async () => {
        const [{ sheet }, { html, useState }, ed, reg] = await Promise.all([import('/chizu/core/ui/overlay.mjs'), import('/chizu/core/lib.mjs'), import('/chizu/editor/index.mjs'), import('/chizu/editor/registry.mjs')]);
        const lab = window.lab = { blocks: ['一', ''].map((content) => reg.createBlock('paragraph', { content })), ref: { current: null } }, App = () => { const [b, set] = useState(lab.blocks); return html`<${ed.BlockEditor} blocks=${b} apiRef=${lab.ref} onChange=${(x) => { lab.blocks = x; set(x); }} />`; };
        sheet(() => html`<${App} />`, { title: '面板', side: true });
      });
      const open = () => page.locator('.cz-sheet .ed-body').count(), pops = () => page.locator('.ed-pop').count(); await page.waitForTimeout(350);
      await page.click('.cz-sheet .ed-b:nth-child(2) .ed-txt'); await page.keyboard.type('/'); await page.waitForTimeout(60); assert.equal(await pops(), 1);
      await key('Escape'); await page.waitForTimeout(40); assert.equal(await pops(), 0); assert.equal(await open(), 1);
      await key('Tab'); assert.equal(await page.evaluate(() => window.lab.blocks[1].indent), 1); await key('Control+/'); await page.waitForTimeout(80); await key('Escape'); await page.waitForTimeout(320); await page.keyboard.type('x'); assert.equal(await page.evaluate(() => window.lab.blocks[1].content), '/x');          // 關掉選單，游標還在原來的地方
      await key('Escape'); await key('Escape'); await page.waitForTimeout(40); assert.equal(await open(), 1); await key('Escape'); await page.waitForTimeout(400); assert.equal(await open(), 0);
    });
    await t.test('收合、鎖定、外面換掉內容時游標不亂跳', async () => {
      const ed = await start([{ type: 'toggle', content: '標題', open: true }, P('裡面', { indent: 1 }), { type: 'heading', level: 2, content: '第二節' }, P('內文'), P('尾巴')]);
      await page.click('#lab .is-toggle .ed-mk'); assert.equal(await ed.seen(), '標題\n第二節\n內文\n尾巴'); assert.equal((await ed.blocks())[0].open, false);
      await ed.caret(0, 2); await key('ArrowDown'); assert.equal(await ed.sel(), '2:3');
      await page.evaluate(() => { const b = window.lab.blocks.slice(); b[3] = { ...b[3], content: '前面多了字，內文' }; b.splice(1, 0, window.lab.reg.createBlock('paragraph', { content: '插進來的', indent: 1 })); window.lab.set(b); }); await page.waitForTimeout(30); assert.equal(await ed.sel(), '3:3');
      await ed.caret(4, 7); await page.evaluate(() => { const b = window.lab.blocks.slice(); b[4] = { ...b[4], content: '又' + b[4].content }; window.lab.set(b); }); await page.waitForTimeout(30); assert.equal(await ed.sel(), '4:8');
      await page.evaluate(() => { const b = window.lab.blocks.slice(); b[4] = { ...b[4], locked: true }; window.lab.set(b); }); await page.waitForTimeout(30); await ed.caret(4, 2); await ed.type('x'); await key('Backspace'); assert.equal((await ed.blocks())[4].content, '又前面多了字，內文');
    });

    await t.test('尋找與取代', async () => {
      const ed = await start([P('蘋果和**蘋**果'), { type: 'bullet', content: '香蕉蘋果' }]);
      await ed.caret(0, 0); await key('Control+f'); await page.keyboard.type('蘋果'); await page.waitForTimeout(60); assert.equal(await page.locator('.ed-find-n').innerText(), '1 / 3');
      await page.click('.ed-find [aria-label="取代"]'); await page.fill('.ed-find [aria-label="取代成"]', '橘子'); await page.click('.ed-find button:has-text("全部")'); assert.equal(await ed.md(), 'paragraph:橘子和**橘子**\nbullet:香蕉橘子');
      await page.focus('.ed-find [aria-label="尋找"]'); await key('Escape'); await ed.caret(0, 0); await key('Control+z'); assert.equal((await ed.blocks())[1].content, '香蕉蘋果');
    });

    await t.test('唯讀：不能改字，但可以勾選、收合、複製', async () => {
      const ed = await start([{ type: 'checkbox', content: '做事' }, P('看 [連結](https://a.tw)')], { readOnly: true });
      assert.equal(await page.locator('#lab .ed-body').getAttribute('contenteditable'), 'false'); await page.click('#lab .ed-mk'); assert.equal((await ed.blocks())[0].checked, true);
      await page.locator('#lab .ed-txt').first().dblclick(); await page.keyboard.type('x'); assert.equal((await ed.blocks())[0].content, '做事');
    });
    assert.deepEqual(page.errors.filter((e) => !/404|模組「.+」沒有載入/.test(e)), []);
  });
});
