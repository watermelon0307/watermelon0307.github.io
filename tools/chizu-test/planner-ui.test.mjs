// 計畫的畫面：手機上從一句話定目標、排一週、每一層都打得開，沒有字被擠出去。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const at = (iso) => `{ const R = Date, off = new R('${iso}').getTime() - R.now(); window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } }; }`;
const init = at('2026-12-23T09:00:00+08:00'), samples = (p) => p.evaluate(async () => { const s = await import('/chizu/core/samples.mjs'); if (!s.hasSamples()) await s.addSamples(); });
// 換頁後等到那一頁真的畫好（骨架收掉），不猜要等幾毫秒
const goto = async (p, h) => { await p.evaluate(async (x) => { const { go } = await import('/chizu/core/router.mjs'); go(x); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }, h); await p.waitForFunction(() => document.querySelector('.pl') && !document.querySelector('.cz-skel')); await p.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations === 1).map((a) => a.finished.catch(() => {})))); }, count = (p, fn, arg) => p.evaluate(fn, arg);
/** 用真的觸控事件從 x1 滑到 x2 */
const swipe = async (p, x1, x2, y = 420) => { const c = await p.context().newCDPSession(p), at = (x) => [{ x, y }]; await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(x1) }); for (let i = 1; i <= 6; i++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(x1 + ((x2 - x1) * i) / 6) }); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
const mine = (e) => !/\/modules\/(?!planner|spaces)/.test(e) && !/^console (?:Failed to load resource|範例沒有放成功)/.test(e);                 // 只看自己的：別的模組正在改、暫時缺檔時不算
await withBrowser(async ({ open }) => {
  const phone = await open({ size: 'phone', path: '/chizu/#/planner/quarter', init }), wide = await open({ size: 'desktop', dark: true, path: '/chizu/#/planner/quarter', init }); await phone.waitForSelector('.pl-book');

  await test('一句話 → 看過第一版 → 定下來，接著就能拆成幾步', async () => {
    await phone.getByRole('button', { name: '新目標' }).click(); const box = phone.getByRole('textbox', { name: '想完成什麼' }); await box.fill('三個月內考過日檢 N3'); await phone.getByRole('button', { name: '接著' }).click(); await phone.getByText('這樣對嗎？').waitFor(); assert.deepEqual(await overflow(phone), []);
    await phone.getByRole('button', { name: '就這樣定下來' }).click(); const add = phone.getByRole('button', { name: /^加進去/ }); await add.waitFor(); await phone.waitForFunction(() => /^加進去/.test(document.querySelector('.pl-foot .cz-btn:not(:disabled)')?.innerText || '')); await add.click(); await phone.waitForFunction(() => !document.querySelector('.pl-sheet'));
    const r = await count(phone, async () => { const { store } = await import('/chizu/core/store.mjs'), g = store.all('goal')[0]; return { n: store.all('goal').length, due: g?.due, kids: store.all('goal').filter((x) => x.parentId === g?.id).length + store.all('task').filter((t) => t.goalId).length }; }); assert.equal(r.due, '2027-03-23'); assert.ok(r.kids >= 2, JSON.stringify(r)); assert.deepEqual(await overflow(phone), []);
  });

  await test('排下一週：走完幾步，選一種排法才寫進日曆，復原就收回來', async () => {
    await samples(phone); await goto(phone, '#/planner/plan/2026-W53'); const planned = () => count(phone, async () => { const { store } = await import('/chizu/core/store.mjs'); return store.all('task').filter((t) => (t.plannedAt || '') >= '2026-12-28').length + store.all('event').filter((e) => (e.startAt || '') >= '2026-12-28' && !e.sample).length; }), before = await planned();
    for (let i = 0; i < 6 && !(await phone.getByRole('button', { name: /寫進日曆/ }).count()); i++) { const step = () => phone.evaluate(() => document.querySelector('.pl')?.innerText), was = await step(); await phone.locator('.cz-pf .cz-btn').first().click(); await phone.waitForFunction((t) => document.querySelector('.pl')?.innerText !== t, was); }
    assert.equal(await planned(), before, '還沒選之前不能動日曆'); await phone.getByRole('button', { name: /寫進日曆/ }).click(); for (let i = 0; i < 40 && (await planned()) <= before; i++) await phone.waitForTimeout(100); assert.ok((await planned()) > before); await phone.waitForFunction(() => !document.querySelector('.pl-plans')); await phone.locator('.cz-toasts').getByRole('button', { name: '復原' }).last().click(); for (let i = 0; i < 20 && (await planned()) !== before; i++) await phone.waitForTimeout(100); assert.equal(await planned(), before);
  });

  await test('手機上左右滑就換到前後的期間；上下捲不會誤換', async () => {
    const at = () => phone.evaluate(() => import('/chizu/core/router.mjs').then((m) => m.route.peek().hash)); await goto(phone, '#/planner/month/2026-12'); await swipe(phone, 300, 110); await phone.waitForFunction(() => location.hash === '#/planner/month/2027-01'); await swipe(phone, 110, 300); await phone.waitForFunction(() => location.hash === '#/planner/month/2026-12');
    await swipe(phone, 200, 212, 500); assert.equal(await at(), '#/planner/month/2026-12');
  });

  await test('表單頁開著的時候，從別處帶新的內容進來會換成新的', async () => {
    await goto(phone, '#/planner/new?text=' + encodeURIComponent('學會游泳')); const box = phone.getByRole('textbox', { name: '想完成什麼' }); assert.equal(await box.inputValue(), '學會游泳'); await goto(phone, '#/planner/new?text=' + encodeURIComponent('存到五萬元')); assert.equal(await box.inputValue(), '存到五萬元');
  });

  await test('五層和每個工具頁在手機、電腦的夜晚都打得開，沒有超出去', async () => {
    await wide.waitForSelector('.pl-book'); await samples(wide); const bad = [];
    await Promise.all([phone, wide].map(async (p, i) => { for (const h of ['year', 'quarter', 'month', 'week', 'day', 'new', 'back?title=期末報告&hours=60&due=2026-12-31', 'sim', 'review']) { await goto(p, '#/planner/' + h); const o = await overflow(p); if (o.length) bad.push([i, h, o.slice(0, 3)]); if (!(await p.locator('.pl').count())) bad.push([i, h, '沒有畫面']); } }));
    assert.deepEqual(bad, []);
  });
  await test('過程中沒有錯誤', () => assert.deepEqual([...phone.errors, ...wide.errors].filter(mine), []));
});
