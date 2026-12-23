// 生活七樣每一頁都打得開：空的、有範例的、很多筆又很長的標題，手機窄螢幕不會左右超出。
import test from 'node:test';
import assert from 'node:assert/strict';
import { overflow, withBrowser } from './browser.mjs';

const OFF = () => { const real = window.fetch; window.fetch = (url, o) => (/open-meteo|openstreetmap/.test(String(url?.url || url)) ? Promise.reject(new TypeError('離線')) : real(url, o)); };
const PAGES = ['kitchen', 'kitchen/recipe', 'kitchen/week', 'kitchen/shop', 'kitchen/bought', 'wardrobe', 'wardrobe/closet', 'wardrobe/diary', 'wardrobe/pack', 'wardrobe/idle', 'wardrobe/wash', 'things', 'things/lent', 'things/warranty', 'things/move', 'garden', 'pets', 'home', 'home/bills', 'home/gear', 'home/info', 'home/guest', 'travel'];
const ready = (page) => page.waitForSelector('html[data-ready]', { state: 'attached' });
async function visit(page, list) {
  const bad = [];
  for (const p of list) { await page.evaluate((h) => import('/chizu/core/router.mjs').then((m) => m.go(h)), '#/' + p); await page.waitForFunction(() => document.querySelector('.cz-page h1, .cz-page .cz-empty') && !document.querySelector('.lf-wait'), null, { polling: 60, timeout: 8000 }).catch(() => bad.push(`${p}：沒有畫出來`)); await page.waitForTimeout(90); const wide = await overflow(page); if (wide.length) bad.push(`${p}：超出 ${wide[0]}`); if (await page.locator('text=/undefined|NaN|\\[object/').count()) bad.push(`${p}：畫面上有 undefined`); }
  return [...bad, ...page.errors.filter((e) => !/ERR_|Failed to load|範例沒有放成功 (?!kitchen|wardrobe|things|garden|pets|home|travel)/.test(e))];
}

test('什麼都沒有的時候，每一頁都有說明也不會壞', () => withBrowser(async ({ open }) => { const page = await open({ size: 'small', init: OFF }); await ready(page); assert.deepEqual(await visit(page, PAGES), []); }));

test('放了範例，每一頁和每一筆的內頁都打得開', () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'small', init: OFF }); await ready(page);
  const more = await page.evaluate(async () => { await (await import('/chizu/core/samples.mjs')).addSamples(); const { store } = await import('/chizu/core/store.mjs'), out = [], seen = new Map(); for (const r of store.all('record')) { const h = r.home; if (!/^#\/(kitchen|wardrobe|things|garden|pets|home|travel)/.test(h || '')) continue; const n = seen.get(h) || 0; if (n >= 2) continue; seen.set(h, n + 1); out.push(`${h.slice(2)}/${r.id}`); } const t = store.all('record').find((r) => r.home === '#/travel' && r.props?.start); return [...out, ...['pool', 'tickets', 'pack', 'spend', 'ready', 'memory'].map((x) => `travel/${t.id}/${x}`)]; });
  assert.ok(more.length > 14, '內頁太少：' + more.length); assert.deepEqual(await visit(page, [...PAGES, ...more]), []);
}));

test('每一種都有一百多筆、標題很長，也不會超出畫面或卡住', () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'small', init: OFF }); await ready(page); const ids = await page.evaluate(async () => {
    const at = (p) => import(`/chizu/modules/${p}/data.mjs`), long = '一個非常非常長而且中間完全沒有空白也沒有標點的名稱SuperLongEnglishWordWithoutAnyBreakPoint', { store } = await import('/chizu/core/store.mjs'), [k, t, g, h, v] = await Promise.all(['kitchen', 'things', 'garden', 'home', 'travel'].map(at));
    return store.tx('很多', () => { const place = t.ensurePlace('儲藏室'), pid = place?.id || place; for (let i = 0; i < 120; i++) { k.foods.add({ title: i % 9 ? '食物' + i : long + i, qty: 1 + (i % 4), place: ['cold', 'frozen', 'dry'][i % 3], expire: `2027-0${1 + (i % 8)}-11` }); t.things.add({ title: i % 9 ? '東西' + i : long + i, qty: 1, placeId: pid }); if (i < 40) { g.plants.add({ title: i % 9 ? '植物' + i : long, species: 'pothos', place: '陽台', log: [], since: '2026-01-01' }); h.addChore({ title: i % 9 ? '家事' + i : long + i, every: 7, who: ['我', '一個名字很長的室友'] }); } } const trip = v.addTrip({ title: long, start: '2027-03-01', end: '2027-03-20', spots: [{ name: '京都', lat: 35, lng: 135.7, iso: 'JP' }] }); for (let i = 0; i < 30; i++) v.saveStop(trip.id, null, { title: i % 5 ? '地點' + i : long, date: '2027-03-01', at: i % 2 ? `${String(8 + (i % 12)).padStart(2, '0')}:00` : null, note: long, spot: { name: 'x', lat: 35 + i / 90, lng: 135.7 + (i % 7) / 60 } }); return { trip: trip.id, pid }; });
  });
  assert.deepEqual(await visit(page, ['kitchen', 'things', 'things/at/' + ids.pid, 'garden', 'home', 'travel', 'travel/' + ids.trip, 'travel/' + ids.trip + '/memory']), []);
}));
