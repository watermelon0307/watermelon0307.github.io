// 收藏館的純邏輯：追番的時間、季度、別站的匯出檔
import test from 'node:test';
import assert from 'node:assert/strict';
import { airOf, behind, nextText, seasonOf, weekOf } from '../../chizu/modules/collection/air.mjs';
import { readExport } from '../../chizu/modules/collection/csv.mjs';

const at = (s) => new Date(s).getTime(), show = { firstAir: '2026-10-03', airTime: '25:30', total: 12, at: 0 };

test('25:30 是隔天凌晨一點半，播出前一集都不算', () => {
  const before = airOf(show, at('2026-10-04T01:00')), after = airOf(show, at('2026-10-04T02:00'));
  assert.deepEqual([before.latest, before.nextNo, before.next], [0, 1, at('2026-10-04T01:30')]);
  assert.deepEqual([after.latest, after.nextNo, after.next], [1, 2, at('2026-10-11T01:30')]);
  assert.equal(nextText(before, at('2026-10-04T01:00')), '今天 1:30 第 1 集');
});
test('播完就不再有下一集；停播過的集數往後延', () => {
  const end = airOf(show, at('2027-02-01T00:00')); assert.deepEqual([end.latest, end.next, end.over], [12, null, true]);
  const now = at('2026-10-20T12:00'); assert.equal(airOf(show, now).latest, 3); assert.equal(airOf({ ...show, airGap: 1 }, now).latest, 2);
  assert.equal(behind({ ...show, at: 1 }, now), 2); assert.equal(behind({ at: 3 }, now), 0);
});
test('這週更新什麼：排在播出那天，還沒開播和播完的不出現', () => {
  const week = weekOf([{ ...show, id: 'a' }, { id: 'b', firstAir: '2026-10-13', airTime: '20:00' }, { id: 'c', airDay: 1, airTime: '08:00' }, { id: 'd', firstAir: '2025-01-04', total: 12 }], '2026-10-07', at('2026-10-07T12:00'));
  const got = week.flatMap((d) => d.list.map((x) => [d.date, x.item.id, x.no])); assert.equal(week.length, 7);
  assert.deepEqual(got, [['2026-10-05', 'c', null], ['2026-10-10', 'a', 2]]);
});
test('季度：一月冬、四月春、七月夏、十月秋', () => assert.deepEqual(['2026-01-05', '2026-04-09', '2026-07-01', '2026-10-03', ''].map(seasonOf), ['2026 冬', '2026 春', '2026 夏', '2026 秋', '']));

test('Goodreads：書架換成狀態，五星換成百分，同一本只收一次', () => {
  const r = readExport('goodreads_library_export.csv', '\ufeffTitle,Author,ISBN13,My Rating,Number of Pages,Date Read,Exclusive Shelf\n"挪威的森林, 上",村上春樹,"=""9789571234567""",4,320,2026/03/09,read\nDune,Frank Herbert,,0,600,,to-read\nDune,Frank Herbert,,0,600,,to-read\n');
  assert.equal(r.name, 'Goodreads'); assert.equal(r.part, 'book'); assert.equal(r.rows.length, 2); assert.equal(r.skipped, 1);
  const [a, b] = r.rows; assert.deepEqual([a.title, a.creator, a.isbn, a.score, a.total, a.doneAt, a.state], ['挪威的森林, 上', '村上春樹', '9789571234567', 80, 320, '2026-03-09', 'done']); assert.equal(b.state, 'want'); assert.equal(b.score ?? null, null);
});
test('Letterboxd：看過的有日期和半星，片單匯出算想看', () => {
  const one = readExport('diary.csv', 'Date,Name,Year,Letterboxd URI,Rating,Watched Date\n2026-02-02,Yi Yi,2000,https://boxd.it/1,4.5,2026-02-01\n').rows[0]; assert.deepEqual([one.title, one.year, one.score, one.doneAt, one.state], ['Yi Yi', 2000, 90, '2026-02-01', 'done']);
  assert.equal(readExport('watchlist.csv', 'Date,Name,Year,Letterboxd URI\n2026-02-02,Yi Yi,2000,https://boxd.it/1\n').rows[0].state, 'want');
});
test('豆瓣和 MyAnimeList 都讀得懂', () => {
  const d = readExport('豆瓣电影.csv', '标题,个人评分,打分日期,我的短评,状态\n海街日记 / Our Little Sister,5,2026-01-04,想再看,看过\n'); assert.equal(d.name, '豆瓣'); assert.equal(d.part, 'movie'); assert.deepEqual([d.rows[0].title, d.rows[0].score, d.rows[0].state], ['海街日记', 100, 'done']);
  const m = readExport('animelist.xml', '<?xml version="1.0"?><myanimelist><anime><series_title><![CDATA[Frieren & Fern]]></series_title><series_episodes>28</series_episodes><my_watched_episodes>10</my_watched_episodes><my_start_date>2026-01-02</my_start_date><my_finish_date>0000-00-00</my_finish_date><my_score>9</my_score><my_status>Watching</my_status></anime></myanimelist>');
  assert.equal(m.part, 'anime'); assert.deepEqual([m.rows[0].title, m.rows[0].at, m.rows[0].total, m.rows[0].score, m.rows[0].state, m.rows[0].doneAt ?? null], ['Frieren & Fern', 10, 28, 90, 'doing', null]);
});
test('選錯檔案時說得清楚', () => {
  assert.throws(() => readExport('a.html', '<html></html>'), /不是 CSV/); assert.throws(() => readExport('a.csv', 'x,y\n1,2\n'), /名稱/);
});
