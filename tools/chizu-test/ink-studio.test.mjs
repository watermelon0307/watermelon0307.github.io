// 手寫本：真的寫、擦、圈、搬、打字、加頁、換紙，重新整理後還在；筆和手指各做各的
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { penScript } from './ink-pen.mjs';

const clean = (page) => page.errors.filter((e) => !/404|Failed to load|沒有載入/.test(e));
const pen = (page, pts, o) => page.evaluate(([p, x]) => window.penOn(p, x), [pts, o || {}]);
const saved = (page) => page.evaluate(async () => { const d = await import('/chizu/modules/ink/data.mjs'), n = d.inkNotes()[0]; return n && { id: n.id, title: n.title, endless: n.endless, pages: d.pagesOf(n).map((p) => ({ paper: p.paper || '', h: p.h, n: p.strokes.length, texts: p.strokes.filter((s) => s.text).map((s) => s.text), list: p.strokes.map((s) => [s.b, s.c, s.g || '', typeof s.p]) })) }; });

test('拿一張紙就開始寫：筆寫字、手指只捲動、復原、擦、形狀、套索搬動與複製，重新整理後還在', async () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'tablet', path: '/chizu/#/ink' }); await page.evaluate(penScript); await page.click('.ik-pick:has-text("方格")'); await page.waitForSelector('.ik-studio .ik-paper'); await page.waitForTimeout(200);
  await pen(page, [[100, 100], [300, 120], [420, 90]]); await pen(page, [[100, 200], [300, 220]]); assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.ik-host')).touchAction), 'pan-x pan-y', '看過筆之後手指是捲動');
  await pen(page, [[100, 300], [300, 320]], { type: 'touch' }); await page.click('[aria-label="復原"]'); await page.click('[aria-label="重做"]'); await page.keyboard.press('Control+z'); await page.keyboard.press('Control+Shift+z'); await page.waitForTimeout(1100);
  let n = await saved(page); assert.equal(n.pages[0].n, 2, '手指沒有寫上去'); assert.equal(n.pages[0].paper, 'grid'); assert.ok(n.pages[0].list.every((s) => s[3] === 'string'), '點有壓縮');
  // 畫圓停一下 → 橢圓
  await pen(page, Array.from({ length: 26 }, (_, i) => [600 + Math.cos(i / 4) * 110, 300 + Math.sin(i / 4) * 80]), { hold: 700 });
  // 局部擦：第一筆切成兩段
  await page.click('[aria-label="橡皮"]'); await pen(page, [[220, 60], [220, 160]]);
  // 套索圈住下面那一筆 → 搬走 → 複製 → 換色
  await page.click('[aria-label="套索"]'); await pen(page, [[70, 170], [340, 170], [340, 260], [70, 260], [70, 172]]); await page.waitForSelector('.ik-selbar'); await pen(page, [[200, 210], [200, 610]]); await page.click('[aria-label="複製一份"]'); await page.click('.ik-selbar [aria-label="改顏色"]'); await page.click('.ik-opt [aria-label="紅"]');
  await page.click('[aria-label="打字"]'); await pen(page, [[120, 800]]); await page.keyboard.type('水溝蓋的鑰匙'); await page.keyboard.press('Escape'); await page.waitForTimeout(1200); n = await saved(page);
  const kinds = n.pages[0].list.map((s) => s[2] || s[0]); assert.equal(kinds.filter((k) => k === 'ellipse').length, 1); assert.equal(n.pages[0].list.filter((s) => s[1] === 'strawberry').length, 1); assert.deepEqual(n.pages[0].texts, ['水溝蓋的鑰匙']); assert.equal(n.pages[0].n, 6, JSON.stringify(n.pages[0].list));
  await page.reload(); await page.waitForSelector('.ik-studio .ik-paper'); await page.waitForTimeout(300); assert.equal(await page.evaluate(() => { const c = document.querySelector('.ik-tile'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) k++; return k > 500; }), true, '重新打開看得到字'); assert.deepEqual(clean(page), []);
}));

test('頁面：加頁、換紙只換這一頁、縮圖、無限長會自己變長，刪掉可以復原', async () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/ink/new?paper=line&title=上課' }); await page.evaluate(penScript); await page.waitForSelector('.ik-studio .ik-paper'); await page.waitForTimeout(200); await pen(page, [[100, 100], [400, 130]], { type: 'mouse' });
  await page.click('.ik-add'); await page.waitForTimeout(700); await page.click('.ik-top [aria-label="頁面"]'); assert.equal(await page.locator('.ik-pages li').count(), 2); await page.click('.ik-pages li:nth-child(2) > button'); await page.waitForTimeout(500);
  await page.click('.ik-top [aria-label="更多"]'); await page.click('text=紙張'); await page.click('.ik-papers >> text=五線譜'); await page.keyboard.press('Escape'); await page.waitForTimeout(1100); let n = await saved(page); assert.deepEqual(n.pages.map((p) => p.paper), ['line', 'staff']); assert.equal(n.title, '上課');
  await page.click('.ik-pages li:nth-child(2) footer button'); await page.click('text=刪除這一頁'); await page.waitForTimeout(200); assert.equal(await page.locator('.ik-pages li').count(), 1); await page.click('.ik-top [aria-label="復原"]'); assert.equal(await page.locator('.ik-pages li').count(), 2);
  await page.click('.ik-pages li:nth-child(1) > button'); await page.waitForTimeout(500); await page.click('.ik-top [aria-label="更多"]'); await page.click('text=紙張'); await page.click('[role=switch][aria-label="無限長"], [aria-label="無限長"]'); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.evaluate(() => { document.querySelector('.ik-view').scrollTop = 1e5; }); await page.waitForTimeout(300); await pen(page, [[100, 1300], [500, 1330]], { type: 'mouse', page: 1 }); await page.waitForTimeout(1200); n = await saved(page); assert.equal(n.endless, true); assert.ok(n.pages[1].h > 1300, '快寫到底就變長：' + n.pages[1].h); assert.deepEqual(clean(page), []);
}));

