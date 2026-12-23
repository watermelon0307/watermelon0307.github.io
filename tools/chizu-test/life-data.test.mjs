// 生活七樣和其他模組的連動：刪掉位置東西還在、日程改了行程跟著、Wi-Fi 密碼不進資料、範例清得乾淨、每個工具都跑得動。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const OTHERS = /範例沒有放成功 (?!kitchen|wardrobe|things|garden|pets|home|travel)/;                 // 別的模組的範例壞了，不算在這裡
const inside = (fn, arg) => withBrowser(async ({ open }) => { const page = await open({ size: 'phone', init: () => { window.fetch = ((real) => (url, o) => (/open-meteo|openstreetmap/.test(String(url?.url || url)) ? Promise.reject(new TypeError('離線')) : real(url, o)))(window.fetch); } }); await page.waitForSelector('html[data-ready]', { state: 'attached' }); const r = await page.evaluate(fn, arg); assert.deepEqual(page.errors.filter((e) => !OTHERS.test(e)), []); return r; });

test('收納、花園、家：刪掉櫃子東西往上移，全部澆水可以復原，做家事換下一個人', async () => {
  const r = await inside(async () => {
    const at = (p) => import('/chizu/modules/' + p), { store } = await import('/chizu/core/store.mjs'), t = await at('things/data.mjs'), g = await at('garden/data.mjs'), h = await at('home/data.mjs'), out = {};
    const spot = t.ensurePlace('書房的書櫃'), id = spot?.id || spot; t.putText('護照', id); const thing = () => t.things.all().find((x) => x.title === '護照'), where = () => t.pathText(thing().placeId); out.before = where(); t.dropPlace(id); out.moved = where(); store.undo(); out.back = where();
    g.plants.add({ title: '小綠', species: 'pothos', place: '書桌', log: [], since: '2026-01-01' }); g.plants.add({ title: '阿仙', species: 'cactus', place: '書桌', log: [], since: '2026-01-01' }); out.dry = g.dryNow().length; g.waterAll(); out.watered = g.dryNow().length; store.undo(); out.dryAgain = g.dryNow().length;
    const c = h.addChore({ title: '洗廁所', every: 14, who: ['我', '小安'] }); h.doChore(c.id); out.turn = h.chores.peek(c.id).turn; out.due = h.dueNow().length; return out;
  });
  assert.match(r.before, /書房.*書櫃/); assert.equal(r.moved, '書房'); assert.equal(r.back, r.before); assert.deepEqual([r.dry, r.watered, r.dryAgain], [2, 0, 2]); assert.deepEqual([r.turn, r.due], [1, 0]);
});

test('家：Wi-Fi 密碼只在密碼保管處，資料、工具的回答都看不到', async () => {
  const r = await inside(async () => {
    const { store } = await import('/chizu/core/store.mjs'), { secrets } = await import('/chizu/core/secrets.mjs'), h = await import('/chizu/modules/home/data.mjs'), T = await import('/chizu/modules/home/tools.mjs'), pass = 'only-for-test-88'; const x = await h.saveInfo(null, { kind: 'wifi', ssid: 'Home-5G', guest: true, pass });
    const dump = JSON.stringify([...store.everything(), store.history()]), said = JSON.stringify(T.homeInfo({ what: 'Wi-Fi 密碼' })), used = await secrets.use(h.keyOf('Home-5G')); await h.dropInfo(x.id); return { leak: dump.includes(pass) || said.includes(pass), used: used === pass, gone: !(await secrets.has(h.keyOf('Home-5G'))) };
  });
  assert.deepEqual(r, { leak: false, used: true, gone: true });
});

test('旅行：行程和日曆是同一份，刪掉整本可以復原', async () => {
  const r = await inside(async () => {
    const { store } = await import('/chizu/core/store.mjs'), d = await import('/chizu/modules/travel/data.mjs'), out = {}, t = d.addTrip({ title: '京都', start: '2027-03-01', end: '2027-03-03', spots: [{ name: '京都', lat: 35.01, lng: 135.76, iso: 'JP' }] }), s = d.saveStop(t.id, null, { title: '清水寺', date: '2027-03-01', at: '10:00', stay: 60 }), events = () => store.all('event').filter((e) => e.tripId === t.id), one = () => d.stopsOf(t.id)[0];
    const e = store.peek(s.eventId); out.start = Date.parse(e.startAt) === Date.parse('2027-03-01T10:00:00+09:00'); store.update(e.id, { startAt: '2027-03-02T13:30:00+09:00', endAt: '2027-03-02T15:00:00+09:00' }); out.follow = [one().date, one().at, one().stay];
    d.saveTrip(t.id, { start: '2027-03-08', end: '2027-03-10' }, { move: true }); out.shifted = [one().date, one().at]; out.main = store.peek(d.trips.peek(t.id).eventId).startAt.slice(0, 10); store.remove([s.eventId]); out.untimed = [one().title, one().at]; store.undo(); out.count = events().length; d.dropTrip(t.id); out.dropped = [events().length, d.stopsOf(t.id).length]; store.undo(); out.restored = [events().length, d.stopsOf(t.id).length];
    out.pack = d.packMore(t.id, [{ title: '毛衣', group: '衣服' }, { title: '毛衣' }]) && d.trips.peek(t.id).pack.map((x) => x.title); return out;
  });
  assert.ok(r.start); assert.deepEqual(r.follow, ['2027-03-02', '13:30', 90]); assert.deepEqual(r.shifted, ['2027-03-09', '13:30']); assert.equal(r.main, '2027-03-08'); assert.deepEqual(r.untimed, ['清水寺', null]); assert.equal(r.count, 2); assert.deepEqual(r.dropped, [0, 0]); assert.deepEqual(r.restored, [2, 1]); assert.equal(new Set(r.pack).size, r.pack.length);
});

