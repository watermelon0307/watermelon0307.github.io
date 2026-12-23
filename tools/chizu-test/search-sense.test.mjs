// 聽懂一句想得起一點點的話，和打錯字、只打讀音也找得到。
import test from 'node:test';
import assert from 'node:assert/strict';
import { sense } from '../../chizu/core/search/sense.mjs';
import { createEngine } from '../../chizu/core/search/engine.mjs';
import { tintsOf } from '../../chizu/core/search/tint.mjs';

const NOW = '2026-12-23T15:00:00+08:00', read = (t, more) => sense(t, { now: NOW, people: ['阿明', '林小安'], ...more }), chip = (r, type) => r.chips.find((c) => c.type === type);

test('一句話拆成要找的字和條件，每個條件可以單獨拿掉', () => {
  const r = read('之前那個紫色特效的角色模型');
  assert.equal(r.words, '紫色特效 角色模型'); assert.deepEqual(r.chips.map((c) => c.id), ['time', 'color:purple', 'kind:model']); assert.equal(chip(r, 'time').to, '2026-12-20');
  const loose = read('之前那個紫色特效的角色模型', { off: ['time', 'kind:model'] }); assert.deepEqual(loose.chips.map((c) => c.id), ['color:purple']); assert.equal(loose.words, '紫色特效 角色模型', '拿掉的種類要放回去當成一般的字');
});

test('時間往回算：沒說哪一年就是最近過去的那一次', () => {
  const day = (t) => { const c = chip(read(t), 'time'); return c && [c.from, c.to]; };
  assert.deepEqual(day('去年夏天拍的海邊照片'), ['2025-06-01', '2025-08-31']); assert.deepEqual(day('上週三下午的筆記'), ['2026-12-16', '2026-12-16']); assert.deepEqual(chip(read('上週三下午的筆記'), 'time').hours, [12, 19]);
  assert.deepEqual(day('十月的帳單'), ['2026-10-01', '2026-10-31']); assert.deepEqual(day('兩年前暑假的日記'), ['2024-07-01', '2024-08-31']); assert.deepEqual(day('三月以前的發票'), [null, '2026-03-01']); assert.deepEqual(day('上個月底的會議'), ['2026-11-21', '2026-11-30']);
});

test('種類只看最後講的那個東西，一般的詞不會被誤會成條件', () => {
  for (const t of ['會議預算', '地圖', '筆記', '去年', '目的地清單', '設計圖書館']) assert.deepEqual([t, read(t).chips.length, read(t).words], [t, 0, t]);
  assert.deepEqual(read('上週寫的那則有表格的筆記').chips.map((c) => c.id), ['time', 'has:table', 'kind:note']); assert.deepEqual(read('阿明傳給我的合約檔案').chips.map((c) => c.id), ['who:阿明', 'kind:file']);
  assert.equal(read('上次開會的錄音').order, 'new'); assert.deepEqual(read('还没做完的报告任务').chips.map((c) => c.id), ['state:open', 'kind:task'], '簡體也聽得懂');
  assert.deepEqual(read('"紫色特效" -草稿 tag:工作').words, '"紫色特效" -草稿 tag:工作', '有寫搜尋語法就照原樣');
});

test('打錯同音字、打漏字、只打注音或拼音開頭都找得到', () => {
  const e = createEngine(), doc = (title, text) => ({ title, text, tags: [], kind: 'note', time: NOW });
  e.add([['a', doc('會議記錄：十二月預算', '場地費用與講師名單')], ['b', doc('澪 Mio 角色模型', '綁好骨架')], ['c', doc('番茄鐘的做法', '一次只做一件事')], ['d', doc('京都旅行', '清水寺')], ['e', doc('會議預算草稿', '預算先抓十二萬')]]);
  const top = (q) => e.search(q).hits[0]?.id; assert.equal(top('會義記錄'), 'a'); assert.equal(e.search('會義記錄').fixed, '會議記錄'); assert.equal(top('番茄中'), 'c'); assert.equal(top('角色模形'), 'b'); assert.equal(top('会议记录'), 'a');
  assert.equal(top('ㄈㄑㄓ'), 'c'); assert.equal(top('jsmx'), 'b'); assert.equal(top('huiyijilu'), 'a'); assert.equal(e.search('會議預算').fixed, '', '本來就對的不要改');
  e.remove(['c']); assert.equal(e.search('番茄鐘').hits.length, 0); const again = createEngine(); again.load(e.dump()); assert.equal(again.search('會義記錄').hits[0].id, 'a', '存起來再讀一樣');
});

test('主色對得到平常說的顏色', () => {
  assert.ok(tintsOf([['#7e57c2', 60]]).has('purple')); assert.ok(tintsOf([['#4a90d9', 40]]).has('blue')); assert.ok(tintsOf([['#f4b6c2', 40]]).has('pink')); assert.ok(tintsOf([['#6b4226', 40]]).has('brown')); assert.ok(!tintsOf([['#7e57c2', 2], ['#ffffff', 90]]).has('purple'), '只有一點點不算');
});