test('說「把這頁手寫變成心智圖」「把這頁手寫轉成文字」：做的是現在看到的那一頁，不是第一頁；沒開著的時候才是整本', async () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/today' }); await page.waitForSelector('html[data-ready]', { state: 'attached', timeout: 60000 });
  // 字都是打的，不用辨識。做一本兩頁的 → { id, pages: [頁 id…] }
  const book = (title, which) => page.evaluate(async ([title, which]) => {
    const d = await import('/chizu/modules/ink/data.mjs'), { store } = await import('/chizu/core/store.mjs');
    const ring = (x, y) => ({ b: 'pen', c: 'ink', s: 5, p: Array.from({ length: 41 }, (_, i) => [x + 110 * Math.cos(i * Math.PI / 20), y + 60 * Math.sin(i * Math.PI / 20), 0.6]).flat() }), word = (x, y, text) => ({ b: 'text', c: 'ink', s: 24, x: x - 40, y: y - 14, w: 80, p: [], text }), line = { b: 'pen', c: 'ink', s: 5, p: Array.from({ length: 20 }, (_, i) => [312 + i * 9.2, 200, 0.6]).flat() };
    const second = which === 'rings' ? [ring(200, 200), word(200, 200, '起司'), ring(600, 200), word(600, 200, '牛奶'), line] : [word(200, 200, '第二頁的字')], made = await d.createInk({ title, pages: [{ strokes: [word(200, 200, '第一頁的字')] }, { strokes: second }] }); return { id: made.id, pages: d.pagesOf(store.peek(made.id)).map((p) => p.id) };
  }, [title, which]);
  // 一句話 → 規則選到的工具和參數 → 真的跑
  const say = (text) => page.evaluate(async (text) => { const { plan } = await import('/chizu/ai/rules.mjs'), { runTool } = await import('/chizu/core/registry.mjs'), { store } = await import('/chizu/core/store.mjs'), [p] = await plan(text); if (!p) return { tool: null }; try { const r = await runTool(p.tool.name, p.args, { source: 'user' }), made = (r.ids || []).map((i) => store.peek(i)).find((o) => o?.type === 'mindmap'); return { tool: p.tool.name, args: p.args, message: r.message, data: r.data, map: made?.blocks?.[0]?.content }; } catch (e) { return { tool: p.tool.name, args: p.args, error: e.message }; } }, text);
  const at = (hash, id) => page.evaluate((h) => { location.hash = h; }, hash).then(() => page.waitForFunction(([h, id]) => import('/chizu/core/router.mjs').then((r) => { const now = r.route.peek(); return '#/' + now.id === h.split(/[/?]/).slice(0, 2).join('/') && (!id || now.path?.[0] === id); }), [hash, id]));
  // 翻到第二頁：手寫畫面會把「這一本看到哪一頁」記下來
  const turn = async (b) => { await at(`#/ink/${b.id}?page=2`, b.id); await page.waitForSelector('.ik-studio .ik-paper'); await page.waitForFunction(async ([id, p]) => (await import('/chizu/core/settings.mjs')).settings.peek('ink.at', {})[id] === p, [b.id, b.pages[1]]); };

  const rings = await book('有圈圈的本子', 'rings'); await turn(rings);
  const mind = await say('把這頁手寫變成心智圖'); assert.equal(mind.tool, 'ink_to_mindmap'); assert.deepEqual(mind.args, { scope: 'page' }); assert.equal(mind.error, undefined); assert.equal(mind.data.page, 2); assert.match(mind.map, /起司/); assert.match(mind.map, /牛奶/); assert.match(mind.message, /第 2 頁/);
  const bare = await say('把手寫轉成心智圖'); assert.deepEqual(bare.args, {}); assert.equal(bare.error, undefined); assert.equal(bare.data.page, 2, '沒說「這頁」、但正開著這一本：也是眼前這一頁');

  await at('#/today'); const words = await book('只有字的本子', 'words'); await turn(words);
  const here = await say('把這頁手寫轉成文字'); assert.equal(here.tool, 'ink_to_text'); assert.equal(here.error, undefined); assert.deepEqual(here.data.pages, [2]); assert.equal(here.data.text, '第二頁的字', '只讀眼前這一頁，別頁不讀（也就不會送出去）'); assert.match(here.message, /^第 2 頁/);
  const plain = await say('把手寫轉成文字'); assert.deepEqual(plain.args, {}); assert.deepEqual(plain.data.pages, [2], '沒說範圍、但正開著這一本：也是眼前這一頁');
  const whole = await say('把整本手寫轉成文字'); assert.deepEqual(whole.args, { scope: 'book' }); assert.deepEqual(whole.data.pages, [1, 2]); assert.match(whole.data.text, /第 1 頁\n第一頁的字\n\n第 2 頁\n第二頁的字/);
  // 離開手寫本（找的是最近寫的那一本）：沒說範圍就是整本；心智圖一次只能一頁，用第一頁，那一頁沒有圈就照實說是第幾頁
  await at('#/today'); const away = await say('把手寫轉成文字'); assert.equal(away.error, undefined); assert.deepEqual(away.data.pages, [1, 2]);
  const first = await say('把手寫轉成心智圖'); assert.match(first.error || '', /^第 1 頁沒看出節點/);
  const still = await say('把這頁手寫轉成文字'); assert.equal(still.error, undefined); assert.deepEqual(still.data.pages, [2], '說了「這頁」：那一本上次看到的那一頁'); assert.deepEqual(clean(page), []);
}));
