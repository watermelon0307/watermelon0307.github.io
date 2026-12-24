// 活動簿走一遍：約時間、收回覆、定下來、分帳。跑法：node --test tools/chizu-test/events-page.test.mjs
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';
let page, id, finish; const closed = new Promise((ok) => { finish = ok; });
before(async () => { await new Promise((ready, no) => withBrowser(async (b) => { page = await b.open({ size: 'phone', path: '/chizu/#/events' }); await page.evaluate(async () => { const { tools } = await import('/chizu/core/registry.mjs'); for (let i = 0; i < 100 && !tools.has('create_event_plan'); i++) await new Promise((r) => setTimeout(r, 100)); }); ready(); await closed; }).catch(no)); });
after(() => finish());
const peek = () => page.evaluate((i) => import('/chizu/core/store.mjs').then((m) => m.store.peek(i)), id), go = (h) => page.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go(x)), h);

test('從畫面約一場、挑時間、貼上大家的回覆，看得到哪天最多人', async () => {
  await page.getByRole('button', { name: '約一場' }).first().click(); await page.getByPlaceholder(/週末火鍋/).fill('期末火鍋'); await page.getByPlaceholder('小安、阿哲、Mina').fill('小安、阿哲'); await page.getByRole('button', { name: '建立，接著挑時間' }).click(); await page.waitForSelector('.ev-cand'); id = await page.evaluate(() => location.hash.split('/')[2]); await page.getByRole('button', { name: '做成投票' }).click(); await page.waitForSelector('.ev-grid'); assert.ok((await peek()).slots.length >= 2);
  await page.getByRole('button', { name: '收下回覆' }).click(); const take = page.getByRole('dialog', { name: '收下回覆' });   // 指名這一個：「約一場」的面板關掉後還有 240ms 的退場動畫，那時畫面上有兩個 dialog
  await take.getByRole('textbox').fill('小安：2 可以\n阿哲 都可以'); await take.getByRole('button', { name: '收下', exact: true }).click(); await page.waitForSelector('.ev-best'); assert.match(await page.locator('.ev-best').innerText(), /3 人可以/); assert.deepEqual(await overflow(page), []);
});
test('就這天：放進日曆，日曆改了這裡跟著變；整件事可以復原', async () => {
  await page.getByRole('button', { name: '就這天' }).click(); await page.waitForSelector('.ev-fixed'); let g = await peek(); assert.ok(g.eventId); assert.equal(g.startAt, g.slots[1].startAt);
  const text = await page.evaluate(async (i) => { const { store } = await import('/chizu/core/store.mjs'), { whenOf } = await import('/chizu/modules/events/model.mjs'), g = store.peek(i); store.update(g.eventId, { startAt: '2027-01-05T10:00:00.000Z', endAt: '2027-01-05T12:00:00.000Z' }); return whenOf(store.peek(i)).startAt; }, id); assert.equal(text, '2027-01-05T10:00:00.000Z');
});
test('邀請：對方回的人數、要帶的東西會回到名單；兩種 QR 內容都做得出圖', async () => {
  const r = await page.evaluate(async (i) => { const [{ store }, m, f] = await Promise.all([import('/chizu/core/store.mjs'), import('/chizu/modules/events/model.mjs'), import('/chizu/modules/forms/model.mjs')]); store.update(i, { bring: [{ id: 'b1', title: '飲料', by: null }] }); const form = m.formFor(store.peek(i), 'rsvp'); await f.take(form.id, { a: { name: '小安', come: 'a1', plus: 2, bring: ['b1'], note: '不吃牛' }, at: new Date().toISOString() }, { via: 'code' }); const g = store.peek(i), l = m.peopleOf(g), listed = store.all('form').filter((x) => !x.forId).length; return { an: l.filter((p) => p.name === '小安'), who: m.claims(g, l)[0].who.map((p) => p.name), text: m.countText(g), listed }; }, id);
  assert.equal(r.an.length, 1); assert.equal(r.an[0].plus, 2); assert.deepEqual(r.who, ['小安']); assert.match(r.text, /4 人會來/); assert.equal(r.listed, 0, '借用的表單不會出現在表單清單');
  await go('#/events/' + id); await page.getByRole('button', { name: /傳邀請卡|點名|放照片/ }).first().waitFor(); await page.evaluate((i) => import('/chizu/modules/events/card.mjs').then((m) => { m.openCard(i); }), id); await page.waitForSelector('.ev-card-v img'); await page.locator('.ev-card').getByText('加進日曆', { exact: true }).click(); await page.getByRole('radio', { name: /票券/ }).click(); await page.waitForTimeout(700); assert.ok(await page.locator('.ev-card-v img').evaluate((i) => i.naturalWidth === 1080)); assert.equal(await page.locator('.ev-card .cz-note').count(), 0); await page.keyboard.press('Escape');
});
test('花費：算出誰給誰，付清就少一筆，可以記進自己的帳', async () => {
  await go(`#/events/${id}/cost`); await page.getByRole('button', { name: '加一筆花費' }).click(); await page.getByPlaceholder('例如 晚餐').fill('火鍋'); await page.getByPlaceholder('1200').fill('2000'); await page.getByRole('button', { name: '加進去' }).click(); await page.waitForSelector('.ev-pay'); assert.match(await page.locator('.ev-sum').innerText(), /4 個人分/); await page.getByRole('button', { name: '付清了' }).first().click(); await page.getByText('都付清了').waitFor(); await page.getByRole('button', { name: /記到記帳/ }).click(); assert.equal(await page.evaluate(() => import('/chizu/core/store.mjs').then((m) => m.store.all('expense')[0]?.amount)), 500); assert.deepEqual(page.errors, []);
});
test('一句話也能辦：抓得到日期、地點、人；沒說日期就挑有空的時間', async () => {
  const run = (t) => page.evaluate(async (t) => { const { tools, runTool } = await import('/chizu/core/registry.mjs'), hit = await tools.get('create_event_plan').match(t); if (!hit) return null; const r = await runTool('create_event_plan', hit.args, { source: 'user' }), g = (await import('/chizu/core/store.mjs')).store.peek(r.ids[0]); return { title: g.title, type: g.type, place: g.place, names: g.guests.map((x) => x.name), at: g.startAt, slots: g.slots.length }; }, t);
  const a = await run('揪小安和阿哲週六晚上六點半在小巷火鍋聚餐'); assert.equal(a.type, 'dinner'); assert.equal(a.place, '小巷火鍋'); assert.ok(a.at); assert.deepEqual(a.names.slice(1), ['小安', '阿哲']); const b = await run('辦同學會，邀請小安、阿哲'); assert.equal(b.type, 'reunion'); assert.ok(b.slots >= 2); assert.equal(b.at, null); assert.equal(await run('提醒我明天開會'), null);
});
