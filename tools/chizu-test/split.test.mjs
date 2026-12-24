// 分割畫面真的操作一遍：開、關、三格、拖格線、磁吸、縮小視窗、每一格自己的返回、鍵盤、空間還原、在《餘溫》裡、平板與手機。
// 怎麼排的純計算在 tiles.test.mjs。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { withBrowser } from './browser.mjs';

const R = '/chizu/core/router.mjs', near = (a, b, msg, by = 3) => assert.ok(Math.abs(a - b) <= by, `${msg}：${a} 應該是 ${b}`);
const ready = (p) => p.waitForSelector('html[data-ready]', { state: 'attached', timeout: 40000 });
// 畫面上每一格：代號、哪一頁、位置與大小、是不是現在用的
const cells = (p) => p.evaluate(async (R) => { const r = await import(R); return [...document.querySelectorAll('.sh-cell')].map((c) => { const b = c.getBoundingClientRect(); return { k: c.dataset.pane, hash: r.hashOf(c.dataset.pane), x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), now: c.classList.contains('is-now') }; }); }, R);
const until = (p, n) => p.waitForFunction((n) => document.querySelectorAll('.sh-cell').length === n, n);
const on = (p, name, ...args) => p.evaluate(async ([R, name, args]) => { (await import(R))[name](...args); }, [R, name, args]);
const pages = async (p) => (await cells(p)).map((c) => c.hash);
const item = (p, text) => p.locator('[role^=menuitem]', { hasText: text }).first();
const top = (p) => p.locator('.sh-top button[aria-label="分割畫面"], .sh-brand button[aria-label="分割畫面"]').first();   // 只有一個分頁時沒有上面那一列，按鈕在側欄最上面
const grip = (p, k) => p.locator(`.sh-cell[data-pane="${k}"] .sh-grip`);
async function dragTo(p, from, x, y, { look } = {}) {
  const b = await from.boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.mouse.move(b.x + b.width / 2 + 30, b.y + 30, { steps: 4 }); await p.mouse.move(x, y, { steps: 10 }); const seen = look ? await look() : null; await p.mouse.up(); return seen;
}

