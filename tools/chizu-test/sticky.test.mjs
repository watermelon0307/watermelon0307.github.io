// 便利貼牆在真的瀏覽器裡：寫、勾、拖進區域、拖到日期、整理、換風格、找
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

// 換頁進來的 240 毫秒，整頁（.sh-view 的 sh-in）還在從右邊滑進來 10px。牆一掛上去的那一刻動畫才剛開始（.sw-host 在 x=242，停下來是 232）；
// 這時量牆的位置再點，點完牆還會往左滑，「貼在點的地方」就對不上。平常只差 0 到 3px，機器忙到動畫比點擊慢的時候會超過 6px
// （2026-12-24 把進場動畫放慢重現：差 9.8px）。所以包著牆的進場動畫都跑完才算準備好
const ready = (page) => page.waitForFunction(() => { const host = document.querySelector('.sw-host'); return !!window.__wall?.surface && !document.querySelector('.sw-host .is-gliding') && !document.getAnimations().some((a) => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity && a.effect.target?.contains?.(host)); }, null, { timeout: 9000 });
const spot = (page, id, dx = 0.5, dy = 0.5) => page.evaluate(([id, dx, dy]) => { const s = window.__wall.surface, n = s.node(id), r = s.el.getBoundingClientRect(), p = s.toScreen(n.x + n.w * dx, n.y + n.h * dy); return { x: r.left + p.x, y: r.top + p.y }; }, [id, dx, dy]);
const get = (page, id) => page.evaluate((id) => import('/chizu/core/store.mjs').then(({ store }) => store.peek(id)), id);
const drag = async (page, a, b) => { await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(a.x + 12, a.y + 8, { steps: 3 }); await page.mouse.move(b.x, b.y, { steps: 12 }); await page.waitForTimeout(80); await page.mouse.up(); await page.waitForTimeout(150); };
const put = (page, list) => page.evaluate((list) => Promise.all([import('/chizu/modules/sticky/data.mjs')]).then(([m]) => list.map((o) => m.createSticky(o).id)), list);

