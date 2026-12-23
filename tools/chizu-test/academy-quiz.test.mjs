// 出題、改考卷、錯題間隔、讀書計畫與課文講解
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterTry, checkQuiz, isRight, offlineQuiz, pickQuestions, score } from '../../chizu/modules/academy/quiz.mjs';
import { planStudy, spreadSteps, stagesOf } from '../../chizu/modules/academy/plan.mjs';
import { makeLookup, paragraphsOf, tokensOf } from '../../chizu/modules/academy/explain.mjs';
import { findPatterns } from '../../chizu/modules/academy/patterns.mjs';
import { expand, rawBank } from '../../chizu/modules/academy/bank/index.mjs';
import { checkItems, splitPaper } from '../../chizu/modules/academy/paper-read.mjs';
import { compareSaid } from '../../chizu/modules/academy/say-check.mjs';

test('算分：各類分開算、空白算錯、填空不計較全半形與標點，簡答照自己對的結果', () => {
  const qs = [{ id: 'a', type: 'choice', skill: 'vocab', options: ['x', 'y'], answer: 1 }, { id: 'b', type: 'cloze', skill: 'grammar', answer: 'Ａpple' }, { id: 'c', type: 'choice', skill: 'vocab', options: ['x', 'y'], answer: 0 }, { id: 'd', type: 'short', skill: 'note', answer: '光合作用' }];
  assert.ok(isRight(qs[1], ' apple. ')); const r = score(qs, { a: 1, b: 'apple', d: { text: '光合', ok: null } });
  assert.deepEqual([r.right, r.total, r.percent, r.waiting, r.wrong], [2, 4, 50, 1, [2]]); assert.deepEqual(r.by.find((s) => s.skill === 'vocab'), { skill: 'vocab', right: 1, total: 2 });
});

test('挑題：沒做過的優先，同一篇文章的題目綁在一起，數量不會多出一大截', async () => {
  const raw = await rawBank('ja'), pool = ['vocab', 'grammar', 'reading', 'listening'].flatMap((s) => expand(raw, 'ja', 'N3', s)), a = pickQuestions(pool, 12, { seed: 's' });
  assert.ok(a.length >= 12 && a.length <= 13, String(a.length)); assert.equal(new Set(a.map((q) => q.id)).size, a.length); assert.equal(new Set(a.map((q) => q.skill)).size, 4);
  for (const q of a.filter((x) => x.group)) assert.equal(a.filter((x) => x.group === q.group).length, pool.filter((x) => x.group === q.group).length);
  const vocab = pool.filter((q) => q.skill === 'vocab'), seen = new Map(vocab.slice(0, 5).map((q) => [q.id, 1])), b = pickQuestions(vocab, 5, { seed: 't', seen }); assert.ok(b.every((q) => !seen.has(q.id)));
});

test('錯題：答錯明天再考，連續答對越隔越久，四次後結束，中途錯了從頭來', () => {
  let m = { step: 0, wrong: 1, state: 'open' }; const dues = []; for (const d of ['2026-10-02', '2026-10-05', '2026-10-12']) { m = { ...m, ...afterTry(m, true, d) }; dues.push(m.due); }
  assert.deepEqual(dues, ['2026-10-05', '2026-10-12', '2026-10-26']); assert.equal(afterTry(m, true, '2026-10-26').state, 'cleared'); assert.deepEqual(afterTry(m, false, '2026-10-26'), { step: 0, wrong: 2, state: 'open', due: '2026-10-27', lastAt: '2026-10-26' });
});

test('讀書計畫：每段都在考試前、避開已有的日程、只排勾選的星期，章節一個都不漏', () => {
  const busy = [{ id: 'x', title: '打工', startAt: '2026-10-05T18:00:00+08:00', endAt: '2026-10-05T21:30:00+08:00' }], scope = ['第一章', '第二章', '第三章'];
  const r = planStudy({ title: '期中考', date: '2026-10-16', scope, perDay: 45, days: [1, 2, 3, 4, 5], part: 'eve' }, busy, { from: '2026-10-01', now: '2026-10-01T09:00:00+08:00', tz: 'Asia/Taipei' });
  assert.ok(r.blocks.length >= 9); for (const b of r.blocks) { const day = new Date(b.startAt.slice(0, 10) + 'T12:00Z').getUTCDay(); assert.ok(day >= 1 && day <= 5 && b.startAt < '2026-10-16' && b.startAt.slice(11, 16) >= '18:00' && b.minutes === 45, b.startAt); assert.notEqual(b.startAt.slice(0, 10), '2026-10-05'); }
  for (const s of scope) assert.ok(r.blocks.some((b) => b.scope.includes(s)), s); assert.match(r.blocks.at(-1).title, /總複習/);
  const many = stagesOf('期末', Array.from({ length: 9 }, (_, i) => 'c' + i), 5); assert.equal(many.length, 5); assert.equal(new Set(many.flatMap((x) => x.scope || [])).size, 9);
  assert.throws(() => planStudy({ title: 'x', date: '2026-10-01' }, [], { from: '2026-10-01', now: '2026-10-01T09:00:00+08:00', tz: 'Asia/Taipei' }), /今天/);
  assert.deepEqual(spreadSteps(['a', 'b', 'c'], '2026-10-01', '2026-10-07').map((s) => s.start), ['2026-10-01', '2026-10-03', '2026-10-05']);
});

