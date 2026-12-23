// 待辦的畫面：用鍵盤和滑鼠真的操作一遍。ONLY=關鍵字 只跑其中幾個，SHOTS=資料夾 存截圖
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const only = process.env.ONLY, shots = process.env.SHOTS, T = (name, fn) => (only && !name.includes(only) ? null : test(name, fn));
await withBrowser(async ({ open }) => {
  const start = async (size = 'desktop', hash = '#/tasks?view=today', sample = true) => {
    const p = await open({ size, path: '/chizu/' + hash }); p.setDefaultTimeout(5000); await p.waitForSelector('.ts');
    p.S = (fn, a) => p.evaluate(`Promise.all([import('/chizu/core/store.mjs'), import('/chizu/core/time.mjs')]).then(([m, t]) => (${fn})(m.store, t, ${JSON.stringify(a) ?? 'undefined'}))`);
    if (sample) await p.S((S, T) => { const D = T.today(), pr = S.create('project', { title: '搬家' }); S.create('task', { title: '打包書', due: D, estimate: 60, order: 1 }); S.create('task', { title: '約搬家公司', due: D, priority: 'critical', order: 2 }); S.create('task', { title: '繳電費', due: T.addDays(D, -2), order: 3 }); S.create('task', { title: '整理相片', order: 4 }); S.create('task', { title: '買紙箱', due: T.addDays(D, 1), order: 5 }); return pr.id; });
    await p.waitForTimeout(250); return p;
  };
  const shot = async (p, name) => { if (shots) await p.screenshot({ path: `${shots}/tasks-${name}.png` }); }, titles = (p, sel = '.ts-tx b') => p.$$eval(sel, (l) => l.map((x) => x.textContent)), one = (p, title) => p.S((S, T, a) => { const t = S.all('task').find((x) => x.title === a); return t && JSON.parse(JSON.stringify(t)); }, title), D = (p, n = 0) => p.S((S, T, a) => T.addDays(T.today(), a), n);

  await Promise.all([
    T('打字就讀得懂：日期、時間、標籤；Enter 加入；說的是別天就告訴你放去哪', async () => {
      const p = await start(), box = p.locator('.ts-add input').first(); await box.click(); await box.pressSequentially('明天下午三點前交報告 #專題', { delay: 8 }); await p.waitForSelector('.ts-read');
      const read = await p.textContent('.ts-read'); assert.match(read, /明天/); assert.match(read, /15:00/); assert.match(read, /#專題/); await shot(p, 'add'); await box.press('Enter'); await p.waitForTimeout(250);
      const t = await one(p, '交報告'); assert.ok(t, '標題只留事情本身：' + (await titles(p))); assert.equal(t.due, await D(p, 1)); assert.equal(t.dueTime, '15:00'); assert.deepEqual(t.tags, ['專題']); assert.match(await p.textContent('.cz-toasts'), /明天/); assert.equal(await box.inputValue(), '');
      await box.pressSequentially('洗碗', { delay: 8 }); await box.press('Enter'); await p.waitForTimeout(200); assert.equal((await one(p, '洗碗')).due, await D(p), '在今天的清單加，就是今天'); assert.ok((await titles(p)).includes('洗碗'));
      await box.pressSequentially('明天見', { delay: 8 }); await p.waitForTimeout(200); await p.click('.ts-raw'); await box.press('Enter'); await p.waitForTimeout(200); assert.equal((await one(p, '明天見'))?.due, await D(p), '照原文就不讀時間'); assert.deepEqual(p.errors, []);
    }),
    T('日程的句子可以改放日程', async () => { const p = await start(), box = p.locator('.ts-add input').first(); await box.fill('後天下午兩點和小安在圖書館開會'); await p.waitForSelector('.ts-as'); await p.click('.ts-as'); await box.press('Enter'); await p.waitForTimeout(250); const e = await p.S((S) => S.all('event')[0]); assert.equal(e.location, '圖書館'); assert.match(e.startAt, /T14:00/); assert.equal(await p.S((S) => S.all('task').length), 5); }),
    T('完成、復原、過期的一次改到今天', async () => {
      const p = await start(); assert.ok(await p.isVisible('.ts-g.is-late')); await p.click('.ts-g.is-late header .cz-btn'); await p.waitForTimeout(200); assert.equal((await one(p, '繳電費')).due, await D(p)); assert.equal(await p.isVisible('.ts-g.is-late'), false);
      await p.click('[aria-label="完成「打包書」"]'); await p.waitForTimeout(200); assert.equal((await one(p, '打包書')).status, 'done'); await p.locator('.cz-toasts button', { hasText: '復原' }).last().click(); await p.waitForTimeout(200); assert.equal((await one(p, '打包書')).status, 'todo');
    }),
    T('鍵盤：上下移動、空白完成、m 改到明天、p 重要度、x 多選、Delete 刪除', async () => {
      const p = await start(); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); const at = () => p.evaluate(() => document.activeElement?.closest('[data-tid]')?.querySelector('b')?.textContent); assert.equal(await at(), '約搬家公司', '重要的排在前面');
      await p.keyboard.press('ArrowDown'); assert.equal(await at(), '打包書'); await p.keyboard.press('m'); await p.waitForTimeout(150); assert.equal((await one(p, '打包書')).due, await D(p, 1)); await p.keyboard.press('ArrowUp'); await p.waitForTimeout(80);
      const now = await at(); await p.keyboard.press('Space'); await p.waitForTimeout(150); assert.equal((await one(p, now)).status, 'done'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('x'); await p.waitForSelector('.ts-bulk'); assert.match(await p.textContent('.ts-bulk'), /選了 1 件/); await p.keyboard.press('Escape'); await p.waitForTimeout(100); assert.equal(await p.isVisible('.ts-bulk'), false);
      const n = await p.S((S) => S.all('task').length); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Delete'); await p.waitForTimeout(150); assert.equal(await p.S((S) => S.all('task').length), n - 1);
    }),
    T('拖曳：換到另一天、放到側邊的專案、同一天換順序', async () => {
      const p = await start('desktop', '#/tasks?view=next'), day = await D(p, 3), drag = async (a, b, dy = 0) => { const x = await p.locator(a).boundingBox(), y = await p.locator(b).boundingBox(); await p.mouse.move(x.x + 200, x.y + 20); await p.mouse.down(); await p.mouse.move(x.x + 210, x.y + 40, { steps: 4 }); await p.mouse.move(y.x + y.width / 2, y.y + y.height / 2 + dy, { steps: 10 }); await p.waitForTimeout(120); await p.mouse.up(); await p.waitForTimeout(250); };
      await drag('.ts-i:has-text("買紙箱")', `[data-list="${day}"]`, 4); assert.equal((await one(p, '買紙箱')).due, day); await drag('.ts-i:has-text("買紙箱")', '.cz-rail-i:has-text("搬家")'); assert.ok((await one(p, '買紙箱')).projectId, '放到專案上'); assert.equal((await one(p, '買紙箱')).due, day, '日期不變');
      await p.evaluate(() => { location.hash = '#/tasks?view=today'; }); await p.waitForTimeout(400); const l = () => titles(p, '.ts-g:not(.is-late) .ts-tx b'); assert.deepEqual(await l(), ['約搬家公司', '打包書']); await drag('.ts-i:has-text("打包書")', '.ts-i:has-text("約搬家公司")', -14); assert.deepEqual(await l(), ['打包書', '約搬家公司']); assert.match(await p.textContent('.cz-toasts'), /自己排的順序/);
    }),
    T('細節：改標題、小步驟、貼上很多行、幫我拆、排進日曆、子待辦', async () => {
      const p = await start(); await p.locator('.ts-row', { hasText: '打包書' }).click(); await p.waitForSelector('.ts-one'); const title = p.locator('.ts-title textarea'); await title.fill('打包書和相框'); await p.waitForTimeout(100); assert.ok(await one(p, '打包書和相框'));
      const add = p.locator('.ts-step.is-new input'); await add.fill('找箱子'); await add.press('Enter'); await add.fill('分類'); await add.press('Enter'); await p.waitForTimeout(120); assert.deepEqual((await one(p, '打包書和相框')).checklist.map((c) => c.title), ['找箱子', '分類']);
      await p.locator('.ts-step textarea').first().press('Enter'); await p.keyboard.type('寫標籤'); await p.waitForTimeout(150); assert.deepEqual((await one(p, '打包書和相框')).checklist.map((c) => c.title), ['找箱子', '寫標籤', '分類']);
      await p.click('.ts-help'); await p.waitForSelector('.ts-tip'); await shot(p, 'split'); const n = await p.locator('.ts-tip > button').count(); assert.ok(n >= 3); await p.locator('.ts-tip > button').first().click(); await p.waitForTimeout(120); assert.equal((await one(p, '打包書和相框')).checklist.length, 4); assert.equal(await p.locator('.ts-tip > button').count(), n - 1);
      await p.locator('.cz-prop-more button', { hasText: '排進日曆' }).click(); await p.waitForSelector('.ts-slots > button'); await shot(p, 'slots'); await p.locator('.ts-slots > button').first().click(); await p.waitForTimeout(350); assert.ok((await one(p, '打包書和相框')).plannedAt);
      await p.click('[aria-label="加一件子待辦"]'); await p.waitForTimeout(300); assert.match(await p.textContent('.ts-up'), /打包書和相框/); await p.click('.ts-up'); await p.waitForTimeout(250); assert.equal(await p.locator('.ts-one .ts-l .ts-row').count(), 1); assert.deepEqual(p.errors, []);
    }),
    T('1-3-5：幫我挑、按數字放進去、滿了會說', async () => {
      const p = await start('desktop', '#/tasks?view=135'); await p.locator('.ts-card footer .cz-btn').click(); await p.waitForTimeout(300); assert.equal(await p.locator('.is-big .ts-slot:not(.is-free)').count(), 1); assert.match(await p.textContent('.is-big'), /約搬家公司/); await shot(p, '135');
      const free = await p.locator('.ts-loose').count(); if (free) { await p.locator('.ts-loose .ts-135-b button').first().click(); await p.waitForTimeout(150); assert.match(await p.textContent('.cz-toasts'), /大事一天一件/); } await p.locator('.is-big .ts-slot').hover(); await p.locator('.is-big [aria-label="從卡片拿下來"]').click(); await p.waitForTimeout(150); assert.equal(await p.locator('.is-big .ts-slot:not(.is-free)').count(), 0);
      await p.locator('.is-big .is-free').click(); await p.waitForTimeout(200); await p.locator('.cz-menu button').first().click(); await p.waitForTimeout(300); assert.equal(await p.locator('.is-big .ts-slot:not(.is-free)').count(), 1);
    }),
    T('手機：打開是一整頁、返回清單還在、右滑完成、左滑改到明天、長按開選單', async () => {
      const p = await start('phone'); const row = p.locator('.ts-row', { hasText: '打包書' }), b = await row.boundingBox(), cdp = await p.context().newCDPSession(p), touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
      const swipe = async (r, dx) => { const y = r.y + r.height / 2, x = r.x + (dx > 0 ? 60 : 300); await touch('touchStart', x, y); for (let i = 1; i <= 8; i++) { await touch('touchMove', x + (dx * i) / 8, y); await p.waitForTimeout(12); } await p.waitForTimeout(40); return () => touch('touchEnd'); };
      const up = await swipe(b, 150); await shot(p, 'swipe'); await up(); await p.waitForTimeout(400); assert.equal((await one(p, '打包書')).status, 'done');
      const b2 = await p.locator('.ts-row', { hasText: '約搬家公司' }).boundingBox(); await (await swipe(b2, -170))(); await p.waitForTimeout(300); await shot(p, 'swipe-left'); await p.locator('.cz-swipe.is-l .cz-swipe-a button', { hasText: '明天' }).click(); await p.waitForTimeout(300); assert.equal((await one(p, '約搬家公司')).due, await D(p, 1));
      const b3 = await p.locator('.ts-row', { hasText: '繳電費' }).boundingBox(); await touch('touchStart', b3.x + 150, b3.y + 20); await p.waitForTimeout(620); await touch('touchEnd'); await p.waitForTimeout(350); await shot(p, 'hold'); assert.ok(await p.locator('.cz-sheet', { hasText: '改日期' }).isVisible()); await p.keyboard.press('Escape'); await p.waitForTimeout(400); assert.equal(await p.isVisible('.ts-one'), false, '長按之後不該又打開細節');
      await p.locator('.ts-row', { hasText: '繳電費' }).tap(); await p.waitForSelector('.ts-one'); assert.equal(await p.locator('.cz-cols-m').isVisible(), false); assert.deepEqual(await overflow(p), []); await p.click('.ts-one .cz-ph-back'); await p.waitForTimeout(400); assert.ok(await p.locator('.cz-cols-m').isVisible()); assert.deepEqual(p.errors, []);
    })
  ].filter(Boolean));
});
