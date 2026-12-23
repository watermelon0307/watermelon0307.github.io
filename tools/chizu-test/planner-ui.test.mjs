// 計畫的畫面：手機上從一句話定目標、排一週、每一層都打得開，沒有字被擠出去。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const at = (iso) => `{ const R = Date, off = new R('${iso}').getTime() - R.now(); window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } }; }`;
const init = at('2026-12-23T09:00:00+08:00'), samples = (p) => p.evaluate(async () => { const s = await import('/chizu/core/samples.mjs'); if (!s.hasSamples()) await s.addSamples(); });
const goto = async (p, h) => { await p.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go(x)), h); await p.waitForTimeout(450); }, count = (p, fn) => p.evaluate(fn);
await withBrowser(async ({ open }) => {
  const phone = await open({ size: 'phone', path: '/chizu/#/planner/quarter', init }), wide = await open({ size: 'desktop', dark: true, path: '/chizu/#/planner/quarter', init }); await phone.waitForSelector('.pl-book');

  await test('一句話 → 看過第一版 → 定下來，接著就能拆成幾步', async () => {
    await phone.getByRole('button', { name: '新目標' }).click(); const box = phone.getByRole('textbox', { name: '想完成什麼' }); await box.fill('三個月內考過日檢 N3'); await phone.getByRole('button', { name: '接著' }).click(); await phone.getByText('這樣對嗎？').waitFor(); assert.deepEqual(await overflow(phone), []);
    await phone.getByRole('button', { name: '就這樣定下來' }).click(); const add = phone.getByRole('button', { name: /^加進去/ }); await add.waitFor(); await add.click(); await phone.waitForTimeout(500);
    const r = await count(phone, async () => { const { store } = await import('/chizu/core/store.mjs'), g = store.all('goal')[0]; return { n: store.all('goal').length, due: g?.due, kids: store.all('goal').filter((x) => x.parentId === g?.id).length + store.all('task').filter((t) => t.goalId).length }; }); assert.equal(r.due, '2027-03-23'); assert.ok(r.kids >= 2, JSON.stringify(r)); assert.deepEqual(await overflow(phone), []);
  });

  await test('排下一週：走完幾步，選一種排法才寫進日曆，復原就收回來', async () => {
    await samples(phone); await goto(phone, '#/planner/plan/2026-W53'); const planned = () => count(phone, async () => { const { store } = await import('/chizu/core/store.mjs'); return store.all('task').filter((t) => (t.plannedAt || '') >= '2026-12-28').length + store.all('event').filter((e) => (e.startAt || '') >= '2026-12-28' && !e.sample).length; }), before = await planned();
    for (let i = 0; i < 6 && !(await phone.getByRole('button', { name: /寫進日曆/ }).count()); i++) { await phone.locator('.cz-pf .cz-btn').first().click(); await phone.waitForTimeout(350); }
    assert.equal(await planned(), before, '還沒選之前不能動日曆'); await phone.getByRole('button', { name: /寫進日曆/ }).click(); await phone.waitForTimeout(700); assert.ok((await planned()) > before); await phone.locator('.cz-toasts').getByRole('button', { name: '復原' }).last().click(); await phone.waitForTimeout(400); assert.equal(await planned(), before);
  });

  await test('五層和每個工具頁在手機、電腦的夜晚都打得開，沒有超出去', async () => {
    await wide.waitForSelector('.pl-book'); await samples(wide); const bad = [];
    await Promise.all([phone, wide].map(async (p, i) => { for (const h of ['year', 'quarter', 'month', 'week', 'day', 'new', 'back?title=期末報告&hours=60&due=2026-12-31', 'sim', 'review']) { await goto(p, '#/planner/' + h); const o = await overflow(p); if (o.length) bad.push([i, h, o.slice(0, 3)]); if (!(await p.locator('.pl').count())) bad.push([i, h, '沒有畫面']); } }));
    assert.deepEqual(bad, []);
  });
  await test('過程中沒有錯誤', () => assert.deepEqual([...phone.errors, ...wide.errors].filter((e) => !e.includes('/ledger/')), []));
});
