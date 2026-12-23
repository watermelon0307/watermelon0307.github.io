// 日曆上的拖曳：月曆改日期、拉長、拖出好幾天；時間格線搬移、拉長、拖出新日程、拖進待辦；Esc 取消；鍵盤也做得到。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/calendar?v=month' }); page.setDefaultTimeout(7000); await page.waitForTimeout(500);
  await page.evaluate(async () => { const [s, t, u, g] = await Promise.all(['core/store', 'core/time', 'core/ui', 'core/settings'].map((p) => import(`/chizu/${p}.mjs`))); Object.assign(window, { S: s.store, T: t, U: u, G: g.settings }); G.set('cal.onConflict', 'keep'); });
  const at = (n) => page.evaluate((k) => T.addDays('2026-12-23', k), n);                                  // 固定看這一週，格子位置不會跟著今天跑
  const show = async (v, d = '2026-12-23') => { await page.evaluate(([a, b]) => { U.closeAll(); location.hash = `#/calendar/${b}?v=${a}`; }, [v, d]); await page.waitForTimeout(450); };
  const wipe = () => page.evaluate(() => { U.closeAll(); S.tx('清', () => ['event', 'task'].forEach((k) => S.remove(S.all(k).map((o) => o.id)))); });
  const add = (title, n, a, b, more = {}) => page.evaluate(([t, k, s, e, m]) => { const d = T.addDays('2026-12-23', k); return S.create('event', { title: t, timezone: 'Asia/Taipei', startAt: s ? T.atISO(d, s) : d, endAt: s ? T.atISO(d, e) : T.addDays(d, e || 0), allDay: !s, ...m }).id; }, [title, n, a, b, more]);
  const get = (id) => page.evaluate((i) => { const e = S.peek(i); return [e.startAt.slice(0, 16), e.endAt.slice(0, 16), !!e.allDay]; }, id), rect = (sel) => page.locator(sel).first().boundingBox();
  const drag = async (from, to, { esc, steps = 8 } = {}) => { await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(from[0] + 6, from[1] + 3); await page.mouse.move(...to, { steps }); await page.waitForTimeout(60); if (esc) await page.keyboard.press('Escape'); await page.mouse.up(); await page.waitForTimeout(350); };
  const cell = async (d) => { const b = await rect(`.is-cur .cv-cell[data-date="${d}"]`); return [b.x + b.width / 2, b.y + b.height - 14]; }, chip = async (t) => { const b = await rect(`.is-cur .cv-chip:has-text("${t}")`); return [b.x + b.width / 2, b.y + b.height / 2]; };

  await test('月曆：拖到別天只改日期；可以復原；按 Esc 就當沒拖過', async () => {
    await wipe(); const id = await add('牙醫', 0, '15:00', '16:00'); await page.waitForTimeout(200);
    await drag(await chip('牙醫'), await cell(await at(2)), { esc: true }); assert.deepEqual(await get(id), ['2026-12-23T15:00', '2026-12-23T16:00', false]);
    await drag(await chip('牙醫'), await cell(await at(2))); assert.deepEqual(await get(id), ['2026-12-25T15:00', '2026-12-25T16:00', false]);
    await page.getByRole('button', { name: '復原' }).last().click(); await page.waitForFunction((i) => S.peek(i).startAt.startsWith('2026-12-23'), id);
  });
  await test('月曆：拉長條的尾巴改天數；在空白處拖出好幾天就開始新增', async () => {
    await wipe(); const id = await add('台南', -2, null, 0), b = await (async () => { await page.waitForTimeout(200); return rect('.is-cur .cv-chip:has-text("台南") [data-edge=end]'); })(); await drag([b.x + 4, b.y + 10], await cell(await at(0))); assert.deepEqual(await get(id), ['2026-12-21', '2026-12-23', true]);
    await drag(await cell('2026-12-08'), await cell('2026-12-10')); await page.locator('.cz-sheet, .cz-pop').last().waitFor(); const text = await page.locator('.cz-sheet, .cz-pop').last().innerText(); assert.match(text, /12[/月]8/); assert.match(text, /12[/月]10/); await page.evaluate(() => U.closeAll()); await page.waitForTimeout(300);
  });
  const slot = async (d, h) => { const b = await rect(`.is-cur .cv-col[data-date="${d}"]`); return [b.x + b.width * 0.5, b.y + h * 52 + 1]; }, piece = async (t, edge) => { const b = await rect(`.is-cur .cv-pc:has-text("${t}")${edge ? ` [data-edge=${edge}]` : ''}`); return [b.x + (edge ? 9 : b.width / 2), b.y + (edge ? 4 : 12)]; }, home = () => page.evaluate(() => { document.querySelector('.cv-t-s').scrollTop = 9 * 52; });

  await test('週：搬到別天別的時間，十五分鐘一格；拉長下緣；靠近別人的開頭會貼齊', async () => {
    await wipe(); await show('week'); const id = await add('讀書', 0, '10:00', '11:00'), x = await add('開會', 2, '14:10', '15:00'); await page.waitForTimeout(250); await home(); await page.waitForTimeout(80);
    const p = await piece('讀書'), to = await slot('2026-12-25', 13); await drag(p, [to[0], to[1] + 12 + 5]); assert.deepEqual((await get(id)).slice(0, 2), ['2026-12-25T13:00', '2026-12-25T14:00']);
    const e = await piece('讀書', 'end'), z = await slot('2026-12-25', 14.75); await drag(e, z); assert.equal((await get(id))[1], '2026-12-25T14:45');
    const e2 = await piece('讀書', 'end'), y = await slot('2026-12-25', 14.2); await drag(e2, y); assert.equal((await get(id))[1], '2026-12-25T14:10', '貼到 14:10 開始的「開會」'); assert.ok(x);
  });
  await test('週：拖到最上面變成整天，拖回格子又有時間', async () => {
    await wipe(); const id = await add('搬家', 0, '10:00', '12:00'); await page.waitForTimeout(250); await home(); await page.waitForTimeout(80); const head = await rect('.cv-t-h'), p = await piece('搬家');
    await drag(p, [p[0], head.y + head.height - 8]); assert.deepEqual(await get(id), ['2026-12-23', '2026-12-23', true]); const c = await chip('搬家'); await drag(c, await slot('2026-12-24', 11)); assert.deepEqual(await get(id), ['2026-12-24T11:00', '2026-12-24T12:00', false]);
  });
  await test('週：在空白處拖出一段就帶著時間新增；點一下是一小時', async () => {
    await wipe(); await page.waitForTimeout(150); await home(); await page.waitForTimeout(80); const a = await slot('2026-12-22', 13), b = await slot('2026-12-22', 14.5); await drag(a, b); await page.locator('.cz-sheet, .cz-pop').last().waitFor(); assert.match((await page.locator('.cz-sheet, .cz-pop').last().innerText()).replace(/\s/g, ''), /13:00.*14:30/); await page.evaluate(() => U.closeAll()); await page.waitForTimeout(350);
    assert.equal(await page.locator('.is-cur .cv-draft').count(), 0, '取消後不留影子'); const c = await slot('2026-12-24', 15.6); await page.mouse.click(...c); await page.locator('.cz-sheet, .cz-pop').last().waitFor(); assert.match((await page.locator('.cz-sheet, .cz-pop').last().innerText()).replace(/\s/g, ''), /15:30.*16:30/); await page.evaluate(() => U.closeAll()); await page.waitForTimeout(350);
  });
  await test('把還沒排的待辦拖進來，就排進那個時間；用選單也可以', async () => {
    await wipe(); const id = await page.evaluate(() => S.create('task', { title: '寫報告', status: 'todo', estimate: 90 }).id); await page.waitForTimeout(250); await home(); const t = await rect('.cv-loose'); await drag([t.x + 120, t.y + 20], await slot('2026-12-24', 13), { steps: 14 });
    const task = await page.evaluate((i) => S.peek(i), id); assert.equal(task.plannedAt.slice(0, 16), '2026-12-24T13:00'); assert.equal(await page.locator('.is-cur .cv-pc.is-task:has-text("寫報告")').count(), 1); assert.equal(await page.locator('.cv-loose').count(), 0);
    const other = await page.evaluate(() => S.create('task', { title: '回信', status: 'todo', estimate: 15 }).id); await page.locator('.cv-loose').waitFor(); await page.getByRole('button', { name: '把「回信」排進時間' }).click(); await page.getByText('自己選時間').waitFor(); await page.locator('.cz-pop [role^=menuitem], .cz-pop button').first().click(); await page.waitForTimeout(300); const at = await page.evaluate((i) => S.peek(i).plannedAt, other); assert.match(String(at), /T\d\d:\d\d/, '選單給的空檔也排得進去');
  });
  await test('鍵盤：Alt 加方向鍵一次搬十五分鐘或一天', async () => {
    await wipe(); const id = await add('慢跑', 0, '09:00', '09:45'); await page.waitForTimeout(250); const p = page.locator('.is-cur .cv-pc:has-text("慢跑")'); await p.focus(); await page.keyboard.press('Alt+ArrowDown'); await page.waitForTimeout(250); assert.equal((await get(id))[0], '2026-12-23T09:15');
    await page.locator('.is-cur .cv-pc:has-text("慢跑")').focus(); await page.keyboard.press('Alt+ArrowRight'); await page.waitForTimeout(250); assert.deepEqual((await get(id)).slice(0, 2), ['2026-12-24T09:15', '2026-12-24T10:00']);
  });
  await test('重複的日程：拖完先問改哪幾次；取消就回到原位，只改這次就只動這次', async () => {
    await wipe(); await show('month'); const id = await add('瑜伽', -7, '19:00', '20:00', { recurrence: { freq: 'weekly', interval: 1, byWeekday: [3] } }); await page.waitForTimeout(300); const on = (d) => page.locator(`.is-cur .cv-chip:has-text("瑜伽")`).evaluateAll((l) => l.map((e) => e.style.gridColumn + e.closest('.cv-wk').querySelector('.cv-cell').dataset.date)), third = async () => { const b = await page.locator('.is-cur .cv-chip:has-text("瑜伽")').nth(1).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    const before = await on(); assert.equal(before.length, 3); await drag(await third(), await cell('2026-12-25')); await page.getByText('只有這一次').waitFor(); await page.keyboard.press('Escape'); await page.waitForTimeout(400); assert.deepEqual(await on(), before); assert.equal(await page.locator('.is-cur .is-hole').count(), 0, '取消後不留半透明的影子');
    await drag(await third(), await cell('2026-12-25')); await page.getByText('只有這一次').click(); await page.waitForTimeout(500); const after = await on(); assert.equal(after.filter((x) => before.includes(x)).length, 2); assert.ok(after.some((x) => x.startsWith('5 '))); assert.equal((await get(id))[0], '2026-12-16T19:00', '原本那一串沒有動');
  });
  await test('手機：按住再拖才會搬，快滑是捲動；拖到右邊邊緣會翻到隔天；按住不動跳出選單', async () => {
    const phone = await open({ size: 'phone', path: '/chizu/#/calendar/2026-12-23?v=day' }); phone.setDefaultTimeout(7000); await phone.waitForTimeout(500); await phone.evaluate(async () => { const [s, t, u] = await Promise.all(['core/store', 'core/time', 'core/ui'].map((p) => import(`/chizu/${p}.mjs`))); Object.assign(window, { S: s.store, T: t, U: u }); });
    const id = await phone.evaluate(() => S.create('event', { title: '練琴', timezone: 'Asia/Taipei', startAt: T.atISO('2026-12-23', '14:00'), endAt: T.atISO('2026-12-23', '15:00'), allDay: false }).id), start = () => phone.evaluate((i) => S.peek(i).startAt.slice(0, 16), id), cdp = await phone.context().newCDPSession(phone);
    const finger = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }), spot = async () => { await phone.waitForTimeout(200); await phone.evaluate(() => { document.querySelector('.cv-t-s').scrollTop = 12 * 52; }); await phone.waitForTimeout(120); const b = await phone.locator('.is-cur .cv-pc:has-text("練琴")').boundingBox(); return [b.x + b.width / 2, b.y + 20]; };
    const slide = async (from, to, wait) => { await finger('touchStart', ...from); await phone.waitForTimeout(wait); for (let i = 1; i <= 8; i++) { await finger('touchMove', from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8); await phone.waitForTimeout(16); } };
    let p = await spot(); await slide(p, [p[0], p[1] + 104], 0); await finger('touchEnd'); await phone.waitForTimeout(400); assert.equal(await start(), '2026-12-23T14:00', '快滑不搬');
    p = await spot(); await slide(p, [p[0], p[1] + 104], 420); await finger('touchEnd'); await phone.waitForTimeout(400); assert.equal(await start(), '2026-12-23T16:00');
    p = await spot(); await slide(p, [384, p[1]], 420); await phone.waitForTimeout(1000); await finger('touchEnd'); await phone.waitForTimeout(500); assert.equal(await start(), '2026-12-24T16:00', '停在右邊邊緣就到隔天');
    p = await spot(); await finger('touchStart', ...p); await phone.waitForTimeout(650); await finger('touchEnd'); await phone.waitForTimeout(400); assert.ok(await phone.locator('.cz-sheet, .cz-pop').count() > 0, '長按有選單'); assert.deepEqual(phone.errors.filter((e) => !/mascot|404/.test(e)), []); await phone.context().close();
  });
  await test('鎖住的拖不動；沒有錯誤', async () => { await wipe(); await show('week'); const id = await add('考試', 0, '09:00', '11:00', { locked: true }); await page.waitForTimeout(250); await home(); const p = await piece('考試'); await drag(p, [p[0], p[1] + 104]); assert.equal((await get(id))[0], '2026-12-23T09:00'); assert.deepEqual(page.errors.filter((e) => !/mascot|404/.test(e)), []); });
});
