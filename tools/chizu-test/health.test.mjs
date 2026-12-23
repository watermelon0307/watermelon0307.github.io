// 健康的規則：週期推估、跨午夜的睡眠、和自己平常比、白話句子怎麼聽。全部是純計算，不開瀏覽器。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimate, marks, oddCycle, spans } from '../../chizu/modules/health/cycle.mjs';
import { averages, asleep, check, clock, place } from '../../chizu/modules/health/night.mjs';
import { odd, read, shown } from '../../chizu/modules/health/measures.mjs';
import * as say from '../../chizu/modules/health/say.mjs';

const P = (l) => l.map(([date, end = null], i) => ({ id: 'p' + i, date, end })), ctx = { now: '2026-12-23T10:00:00+08:00', tz: 'Asia/Taipei', prefs: {} };
const past = P([['2026-08-01', '2026-08-05'], ['2026-08-29', '2026-09-02'], ['2026-09-27', '2026-10-01'], ['2026-10-25', '2026-10-30'], ['2026-11-23', '2026-11-27']]);

test('週期：紀錄夠才推估，給的是一段範圍；懷孕、停經、關掉推估都不推', () => {
  const g = estimate(past, { now: '2026-12-10' }); assert.equal(g.ok, true); assert.deepEqual([g.lo, g.hi], [28, 29]); assert.ok(g.next.from <= '2026-12-21' && g.next.to >= '2026-12-22'); assert.ok(g.next.from < g.next.to, '不能只給一天');
  assert.equal(estimate(past.slice(0, 2), { now: '2026-12-10' }).why, 'few'); assert.equal(estimate([], { now: '2026-12-10' }).why, 'few');
  for (const [mode, why] of [['pregnant', 'pregnant'], ['stopped', 'stopped']]) assert.equal(estimate(past, { mode, now: '2026-12-10' }).why, why); assert.equal(estimate(past, { show: false, now: '2026-12-10' }).why, 'off');
  const wide = estimate(past, { mode: 'irregular', now: '2026-12-10' }); assert.ok(wide.next.from <= g.next.from && wide.next.to >= g.next.to, '不規律時抓得比較寬');
});
test('月曆分得出記過的、沒記結束的、推估的；過去的日子不畫推估', () => {
  const m = marks(past, estimate(past, { now: '2026-12-10' }), '2026-12-10'); assert.equal(m.get('2026-11-24').rec, true); assert.ok(!m.get('2026-11-28')); assert.ok([...m].filter(([, v]) => v.est).every(([d]) => d >= '2026-12-10'));
  const open = P([['2026-08-01', '2026-08-05'], ['2026-08-29']]), s = spans(open, '2026-10-01').at(-1); assert.equal(s.guess, true, '忘了記結束就照平常的長度，標成推的'); assert.equal(spans(open, '2026-08-30').at(-1).open, true);
});
test('週期突然差很多才提，差一兩天不提', () => { assert.equal(oddCycle(past), null); const far = oddCycle(P([...past.map((p) => [p.date, p.end]), ['2027-01-08', '2027-01-12']])); assert.equal(far.days, 46); });
test('睡眠跨過午夜也算對，掛在醒來那天', () => {
  const r = { date: '2026-12-23', ...place('2026-12-23', { bed: '23:00', start: '00:20', end: '07:10', up: '07:30' }) }; assert.equal(r.bed.slice(0, 10), '2026-12-22'); assert.equal(r.start.slice(0, 10), '2026-12-23'); assert.equal(asleep(r), 410); assert.equal(asleep({ ...r, awake: 30 }), 380);
  assert.equal(asleep(place('2026-12-23', { start: '08:10', end: '15:30' })), 440, '白天睡的夜班也行'); assert.throws(() => check({ ...r, awake: 500 })); assert.equal(clock(-30), '23:30');
  const two = [r, { date: '2026-12-22', ...place('2026-12-22', { start: '23:40', end: '07:00' }) }]; assert.equal(clock(averages(two).start), '00:00', '23:40 和 00:20 的平均是 00:00，不是中午');
});
test('只和自己平常比：差得多才說，資料太少不說', () => { assert.ok(odd([52, 52.2, 52.1, 52.4, 52.2, 52, 52.3, 52.1, 52.2, 55], 1.5)); assert.ok(!odd([52, 52.2, 52.1, 52.4, 52.2, 52, 52.3, 52.1, 52.2, 52.6], 1.5)); assert.ok(!odd([52, 55], 1.5)); });
test('量測輸入錯會用白話擋下來', () => { assert.throws(() => read('weight', '5000')); assert.throws(() => read('bp', '80', '120')); assert.throws(() => read('temp', '')); assert.equal(shown('bp', read('bp', '118', '76')), '118/76'); });
test('聽得懂平常會說的話', () => {
  const w = (t) => say.water(t, ctx)?.args; assert.equal(w('喝了兩杯水').cups, 2); assert.equal(w('剛喝完 500cc').ml, 500); assert.equal(w('早上八點喝了一杯水').time, '08:00'); assert.equal(w('昨天喝了 1.5 公升水').ml, 1500);
  for (const t of ['提醒我喝水', '買水果', '今天喝了多少水？', '喝了一杯咖啡']) assert.equal(say.water(t, ctx), null, t);
  const s = (t) => say.sleep(t, ctx)?.args, a = s('昨晚11點睡7點起床'); assert.deepEqual([a.start, a.end], ['23:00', '07:00']); const b = s('昨晚十二點半睡，早上八點醒，醒來兩次，睡得不好'); assert.deepEqual([b.start, b.end, b.wakes, b.quality], ['00:30', '08:00', 2, 'bad']);
  assert.equal(say.cycle('今天月經來了', ctx).args.what, 'start'); const m = say.measure('血壓 120/80', ctx).args; assert.deepEqual([m.type, m.value, m.value2], ['bp', 120, 80]); assert.equal(say.measure('體重 55.5', ctx).args.value, 55.5); assert.ok(say.summary('最近睡得怎樣', ctx)); assert.equal(say.summary('最近天氣怎樣', ctx), null);
});
