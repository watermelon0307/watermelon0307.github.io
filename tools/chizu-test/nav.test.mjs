// 導覽：側邊欄三種樣子、抽屜、手機底欄、「我的」、小視窗。ONLY=關鍵字 只跑其中幾個
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const only = process.env.ONLY, T = (name, fn) => (only && !only.split(',').some((k) => name.includes(k)) ? null : test(name, fn));
const MODS = { S: 'core/store.mjs', G: 'core/settings.mjs', N: 'shell/state.mjs', B: 'shell/nav.mjs', T: 'core/time.mjs', M: 'modules/me/data.mjs' };
await withBrowser(async ({ open }) => {
  const start = async (size = 'desktop', hash = '#/today', o = {}) => {
    const p = await open({ size, path: (o.q || '/chizu/') + '#/today', clock: '14:00' }); p.setDefaultTimeout(6000); await p.waitForSelector('.cz-page'); await p.waitForTimeout(800);
    p.S = (fn, a) => p.evaluate(`Promise.all(${JSON.stringify(Object.values(MODS))}.map((u) => import('/chizu/' + u))).then((l) => { const m = Object.fromEntries(${JSON.stringify(Object.keys(MODS))}.map((k, i) => [k, l[i]])); m.S = m.S.store; m.G = m.G.settings; m.a = ${JSON.stringify(a) ?? 'undefined'}; return (${fn})(m); })`);
    p.go = async (h, w = 500) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(w); }; if (hash !== '#/today') await p.go(hash, 700); return p;
  };
  const wait = (p, ms = 350) => p.waitForTimeout(ms), btn = (p, name, o) => p.getByRole('button', { name, ...o }).first(), side = (p) => p.locator('.sh > .sh-nav'), over = (p) => p.locator('.sh-over'), has = (l) => l.count().then((n) => n > 0);
  await Promise.all([
    T('桌面：完整、精簡、沉浸；沉浸時靠左邊浮出來，也能釘回去', async () => {
      const p = await start(); assert.equal(await side(p).getAttribute('class').then((c) => c.includes('is-full')), true); assert.equal(await has(btn(p, '打開選單')), false);
      await btn(p, '收合側邊欄').click(); await wait(p); assert.match(await side(p).getAttribute('class'), /is-rail/); await btn(p, '展開側邊欄').click(); await wait(p); assert.match(await side(p).getAttribute('class'), /is-full/);
      await btn(p, '收合側邊欄').click({ button: 'right' }); await wait(p, 250); await p.getByRole('menuitemradio', { name: '沉浸' }).click(); await wait(p); assert.equal(await has(side(p)), false); assert.equal(await p.S(({ G }) => G.get('nav.mode')), 'hide');
      await p.mouse.move(600, 300); await p.mouse.move(4, 420); await wait(p, 500); assert.equal(await has(p.locator('.sh-over.is-peek')), true, '靠到最左邊就浮出來'); await p.mouse.move(800, 420); await wait(p, 700); assert.equal(await has(over(p)), false, '移開就收回去');
      await btn(p, '打開選單').click(); await wait(p); assert.equal(await has(p.locator('.sh-over.is-drawer')), true); await over(p).getByRole('link', { name: '筆記' }).click(); await wait(p, 500); assert.equal(await p.evaluate(() => location.hash), '#/notes'); assert.equal(await has(over(p)), false, '選了就收起來');
      await p.keyboard.press('Alt+b'); await wait(p); await over(p).getByRole('button', { name: '固定側邊欄' }).click(); await wait(p); assert.match(await side(p).getAttribute('class'), /is-full/); assert.equal(await p.S(({ G }) => G.get('nav.mode', null)), null, '回到預設就不留設定'); assert.deepEqual(p.errors, []);
    }),
    T('平板：直的只有圖示、橫的窄一點，和桌面分開記', async () => {
      const p = await start('tablet'), l = await start('land'); assert.match(await side(p).getAttribute('class'), /is-rail/); assert.equal(await side(p).evaluate((e) => e.offsetWidth), 72); assert.match(await side(l).getAttribute('class'), /is-full/); assert.equal(await side(l).evaluate((e) => e.offsetWidth), 196);
      await btn(p, '展開側邊欄').click(); await wait(p); assert.equal(await has(p.locator('.sh-over.is-drawer')), true); await over(p).click({ position: { x: 700, y: 500 } }); await wait(p); assert.equal(await has(over(p)), false);
      await p.S(({ N }) => N.setNav('full')); await wait(p); assert.deepEqual(await p.S(({ G }) => [G.get('nav.mode', null), G.get('nav.mode.mid')]), [null, 'full']); assert.match(await side(p).getAttribute('class'), /is-full/); assert.deepEqual([...(await overflow(p)), ...(await overflow(l)), ...p.errors, ...l.errors], []);
    }),
    T('手機：今日、日程、建立、應用、我的；抽屜裡有全部，往左推收起來', async () => {
      const p = await start('phone'), bar = p.locator('.sh-bar');
      // 殼層會先畫出「應用、我的」，等模組完成註冊再核對整列順序。
      await bar.getByRole('link',{name:'日程',exact:true}).waitFor();
      assert.deepEqual((await bar.locator('a').allInnerTexts()).map((s) => s.trim()), ['今日', '日程', '應用', '我的']); await bar.getByRole('link', { name: '我的' }).click(); await wait(p, 600); assert.equal(await p.evaluate(() => location.hash), '#/me');
      await btn(p, '打開選單').click(); await wait(p); assert.match(await over(p).innerText(), /生活空間[\s\S]*起司錢包/); const box = await over(p).locator('.sh-nav').boundingBox(); assert.ok(box.width < 330);
      await over(p).evaluate(async (el) => { const t = (x) => new Touch({ identifier: 1, target: el, clientX: x, clientY: 400 }), f = (type, x) => el.dispatchEvent(new TouchEvent(type, { touches: type === 'touchend' ? [] : [t(x)], changedTouches: [t(x)], bubbles: true, cancelable: true })); f('touchstart', 260); for (const x of [240, 200, 150]) f('touchmove', x); f('touchend', 150); }); await wait(p); assert.equal(await has(over(p)), false);
      await bar.getByRole('link', { name: '日程' }).click({ button: 'right' }); await wait(p, 300); await p.getByRole('menuitem', { name: '換成別的' }).click(); await wait(p, 300); await p.getByRole('menuitemradio', { name: '筆記', exact: true }).click(); await wait(p); assert.deepEqual((await bar.locator('a').allInnerTexts()).map((s) => s.trim()), ['今日', '筆記', '應用', '我的']); assert.deepEqual(await p.S(({ G }) => G.get('nav.bar')), ['today', 'notes', 'apps', 'me']);
      await p.go('#/settings/nav', 900); await btn(p, '恢復預設').click(); await wait(p); assert.equal(await p.S(({ G }) => G.get('nav.bar', null)), null); assert.deepEqual([...(await overflow(p)), ...p.errors], []);
    }),
    T('我的：這一週的數字從紀錄算，沒有紀錄就不放', async () => {
      const p = await start('phone', '#/me'); assert.equal(await has(p.locator('.me-wk')), false); const n = await p.S(({ S, T, M }) => { const t = T.today(), at = (d, h) => T.atISO(d, h); S.create('task', { title: '甲', status: 'done', doneAt: T.nowISO() }); S.create('task', { title: '上個月', status: 'done', doneAt: at(T.addDays(t, -40), '10:00') }); S.create('session', { type: 'focus', startAt: at(t, '09:00'), endAt: at(t, '10:30'), minutes: 90 }); S.create('habit', { title: '喝水', logs: { [t]: 1, [T.addDays(t, -40)]: 1 } }); S.create('journal', { date: t, mood: 'happy', elements: [] }); return M.thisWeek().map((x) => `${x.name} ${x.n} ${x.unit}`); });
      assert.deepEqual(n, ['完成待辦 1 件', '專注 1.5 小時', '習慣 1 次', '手帳 1 天']); await wait(p, 500); assert.match(await p.locator('.me-wk').innerText(), /1\.5/); await p.locator('.me-wk').getByRole('link', { name: /完成待辦/ }).click(); await wait(p, 600); assert.match(await p.evaluate(() => location.hash), /^#\/tasks/); assert.deepEqual(p.errors, []);
    }),
    T('小視窗：沒有側邊欄和底欄，首頁只留三行；打字時不換版面', async () => {
      const p = await start({ viewport: { width: 380, height: 600 } }, '#/today', { q: '/chizu/?mini' }); assert.equal(await has(p.locator('.sh-bar')), false); await p.waitForSelector('.td-lines .td-sl'); assert.equal(await p.locator('.td-lines .td-sl').count(), 3); await btn(p, '打開選單').click(); await wait(p); assert.equal(await has(over(p)), true); await p.keyboard.press('Escape'); await wait(p); assert.equal(await has(over(p)), false);
      const q = await start({ viewport: { width: 420, height: 800 } }); assert.equal(await has(q.locator('.sh-bar')), true); await q.locator('.td-ask input').click(); await q.setViewportSize({ width: 420, height: 440 }); await wait(q, 400); assert.equal(await has(q.locator('.sh-bar')), true, '鍵盤把畫面壓矮時不換'); await q.locator('.td-ask input').evaluate((e) => e.blur()); await wait(q, 700); assert.equal(await has(q.locator('.sh-bar')), false, '打完字才換成極簡'); assert.deepEqual([...p.errors, ...q.errors], []);
    })
  ].filter(Boolean));
});
