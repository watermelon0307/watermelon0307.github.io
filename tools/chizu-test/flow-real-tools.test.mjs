// 模板接到真的模組：在打開的芝芝裡跑，用的是真的購物清單、行程的準備事項、旅行的行李。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withEngine } from './flow-engine-kit.mjs';

test('購物整理、出門準備：用的是真的購物清單、準備事項和行李', { timeout: 200000 }, () => withEngine(async ({ page }) => {
  await page.route(/open-meteo\.com/, (r) => r.abort());                              // 天氣查不到，清單還是要列得出來
  await page.waitForSelector('html[data-ready]', { state: 'attached' });
  const r = await page.evaluate(async () => {
    const [{ moreReady }, { findTemplate }, K, { trips }, { eventRow }, { alerts }] = await Promise.all([import('/chizu/core/registry.mjs'), import('/chizu/flow/templates/index.mjs'), import('/chizu/modules/kitchen/data.mjs'), import('/chizu/modules/travel/data.mjs'), import('/chizu/flow/nodes/shape.mjs'), import('/chizu/core/remind.mjs')]); await moreReady(); const out = {};
    const go = async (id, vars, o) => {
      const f = F.normalize(findTemplate(id).make(vars)), run = F.runFlow({ ...f, enabled: false, executionMode: 'auto', granted: F.neededPermissions(f) }, o), x = await Promise.race([run.done, wait(40000).then(() => ({ status: '等太久', nodes: run.run?.peek().nodes || {} }))]);
      return { status: x.status, error: x.error?.message, steps: Object.fromEntries(Object.entries(x.nodes).map(([k, n]) => [k, n.status])), text: x.nodes.list?.output?.text, list: x.nodes.sorted?.output?.data?.length };
    };
    K.wants.add({ title: '牛奶', amount: '1 瓶', aisle: 'dairy', done: false }); K.wants.add({ title: '衛生紙', amount: '', aisle: 'home', done: false }); K.wants.add({ title: '牛奶', amount: '2 瓶', aisle: 'dairy', done: false });
    out.shop = await go('shopping', {}); out.want = K.wantList().open.map((w) => `${w.title} ${w.amount}`.trim()).sort(); out.card = alerts.peek().map((a) => [a.title, a.body]).find((a) => /購物/.test(a[0]));
    const day = time.addDays(time.today(), 3), trip = trips.add({ title: '京都', start: day, end: time.addDays(day, 2), pack: [{ id: 'a', title: '護照', qty: 1 }, { id: 'b', title: '襪子', qty: 3 }, { id: 'c', title: '相機', done: true }] });
    const ev = store.create('event', { title: '去機場', startAt: `${day}T08:00:00+08:00`, endAt: `${day}T09:00:00+08:00`, timezone: 'Asia/Taipei', location: '桃園機場', tripId: trip.id, checklist: [{ title: '訂位代號', completed: false }, { title: '線上報到', completed: true }] }), event = eventRow(ev); out.bring = event.bring;
    out.pack = await go('packing', { place: '台北' }, { payload: { event, eventId: ev.id, title: event.title, startAt: event.startAt, endAt: event.endAt, location: event.location, bring: event.bring } }); out.none = eventRow(store.create('event', { title: '普通', startAt: `${day}T10:00:00+08:00`, endAt: `${day}T11:00:00+08:00` })).bring; return out;
  });
  assert.equal(r.shop.status, 'completed', JSON.stringify(r.shop)); assert.deepEqual(r.want, ['牛奶 3 瓶', '衛生紙']); assert.equal(r.shop.list, 2); assert.match(r.card?.[0] || '', /購物清單好了，2 樣/, JSON.stringify(r.card)); assert.match(r.card[1], /牛奶 3 瓶/);
  assert.deepEqual(r.bring, ['訂位代號', '護照', '襪子 3 份']); assert.deepEqual(r.none, []); assert.deepEqual([r.pack.status, r.pack.steps.weather, r.pack.steps.notify], ['partial', 'failed', 'done'], JSON.stringify(r.pack)); assert.match(r.pack.text, /護照/, r.pack.text); assert.match(r.pack.text, /訂位代號/);
}, { path: '/chizu/#/today' }));
