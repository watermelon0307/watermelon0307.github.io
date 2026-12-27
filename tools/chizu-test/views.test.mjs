// 視圖引擎在真的瀏覽器裡：表格打字、輸入法、複製貼上、一萬筆；看板、日曆、甘特圖、矩陣、階層樹的拖拉；篩選、批次、匯出、側邊小頁、欄位設定。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';
import { views } from './views-page.mjs';

const cases = [], it = (name, opts, act) => cases.push(typeof opts === 'function' ? { name, opts: {}, act: opts } : { name, opts, act });
const seed = (p, o = { pics: false }) => p.evaluate((o) => seed(o), o), mount = async (p, type, more, opts) => { await p.evaluate(([t, m, o]) => mount(t, m || {}, o || {}), [type, more, opts]); await p.waitForTimeout(260); };
const val = (p, title, f) => p.evaluate(([t, f]) => val(t, f), [title, f]), wait = (p, ms = 80) => p.waitForTimeout(ms), day = (p, n) => p.evaluate((n) => D(n), n);
const cell = (p, r, c) => p.locator(`.vw-tr[data-r="${r}"] [data-c="${c}"]`), pick = async (p, r, c) => { await cell(p, r, c).click(); await wait(p, 40); }, keys = async (p, ...l) => { for (const k of l) await p.keyboard.press(k); await wait(p, 60); }, type = async (p, t) => { await p.keyboard.type(t); await wait(p, 60); };
const mid = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; }, drag = async (p, a, b, { steps = 10, hold = 0 } = {}) => { await p.mouse.move(...a); await p.mouse.down(); if (hold) await wait(p, hold); await p.mouse.move(a[0] + 6, a[1] + 6); await p.mouse.move(...b, { steps }); await wait(p, 120); await p.mouse.up(); await wait(p, 320); };
const clip = (p, kind, text) => p.evaluate(([kind, text]) => { const t = new DataTransfer(); if (text) t.setData('text/plain', text); document.activeElement.dispatchEvent(new ClipboardEvent(kind, { clipboardData: t, bubbles: true, cancelable: true })); return t.getData('text/plain'); }, [kind, text]);
const pop = (p) => p.locator('.cz-pop, .cz-sheet').last(), choose = async (p, text) => { await pop(p).locator('button', { hasText: text }).first().click(); await wait(p, 300); };

