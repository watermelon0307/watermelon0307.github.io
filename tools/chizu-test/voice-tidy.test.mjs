// 聽到的話整理成文字：標點、贅字、分段、誰說的。都是純函式。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { append, clean, compose, finish, isAsk, paras, people, punctuate, setWho, splitWho, spoken, trimFillers } from '../../chizu/modules/voice/tidy.mjs';

const say = (...list) => { let t = 0; return list.map(([gap, text]) => { t += gap; const s = { text, t, end: t + text.length * 0.2, cuts: [] }; t = s.end; return s; }); };

test('唸出來的標點會變成標點；真的在講標點的時候不動', () => {
  assert.equal(spoken('買牛奶 逗號 還有蛋 句號'), '買牛奶，還有蛋。'); assert.equal(spoken('第一行 換行 第二行'), '第一行\n第二行'); assert.equal(spoken('這裡要用逗號的地方'), '這裡要用逗號的地方');
});
test('「嗯、呃」和口吃拿掉，「看看、試試」留著', () => {
  assert.equal(trimFillers('嗯，我我覺得呃可以試試'), '我覺得可以試試'); assert.equal(trimFillers('我們去看看'), '我們去看看'); assert.equal(trimFillers('然後然後就回家'), '然後就回家');
});
test('一口氣說很長，在換小句的地方補逗號；話還沒說完的地方不斷', () => {
  assert.equal(clean({ text: '小安負責場地我來處理報名表週五以前弄好' }), '小安負責場地，我來處理報名表，週五以前弄好'); assert.equal(clean({ text: '這件事讓我來處理就好' }), '這件事讓我來處理就好'); assert.equal(clean({ text: '你今天有還沒有帶的東西嗎' }), '你今天有還沒有帶的東西嗎');
});
test('句子中間停頓：短的補逗號，停久了補句號', () => {
  assert.equal(clean({ text: '先買菜再回家', cuts: [[3, 1.2]] }), '先買菜，再回家'); assert.equal(clean({ text: '先買菜我等一下再打給你', cuts: [[3, 3]] }), '先買菜。我等一下再打給你');
});
test('聽得出在問，也分得出只是在轉述問題', () => {
  for (const q of ['你明天有空嗎', '桌面版什麼時候要做', '要不要再加一點', 'can you review it']) assert.ok(isAsk(q), q); for (const s of ['記得問阿哲星期六有沒有空', '我不知道為什麼', '我們討論一下要怎麼做', '這樣就可以了']) assert.ok(!isAsk(s), s);
});
test('一句一句接起來：停頓決定標點和分段，英文用英文的標點', () => {
  assert.equal(compose(say([0, '今天先看進度'], [0.5, '再看預算'], [3, '那下週誰要負責呢'], [2, '我來'])), '今天先看進度，再看預算。那下週誰要負責呢？我來。'); assert.equal(compose(say([0, 'so today we look at the budget'], [2, 'can you review it'])), 'So today we look at the budget. Can you review it?');
  const long = '這一段講得比較久一點所以字數有超過十二個字'; assert.match(compose(say([0, long], [9, '換一個話題'])), /。\n換一個話題。$/); assert.equal(append('買牛奶', { text: '新的一段' }, 3, { tidy: false }), '買牛奶新的一段');
});
test('錄音的逐字稿補標點，時間一點都不動', () => {
  const was = say([0, '先把活動定下來'], [0.4, '預算要加嗎'], [2, '不夠再說']), got = punctuate(was); assert.deepEqual(got.map((l) => l.text), ['先把活動定下來，', '預算要加嗎？', '不夠再說。']); assert.deepEqual(got.map((l) => [l.t, l.end]), was.map((l) => [l.t, l.end])); assert.equal(was[0].text, '先把活動定下來', '原本的不會被改掉');
});
test('誰說的寫在段落開頭：加上、換人、拿掉', () => {
  const t = '先看首頁\n好'; assert.equal(setWho(t, 0, '小安'), '小安：先看首頁\n好'); assert.equal(setWho('小安：先看首頁\n好', 0, '阿哲'), '阿哲：先看首頁\n好'); assert.equal(setWho('小安：先看首頁', 0, ''), '先看首頁'); assert.deepEqual(splitWho('小安：先看首頁'), { who: '小安', text: '先看首頁' }); assert.equal(splitWho('時間是 12:30').who, ''); assert.deepEqual(people('小安：好\n阿哲：可以\n小安：那就這樣'), ['小安', '阿哲']); assert.equal(paras('小安：好\n可以').length, 2);
});
test('空的、只有標點的不會壞掉', () => { assert.equal(clean({ text: '' }), ''); assert.equal(finish(''), ''); assert.equal(compose([]), ''); assert.deepEqual(punctuate([]), []); assert.equal(clean({ text: '嗯' }), ''); });
