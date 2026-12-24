// 批註（寫在某一段旁邊的話）和「這一段以前的樣子」：真的瀏覽器裡按一遍
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { boot } from './notes-ai-kit.mjs';

const MD = '# 企劃\n\n入口改到噴水池旁邊，玩家才不會迷路。\n\n燈光晚點補。\n\n配樂找阿哲確認。';
const grip = async (page, text) => { const row = page.locator('.nt-page .ed-b', { hasText: text }).last(); await row.hover(); await page.locator('.nt-page .ed-hd.is-on button').last().click(); };

test('選幾個字寫批註：旁邊有記號，內文和複製出去的字都沒變；變待辦、處理好、右欄都對', async () => {
  await withBrowser(async ({ open }) => {
    const page = await boot(open, 'desktop'), id = await page.add('主城動線', MD); await page.nav('#/notes/' + id); await page.locator('.nt-page .ed-b', { hasText: '燈光' }).waitFor();
    // 選「噴水池」三個字 → 工具列的「批註」
    await page.evaluate(() => { const t = [...document.querySelectorAll('.nt-page .ed-txt')].find((x) => x.textContent.includes('噴水池')), s = t.closest('.ed-body')._surface, b = t.parentElement.dataset.id, off = t.textContent.indexOf('噴水池'); s.root.focus(); s.select({ anchor: { id: b, off }, focus: { id: b, off: off + 3 } }); });
    await page.getByRole('button', { name: '批註', exact: true }).click(); await page.locator('.is-remark q').getByText('噴水池', { exact: true }).waitFor(); await page.getByRole('textbox', { name: '寫批註' }).fill('明天下午三點前跟阿哲確認位置'); await page.getByRole('button', { name: '留下' }).click();
    const mark = page.locator('.nt-page .ed-nt'); await mark.waitFor(); assert.equal(await mark.count(), 1); assert.equal(await mark.getAttribute('aria-label'), '看批註');
    let n = await page.get(id); assert.deepEqual(n.comments.map((c) => [c.quote, c.text, c.done]), [['噴水池', '明天下午三點前跟阿哲確認位置', false]]); assert.equal(n.blocks.map((b) => b.content).join('|'), '企劃|入口改到噴水池旁邊，玩家才不會迷路。|燈光晚點補。|配樂找阿哲確認。');
    assert.equal(await page.evaluate(async (i) => { const { wordsFor } = await import('/chizu/modules/notes/share/pack.mjs'), t = await wordsFor(S.peek(i)); return /跟阿哲確認位置/.test(typeof t === 'string' ? t : JSON.stringify(t)); }, id), false);
    // 從把手的選單再寫一則，記號變 2；變成待辦：時間讀得出來，也放在那一段下面
    await grip(page, '噴水池'); await page.getByRole('menuitem', { name: '批註' }).click(); await page.getByRole('textbox', { name: '寫批註' }).fill('地圖也要改'); await page.getByRole('button', { name: '留下' }).click(); await page.locator('.ed-nt', { hasText: '2' }).waitFor();
    await mark.click(); await page.locator('.is-remark .nt-rm', { hasText: '下午三點' }).getByRole('button', { name: '更多' }).click(); await page.getByRole('menuitem', { name: '變成待辦' }).click(); await page.until(() => S.all('task').length === 1);
    const [t] = await page.all('task'); assert.match(t.title, /跟阿哲確認位置/); assert.ok(t.dueTime === '15:00' || /T.*:00/.test(t.plannedAt || ''), JSON.stringify(t)); n = await page.get(id); assert.equal(n.blocks[2].type, 'checkbox'); assert.equal(n.blocks[2].taskId, t.id);
    await page.locator('.is-remark .nt-rm', { hasText: '下午三點' }).getByRole('button', { name: '處理好了' }).click(); await page.locator('.is-remark').getByText('處理好的 1 則').waitFor(); await page.keyboard.press('Escape'); await page.until(() => !document.querySelector('.is-remark') && document.querySelector('.nt-page .ed-nt')?.textContent === '');
    // 右欄列得出來，點了跳過去；搜尋也找得到
    await page.getByRole('button', { name: '大綱、連結與資料' }).click(); const side = page.locator('.nt-aside'); await side.getByRole('heading', { name: '批註' }).waitFor(); await side.getByText('地圖也要改').waitFor(); await side.locator('.nt-rm-q').first().click(); await page.locator('.ed-b.is-flash', { hasText: '噴水池' }).waitFor();
    const hit = await page.evaluate(async () => { const { find, openSearch } = await import('/chizu/core/search.mjs'); await openSearch?.(); const r = await find('地圖也要改', { limit: 5 }); return [...r.best, ...(r.near || [])].map((x) => S.peek(x.id || x.o?.id)?.title); }); assert.ok(hit.includes('主城動線'), JSON.stringify(hit));
    // 那一段刪掉，話還留著
    await page.evaluate((i) => { const o = S.peek(i); S.update(i, { blocks: o.blocks.filter((b) => !/噴水池/.test(b.content)) }); }, id); await side.getByText('那一段已經刪掉了').first().waitFor(); assert.deepEqual(page.errors, []);
  });
});