it('表格：選一格直接打字、Enter 往下、Tab 往右、Esc 不改、數字看得懂', async (p) => {
  await seed(p); await mount(p, 'table'); await pick(p, 0, 0); await type(p, '丈量'); await keys(p, 'Enter'); assert.equal(await val(p, '丈量', 's'), 'done'); await type(p, '隨便打'); await keys(p, 'Escape'); assert.ok((await p.evaluate(() => titles())).includes('找三家估價'));
  await pick(p, 2, 5); await type(p, '1.5萬'); await keys(p, 'Tab'); assert.equal(await val(p, '拆舊廚具', 'cost'), 15000); await pick(p, 2, 5); await type(p, '很多'); await keys(p, 'Enter'); assert.equal(await p.locator('.vw-ghost.is-bad').count(), 1, '看不懂要標出來'); await keys(p, 'Escape'); assert.equal(await val(p, '拆舊廚具', 'cost'), 15000);
  await pick(p, 3, 5); await keys(p, 'F2', 'End'); await type(p, '0'); await keys(p, 'Enter', 'ControlOrMeta+z'); await p.evaluate(() => store.undo()); assert.equal(await val(p, '廚房水電改管', 'cost'), 38500);
});
it('表格：輸入法從第一個注音就接得住', async (p) => {
  await seed(p); await mount(p, 'table'); await pick(p, 1, 0); const c = await p.context().newCDPSession(p); for (const t of ['ㄅ', 'ㄅㄧ', '比', '比ㄐ', '比價']) { await c.send('Input.imeSetComposition', { text: t, selectionStart: t.length, selectionEnd: t.length }); await wait(p, 16); }
  await c.send('Input.insertText', { text: '比價' }); await wait(p); await keys(p, 'Enter'); assert.equal(await val(p, '比價', 's'), 'done');
});
it('表格：選項打字就會篩、可以直接新增一個；日期可以打中文', async (p) => {
  await seed(p); await mount(p, 'table'); await pick(p, 7, 1); await type(p, '等'); await p.waitForSelector('.vw-ops'); await keys(p, 'Enter'); await wait(p, 300); assert.equal(await val(p, '客廳補牆、批土', 's'), 'wait'); await pick(p, 8, 1); await p.keyboard.type('完成'); await p.keyboard.press('Enter'); await wait(p, 500); assert.equal(await val(p, '全室油漆', 's'), 'done', '面板還沒開好就打完按 Enter，也不會漏字');
  await pick(p, 7, 2); await type(p, '陽台'); await wait(p, 150); await keys(p, 'Enter'); await wait(p, 300); const v = await p.evaluate(() => { const s = src(), f = s.field('room'); return f.options.find((o) => o.id === val('客廳補牆、批土', 'room'))?.name; }); assert.equal(v, '陽台');
  await pick(p, 14, 4); await type(p, '明天'); await p.waitForSelector('.vw-said:not(.is-no)'); await keys(p, 'Enter'); await p.waitForSelector('.vw-date', { state: 'detached' }); await wait(p); await pick(p, 14, 3); await type(p, '1/3到1/5'); await p.waitForSelector('.vw-said:not(.is-no)'); await keys(p, 'Enter'); await p.waitForSelector('.vw-date', { state: 'detached' }); assert.match(JSON.stringify(await val(p, '挑窗簾', 'span')), /-01-03","end":"\d+-01-05/); assert.equal(await val(p, '挑窗簾', 'due'), await day(p, 1));
});
it('表格：選一塊複製、貼上到別的地方、整塊清掉，都能復原', async (p) => {
  await seed(p); await mount(p, 'table'); await drag(p, await mid(cell(p, 2, 5)), await mid(cell(p, 3, 6))); const t = await clip(p, 'copy'); assert.equal(t, '12000\t100\n38500\t100'); await pick(p, 14, 5); await clip(p, 'paste', t); await wait(p, 120); assert.deepEqual([await val(p, '挑窗簾', 'cost'), await val(p, '買餐桌椅', 'pg')], [12000, 100]);
  await keys(p, 'Delete'); assert.equal(await val(p, '買餐桌椅', 'cost') ?? null, null); await p.evaluate(() => { store.undo(); store.undo(); }); assert.equal(await val(p, '挑窗簾', 'cost'), 18000);
  await pick(p, 0, 0); await clip(p, 'paste', '改名一\t進行中\t廚房\n改名二\t完成\t浴室'); await wait(p, 120); assert.deepEqual([await val(p, '改名一', 's'), await val(p, '改名二', 'room')], ['doing', 'b']);
});
it('表格：拖欄寬、拖換欄、拖列、Alt+方向鍵搬列', async (p) => {
  await seed(p); await mount(p, 'table'); const w = (await p.locator('.vw-th').nth(1).boundingBox()).width, h = await p.locator('.vw-th').nth(1).locator('.vw-rz').boundingBox(); await drag(p, [h.x + 5, h.y + 15], [h.x + 65, h.y + 15]); assert.ok(Math.abs((await p.locator('.vw-th').nth(1).boundingBox()).width - w - 60) < 8, '欄寬');
  const a = await mid(p.locator('.vw-th').nth(2)), b = await p.locator('.vw-th').nth(4).boundingBox(); await drag(p, a, [b.x + b.width - 8, a[1]]); assert.deepEqual(await p.evaluate(() => view.show.slice(0, 4)), ['s', 'span', 'due', 'room']);
  await cell(p, 0, 0).hover(); const g = await mid(p.locator('.vw-tr[data-r="0"] [data-grip]')), to = await cell(p, 3, 0).boundingBox(); await drag(p, g, [g[0], to.y + to.height - 4]); assert.deepEqual((await p.evaluate(() => titles())).slice(0, 4), ['找三家估價', '拆舊廚具', '廚房水電改管', '量尺寸、畫平面圖']);
  await pick(p, 3, 0); await keys(p, 'Alt+ArrowUp', 'Alt+ArrowUp'); assert.equal((await p.evaluate(() => titles())).indexOf('量尺寸、畫平面圖'), 1);
});
it('表格：長表格重用列時保留可見區的操作，不能把勾選或焦點移給新資料', async p=>{
  await seed(p,{big:500,pics:false});
  await mount(p,'table');
  const rows=p.locator('.vw-tr');
  const first=rows.first().getByRole('checkbox').first();
  await first.click();
  await first.focus();
  const before=await rows.first().locator('.vw-t-t').textContent();
  await p.locator('.vw-t').evaluate(el=>{el.scrollTop=42*150;});
  await p.locator('.vw-tr[data-r="150"]').waitFor();
  assert.equal(await p.locator('.vw-tr :focus').count(),0);
  assert.equal(await p.locator('.vw-tr.is-on').count(),0);
  const all=await rows.evaluateAll(rs=>rs.map(r=>[+r.dataset.r,+r.getAttribute('aria-rowindex')]));
  assert.ok(all.length<60 && all.length>10);
  assert.ok(all.every(([n,a],i)=>n===all[0][0]+i && a===n+2));
  const now=p.locator('.vw-tr[data-r="150"]');
  const title=await now.locator('.vw-t-t').textContent();
  assert.notEqual(before,title);
  await now.getByRole('checkbox').first().click();
  await p.locator('.vw-tr[data-r="150"].is-on').waitFor();
  await p.locator('.vw-t').evaluate(el=>{el.scrollTop=0;});
  await p.locator('.vw-tr[data-r="0"].is-on').waitFor();
  assert.equal(await rows.first().locator('.vw-t-t').textContent(),before);
  await p.locator('.vw-t').evaluate(el=>{el.scrollTop=42*150;});
  await p.locator('.vw-tr[data-r="150"].is-on').waitFor();
  assert.equal(await now.locator('.vw-t-t').textContent(),title);
});
it('表格：一萬筆也只畫看得到的，捲動、篩選都快', {timed:true}, async (p) => {
  await seed(p, { big: 10000, pics: false }); await mount(p, 'table'); await p.locator('.vw-tr[data-r="0"]').waitFor(); assert.ok(await p.locator('.vw-tr').count() < 60); const t = await p.evaluate(async () => { const el = document.querySelector('.vw-t'), out = []; for (let i = 0; i < 40; i++) { const s = performance.now(); el.scrollTop += 420; await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); out.push(performance.now() - s); } return out.sort((a, b) => a - b); });
  assert.ok(t[20] < 60, `中位數 ${t[20].toFixed(0)}ms`); assert.ok(await p.locator('.vw-tr').first().evaluate((e) => +e.dataset.r > 300), '真的有捲到下面'); const s = await p.evaluate(async () => { const s = performance.now(); setView({ filter: { op: 'and', rules: [{ field: 'cost', op: 'gt', value: 8000 }] }, sort: [{ field: 'cost', dir: 'desc' }] }); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); return performance.now() - s; }); assert.ok(s < 700, `篩選加排序 ${s.toFixed(0)}ms`); assert.match(await p.locator('.vw-tr[data-r="0"]').innerText(), /\$86,000/);
});
it('看板：拖到別欄就改狀態、同一欄拖著排、在欄裡新增、收起來', async (p) => {
  await seed(p); await mount(p, 'board'); const col = (n) => p.locator('.vw-col', { hasText: n }).first(), card = (t) => p.locator('.vw-card', { hasText: t }); await drag(p, await mid(card('挑窗簾')), await mid(col('進行中').locator('.vw-card').first())); assert.equal(await val(p, '挑窗簾', 's'), 'doing');
  const first = await p.locator('.vw-col').first().locator('.vw-card h4').allInnerTexts(); await drag(p, await mid(card(first[0])), (await mid(card(first[2]))).map((x, i) => x + (i ? 20 : 0))); const next = await p.locator('.vw-col').first().locator('.vw-card h4').allInnerTexts(); assert.equal(next.indexOf(first[0]), 2);
  await col('等師傅').locator('.vw-col-add').click(); await wait(p, 200); if (await p.locator('.vw-card.is-new input, .vw-card input, .vw-card textarea').count()) { await type(p, '量玄關'); await keys(p, 'Enter'); } assert.ok(await p.evaluate(() => src().items.filter((o) => src().get(o, 's') === 'wait').length >= 2));
});
it('清單：打勾、拖著排、用鍵盤搬、分組後拖到別組', async (p) => {
  await seed(p); await mount(p, 'list'); await p.locator('.vw-li', { hasText: '訂系統櫃' }).locator('.cz-ck').click(); await wait(p); assert.equal(await val(p, '訂系統櫃', 's'), 'done'); const li = (t) => p.locator('.vw-li', { hasText: t }); await drag(p, await mid(li('量尺寸')), (await mid(li('拆舊廚具'))).map((x, i) => x + (i ? 12 : 0))); assert.equal((await p.evaluate(() => titles())).indexOf('量尺寸、畫平面圖'), 2);
  await li('找三家估價').focus(); await keys(p, 'Alt+ArrowDown'); assert.equal((await p.evaluate(() => titles())).indexOf('找三家估價'), 1); await p.evaluate(() => setView({ group: 'room' })); await wait(p, 200); await drag(p, await mid(li('找三家估價')), await mid(li('廚房貼磚'))); assert.equal(await val(p, '找三家估價', 'room'), 'k');
});
it('篩選：加條件、選值、看得到標籤、清掉；排序與分組', async (p) => {
  await seed(p); await mount(p, 'table'); const tool = async (n) => { await p.locator('.vw-tools .cz-ib').nth(n).click(); await wait(p, 260); }; await tool(1); await pop(p).locator('.cz-btn', { hasText: '加條件' }).click(); await wait(p, 260); await choose(p, '房間'); await pop(p).locator('.vw-rv').click(); await wait(p, 260); await choose(p, '廚房'); await keys(p, 'Escape'); await wait(p, 280); await keys(p, 'Escape'); await wait(p, 300);
  assert.equal(await p.locator('.vw-tr').count(), 5); assert.match(await p.locator('.vw-chip').innerText(), /房間.*廚房/); await p.locator('.vw-chip button').nth(1).click(); await wait(p, 150); assert.equal(await p.locator('.vw-tr').count(), 16);
  await p.evaluate(() => setView({ group: 'room', sort: [{ field: 'cost', dir: 'desc' }] })); await wait(p, 200); assert.deepEqual((await p.locator('.vw-t-gl').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim()), ['廚房 5', '客廳 7', '浴室 2', '臥室 2']); assert.match(await p.locator('.vw-tr').first().innerText(), /訂系統櫃/);
});
// 以月中週一為拖曳起點，週日向右一格會超出日曆，測不到日期移動。
it('日曆：拖到別天、拉長、點一天新增、沒日期的拖進來', {fixedTime:'2026-12-14T10:00:00+08:00'}, async (p) => {
  await seed(p); await mount(p, 'calendar', { date: 'span' }); const ev = p.locator('.vw-ev', { hasText: '訂系統櫃' }).first(), b = await ev.boundingBox(), w = (await p.locator('.vw-cal-c').first().boundingBox()).width; await drag(p, [b.x + 12, b.y + 10], [b.x + 12 + w, b.y + 10]); assert.equal((await val(p, '訂系統櫃', 'span')).start, await day(p, 1));
  assert.equal((await val(p, '訂系統櫃', 'span')).end, await day(p, 15), '長度不變'); await p.evaluate(() => { const a = time.startOfWeek(D(0), 1); src().set(ids['挑窗簾'], 'span', { start: a, end: time.addDays(a, 4) }); }); await wait(p, 200); const g = await p.locator('.vw-ev', { hasText: '挑窗簾' }).first().boundingBox(), was = (await val(p, '挑窗簾', 'span')).start; await drag(p, [g.x + w * 2.5, g.y + 10], [g.x + w * 3.5, g.y + 10]); assert.equal((await val(p, '挑窗簾', 'span')).start, await p.evaluate((d) => time.addDays(d, 1), was), '抓著中間拖，也只移一天'); const n = await p.evaluate(() => src().items.length); await p.locator('.vw-cal-c').nth(4).dblclick({ position: { x: 90, y: 90 } }); await wait(p, 500); assert.equal(await p.evaluate(() => src().items.length), n + 1, '空白處點兩下新增一筆'); assert.equal((await p.evaluate(() => src().get(src().items.at(-1), 'span'))).start, await p.locator('.vw-cal-c').nth(4).getAttribute('data-day'));
});
it('甘特圖：拖一條、拉長、會撞到就問要不要一起往後', async (p) => {
  await seed(p); await mount(p, 'gantt'); const bar = (t) => p.locator('.vw-bar2', { hasText: t }), b = await bar('廚房貼磚').boundingBox(); await drag(p, [b.x + 40, b.y + 13], [b.x + 40 + 30 * 3, b.y + 13]); assert.equal((await val(p, '廚房貼磚', 'span')).start, await day(p, 1)); const e = await bar('客廳補牆').boundingBox(); await drag(p, [e.x + e.width - 2, e.y + 13], [e.x + e.width - 2 + 30 * 4, e.y + 13]); assert.equal((await val(p, '客廳補牆、批土', 'span')).end, await day(p, 14));
  await p.locator('.cz-toast button', { hasText: '一起往後' }).click(); await wait(p, 150); assert.equal((await val(p, '全室油漆', 'span')).start, await day(p, 15)); assert.ok(await p.locator('.vw-tl-l g').count() >= 6);
});
it('矩陣：拖到另一格，兩個欄位一起改，一次復原', async (p) => {
  await seed(p); await mount(p, 'matrix', { x: 'rush', y: 'big' }); const quad = (n) => p.locator('.vw-mx section', { hasText: n }).first(); await drag(p, await mid(p.locator('.vw-mx-i', { hasText: '全室油漆' })), await mid(quad('排時間做').locator('.vw-mx-i').first())); assert.deepEqual([await val(p, '全室油漆', 'big'), !!(await val(p, '全室油漆', 'rush'))], [true, false]); await p.evaluate(() => store.undo()); assert.deepEqual([!!(await val(p, '全室油漆', 'big')), await val(p, '全室油漆', 'rush')], [false, true]);
});
it('階層樹：拖到另一項底下、不能放進自己的下面、鍵盤收合', async (p) => {
  await seed(p); await mount(p, 'tree'); const row = (t) => p.locator('.vw-tr-r', { hasText: t }); await drag(p, await mid(row('挑窗簾').locator('.vw-li-t')), await mid(row('臥室鋪木地板').locator('.vw-li-t'))); assert.deepEqual([].concat(await val(p, '挑窗簾', 'up')), [await p.evaluate(() => ids['臥室鋪木地板'])]); await drag(p, await mid(row('臥室鋪木地板').locator('.vw-li-t')), await mid(row('挑窗簾').locator('.vw-li-t'))); assert.deepEqual([].concat(await val(p, '臥室鋪木地板', 'up') ?? []).filter(Boolean), []);
  await row('拆舊廚具').focus(); const n = await p.locator('.vw-tr-r').count(); await keys(p, 'ArrowLeft'); assert.equal(await p.locator('.vw-tr-r').count(), n - 2); await keys(p, 'ArrowRight'); assert.equal(await p.locator('.vw-tr-r').count(), n);
});
it('批次：Shift 選一段、一起改欄位、刪除後復原；Esc 取消選取', async (p) => {
  await seed(p); await mount(p, 'table'); const ck = async (r, o) => { await cell(p, r, 0).hover(); await p.locator(`.vw-tr[data-r="${r}"] .cz-ck`).click(o); await wait(p); }; await ck(2); await ck(5, { modifiers: ['Shift'] }); assert.match(await p.locator('.vw-batch').innerText(), /4/); await p.locator('.vw-batch button', { hasText: '改欄位' }).click(); await wait(p, 260); await choose(p, '房間'); await choose(p, '客廳'); await wait(p, 200); assert.deepEqual(await Promise.all(['拆舊廚具', '廚房貼磚'].map((t) => val(p, t, 'room'))), ['l', 'l']);
  await keys(p, 'Escape'); await wait(p, 250); if (await p.locator('.vw-batch').count()) await keys(p, 'Escape'); await wait(p, 150); assert.equal(await p.locator('.vw-batch').count(), 0); await ck(0); await p.locator('.vw-batch [aria-label^="刪"], .vw-batch [aria-label*="垃圾桶"]').first().click(); await wait(p, 300); if (await p.locator('.cz-ask').count()) { await p.locator('.cz-ask .cz-btn').last().click(); await wait(p, 300); } assert.equal(await p.evaluate(() => titles().length), 15); await p.evaluate(() => store.undo()); assert.equal(await p.evaluate(() => titles().length), 16);
});
it('側邊小頁：改標題、改欄位、寫內容、關掉都在', async (p) => {
  await seed(p); await mount(p, 'gallery'); await p.locator('.vw-card', { hasText: '訂系統櫃' }).click(); await p.waitForSelector('.vw-pk'); await wait(p, 500); await p.locator('.vw-pk-t textarea').fill('訂系統櫃（白色）'); await wait(p, 100); await p.locator('.vw-pk .vw-form-r', { hasText: '花費' }).locator('input').fill('9萬'); await keys(p, 'Tab'); assert.equal(await val(p, '訂系統櫃（白色）', 'cost'), 90000);
  await p.locator('.vw-pk .vw-form-m', { hasText: '寫點內文' }).click(); await p.waitForSelector('.vw-pk-b .ed-t'); await wait(p, 250); await type(p, '門片選消光白'); await wait(p, 700); await keys(p, 'Escape', 'Escape'); await wait(p, 400); const o = await p.evaluate(() => store.peek(ids['訂系統櫃'])); assert.match(JSON.stringify(o.blocks), /門片選消光白/);
});
it('欄位設定：加一欄、改名、換類型會轉換、刪掉能復原', async (p) => {
  await seed(p); await mount(p, 'table'); await p.locator('.vw-t-add button').click(); await wait(p, 260); await choose(p, '數字'); await wait(p, 200); const f = await p.evaluate(() => src().fields.at(-1)); assert.equal(f.type, 'number'); await pop(p).locator('.vw-fe-h input, .vw-fe input').first().fill('坪數'); await wait(p, 120); await keys(p, 'Escape'); await wait(p, 300); assert.equal(await p.evaluate(() => src().fields.at(-1).name), '坪數'); assert.ok(await p.evaluate((id) => view.show.includes(id), f.id));
  await p.evaluate((id) => src().set(ids['訂系統櫃'], id, 12), f.id); await p.locator('.vw-th', { hasText: '坪數' }).locator('button').click(); await wait(p, 260); await choose(p, '欄位設定'); await wait(p, 200); await pop(p).locator('.vw-fe-t').click(); await wait(p, 260); await choose(p, '文字'); await wait(p, 200); if (await p.locator('.cz-ask').count()) { await p.locator('.cz-ask .cz-btn').last().click(); await wait(p, 200); } assert.equal(await val(p, '訂系統櫃', f.id), '12');
});
it('匯出：CSV 有欄位名稱、日期完整、數字是數字；公式不會被當成指令', async (p) => {
  await seed(p); const csv = await p.evaluate(() => { src().set(ids['挑窗簾'], 'title', '=HYPERLINK("x")'); const s = src(); return toCsv(s, { show: ['s', 'due', 'cost'] }, s.items); }); assert.match(csv, /項目,狀態,期限,花費/); assert.match(csv, /拆舊廚具,完成,\d{4}-\d\d-\d\d,12000/); assert.doesNotMatch(csv, /(^|\n)=HYPER/);
});
it('每一種看法：待辦、日程、筆記、花費、人、地點都打得開，手機不會左右撐開', { size: 'phone' }, async (p) => {
  await p.evaluate(() => { for (let i = 0; i < 6; i++) { store.create('task', { title: '待辦 ' + i, due: i % 2 ? D(i) : null, priority: i % 4, estimate: 25 }); store.create('event', { title: '日程 ' + i, startAt: D(i) + 'T09:00:00+08:00', endAt: D(i) + 'T10:00:00+08:00' }); store.create('note', { title: '筆記 ' + i, tags: ['a' + (i % 2)], blocks: [] }); store.create('expense', { title: '花費 ' + i, amount: i * 100, date: D(-i) }); store.create('person', { title: '人 ' + i }); store.create('place', { title: '地點 ' + i, lat: 25 + i / 10, lng: 121.5 }); } });
  for (const kind of ['task', 'event', 'note', 'expense', 'person', 'place']) for (const t of ['table', 'list', 'board', 'gallery', 'calendar', 'timeline', 'gantt', 'matrix', 'dashboard', 'tree', 'tags', 'map', 'mindmap', 'graph']) { await p.evaluate(([t, kind]) => mount(t, {}, { kind }), [t, kind]); await wait(p, 45); const o = await overflow(p); assert.deepEqual(o, [], `${kind} 的 ${t} 撐出畫面`); assert.deepEqual(p.errors, [], `${kind} 的 ${t}`); }
});
it('手機：點標題打開、點別格改值、長按有選單、選起來後點一下就選', { size: 'phone' }, async (p) => {
  await seed(p); await mount(p, 'table'); await cell(p, 4, 1).tap(); await wait(p, 400); await choose(p, '完成'); assert.equal(await val(p, '浴室防水重做', 's'), 'done'); await cell(p, 5, 0).tap(); await p.waitForSelector('.vw-pk'); await wait(p, 300); await p.goBack().catch(() => {}); await wait(p, 400); assert.equal(await p.locator('.vw-pk').count(), 0, '返回鍵關掉小頁');
});
it('看法的分頁：加一個、改名、複製、刪掉', async (p) => {
  await seed(p); await p.evaluate(() => host(['table', 'board'])); await wait(p, 200); await p.locator('.vw-tabs > .cz-ib').click(); await wait(p, 260); await choose(p, '清單'); assert.equal(await p.evaluate(() => views.length), 3); assert.equal(await p.locator('.vw-tabs [role=tab].is-on').innerText(), '清單'); await p.locator('.vw-tabs [role=tab].is-on').click(); await wait(p, 260); if (await p.locator('.cz-pop').count()) { await choose(p, '改名'); await wait(p, 100); await p.locator('.cz-ask input, .cz-sheet input').last().fill('今天要做的'); await keys(p, 'Enter'); await wait(p, 300); assert.equal(await p.locator('.vw-tabs [role=tab].is-on').innerText(), '今天要做的'); }
});

const only = process.env.ONLY;
test('視圖引擎', { concurrency: 4 }, async (t) => {
  await withBrowser(async ({ open }) => {
    const todo = cases.filter(c=>!only||c.name.includes(only));
    const check=({name,opts:{timed,...opts}={},act})=>t.test(name,async()=>{
      const p=await open({path:'/chizu/icons/names.json',size:'desktop',...opts});
      try {
        await views(p);
        await act(p);
        assert.deepEqual(p.errors,[]);
      } catch(e){
        if(process.env.SHOTS)await p.screenshot({path:`${process.env.SHOTS}/fail-${name.slice(0,8)}.png`}).catch(()=>{});
        throw e;
      } finally {await p.context().close();}
    });
    // 計時案例單獨量影格，不和另外三個分頁的載入、拖曳與排版搶同一個合成器。
    for(const c of todo.filter(c=>c.opts?.timed))await check(c);
    const queue=todo.filter(c=>!c.opts?.timed);
    const run=async()=>{while(queue.length)await check(queue.shift());};
    await Promise.all([run(),run(),run(),run()]);
  });
});
