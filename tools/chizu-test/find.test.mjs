// 比對名字和找東西：大小寫、全形半形、繁體簡體都當成一樣
import test from 'node:test';
import assert from 'node:assert/strict';
import { same, has, wordsOf, foldText, foldReady, warmFind } from '../../chizu/core/find.mjs';

test('對照表還沒到：只比大小寫；到了以後繁簡、全形都對得上', async () => {
  assert.equal(foldReady(), false); assert.ok(same(' Netflix', 'netflix ')); assert.equal(same('会议', '會議'), false); await warmFind(); assert.equal(foldReady(), true);
  for (const [a, b] of [['会议', '會議'], ['ＡＢＣ', 'abc'], ['小说大纲', '小說大綱'], ['记账本', '記帳本'], ['Spotify', 'SPOTIFY']]) assert.ok(same(a, b), `${a}＝${b}`);
  for (const [a, b] of [['會議', '會議室'], ['', '會議'], ['小安', '小安安']]) assert.equal(same(a, b), false, `${a}≠${b}`);
});
test('空白、沒有名字的不會壞；找東西時每個詞都要有', async () => {
  await warmFind(); assert.ok(same(null, undefined)); assert.ok(same('', '  ')); assert.ok(has('週三的會議記錄', '会议 週三')); assert.equal(has('週三的會議記錄', '会议 週四'), false); assert.ok(has(['標題', null, '內文有起司'], '起司')); assert.ok(has('什麼都可以', '   ')); assert.deepEqual(wordsOf(' 甲  乙 ').length, 2); assert.equal(foldText(12), '12');
});
