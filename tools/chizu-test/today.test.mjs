// 我的今日：空白收成一行、勾選小工具、拖曳換位、拉大小、多套佈局、依時段切換、輸入卡。ONLY=關鍵字 只跑其中幾個
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withTestCases, overflow, waitForModuleState } from './browser.mjs';

const only = process.env.ONLY, T = (name, fn) => (only && !only.split(',').some((k) => name.includes(k)) ? null : test(name, fn));
const MODS = { S: 'core/store.mjs', G: 'core/settings.mjs', R: 'core/registry.mjs', T: 'core/time.mjs', L: 'modules/today/layout.mjs', M: 'core/samples.mjs' };
await withTestCases(async ({ open }) => {
  const start = async (size = 'desktop', { seed, clock = '10:00', hash } = {}) => {
    const p = await open({ size, path: '/chizu/#/today', clock }); p.setDefaultTimeout(6000);
    p.S = (fn, a) => p.evaluate(`Promise.all(${JSON.stringify(Object.values(MODS))}.map((u) => import('/chizu/' + u))).then((l) => { const m = Object.fromEntries(${JSON.stringify(Object.keys(MODS))}.map((k, i) => [k, l[i]])); m.S = m.S.store; m.G = m.G.settings; m.a = ${JSON.stringify(a) ?? 'undefined'}; return (${fn})(m); })`);
    await p.waitForSelector('.td-board[aria-busy=false] > .td-w', { timeout: 20000 }); if (seed) await p.S(seed); if (hash) await p.evaluate((h) => { location.hash = h; }, hash); await p.waitForTimeout(500);
    p.items = () => p.S(({ L }) => L.currentLayout().items.map((i) => [i.id, i.size, i.w].filter(Boolean).join(' '))); p.cards = () => p.locator('.td-board > .td-w[data-id]').evaluateAll((l) => l.map((x) => x.dataset.id)); return p;
  };
  const wait = (p, ms = 300) => p.waitForTimeout(ms), btn = (p, name, o) => p.getByRole('button', { name, ...o }), edit = async (p) => { await btn(p, '編輯佈局').click(); await wait(p); };
  await Promise.all([
    T('還沒有內容的收成一行，加了就展開；也可以不顯示或照樣放卡片', async () => {
      const p = await start('desktop'), row = (t) => p.locator('.td-lines .td-sl', { hasText: t });
      assert.deepEqual(await p.cards(), ['health.day', 'today.focus', 'health.mood', 'today.week']); for (const t of ['今日行程', '今日待辦', '習慣島', '最近筆記']) assert.equal(await row(t).count(), 1, t);
      await row('今日待辦').getByRole('button', { name: '加待辦' }).click();
      await p.locator('.sh-cap-in textarea:focus').waitFor();
      await p.keyboard.type('買牛奶'); await p.keyboard.press('Enter');
      await p.locator('[data-id="today.tasks"]').getByText('買牛奶').first().waitFor();
      assert.ok((await p.cards()).includes('today.tasks')); assert.equal(await row('今日待辦').count(), 0); assert.match(await p.locator('[data-id="today.tasks"]').textContent(), /0 \/ 1.*買牛奶/s);
      await p.S(({ G }) => G.set('today.blank', 'hide')); await wait(p); assert.equal(await p.locator('.td-lines').count(), 0); await p.S(({ G }) => G.set('today.blank', 'show')); await wait(p); assert.equal((await p.cards()).length, 8); assert.deepEqual(p.errors, []);
    }),
    T('編輯：勾選、拿掉再放回去、用選單和方向鍵改大小', async () => {
      const p = await start('desktop', { seed: ({ M }) => M.addSamples() }); await edit(p); const chip = (t) => p.locator('.td-pick').getByRole('button', { name: t, exact: true });
      await chip('收件箱').click(); await wait(p); assert.ok((await p.cards()).includes('today.inbox')); await chip('收件箱').click(); await wait(p); assert.ok(!(await p.cards()).includes('today.inbox'));
      await btn(p, '拿掉「這一週」').click(); await wait(p); assert.ok(!(await p.cards()).includes('today.week')); await btn(p, '放回去').click(); await wait(p); assert.equal((await p.cards())[5], 'today.week');
      await btn(p, '「今日行程」的大小', { exact: true }).click(); await wait(p); await p.getByRole('menuitemradio', { name: '整列' }).click(); await wait(p); assert.equal((await p.items())[0], 'today.schedule m 6');
      const g = btn(p, /拉「今日行程」的大小/); await g.focus(); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowDown'); await wait(p); assert.equal((await p.items())[0], 'today.schedule l 4');
      await btn(p, '完成', { exact: true }).click(); await wait(p); assert.equal(await p.locator('.td-panel').count(), 0); assert.deepEqual(p.errors, []);
    }),
    T('拖曳換位置；拉右下角改寬度和多寡，每一列都排滿', async () => {
      const p = await start('desktop', { seed: ({ M }) => M.addSamples() }); await edit(p); const box = (id) => p.locator(`.td-w[data-id="${id}"]`).boundingBox();
      let a = await box('today.tasks'), b = await box('today.schedule'); await p.mouse.move(a.x + 120, a.y + 16); await p.mouse.down(); await p.mouse.move(b.x + 60, b.y + 40, { steps: 8 }); await wait(p, 120); await p.mouse.up(); await wait(p, 400); assert.deepEqual((await p.cards()).slice(0, 2), ['today.tasks', 'today.schedule']); assert.equal(await p.locator('.cz-menu').count(), 0, '拖完不會跳出選單');
      const g = p.locator('[data-id="today.tasks"] .td-grip'), r = await g.boundingBox(); await p.mouse.move(r.x + 30, r.y + 30); await p.mouse.down(); await p.mouse.move(r.x + 330, r.y + 120, { steps: 8 }); await wait(p, 150); assert.equal(await p.locator('.td-w.is-hold').count(), 1); await p.mouse.up(); await wait(p, 400); assert.equal((await p.items())[0], 'today.tasks l 4');
      const fill = await p.evaluate(() => { const o = document.querySelector('.td-board').getBoundingClientRect(), rows = new Map(); for (const c of document.querySelectorAll('.td-board > .td-w')) { const x = c.getBoundingClientRect(), k = Math.round(x.top); rows.set(k, Math.max(rows.get(k) || 0, x.right)); } return [...rows.values()].map((v) => Math.round(o.right - v)); }); assert.ok(fill.every((v) => v <= 1), String(fill)); assert.deepEqual(p.errors, []);
    }),
    T('排格子：任何組合都排滿，順序不變', async () => {
      const p = await start('desktop'), bad = await p.S(({ L }) => { let seed = 7; const rnd = (n) => (seed = (seed * 16807) % 2147483647) % n, out = []; for (let k = 0; k < 400; k++) { const items = Array.from({ length: 1 + rnd(9) }, (_, i) => ({ id: 'w' + i, size: ['x', 's', 'm', 'l'][rnd(4)], ...(rnd(2) && { w: [2, 3, 4, 6][rnd(4)] }) })); for (const cols of [2, 4, 6]) { const r = L.arrange(items, cols); let sum = 0; for (const x of r) { sum += x.span; if (sum > cols) { out.push([cols, items]); break; } if (sum === cols) sum = 0; } if (sum || r.map((x) => x.id).join() !== items.map((x) => x.id).join()) out.push([cols, sum]); } } return out.length; });
      assert.equal(bad, 0);
    }),
    T('多套佈局：切換、新增、改名、刪除可以復原、恢復預設', async () => {
      const p = await start('desktop'); await btn(p, '平日').click(); await wait(p); await p.getByRole('menuitemradio', { name: '健康' }).click(); await wait(p, 500); assert.equal((await p.cards())[0], 'health.sleep', '還沒有用藥，收成一行'); assert.ok((await p.cards()).includes('health.water'));
      await edit(p); await p.getByRole('tab', { name: '佈局' }).click(); await wait(p); assert.equal(await p.locator('.td-ths .td-th').count(), 10); await btn(p, '新增', { exact: true }).click(); await wait(p, 400); await p.getByRole('dialog').getByRole('textbox').fill('週末'); await btn(p, '建立', { exact: true }).click(); await wait(p, 400); assert.equal(await p.S(({ L }) => L.currentLayout().name), '週末');
      await btn(p, '「週末」的更多').click(); await wait(p); await p.getByRole('menuitem', { name: '刪除' }).click(); await wait(p, 400); assert.equal(await p.S(({ L }) => L.layouts().length), 9); await btn(p, '復原').click(); await wait(p); assert.equal(await p.S(({ L }) => L.currentLayout().name), '週末');
      await p.S(({ L }) => { L.useLayout('day'); L.saveLayout('day', { items: [] }); }); await wait(p, 400); assert.match(await p.locator('.td-none').textContent(), /還沒有小工具/); await btn(p, '「平日」的更多').click(); await wait(p); await p.getByRole('menuitem', { name: '恢復預設' }).click(); await wait(p, 400); assert.equal((await p.items()).length, 8); assert.deepEqual(p.errors, []);
    }),
    T('依時段切換：早上、平日工作、週末、睡前各是哪一套', async () => {
      const p = await start('desktop'), at = (s) => p.S(({ L, a }) => L.byClock(new Date(a)), s); assert.deepEqual([await at('2026-12-25T06:00'), await at('2026-12-25T10:00'), await at('2026-12-26T10:00'), await at('2026-12-25T19:00'), await at('2026-12-25T22:00'), await at('2026-12-26T01:00')], ['morning', 'work', 'morning', 'day', 'night', 'night']);
      await p.S(({ G }) => { G.set('today.clock', [{ at: '00:00', id: 'min' }]); G.set('today.auto', true); }); await wait(p, 500); assert.equal((await p.locator('.td-lines .td-sl').count()), 3, '極簡是三行'); await p.S(({ L }) => L.useLayout('day')); await wait(p); assert.equal(await p.S(({ G }) => G.get('today.auto', false)), false, '自己選了就不再自動換'); assert.deepEqual(p.errors, []);
    }),
    T('輸入卡：快速鍵、換按鈕、直接說一句話；沒有安排時的那一句', async () => {
      const p = await start('desktop'), ask = p.locator('.td-ask'); assert.match(await ask.textContent(), /今天想做點什麼？.*交給芝芝幫你整理。/s); await btn(p, '記健康').click();
      const dialog = p.locator('.cz-sheet, .cz-modal, [role=dialog]').first();
      await dialog.waitFor(); await p.keyboard.press('Escape'); await dialog.waitFor({ state:'hidden' });
      await ask.locator('input').fill('明天下午三點看牙醫'); await p.keyboard.press('Enter');
      await waitForModuleState(p, '/chizu/core/store.mjs', ({mod})=>mod.store.all('event').length>0);
      const e = await p.S(({ S }) => S.all('event').map((x) => x.title)); assert.deepEqual(e, ['看牙醫']);
      await edit(p); await p.getByRole('tab', { name: '設定' }).click(); await wait(p); await p.locator('.td-pick').getByRole('button', { name: '寫手帳' }).click(); await btn(p, '完成', { exact: true }).click(); await wait(p); assert.equal(await p.locator('.td-key').count(), 5); assert.deepEqual(p.errors, []);
    }),
    T('專注計時：開始、倒數、暫停；手機不左右超出，編輯也不超出', async () => {
      const p = await start('phone', { seed: ({ M }) => M.addSamples() }); assert.deepEqual(await overflow(p), []); const f = p.locator('[data-id="today.focus"]'); await f.getByRole('button', { name: '開始' }).click(); await wait(p, 1500); assert.match(await f.textContent(), /24:5\d/); await f.getByRole('button', { name: '暫停' }).click(); await wait(p); assert.equal(await f.getByRole('button', { name: '繼續' }).count(), 1);
      await edit(p); assert.deepEqual(await overflow(p), []); await p.getByRole('tab', { name: '佈局' }).click(); await wait(p); assert.deepEqual(await overflow(p), []); assert.deepEqual(p.errors, []);
    }),
    T('每個小工具都有一行版，有沒有資料都不出錯', async () => {
      const p = await start('desktop'), look = () => p.S(async ({ R }) => { const out = []; for (const w of R.widgetList()) { const m = await w.load(), f = (m.default || m).line, l = f?.(); if (f && !(typeof l.text === 'string' && l.text && /^#\//.test(l.to))) out.push([w.id, l]); if (/^(today|health|journal)\./.test(w.id) && w.id !== 'today.pins' && !f) out.push([w.id, '沒有']); } return out; });
      assert.deepEqual(await look(), []); await p.S(({ M }) => M.addSamples()); await wait(p); assert.deepEqual(await look(), []);
      await p.S(({ G, R }) => { G.set('today.layouts', [{ id: 'all', name: '全部', icon: 'sun', items: R.widgetList().map((w, i) => ({ id: w.id, size: i % 2 ? 'x' : w.sizes?.at(-1) || 'm' })) }]); }); await wait(p, 1200); assert.deepEqual(await overflow(p), []); assert.deepEqual(p.errors, []);
    })
  ].filter(Boolean));
});