test('從課文出題：模型引用的句子不在原文、選項重複、答案不在選項裡都丟掉；沒有模型時日韓英中都出得來', () => {
  const text = '光合作用在葉綠體裡進行，會產生氧氣。', item = { type: 'choice', q: '在哪裡進行？', options: ['A. 葉綠體', 'B. 粒線體', 'C. 細胞核', 'D. 液泡'], answer: 'A', explain: '課文寫的', quote: '光合作用在葉綠體裡進行' };
  const r = checkQuiz({ items: [item, { ...item, quote: '課文沒有這句話' }, { ...item, options: ['葉綠體', '葉綠體', '核'], answer: '葉綠體' }, { ...item, answer: '根' }] }, { text });
  assert.equal(r.good.length, 1); assert.equal(r.dropped, 3); assert.equal(r.good[0].options[r.good[0].answer], '葉綠體');
  const src = { en: 'The library opens at nine every morning. Many students borrow novels during the summer holidays. A librarian repaired the broken window yesterday. Visitors must return magazines before Friday. The museum displays ancient pottery from several villages.', ja: '昨日、図書館で新しい本を借りました。週末は友達と映画を見る予定です。会社の近くに大きい公園があります。母は毎朝コーヒーを飲んでから出かけます。来月、北海道へ旅行に行くつもりです。', ko: '어제 도서관에서 새로운 소설을 빌렸습니다. 주말에는 친구와 함께 영화를 볼 예정입니다. 회사 근처에 커다란 공원이 있습니다. 어머니는 아침마다 신문을 읽습니다. 다음 달에 제주도로 여행을 갑니다.', zh: '光合作用是植物利用光能，把二氧化碳和水變成葡萄糖的過程。這個過程發生在葉綠體裡，分成光反應和暗反應。光反應需要光，會分解水並產生氧氣。暗反應不需要光，會把二氧化碳固定成葡萄糖。葉綠體裡的葉綠素會吸收紅光和藍光，所以葉子看起來是綠色。' };
  for (const [lang, text] of Object.entries(src)) { const qs = offlineQuiz(text, { count: 4 }); assert.ok(qs.length >= 2, `${lang} 只出了 ${qs.length} 題`); for (const q of qs) if (q.type === 'choice' && q.options.length > 2) assert.ok(text.includes(q.options[q.answer]), `${lang} ${q.options[q.answer]}`); }
  assert.throws(() => offlineQuiz('太短'), /至少/);
});

test('課文講解：日文活用形、韓文助詞、英文變化都查得到原形；句型認得出來', () => {
  const load = (l) => JSON.parse(readFileSync(new URL(`../../os/academy/${l}.json`, import.meta.url))).vocab.map((v) => ({ ...v, lv: String(v.lv) }));
  const ja = makeLookup(load('ja'), 'ja'), ko = makeLookup(load('ko'), 'ko'), hit = (text, lang, f) => tokensOf(text, lang, f).filter((x) => x.e).map((x) => x.e.w);
  assert.ok(hit('友達と本を読みました。', 'ja', ja).includes('友達')); assert.ok(hit('저는 부모와 사람들을 만났어요.', 'ko', ko).includes('부모'));
  assert.equal(tokensOf('昨日、友達と会った。', 'ja', ja).map((x) => x.t).join(''), '昨日、友達と会った。');
  assert.deepEqual(findPatterns('宿題を忘れてしまったので、先生に聞いてみます。', 'ja').map((p) => p.form), ['〜てしまう', '〜てみる']); assert.ok(findPatterns('집에 오자마자 잤어요.', 'ko').some((p) => p.form === '-자마자')); assert.ok(findPatterns('If I had time, I would go.', 'en').some((p) => p.form.startsWith('if')));
  assert.deepEqual(paragraphsOf('一段\n\n二段\n還是二段'), ['一段', '二段\n還是二段']);
});

test('檢討考卷與跟讀：題號照順序切、內文的年份不算題號；跟讀標出沒聽到的字，漢字假名兩種寫法都認', () => {
  const text = '期中考\n1. 下列何者正確？\n(A) 甲 (B) 乙\n2. 民國 38 年\n1949 年發生什麼事？\n3、請說明原因。';
  assert.deepEqual(splitPaper(text).map((q) => [q.no, q.text.split('\n').length]), [[1, 2], [2, 2], [3, 1]]);
  assert.deepEqual(checkItems({ items: [{ no: 1, q: '下列何者正確？ (A) 甲 (B) 乙', right: false }, { no: 9, q: '這題是模型自己編的' }] }, text).map((x) => [x.no, x.right]), [[1, false]]);
  const r = compareSaid('I like green tea.', 'i like tea', 'en'); assert.equal(r.percent, 75); assert.deepEqual(r.parts.filter((x) => x.hit === false).map((x) => x.t), ['green']);
  assert.equal(compareSaid('水を飲みます。', 'みずをのみます', 'ja', 'みずをのみます。').percent, 100);
});
