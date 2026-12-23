// 匯入：Apple 健康的匯出檔、CSV、餘溫的月汐。讀錯會把別人的健康紀錄弄亂，所以每一種都用小檔案實際讀過。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zip } from '../../chizu/fmt/zip.mjs';
import { mainXML, entries, nightsOf, periodsOf, readApple } from '../../chizu/modules/health/apple.mjs';
import { csvPlan, openCSV, parseDay } from '../../chizu/modules/health/csv.mjs';
import { pinHash, readWarmth, warmthPlan } from '../../chizu/modules/health/warmth.mjs';
import { asleep, place } from '../../chizu/modules/health/night.mjs';
import { atISO } from '../../chizu/core/time.mjs';

const rec = (type, start, end, value, more = '') => `<Record type="${type}" sourceName="${/src=(\S+)/.exec(more)?.[1] || 'iPhone'}" sourceVersion="19.0" device="&lt;&lt;HKDevice: 0x1&gt;, name:iPhone&gt;"${/unit=(\S+)/.exec(more) ? ` unit="${/unit=(\S+)/.exec(more)[1]}"` : ''} creationDate="${start} +0800" startDate="${start} +0800" endDate="${end} +0800" value="${value}"/>\n`;
const Q = 'HKQuantityTypeIdentifier', C = 'HKCategoryTypeIdentifier', Z = 'HKCategoryValueSleepAnalysis', head = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE HealthData [\n<!ELEMENT Record (MetadataEntry*)>\n<!ATTLIST Record\n  type CDATA #REQUIRED\n>\n]>\n<HealthData locale="zh_TW">\n';
const small = head + rec(Q + 'StepCount', '2026-12-20 08:00:00', '2026-12-20 08:10:00', 500, 'unit=count') + rec(Q + 'StepCount', '2026-12-20 09:00:00', '2026-12-20 09:10:00', 700, 'unit=count') + rec(Q + 'StepCount', '2026-12-20 08:00:00', '2026-12-20 08:10:00', 900, 'unit=count src=Watch')
  + rec(Q + 'BodyMass', '2026-12-20 07:00:00', '2026-12-20 07:00:00', 121.254, 'unit=lb') + rec(Q + 'BodyTemperature', '2026-12-20 07:00:00', '2026-12-20 07:00:00', 98.6, 'unit=degF')
  + `<Correlation type="HKCorrelationTypeIdentifierBloodPressure" startDate="2026-12-20 07:05:00 +0800">\n` + rec(Q + 'BloodPressureSystolic', '2026-12-20 07:05:00', '2026-12-20 07:05:00', 118, 'unit=mmHg') + rec(Q + 'BloodPressureDiastolic', '2026-12-20 07:05:00', '2026-12-20 07:05:00', 76, 'unit=mmHg') + '</Correlation>\n'
  + rec(C + 'SleepAnalysis', '2026-12-19 23:10:00', '2026-12-20 07:20:00', Z + 'InBed') + rec(C + 'SleepAnalysis', '2026-12-19 23:30:00', '2026-12-20 03:00:00', Z + 'AsleepCore', 'src=Watch') + rec(C + 'SleepAnalysis', '2026-12-20 03:00:00', '2026-12-20 03:20:00', Z + 'Awake', 'src=Watch') + rec(C + 'SleepAnalysis', '2026-12-20 03:20:00', '2026-12-20 07:00:00', Z + 'AsleepREM', 'src=Watch') + rec(C + 'SleepAnalysis', '2026-12-20 13:00:00', '2026-12-20 13:40:00', Z + 'AsleepUnspecified', 'src=Watch')
  + rec(Q + 'DietaryWater', '2026-12-20 10:00:00', '2026-12-20 10:00:00', 0.35, 'unit=L') + ['2026-11-01', '2026-11-02', '2026-11-04', '2026-11-29', '2026-11-30'].map((d) => rec(C + 'MenstrualFlow', d + ' 12:00:00', d + ' 12:00:00', 'HKCategoryValueMenstrualFlowMedium')).join('')
  + '<Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="32.4" durationUnit="min" sourceName="Watch" startDate="2026-12-20 18:00:00 +0800" endDate="2026-12-20 18:32:00 +0800">\n <WorkoutEvent type="x"/>\n</Workout>\n</HealthData>';
const file = (parts, name = 'export.zip') => new File([zip(parts)], name);

test('Apple 健康：步數不重複算、單位換算、分段睡眠接成一覺', async () => {
  const f = file({ 'apple_health_export/匯出.xml': small, 'apple_health_export/export_cda.xml': '<a>' + 'x'.repeat(90000) + '</a>', 'apple_health_export/workout-routes/a.gpx': '<g/>' }); assert.match(mainXML(await entries(f)).name, /匯出\.xml$/);
  const { groups } = await readApple(f), G = Object.fromEntries(groups.map((g) => [g.id, g.list])); assert.equal(G.steps[0].value, 1200, '手機 1200、手錶 900，取多的'); assert.equal(G.weight[0].value, 55); assert.equal(G.temp[0].value, 37); assert.deepEqual([G.bp[0].value, G.bp[0].value2], [118, 76]); assert.equal(G.water[0].value, 350); assert.deepEqual([G.sport[0].value, G.sport[0].note], [32, '跑步']);
  const [n] = G.sleep.filter((x) => x.type === 'sleep'), nap = G.sleep.filter((x) => x.type === 'nap'); assert.equal(n.date, '2026-12-20'); assert.equal(n.start, '2026-12-19T23:30:00+08:00'); assert.deepEqual([n.value, n.awake, n.wakes], [430, 20, 1]); assert.equal(nap.length, 1); assert.equal(nap[0].value, 40);
  assert.deepEqual(G.cycle.filter((x) => x.type === 'period').map((p) => [p.date, p.end]), [['2026-11-01', '2026-11-04'], ['2026-11-29', '2026-11-30']]); assert.equal(periodsOf(['2026-12-22', '2026-12-23'], '2026-12-23')[0].end, null, '還在進行的不要替她結束');
});
test('Apple 健康：很大的檔案一段一段讀，有進度、可以取消、記憶體不會爆', async () => {
  let body = ''; for (let i = 0; i < 1000; i++) { const d = `2026-11-${String(1 + (i % 28)).padStart(2, '0')} 0${i % 10}:00:00`; body += rec(Q + 'HeartRate', d, d, 60 + (i % 28), 'unit=count/min'); }
  const big = head + body.repeat(130) + '</HealthData>', f = file({ 'export.xml': big }), before = process.memoryUsage().rss; let hits = 0; const { groups } = await readApple(f, { onRead: () => hits++ }); assert.ok(big.length > 35e6); assert.equal(groups[0].list.length, 28); assert.equal(groups[0].list[0].value, 60, '同一天的取平均'); assert.ok(hits >= 1); assert.ok(process.memoryUsage().rss - before < 250e6);
  const stop = new AbortController(); await assert.rejects(readApple(f, { signal: stop.signal, onRead: () => stop.abort() }), { name: 'AbortError' }); await assert.rejects(readApple(new File([zip({ 'a.txt': 'x' })], 'a.zip')), /沒有「健康」/); await assert.rejects(readApple(new File(['不是壓縮檔'], 'b.zip')), /不完整/);
});
test('睡眠：兩個來源都有就用分得出睡著的那個，不會變成兩覺', () => { const s = (a, b, k, src) => ({ s: a + '+08:00', e: b + '+08:00', k, src }); const { nights, naps } = nightsOf([s('2026-12-19T22:50:00', '2026-12-20T07:30:00', 'bed', 'iPhone'), s('2026-12-19T23:30:00', '2026-12-20T07:00:00', 'asleep', 'Watch')]); assert.equal(nights.length, 1); assert.equal(nights[0].value, 450); assert.equal(naps.length, 0); });
test('CSV：民國年、下午、欄位自己猜，看不懂的列說得出是哪一列', async () => {
  assert.deepEqual(parseDay('115/12/20 下午 3:05'), { date: '2026-12-20', time: '15:05' }); assert.equal(parseDay('2026/13/40'), null); assert.equal(parseDay('12/20/2026').date, '2026-12-20');
  const c = await openCSV(new File(['日期,備註,收縮壓,舒張壓\n115/12/20 08:10,早,118,76\n115/12/21,晚,121,79\n115/12/22,,abc,80\n'], '血壓.csv')); assert.equal(c.map.type, 'bp'); const p = csvPlan(c, c.map, '血壓.csv'); assert.deepEqual(p.groups[0].list.map((x) => [x.date, x.value, x.value2]), [['2026-12-20', 118, 76], ['2026-12-21', 121, 79]]); assert.match(p.bad[0], /第 4 列/);
  await assert.rejects(openCSV(new File(['a,b\nc,d\n'], 'x.csv')), /日期/);
});
test('餘溫的月汐：新舊格式都讀得懂，有密碼要先對，私密的事不帶', () => {
  const env = { cup: 250, place, asleep, atISO, today: '2026-12-23' }, v2 = { v: 2, periods: [{ s: '2026-11-20', e: '2026-11-25' }, { s: '2026-12-18', e: null }], custom: [{ k: 'c1', n: '偏頭痛' }], days: { '2026-12-18': { flow: 'medium', sym: ['cramp', 'c1'], pain: 4, mood: ['low'], bed: '23:40', wake: '07:10', sleepQ: 'poor', water: 6, w: 55.2, t: 36.6, note: '早退', love: true, dis: 'x' } }, privacy: { pin: '' } };
  const G = Object.fromEntries(warmthPlan(v2, env).groups.map((g) => [g.id, g.list])), d = G.cycle[0]; assert.deepEqual(G.period.map((p) => p.end), ['2026-11-25', null]); assert.deepEqual(d.symptoms, ['cramp', '偏頭痛']); assert.equal(G.water[0].value, 1500); assert.deepEqual([G.sleep[0].value, G.sleep[0].quality], [450, 'bad']); assert.ok(!JSON.stringify(G).includes('love') && !JSON.stringify(G).includes('dis"'));
  const old = Object.fromEntries(warmthPlan({ periods: [{ s: '2026-10-01', e: '2026-10-05' }], days: { '2026-10-02': { flow: 3, pain: 2, mood: ['irr'] } } }, env).groups.map((g) => [g.id, g.list])); assert.deepEqual([old.cycle[0].flow, old.cycle[0].pain, old.cycle[0].mood[0]], ['heavy', 5, 'irritable']);
  const lock = readWarmth(JSON.stringify({ ...v2, privacy: { pin: pinHash('1234') } })); assert.equal(lock.state, 'locked'); assert.equal(lock.open('0000'), null); assert.ok(lock.open('1234')); assert.equal(readWarmth('{壞掉').state, 'broken'); assert.equal(readWarmth(null).state, 'none');
});
