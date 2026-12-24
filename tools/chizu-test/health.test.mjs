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
  // 這一條會直接記下去：沒喝、想喝、該喝、別人叫我喝、在講喝水這件事、說不出喝了多少，都不是剛喝了一杯
  for (const t of ['今天都沒喝水', '忘記喝水', '不想喝水', '想喝水', '要多喝水', '多喝水', '該喝水了', '喝水很重要', '醫生說要多喝水', '看完醫生了，醫生說多喝水', '喝了很多水', '還沒喝水', '阿姨喝了兩杯水', '小美喝了兩杯水', '喝水', '喝一杯水', '等一下再喝一杯水']) assert.equal(say.water(t, ctx), null, t);
  // 「我想、我要」開頭是想喝、要去喝（規則會先把開頭的「我想」拿掉，所以要拿原句看）；「我要記錄…」的要是要芝芝記
  for (const t of ['我想喝水了', '我要喝水了', '我想喝 500cc 的水', '我要喝 300cc', '我好想喝水了', '我該喝水了', '芝芝，我想喝水了']) assert.equal(say.water(t, ctx), null, t);
  assert.equal(w('我要記錄喝水 300cc').ml, 300); assert.equal(w('我想記一下剛剛喝了兩杯水').cups, 2); assert.equal(w('幫我記錄喝水 300cc').ml, 300);
  assert.equal(w('喝水了').cups, 1); assert.equal(w('我今天喝了八杯水').cups, 8); assert.equal(w('喝水 300cc').ml, 300); assert.equal(w('昨天總共喝了 2000 cc').date, '2026-12-22');
  const s = (t) => say.sleep(t, ctx)?.args, a = s('昨晚11點睡7點起床'); assert.deepEqual([a.start, a.end], ['23:00', '07:00']); const b = s('昨晚十二點半睡，早上八點醒，醒來兩次，睡得不好'); assert.deepEqual([b.start, b.end, b.wakes, b.quality], ['00:30', '08:00', 2, 'bad']);
  assert.equal(say.cycle('今天月經來了', ctx).args.what, 'start'); const m = say.measure('血壓 120/80', ctx).args; assert.deepEqual([m.type, m.value, m.value2], ['bp', 120, 80]); assert.equal(say.measure('體重 55.5', ctx).args.value, 55.5);
  // 量測也是直接記：數值前面多了稱謂、名字或別的話，就不是自己剛量到的
  for (const t of ['阿姨血壓 150/95', '舅舅體重 80 公斤', '孫子體溫 38.5', '叔叔血壓 160/100', '老爸血壓 140/90', '老闆體重 80 公斤', '王太太血壓 150/95', '目標體重 50 公斤', '幫阿姨記血壓 150/95', '我們今天走了一萬步', '血壓多少算高', '明天量血壓 120/80']) assert.equal(say.measure(t, ctx), null, t);
  for (const [t, type, value] of [['我今天體重 52 公斤', 'weight', 52], ['今天早上量血壓 118/76 心率 70', 'bp', 118], ['剛量了體溫 36.8', 'temp', 36.8], ['運動完體重 60.2', 'weight', 60.2], ['有點發燒 38.2', 'temp', 38.2], ['今天走了 8000 步', 'steps', 8000], ['幫我記血壓 120/80', 'bp', 120]]) { const a = say.measure(t, ctx)?.args; assert.deepEqual([a?.type, a?.value], [type, value], t); }
  // 關鍵字到數值中間、數值後面多了別的話也一樣不是剛量到的（目標、想減到、藥、沒有、秤壞了）；「降到…了」「偏高」「今天早上量的」「大概」照常
  for (const t of ['體重目標 50 公斤', '體重要減到 50', '體重想降到 48', '體重降到 50', '血壓藥 120/80', '血壓沒有 120/80', '量體重 55 的秤壞了', '步數目標 8000', '體溫 38.5 的時候要吃藥', '心跳不到 60']) assert.equal(say.measure(t, ctx), null, t);
  for (const [t, type, value] of [['體重降到 58 了', 'weight', 58], ['血壓 150/95 偏高', 'bp', 150], ['體重 52 公斤，今天早上量的', 'weight', 52], ['體重大概 60', 'weight', 60], ['血壓是 120/80', 'bp', 120], ['發燒到 38.5 度', 'temp', 38.5], ['心跳每分鐘 72 下', 'pulse', 72], ['我今天走了快一萬步', 'steps', 10000], ['血壓 118/76，心率 70 下', 'bp', 118]]) { const a = say.measure(t, ctx)?.args; assert.deepEqual([a?.type, a?.value], [type, value], t); }
  // 看診結果：要說是結果，或說看完了、醫生說了什麼；問句、提醒、只有「醫生說」都不是
  assert.deepEqual(say.visitDone('記下看診結果', ctx).args, {}); assert.deepEqual(say.visitDone('回診結果：血壓正常，三個月後回診', ctx).args, { said: '血壓正常，三個月後回診', next_date: '2027-03-23' }); assert.equal(say.visitDone('看完醫生了，醫生說多喝水', ctx).args.said, '多喝水');
  for (const t of ['醫生說要多喝水', '看診結果怎麼樣', '看完醫生了嗎', '提醒我記下看診結果', '看完醫生要去拿藥', '明天回診', '看完醫生了', '看診結果出來了', '回診結果還沒出來', '看診結果下週才知道', '回診結果還要等一週']) assert.equal(say.visitDone(t, ctx), null, t); assert.ok(say.summary('最近睡得怎樣', ctx)); assert.equal(say.summary('最近天氣怎樣', ctx), null);
});
