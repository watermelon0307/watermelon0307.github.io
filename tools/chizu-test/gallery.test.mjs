// 展覽館的純邏輯：自動佈展、前言、匯出時只公開選好的東西
import test from 'node:test';
import assert from 'node:assert/strict';
import { foreword, pick, plan, sizes, split } from '../../chizu/modules/gallery/plan.mjs';
import { pageOf, publicOf } from '../../chizu/modules/gallery/export.mjs';

const work = (i, more = {}) => ({ ref: 'r' + i, title: '作品' + i, ratio: 0.7, score: null, tags: [], ...more }), many = (n, f = () => ({})) => Array.from({ length: n }, (_, i) => work(i, f(i)));

test('每一區只有一件最大，最大的是最喜歡的；小的一定成對', () => {
  const list = many(9, (i) => ({ score: i === 4 ? 100 : 50 })), z = sizes(list); assert.equal(z[4], 'xl'); assert.equal(z.filter((x) => x === 'xl').length, 1);
  for (let i = 0, run = 0; i <= z.length; i++) { if (z[i] === 's') run++; else { assert.equal(run % 2, 0, z.join()); run = 0; } }
  assert.deepEqual(sizes([]), []); assert.deepEqual(sizes([work(1)]), ['xl']);
});
test('太多件時先留最愛的，順序照原來', () => { const list = many(200, (i) => ({ fav: i % 40 === 3 })), got = pick(list, 48); assert.equal(got.length, 48); assert.equal(got.filter((w) => w.fav).length, 5); assert.deepEqual(got, list.filter((w) => got.includes(w))); });
test('自動分區：照片照地點、收藏照標籤；一件都不會掉，太少就不分', () => {
  const photos = many(12, (i) => ({ photo: true, place: ['台南', '京都', '花蓮'][i % 3], date: `202${i % 3 + 4}-05-01` })), a = plan(photos); assert.deepEqual(a.map((s) => s.title).sort(), ['京都', '台南', '花蓮']); assert.equal(a.reduce((n, s) => n + s.items.length, 0), 12);
  const books = many(10, (i) => ({ tags: [i % 2 ? '小說' : '散文'] })); assert.deepEqual(plan(books).map((s) => s.title).sort(), ['小說', '散文']); assert.equal(plan(many(4)).length, 1);
  assert.deepEqual(split(many(3, (i) => ({ score: [95, 75, 20][i] })), 'score').map((s) => s.title), ['最喜歡的', '很喜歡', '看過了']);
});
test('前言只寫數得出來的事', () => {
  const t = foreword(many(5, (i) => ({ photo: true, place: '京都', date: `202${i}-01-01` })), '張照片'); assert.match(t, /5 張照片/); assert.match(t, /2020 年到 2024 年/); assert.match(t, /京都/); assert.ok(!foreword(many(2), '件').includes('undefined'));
});

const photo = { id: 'a', kind: 'photo', it: { text: '' }, own: '', place: '台南', date: '2026-10-12', title: '台南', text: '那天很熱', size: 'm', ratio: 1.5 }, show = { title: '<b>夏天</b>', sub: '', intro: '第一行\n第二行', hall: { v: 'white' }, sections: [{ title: '台南', text: '', works: [{ ...photo, it: {} }, { id: 'q', kind: 'words', it: {}, title: '', quote: '"好"&壞', size: 's', ratio: 1.3 }] }, { title: '空的', text: '', works: [] }] };
test('照片的日期和地點預設不公開，勾了才有；空的區不出現', () => {
  const safe = publicOf(show); assert.equal(safe.sections.length, 1); const w = safe.sections[0].works[0]; assert.equal(w.title, ''); assert.equal(w.meta, ''); assert.equal(w.text, '那天很熱');
  const open = publicOf(show, { text: false, date: true, place: true }).sections[0].works[0]; assert.equal(open.title, '台南'); assert.match(open.meta, /2026\.10\.12/); assert.equal(open.text, '');
});
test('匯出的網頁：字都轉義過、不連外面、沒選的不會漏出去', () => {
  const html = pageOf(publicOf(show), { '--wall': '#fff', '--on': '#222', '--floor': '#ddd', '--pale': '#eee', '--deep': '#ccc' }, { a: 'data:image/jpeg;base64,AAAA' });
  assert.ok(html.startsWith('<!doctype html>')); assert.ok(html.includes('&lt;b&gt;夏天&lt;/b&gt;') && !html.includes('<b>夏天</b>')); assert.ok(html.includes('&quot;好&quot;&amp;壞') && html.includes('第一行<br>第二行')); assert.ok(!/https?:\/\//.test(html), '不能有外部網址'); assert.ok(!html.includes('2026.10.12')); assert.match(html, /noindex/);
});
