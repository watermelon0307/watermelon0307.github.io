// 回憶館的純邏輯：家、旅程、往年的今天、第一次、排成一本、一年的整理
import test from 'node:test';
import assert from 'node:assert/strict';
import { agoText, compose, firsts, homeOf, journeys, nameTrips, onThisDay, thin } from '../../chizu/modules/memories/weave.mjs';
import { yearReport } from '../../chizu/modules/memories/year.mjs';

const PLACE = { 台北: [25.03, 121.56], 台南: [22.99, 120.2], 札幌: [43.06, 141.35] }; let no = 0;
const pic = (date, place, more = {}) => ({ id: 'p' + ++no, date, at: `${date}T12:${String(no % 60).padStart(2, '0')}`, place: place || '', ...(PLACE[place] && { lat: PLACE[place][0], lng: PLACE[place][1] }), who: [], ratio: 1.5, ...more });
const daily = ['2026-01-05', '2026-02-10', '2026-03-15', '2026-09-20'].map((d) => pic(d, '台北')), tainan = [pic('2026-10-12', '台南'), pic('2026-10-13'), pic('2026-10-13', '台南'), pic('2026-10-14', '台南')], sapporo = [pic('2025-02-01', '札幌'), pic('2025-02-02', '札幌')];

test('最常出現的地方當作家，出門不會被當成家', () => { assert.equal(homeOf([...daily, ...tainan, ...sapporo]).name, '台北'); assert.equal(homeOf(sapporo), null); });
test('日期連續、地點相近的照片自己成一段；沒有地點的那張跟著當天走', () => {
  const j = journeys([...daily, ...tainan, ...sapporo]); assert.deepEqual(j.map((x) => [x.start, x.end, x.title, x.list.length]), [['2026-10-12', '2026-10-14', '台南・三天', 4], ['2025-02-01', '2025-02-02', '札幌・兩天', 2]]);
  assert.equal(journeys([...daily, ...tainan, pic('2026-10-25', '台南'), pic('2026-10-26', '台南')], { home: homeOf(daily) }).length, 2, '隔了十天就是另一段');
  assert.equal(nameTrips(j, [{ id: 't1', title: '府城吃三天', start: '2026-10-11', end: '2026-10-14' }])[0].title, '府城吃三天');
});
test('往年的今天：剛好那天優先，沒有就找前後三天；今年的不算', () => {
  const list = [pic('2025-12-23', '台北'), pic('2024-12-23', '台北'), pic('2026-12-23', '台北'), pic('2025-12-22', '台北')], got = onThisDay(list, [{ id: 'j', date: '2024-12-23', text: '下雨' }], '2026-12-23');
  assert.deepEqual(got.map((x) => [x.date, x.photos.length, x.pages.length, agoText(x)]), [['2025-12-23', 1, 0, '去年的今天'], ['2024-12-23', 1, 1, '前年的今天']]);
  assert.equal(agoText(onThisDay([pic('2021-12-21', '台北')], [], '2026-12-23')[0]), '5 年前的這幾天'); assert.deepEqual(onThisDay([pic('2025-06-01', '台北')], [], '2026-12-23'), []);
});
test('第一次去的地方不算家，拿最早那一張', () => assert.deepEqual(firsts([...daily, pic('2026-11-20', '台北'), ...tainan, pic('2020-05-05', '台南')]).map((x) => [x.place, x.date]), [['台南', '2020-05-05']]));
test('排成一本：封面開始、照時間往下、寫過的字和音樂都在、最後是合照頁', () => {
  const p = compose({ title: '台南', photos: tainan, pages: [{ id: 'j', date: '2026-10-13', title: '', text: '吃了三碗' }], songs: [{ date: '2026-10-14', title: '海' }], home: { name: '台北', lat: 25.03, lng: 121.56 }, trip: true });
  assert.equal(p[0].k, 'cover'); assert.equal(p[1].k, 'map'); assert.equal(p.at(-1).k, 'end'); assert.ok(p.some((x) => x.k === 'words') && p.some((x) => x.k === 'song'));
  const dates = p.map((x) => x.date).filter(Boolean); assert.deepEqual(dates, [...dates].sort()); assert.equal(p.at(-1).count, 4); assert.ok(p[1].away > 200);
  assert.ok(compose({ title: '空的' }).length >= 2, '什麼都沒有也排得出來');
});
test('照片太多時最愛的一定留著，順序不變', () => { const many = Array.from({ length: 300 }, (_, i) => pic('2026-05-01', '台北', { id: 'n' + i, fav: i % 50 === 0 })), got = thin(many, 60); assert.equal(got.length, 60); assert.equal(got.filter((x) => x.fav).length, 6); assert.deepEqual(got, many.filter((x) => got.includes(x))); });
test('一年的整理只算那一年，最長連續幾天數得對，沒有資料就說沒有', () => {
  const r = yearReport({ photos: [...tainan, ...sapporo].map((x) => ({ ...x, who: ['小安'] })), notes: [{ date: '2026-10-15', words: 1200 }, { date: '2025-01-01', words: 9 }], items: [{ part: 'book', title: '小王子', doneAt: '2026-03-01', total: 96 }, { part: 'book', title: '舊的', doneAt: '2024-03-01', total: 100 }] }, 2026);
  assert.equal(r.study.find((x) => x.unit === '本書').raw, 1); assert.equal(r.life[0].raw, 4); assert.equal(r.bestRun, 4); assert.equal(r.busiest.month, 10); assert.deepEqual(r.who, [['小安', 4]]); assert.ok(!JSON.stringify(r.study).includes('舊的'));
  assert.equal(yearReport({}, 2026).empty, true);
});