test('範例清掉以後，七個模組什麼都不留；自己加的會留著', async () => {
  const r = await inside(async () => {
    const { store } = await import('/chizu/core/store.mjs'), s = await import('/chizu/core/samples.mjs'), own = ['kitchen', 'wardrobe', 'things', 'garden', 'pets', 'home', 'travel'], books = () => store.all('collection').filter((c) => own.includes(c.system)); await s.addSamples(); const had = new Set(books().map((c) => c.system)).size; const k = await import('/chizu/modules/kitchen/data.mjs'); k.putText('自己買的豆漿'); s.removeSamples(); return { had, left: books().map((c) => c.system), mine: k.shelf().map((f) => f.title) };
  });
  assert.equal(r.had, 7); assert.deepEqual(r.left, ['kitchen']); assert.deepEqual(r.mine, ['自己買的豆漿']);
});

test('工具：說一句話找得到、跑得動，修改類的先給人看', async () => {
  const words = { add_food: '冰箱加牛奶 2 瓶', use_food: '牛奶用掉一瓶', what_to_cook: '冰箱的東西可以煮什麼', suggest_outfit: '今天穿什麼', where_is: '護照在哪裡', plants_today: '今天要澆誰', water_plant: '植物都澆水了', add_chore: '每三週刷浴缸', chore_done: '拖好地了', home_info: '家裡 Wi-Fi 密碼是多少', plan_trip: '3/1 到 3/5 去東京玩', packing_list: '行李還有什麼沒帶', pack_item: '護照裝進行李了', trip_spend: '台南這趟花了多少', part_changed: '冷氣濾網洗好了', pet_supplies: '貓砂還剩多少', update_pet_supply: '開了一包新的貓砂', add_pet_supply: '豆豆的零食一包可以吃 20 天' };
  const r = await inside(async (words) => {
    await (await import('/chizu/core/samples.mjs')).addSamples(); const reg = await import('/chizu/core/registry.mjs'); await reg.moreReady(); const ids = ['kitchen', 'wardrobe', 'things', 'garden', 'pets', 'home', 'travel'], tools = [...reg.tools.values()].filter((t) => ids.includes(t.module)), out = {}, bare = tools.filter((t) => ['update', 'delete'].includes(t.perm) && !t.preview).map((t) => t.name);
    for (const [name, text] of Object.entries(words)) { const t = tools.find((x) => x.name === name); if (!t) { out[name] = '沒有這個工具'; continue; } const m = await t.match(text, {}); if (!m || m.score < 0.6) { out[name] = '聽不懂：' + text; continue; } try { const see = t.preview ? await t.preview(m.args) : 'x', res = await t.run(m.args, {}); out[name] = !see?.length ? '沒有預覽' : typeof res?.message === 'string' && res.message.length > 4 && !/undefined|NaN|null|\[object/.test(res.message) ? 'ok' : JSON.stringify(res); } catch (e) { out[name] = e.message; } }
    const range = { from: Date.now() - 864e5, to: Date.now() + 60 * 864e5 }, odd = []; let bells = 0; for (const id of ids) { const m = await import(`/chizu/modules/${id}/tools.mjs`); for (const x of m.reminders?.(range, { on: true, at: '09:10' }) || []) { bells++; if (!x.key || !(x.at >= range.from && x.at <= range.to) || !x.title || /undefined|NaN|null/.test(x.title + (x.body || '')) || (x.actions || []).some((a) => !a.label || typeof a.run !== 'function')) odd.push(id + '：' + JSON.stringify(x)); } }
    return { bare, out, odd, bells };
  }, words);
  assert.deepEqual(r.odd, []); assert.ok(r.bells > 10, '提醒太少：' + r.bells);
  assert.deepEqual(r.bare, []); assert.deepEqual(Object.entries(r.out).filter(([, v]) => v !== 'ok'), []);
});