test('批註跟著段落走：再做一份、合併、拆開都對得到；分欄裡也能寫；上鎖的看不到', async () => {
  await withBrowser(async ({ open }) => {
    const page = await boot(open, 'desktop');
    const r = await page.evaluate(async () => {
      const O = await import('/chizu/modules/notes/ops.mjs'), { lockNote } = await import('/chizu/modules/notes/lock.mjs'), said = (n) => (n.comments || []).map((c) => { let t = null; D.eachBlock(n.blocks, (b) => { if (b.id === c.b) t = b.content; }); return [t, c.text]; }), mark = (id, k, text) => { const n = S.peek(id); S.update(id, { comments: [...(n.comments || []), { id: 'c' + k + text, b: n.blocks[k].id, quote: '', text, at: '2026-01-01T00:00:00Z', done: false }] }); };
      const a = add('甲', '## 一\n\n第一段\n\n## 二\n\n第二段'), b = add('乙', '乙的內容'); mark(a, 1, '說一'); mark(a, 3, '說二'); mark(b, 0, '說乙');
      const copy = O.duplicateNote(a), both = await O.mergeNotes([a, b], { title: '合', keep: true }), parts = await O.splitNote(a, { level: 2 }), left = S.peek(a), c = add('鎖', '祕密的事'); mark(c, 0, '別忘了'); await lockNote(c, '1234');
      return { copy: said(copy), same: copy.blocks[1].id === left.id, both: said(both), parts: parts.map((p) => said(S.peek(p.id))), left: said(left), lock: S.peek(c).comments };
    });
    assert.deepEqual(r, { copy: [['第一段', '說一'], ['第二段', '說二']], same: false, both: [['第一段', '說一'], ['第二段', '說二'], ['乙的內容', '說乙']], parts: [[['第一段', '說一']], [['第二段', '說二']]], left: [], lock: null });
    const id = await page.evaluate(() => { const i = add('兩欄', '上面'); S.update(i, { blocks: [...S.peek(i).blocks, { id: 'b_colsblock1', type: 'columns', indent: 0, cols: [{ width: 1, blocks: [{ id: 'b_leftside01', type: 'paragraph', content: '左邊這一欄', indent: 0 }] }, { width: 1, blocks: [{ id: 'b_rightside1', type: 'paragraph', content: '右邊這一欄', indent: 0 }] }] }] }); return i; });
    await page.nav('#/notes/' + id); const left = page.locator('.nt-page .ed-isl .ed-txt', { hasText: '左邊這一欄' }); await left.click(); await page.keyboard.press('Control+/'); await page.getByRole('menuitem', { name: '批註' }).click(); await page.getByRole('textbox', { name: '寫批註' }).fill('換成照片'); await page.getByRole('button', { name: '留下' }).click();
    await page.locator('.ed-isl .ed-b .ed-nt').waitFor(); const n = await page.get(id); assert.deepEqual(n.comments.map((c) => [c.b, c.quote, c.text]), [['b_leftside01', '左邊這一欄', '換成照片']]); assert.deepEqual(page.errors, []);
  });
});

test('這一段以前的樣子：只換回那一段，別段不動；版本的差異裡，刪掉的那一段也能單獨放回來', async () => {
  await withBrowser(async ({ open }) => {
    const page = await boot(open, 'desktop'), id = await page.add('主城動線', MD);
    await page.evaluate(async (i) => { const { snapshot } = await import('/chizu/core/versions.mjs'), set = (k, content) => S.update(i, { blocks: S.peek(i).blocks.map((b, j) => (j === k ? { ...b, content } : b)) }); await snapshot(i, '開始修改之前', { force: true }); set(1, '入口改到售票口旁邊，玩家才不會迷路。'); await snapshot(i, '芝芝修改前', { force: true }); set(1, '入口先不改。'); set(2, '燈光已經補好了。'); await snapshot(i, '再一次', { force: true, label: '交出去之前' }); S.update(i, { blocks: S.peek(i).blocks.filter((b) => !/阿哲/.test(b.content)) }); }, id);
    await page.nav('#/notes/' + id); await page.locator('.nt-page .ed-b', { hasText: '入口先不改' }).waitFor(); await grip(page, '入口先不改'); await page.getByRole('menuitem', { name: '以前的樣子' }).click(); const list = page.locator('.nt-past > li'); await list.first().waitFor(); assert.deepEqual((await list.locator('p').allInnerTexts()).map((t) => t.trim()), ['入口改到售票口旁邊，玩家才不會迷路。', '入口改到噴水池旁邊，玩家才不會迷路。']);
    await list.nth(1).getByRole('button', { name: '放回' }).click(); await page.locator('.nt-page .ed-b', { hasText: '噴水池' }).waitFor(); await page.waitForTimeout(300); assert.deepEqual(await page.lines(id), ['企劃', '入口改到噴水池旁邊，玩家才不會迷路。', '燈光已經補好了。']);
    await page.getByRole('button', { name: '復原', exact: true }).last().click(); await page.until((i) => S.peek(i).blocks[1].content === '入口先不改。', id);
    await page.evaluate((i) => import('/chizu/modules/history/index.mjs').then((m) => { m.openHistory(i); }), id); await page.locator('.hs-line button', { hasText: '交出去之前' }).click(); await page.locator('.hs-blocks li', { hasText: '阿哲' }).getByRole('button', { name: '放回' }).click(); await page.until((i) => S.peek(i).blocks.some((b) => /阿哲/.test(b.content)), id);
    assert.deepEqual(await page.lines(id), ['企劃', '入口先不改。', '燈光已經補好了。', '配樂找阿哲確認。']); assert.deepEqual(page.errors, []);
  });
});