const FRAMED = () => { new MutationObserver((_, o) => { if (document.documentElement) { document.documentElement.dataset.framed = ''; o.disconnect(); } }).observe(document, { childList: true }); };
test('分割畫面', { timeout: 240000 }, async (t) => {
  await withBrowser(async ({ open }) => {
    // 四種環境一起打開，省得一個等一個：電腦、在《餘溫》裡、平板、手機
    const [p, framed, tablet, phone] = await Promise.all([{ size: 'desktop' }, { size: 'desktop', init: FRAMED }, { size: 'tablet' }, {}].map(async (o) => { const x = await open({ path: '/chizu/#/today', ...o }); await ready(x); return x; }));

    await t.test('上面的「分割」是選單：右邊開一格、再加一格、換排法、交換、只留一格', async () => {
      await top(p).click(); assert.equal(await item(p, '下面再開一格').count(), 1); await item(p, '右邊再開一格').click(); await until(p, 2);
      let c = await cells(p); assert.deepEqual(c.map((x) => x.hash), ['#/today', '#/today']); assert.ok(c[0].x < c[1].x && c[0].y === c[1].y); assert.equal(c.find((x) => x.now).k, 'b', '新開的那一格是現在用的');
      await on(p, 'go', '#/notes'); assert.deepEqual(await pages(p), ['#/today', '#/notes']);
      await top(p).click(); await item(p, '再加一格').click(); await until(p, 3); await on(p, 'go', '#/calendar'); assert.deepEqual(await pages(p), ['#/today', '#/notes', '#/calendar']);
      await top(p).click(); await item(p, '左邊一格、右邊兩格').click(); await p.waitForFunction(() => { const [a, b, c] = [...document.querySelectorAll('.sh-cell')].map((x) => x.getBoundingClientRect()); return a.height > b.height + 100 && b.x === c.x && c.y > b.y; });
      await grip(p, 'a').click(); await item(p, '關掉「今日」').click(); await until(p, 2); assert.deepEqual(await pages(p), ['#/notes', '#/calendar'], '關掉主畫面那一格，剩下的不受影響'); assert.equal(await p.evaluate(() => location.hash), '#/calendar', '網址跟著剛剛在用的那一格');
      await grip(p, 'c').click(); await item(p, '只留').click(); await until(p, 1); assert.deepEqual(await pages(p), ['#/calendar']); await on(p, 'loadPanes', null); await on(p, 'go', '#/today');
    });

    await t.test('原本的呼叫照舊：在旁邊打開、關掉、用網址換頁', async () => {
      await on(p, 'go', '#/today'); await on(p, 'openSplit', '#/tasks'); await until(p, 2); assert.equal(await p.evaluate(async (R) => (await import(R)).split.value, R), '#/tasks');
      await on(p, 'openSplit', '#/inbox'); assert.deepEqual(await pages(p), ['#/today', '#/inbox'], '已經有旁邊那一格，就用那一格');
      assert.equal(await p.evaluate(() => JSON.parse(JSON.stringify(document.querySelectorAll('.sh-pane.p-inbox').length))), 1); await on(p, 'closeSplit'); await until(p, 1); assert.deepEqual(await pages(p), ['#/today']);
    });

    await t.test('格線：拖了會變寬窄、放開才存、按兩下一樣大、鍵盤也能調', async () => {
      await on(p, 'openSplit', '#/notes'); await until(p, 2); const bar = p.locator('.sh-sz'); await bar.dblclick(); let [a, b] = await cells(p); near(a.w, b.w, '平均');
      const x = await bar.boundingBox(), y = x.y + 300; await p.mouse.move(x.x + 4, y); await p.mouse.down(); await p.mouse.move(x.x + 124, y, { steps: 6 }); await p.mouse.up(); let c = await cells(p); near(c[0].w, a.w + 120, '左邊變寬'); near(c[1].w, b.w - 120, '右邊變窄');
      await p.reload(); await ready(p); await until(p, 2); near((await cells(p))[0].w, a.w + 120, '重新打開還是一樣寬', 6);
      await p.mouse.move(x.x + 124, y); await p.mouse.down(); await p.mouse.move(1430, y, { steps: 6 }); await p.mouse.up(); c = await cells(p); assert.ok(c[1].w >= 360, '再怎麼拖都不會小於 360');
      await p.locator('.sh-sz').dblclick(); [a, b] = await cells(p); near(a.w, b.w, '按兩下回到平均'); await p.locator('.sh-sz').focus(); await p.keyboard.press('ArrowLeft'); near((await cells(p))[0].w, a.w - 24, '方向鍵');
    });

    await t.test('拖把手到邊緣：先看到預覽框，放開就貼過去；拖到別格上面是交換', async () => {
      const box = await p.evaluate(() => { const b = document.querySelector('.sh-panes').getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; }), look = () => p.evaluate(() => { const b = document.querySelector('.sh-snap')?.getBoundingClientRect(); return b && { w: Math.round(b.width), h: Math.round(b.height), y: Math.round(b.y) }; });
      const seen = await dragTo(p, grip(p, 'b'), box.x + box.w / 2, box.y + 20, { look }); near(seen.w, box.w, '預覽框是整個寬度'); near(seen.y, box.y, '預覽框在上面');
      await p.waitForFunction(() => { const [a, b] = [...document.querySelectorAll('.sh-cell')].map((x) => x.getBoundingClientRect()); return b.y < a.y && a.x === b.x; }); assert.equal(await p.locator('.sh-snap').count(), 0);
      await dragTo(p, grip(p, 'b'), box.x + 20, box.y + box.h / 2); await p.waitForFunction(() => { const [a, b] = [...document.querySelectorAll('.sh-cell')].map((x) => x.getBoundingClientRect()); return b.x < a.x && a.y === b.y; });
      const a = (await cells(p))[0]; await dragTo(p, grip(p, 'b'), a.x + a.w / 2, a.y + a.h / 2); await p.waitForFunction(() => { const [a, b] = [...document.querySelectorAll('.sh-cell')].map((x) => x.getBoundingClientRect()); return a.x < b.x; }); assert.deepEqual(await pages(p), ['#/today', '#/notes'], '搬位置不會換掉裡面的頁面');
    });

    await t.test('在哪一格按返回，就退哪一格；瀏覽器的上一頁也是', async () => {
      await on(p, 'focusPane', 'b'); await on(p, 'go', '#/tasks'); await on(p, 'focusPane', 'a'); await on(p, 'go', '#/calendar'); await on(p, 'focusPane', 'b'); await on(p, 'go', '#/inbox'); assert.deepEqual(await pages(p), ['#/calendar', '#/inbox']);
      await on(p, 'goBack', 'a'); await p.waitForFunction(async (R) => (await import(R)).hashOf('a') === '#/today', R); assert.equal((await pages(p))[1], '#/inbox', '另一格不動');
      await p.goBack(); await p.waitForFunction(async (R) => (await import(R)).hashOf('b') === '#/tasks', R); await p.goBack(); await p.waitForFunction(async (R) => (await import(R)).hashOf('b') === '#/notes', R); assert.equal((await pages(p))[0], '#/today');
    });

    await t.test('鍵盤：Ctrl+Alt+方向鍵換到旁邊那一格，Ctrl+\\ 分割與關掉', async () => {
      await on(p, 'focusPane', 'a'); await p.keyboard.press('Control+Alt+ArrowRight'); assert.equal((await cells(p)).find((c) => c.now).k, 'b'); assert.ok(await p.evaluate(() => !!document.activeElement.closest('.sh-cell[data-pane="b"]')), '游標也跟過去');
      await p.keyboard.press('Control+Alt+ArrowLeft'); assert.equal((await cells(p)).find((c) => c.now).k, 'a'); await p.keyboard.press('Control+\\'); await until(p, 1); assert.deepEqual(await pages(p), ['#/today']);
      await p.keyboard.press('Control+\\'); await until(p, 2); await p.keyboard.press('Control+\\'); await until(p, 1);
    });

    await t.test('三格、視窗縮小：先收起放不下的並說一聲，拉寬又回來', async () => {
      await on(p, 'openSplit', '#/notes'); await until(p, 2); await on(p, 'addPane', '#/calendar', 'right'); await until(p, 3); const wide = await cells(p); assert.ok(wide.every((c) => c.w >= 360), JSON.stringify(wide)); assert.equal(new Set(wide.map((c) => c.y)).size, 1, '三欄');
      await p.setViewportSize({ width: 1060, height: 900 }); await until(p, 2); await p.getByText('先收起').first().waitFor(); assert.ok((await cells(p)).every((c) => c.w >= 360)); await p.setViewportSize({ width: 700, height: 900 }); await until(p, 1);
      await p.setViewportSize({ width: 1440, height: 900 }); await until(p, 3); assert.deepEqual((await pages(p)).sort(), ['#/calendar', '#/notes', '#/today'], '一格都沒有丟');
    });

    await t.test('外殼包在每一頁外面的屬性，模組往上找的時候不會誤認成自己的', async () => {
      const names = await p.evaluate(() => { const s = new Set(); for (let e = document.querySelector('.sh-cell .sh-view'); e; e = e.parentElement) for (const a of e.getAttributeNames()) if (a.startsWith('data-')) s.add(a); return [...s]; }); assert.ok(names.includes('data-pane'));
      const root = new URL('../../chizu/', import.meta.url), bad = readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.mjs')).flatMap((f) => { const text = readFileSync(new URL(f.split('\\').join('/'), root), 'utf8'); return names.filter((n) => new RegExp(`closest\\([^)]*['", ]\\[${n}[\\]=]`).test(text)).map((n) => `${f}：closest('[${n}]')`); }); assert.deepEqual(bad, []);
    });
    await t.test('空間記得整個排列；以前只記了右邊網址的紀錄也還原得回來', async () => {
      const before = await p.evaluate(async (R) => JSON.stringify((await import(R)).panes.value), R), sw = (id) => p.evaluate((id) => import('/chizu/modules/spaces/space.mjs').then((m) => m.switchTo(id, { say: false })), id);
      await sw('space_study'); await until(p, 1); await sw(null); await until(p, 3); assert.equal(await p.evaluate(async (R) => JSON.stringify((await import(R)).panes.value), R), before);
      await sw('space_study'); await p.evaluate(async () => { const { settings } = await import('/chizu/core/settings.mjs'), all = structuredClone(settings.peek('space.last')); delete all.usual.panes; Object.assign(all.usual, { split: '#/tasks', splitR: 0.62 }); settings.set('space.last', all); });
      await sw(null); await until(p, 2); const [a, b] = await cells(p); assert.equal(b.hash, '#/tasks'); near(a.w / (a.w + b.w), 0.62, '左邊的比例', 0.02); await on(p, 'closeSplit'); await until(p, 1);
    });
    await t.test('用說的也排得動：並排兩頁、改成上下、開在旁邊、只留一格；復原會回到原本的樣子', async () => {
      const say = (a) => p.evaluate(async (a) => { const { runTool } = await import('/chizu/core/registry.mjs'), r = await runTool('split_view', a, { source: 'user' }); window.lastUndo = r.undoId; return r.message; }, a);
      await say({ pages: ['日曆', '待辦'] }); await until(p, 2); assert.deepEqual(await pages(p), ['#/calendar', '#/tasks']); await say({ way: 'col' }); let [a, b] = await cells(p); assert.ok(b.y > a.y && a.x === b.x); await say({ pages: ['#/notes'], side: 'right' }); await until(p, 3);
      await say({ close: true }); await until(p, 1); assert.deepEqual(await pages(p), ['#/notes'], '留下現在用的那一格'); await p.evaluate(() => import('/chizu/core/store.mjs').then(({ store }) => store.undoStep(window.lastUndo))); await until(p, 3); assert.deepEqual((await pages(p)).sort(), ['#/calendar', '#/notes', '#/tasks']);
      assert.match(await say({ more: true }), /最多三格/); await assert.rejects(say({ pages: ['沒有這一頁'] }), /找不到/); await on(p, 'loadPanes', null); await until(p, 1);
    });
    assert.deepEqual(p.errors, []); await p.context().close();

    await t.test('在《餘溫》裡：換頁不多塞瀏覽器的紀錄，每一格照樣退得回去', async () => {
      const q = framed; assert.equal(await q.evaluate(async (R) => (await import(R)).held, R), true);
      const n = await q.evaluate(() => history.length); await on(q, 'openSplit', '#/notes'); await until(q, 2); await on(q, 'focusPane', 'b'); await on(q, 'go', '#/tasks'); await on(q, 'focusPane', 'a'); await on(q, 'go', '#/calendar'); assert.equal(await q.evaluate(() => history.length), n);
      assert.equal(await q.evaluate(async (R) => (await import(R)).backOnce(), R), true); assert.deepEqual(await pages(q), ['#/today', '#/tasks']); assert.equal(await q.evaluate(async (R) => (await import(R)).backOnce(), R), true); assert.deepEqual(await pages(q), ['#/today', '#/notes']); assert.deepEqual(q.errors, []); await q.context().close();
    });

    await t.test('平板直的可以上下分，手機不分割、直接打開；舊的設定讀得懂', async () => {
      const q = tablet; await on(q, 'openSplit', '#/notes', 'bottom'); await until(q, 2); const [a, b] = await cells(q); assert.ok(b.y > a.y && a.x === b.x, '上下排'); assert.ok(a.h >= 300 && b.h >= 300); await on(q, 'addPane', '#/tasks', 'bottom'); await until(q, 3); assert.ok((await cells(q)).every((c) => c.w >= 360 && c.h >= 300), '三列也放得下'); assert.deepEqual(q.errors, []); await q.context().close();
      const m = phone; await on(m, 'openSplit', '#/notes'); await m.waitForFunction(() => location.hash === '#/notes'); assert.equal((await cells(m)).length, 1); assert.equal(await m.locator('.sh-second-a').count(), 0); assert.deepEqual(m.errors, []);
      // 以前存的是一個網址加一個比例
      assert.deepEqual(await m.evaluate(async (R) => { const r = await import(R); return [r.readPanes('#/tasks', 0.6), r.readPanes(null), r.readPanes({ at: { dir: 'row', kids: ['a', 'zz'], r: [1, 1] }, main: 'a', side: {} })].map((x) => [typeof x.at === 'string' ? x.at : x.at.kids.join(), x.at.r?.[0] ?? 1, x.side.b || null]); }, R), [['a,b', 0.6, '#/tasks'], ['a', 1, null], ['a', 1, null]]);
    });
  });
});
