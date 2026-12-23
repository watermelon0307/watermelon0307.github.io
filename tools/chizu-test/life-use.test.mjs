// 生活七樣最常做的事，用手指走一遍：加食物、做家事、開一本旅行排一天、找位置、勾行李。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const go = async (page, h) => { await page.waitForSelector('html[data-ready]', { state: 'attached' }); await page.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go(x)), h); };
const daily = (url) => { const u = new URL(url), a = u.searchParams.get('start_date') || '2027-03-01', n = 5, time = Array.from({ length: n }, (_, i) => new Date(Date.parse(a) + i * 864e5).toISOString().slice(0, 10)); return { daily: { time, weather_code: time.map((_, i) => (i === 1 ? 63 : 0)), temperature_2m_max: time.map(() => 14), temperature_2m_min: time.map(() => 5), precipitation_probability_max: time.map((_, i) => (i === 1 ? 80 : 5)), precipitation_sum: time.map((_, i) => (i === 1 ? 9 : 0)) } }; };
async function fake(page) {
  const seen = []; seen.sky = 0; await page.route(/open-meteo\.com/, (r) => { seen.sky++; r.fulfill({ json: daily(r.request().url()), headers: { 'access-control-allow-origin': '*' } }); });
  await page.route(/nominatim\.openstreetmap\.org/, (r) => { seen.push(r.request().url()); r.fulfill({ json: [{ name: '清水寺', display_name: '清水寺, 東山區, 京都市, 日本', lat: '34.99466', lon: '135.78466' }, { name: '清水寺', display_name: '清水寺, 安來市, 島根縣', lat: '35.38', lon: '133.27' }], headers: { 'access-control-allow-origin': '*' } }); }); return seen;
}

test('廚房：打一行字就放進冰箱，用掉一個可以復原', () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone' }); await go(page, '#/kitchen'); const box = page.getByLabel('加東西到冰箱'); await box.first().waitFor(); await box.first().fill('牛奶 2 瓶 雞蛋 10 顆'); await box.first().press('Enter');
  const left = () => page.evaluate(async () => (await import('/chizu/modules/kitchen/data.mjs')).shelf().map((f) => [f.title, f.qty])); await page.waitForFunction(() => import('/chizu/modules/kitchen/data.mjs').then((m) => m.shelf().length === 2), null, { polling: 100 }).catch(() => {}); assert.deepEqual((await left()).sort(), [['牛奶', 2], ['雞蛋', 10]].sort());
  await page.getByRole('button', { name: /牛奶.*(?:用掉|少一)|用掉.*牛奶/ }).first().click(); await page.waitForTimeout(250); assert.equal((await left()).find((x) => x[0] === '牛奶')[1], 1); await page.getByRole('button', { name: '復原' }).last().click(); await page.waitForTimeout(250); assert.equal((await left()).find((x) => x[0] === '牛奶')[1], 2); assert.deepEqual(page.errors, []);
}));

test('家：加一件家事，做完點一下換人，復原就回來', () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone' }); await go(page, '#/home'); await page.evaluate(() => import('/chizu/core/settings.mjs').then((m) => m.settings.set('home.people', ['我', '小安']))); await page.evaluate(() => import('/chizu/modules/home/forms.mjs').then((m) => { m.openChore(); }));
  await page.getByPlaceholder('每兩週洗廁所').fill('每三天吸地'); for (const n of ['我', '小安']) await page.locator('.cz-sheet, .cz-dlg, [role=dialog]').getByRole('button', { name: n, exact: true }).click(); await page.getByRole('button', { name: '加進來' }).click(); const dial = page.getByRole('button', { name: /^吸地.*點一下就是做好了/ }); await dial.waitFor();
  const c = () => page.evaluate(async () => { const x = (await import('/chizu/modules/home/data.mjs')).chores.all()[0]; return [x.title, x.every, x.turn || 0, (x.log || []).length]; }); assert.deepEqual(await c(), ['吸地', 3, 0, 0]); await dial.click(); await page.waitForTimeout(300); assert.deepEqual(await c(), ['吸地', 3, 1, 1]); await page.getByRole('button', { name: '復原' }).last().click(); await page.waitForTimeout(300); assert.deepEqual(await c(), ['吸地', 3, 0, 0]); assert.deepEqual(page.errors, []);
}));

test('旅行：開一本、排一天、上網找位置、勾行李', () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone' }), seen = await fake(page); await go(page, '#/travel'); await page.getByRole('button', { name: '開一本' }).first().click(); await page.getByLabel('去哪裡').last().fill('京都'); await page.locator('.tv-found button', { hasText: '日本' }).first().click(); await page.getByRole('dialog').getByRole('button', { name: '開一本' }).click(); await page.waitForFunction(() => /#\/travel\/.+/.test(location.hash) || document.querySelector('.tv-days'), null, { polling: 100 });
  const id = await page.evaluate(async () => { const d = await import('/chizu/modules/travel/data.mjs'), t = d.trips.all()[0]; d.saveTrip(t.id, { start: '2027-03-01', end: '2027-03-05' }); await d.autoPack(t.id); return t.id; }); await go(page, `#/travel/${id}/2027-03-02`); const quick = page.getByLabel('加一個地方'); await quick.fill('10:00 清水寺'); await quick.press('Enter'); await page.locator('.tv-stop').waitFor(); assert.equal((await page.locator('.tv-stop time').innerText()).trim(), '10:00');
  assert.equal(await page.evaluate(async () => { const e = (await import('/chizu/core/store.mjs')).store.all('event').find((x) => x.title === '清水寺'); return Date.parse(e.startAt); }), Date.parse('2027-03-02T10:00:00+09:00')); assert.equal(seen.length, 0, '還沒按「找」就送出去了'); assert.equal(seen.sky, 0, '還沒答應就去查天氣了');
  await page.getByRole('button', { name: '看這幾天的天氣' }).click(); await page.locator('.tv-days em', { hasText: '14°' }).first().waitFor(); assert.ok(seen.sky > 0); await page.evaluate(async (i) => (await import('/chizu/modules/travel/data.mjs')).autoPack(i), id);
  await page.locator('.tv-what').first().click(); await page.getByRole('button', { name: '放到地圖上' }).click(); await page.getByRole('button', { name: '找', exact: true }).click(); await page.getByText('東山區、京都市、日本').click(); await page.getByRole('button', { name: '就是這裡' }).click(); await page.getByRole('button', { name: '儲存' }).click(); await page.locator('.tv-day .tv-pin').waitFor(); assert.equal(seen.length, 1); assert.ok(!/2027|開一本|10%3A00/.test(seen[0]), '多送了東西：' + seen[0]);
  await go(page, `#/travel/${id}/pack`); const item = page.getByRole('checkbox', { name: '護照', exact: true }); await item.click(); await page.waitForTimeout(200); assert.equal(await item.getAttribute('aria-checked'), 'true'); assert.match(await page.locator('.tv-pack-top').innerText(), /5～14°/); assert.ok(await page.getByRole('checkbox', { name: '雨傘' }).count(), '會下雨要帶傘'); assert.deepEqual(page.errors.filter((e) => !/ERR_/.test(e)), []);
}));