test('桌面：雙擊就寫、拖進區域、排到日期、整理、換風格、找', async () => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'desktop', path: '/chizu/#/sticky' }); await ready(page);
    // 雙擊牆面就開始寫，點旁邊就存好
    const host = await page.locator('.sw-host').boundingBox(); await page.mouse.dblclick(host.x + 260, host.y + 220); await page.waitForSelector('.sw-ed'); await page.keyboard.type('買起司');
    // 存好的那一刻紙上就要有字，不能等下一幀：機器忙的時候下一幀很慢，會看到一張空白的紙（這一項以前偶爾讀到空字串就是這樣）
    await page.evaluate(() => import('/chizu/core/store.mjs').then(({ store }) => { const stop = store.on(() => { if (!window.__wall.notes.length) return; stop(); window.__atSave = document.querySelector('.sw-text')?.innerText ?? null; }); }));
    await page.mouse.click(host.x + 700, host.y + 600); await page.waitForFunction(() => window.__wall.notes.length === 1); assert.match(await page.evaluate(() => window.__atSave), /買起司/, '打完字的當下紙上就有字');
    const a = await page.evaluate(() => window.__wall.notes[0]); assert.equal(a.content, '買起司'); assert.match(await page.locator('.sw-text').first().innerText(), /買起司/); const p0 = await spot(page, a.id), hostNow = await page.locator('.sw-host').boundingBox(); assert.ok(Math.abs(p0.x - host.x - 260) < 6 && Math.abs(p0.y - host.y - 220) < 6, `貼在點的地方：點在 (${host.x + 260}, ${host.y + 220})，貼到 (${p0.x}, ${p0.y})；牆一開始量到在 (${host.x}, ${host.y})，現在在 (${hostNow.x}, ${hostNow.y})`);
    // 清單：編輯列加勾選，紙上點一下就勾
    await page.mouse.dblclick(p0.x, p0.y); await page.waitForSelector('.sw-ed'); await page.keyboard.press('Enter'); await page.click('[aria-label="可以勾的清單"]'); await page.keyboard.type('切達'); await page.keyboard.press('Enter'); await page.keyboard.type('布里'); await page.keyboard.press('Escape'); await page.waitForTimeout(120); assert.equal((await get(page, a.id)).content, '買起司\n[ ] 切達\n[ ] 布里'); await page.locator('.sw-box').first().click(); assert.match((await get(page, a.id)).content, /\[x\] 切達/);
    // 區域：拖進去就歸類，還會照規則排日期
    await page.evaluate(() => window.__wall.surface.add({ type: 'zone', x: 700, y: 60, w: 520, h: 460, data: { title: '本週', rule: { due: 'today' } } }, { select: false })); await page.waitForTimeout(100);
    const zid = await page.evaluate(() => { const s = window.__wall.surface; s.fit(undefined, { animate: false, ms: 0, maxZoom: 1 }); return s.getDoc().nodes.find((n) => n.type === 'zone').id; }); await page.waitForTimeout(150); const to = { id: zid, ...(await spot(page, zid, 0.4, 0.5)) }; await drag(page, await spot(page, a.id, 0.5, 0.86), to); const inZone = await get(page, a.id); assert.equal(inZone.zoneId, to.id); assert.ok(inZone.due, '區域的規則把日期排好了');
    // 日期條：拖到日期上就變成待辦，紙留在原位；之後兩邊一起改
    await page.evaluate(() => window.__wall.surface.clear()); await page.click('.sw-tool:has-text("排日期")'); const cell = page.locator('[data-sw-day]').nth(12), day = await cell.getAttribute('data-sw-day'), box = await cell.boundingBox(); await drag(page, await spot(page, a.id, 0.5, 0.86), { x: box.x + box.width / 2, y: box.y + box.height / 2 }); await page.waitForFunction((id) => import('/chizu/core/store.mjs').then(({ store }) => !!store.peek(id).taskId), a.id);
    let o = await get(page, a.id); assert.equal(o.due, day); assert.equal(o.x, inZone.x, '紙回到牆上原本的位置'); assert.equal((await get(page, o.taskId)).due, day);
    await page.evaluate((id) => import('/chizu/core/agenda.mjs').then((m) => m.setTaskDone(id, true)), o.taskId); await page.waitForTimeout(80); assert.equal((await get(page, a.id)).done, true, '待辦做完，便利貼也做完'); await page.evaluate((id) => import('/chizu/modules/sticky/data.mjs').then((m) => m.setDone([id], false)), a.id); await page.waitForTimeout(80); assert.notEqual((await get(page, o.taskId)).status, 'done');
    // 自動整理：先看到排好的樣子，資料沒動；按了才改，而且一次就能復原
    await put(page, ['畫封面', '畫封底', '寄信給印刷廠', '印刷廠報價', '晚餐吃什麼'].map((content) => ({ content }))); await page.waitForTimeout(200); await page.click('.sw-days [aria-label="收起來"]'); await page.keyboard.press('Escape'); await page.evaluate(() => window.__wall.surface.clear()); const snap = () => page.evaluate(() => JSON.stringify(window.__wall.notes.map((n) => [n.id, n.x, n.y, n.zoneId]))), before = await snap(); await page.click('.sw-tool:has-text("整理")'); await page.click('.sw-trial >> text=內容'); await page.waitForTimeout(500); assert.equal(await snap(), before); assert.ok(await page.evaluate(() => window.__wall.surface.getDoc().nodes.filter((n) => n.data.auto).length) >= 2);
    await page.click('text=就這樣'); await page.waitForTimeout(200); assert.notEqual(await snap(), before); await page.evaluate(() => import('/chizu/core/store.mjs').then(({ store }) => store.undo())); await page.waitForTimeout(150); assert.equal(await snap(), before);
    // 換風格：整面牆一起換，而且不會疊到
    await page.click('.sw-tool:has-text("風格")'); await page.click('.sw-looks >> text=復古紙張'); await page.waitForTimeout(600); assert.equal(await page.locator('.sw-host .sw-p.is-vintage').count(), 6); await page.keyboard.press('Escape');
    // 找：不相符的變淡
    await page.click('[aria-label="找便利貼"]'); await page.fill('.sw-find input', '印刷'); await page.waitForTimeout(150); assert.match(await page.locator('.sw-n').innerText(), /2 張/); await page.keyboard.press('Escape'); assert.deepEqual(await overflow(page), []); assert.deepEqual(page.errors, []);
  });
});
test('手機：下面一顆就能寫，工具不會被切掉，網址指到哪張就到哪張', async () => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'phone', path: '/chizu/#/sticky' }); await ready(page); await page.tap('.sw-tool.is-main'); await page.waitForSelector('.sw-ed'); await page.keyboard.type('手機寫的'); await page.tap('.sw-bar >> text=好了'); await page.waitForFunction(() => window.__wall.notes.length === 1);
    const [far] = await put(page, [{ content: '很遠的一張', x: 9000, y: 7000 }]); await page.evaluate((id) => import('/chizu/core/router.mjs').then((m) => m.go('#/sticky?at=' + id)), far); await page.waitForTimeout(700); const p = await spot(page, far); assert.ok(p.x > 40 && p.x < 350 && p.y > 60 && p.y < 760, '走到那一張'); await page.waitForSelector('.sw-tool:has-text("刪除")');
    const cut = await page.evaluate(() => [...document.querySelectorAll('.sw-tool, .sw-top button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.left < 0 || r.right > innerWidth + 0.5); }).length); assert.equal(cut, 0); await page.tap('.sw-tool:has-text("刪除")'); await page.waitForTimeout(100); assert.ok((await get(page, far)).deletedAt); assert.deepEqual(await overflow(page), []); assert.deepEqual(page.errors, []);
  });
});
