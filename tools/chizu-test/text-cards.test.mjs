// 出題：題目和答案都要能從原文找到依據；內容不夠、不是教材的文章寧可不出。
import test from 'node:test';
import assert from 'node:assert/strict';
import { BLANK, clozeFrom, quizFrom } from '../../chizu/text/cards.mjs';
import { fold } from '../../chizu/text/hans.mjs';
import { plain } from '../../chizu/text/lines.mjs';
import { isSynonym } from '../../chizu/text/synonyms.mjs';
import { CORPUS } from './text-corpus.test.mjs';

const doc = (id) => CORPUS.find((d) => d.id === id).text, STUDY = ['bio-mitochondria', 'econ-inflation', 'history-industrial', 'japanese-grammar', 'chem-acid', 'code-closure', 'geo-taiwan'];
const norm = (s) => fold(plain(s)).replace(/\s+/g, '');

test('每一題都有依據：答案在原文裡、位置對得回去、填回空格就是原句', () => {
  for (const d of CORPUS) for (const q of [...quizFrom(d.text, { count: 12 }), ...clozeFrom(d.text)]) {
    const source = norm(d.text.slice(...q.span));
    assert.ok(q.q && q.span[0] < q.span[1] && q.explain, d.id);
    if (q.type === 'truefalse') { assert.equal(typeof q.answer, 'boolean'); continue; }
    assert.ok(norm(d.text).includes(norm(q.answer).replace(/\([^()]*\)$/, '').slice(0, 12)), `${d.id} ${q.answer}`);
    if (q.type !== 'cloze') continue;
    const parts = fold(q.q).replace(/\s+/g, '').split(BLANK);
    assert.ok(parts.length > 1 && !parts.join('□').includes(norm(q.answer)), q.q);
    assert.ok(parts.every((p) => source.includes(p)), q.q);
  }
});

test('選擇題：四個選項、一個正確、不重複、沒有意思一樣的、題目不會洩漏答案', () => {
  let n = 0;
  for (const d of CORPUS) for (const q of quizFrom(d.text, { count: 12, types: ['choice'] })) {
    n++;
    assert.equal(q.options.length, 4, q.q);
    assert.equal(new Set(q.options.map(fold)).size, 4, q.options.join());
    assert.equal(q.options.filter((o) => o === q.answer).length, 1);
    assert.ok(!q.options.some((o) => o !== q.answer && isSynonym(o, q.answer)), q.options.join());
    assert.ok(!fold(q.q).includes(fold(q.answer)) || q.answer.length < 3, q.q);
  }
  assert.ok(n >= 30, `${n} 題`);
});

test('是非題有對有錯，錯的那句和原句真的不同', () => {
  let yes = 0, no = 0;
  for (const d of CORPUS) for (const q of quizFrom(d.text, { count: 12, types: ['truefalse'] })) {
    if (q.answer) yes++; else { no++; assert.notEqual(fold(q.q), fold(q.explain)); }
  }
  assert.ok(yes >= 10 && no >= 10 && yes / (yes + no) > 0.3 && yes / (yes + no) < 0.7, `對 ${yes} 錯 ${no}`);
});

test('同一份測驗裡同一句只出一題，照原文順序，題型有混', () => {
  for (const id of STUDY) {
    const list = quizFrom(doc(id), { count: 8 }), from = list.map((q) => q.span[0]);
    assert.ok(list.length >= 4, id);
    assert.equal(new Set(from).size, from.length, id);
    assert.deepEqual(from, [...from].sort((a, b) => a - b));
    assert.ok(new Set(list.map((q) => q.type)).size >= 2, id);
  }
});

test('教材出得了題，日記、清單、會議、食譜、公告、太短的不出', () => {
  for (const id of ['diary-rain', 'braindump', 'list-groceries', 'moving-checklist', 'standup', 'gratitude', 'meeting-homepage', 'recipe-noodles', 'dream', 'letter-mom', 'homework', 'party-plan', 'workout-log']) { assert.deepEqual(quizFrom(doc(id)), [], id); assert.deepEqual(clozeFrom(doc(id)), [], id); }
  for (const x of ['', null, undefined, '粒線體是細胞的能量工廠。', '好', '。。。', '```js\nconst a = 1;\n```']) { assert.deepEqual(quizFrom(x), [], String(x)); assert.deepEqual(clozeFrom(x), []); }
});

test('可以指定題數和題型；每次出的一樣，換一個字就可能不同', () => {
  const text = doc('econ-inflation');
  assert.equal(quizFrom(text, { count: 3 }).length, 3);
  assert.deepEqual(quizFrom(text, { count: 0 }), []);
  assert.deepEqual(quizFrom(text, { types: [] }), []);
  assert.deepEqual(quizFrom(text, { types: ['沒有這種'] }), []);
  for (const type of ['cloze', 'choice', 'truefalse', 'short']) assert.ok(quizFrom(text, { count: 3, types: [type] }).every((q) => q.type === type));
  assert.deepEqual(quizFrom(text), quizFrom(text));
  assert.equal(quizFrom(text).length, 5);
  assert.ok(clozeFrom(text, { max: 2 }).length === 2);
});

test('單字表兩個方向都會考，選項來自同一張表', () => {
  const table = '| 單字 | 意思 |\n| --- | --- |\n' + [['諦める', '放棄'], ['慌てる', '慌張'], ['締め切り', '截止日期'], ['余裕', '從容'], ['勉強', '學習'], ['会議', '開會']].map((r) => `| ${r[0]} | ${r[1]} |`).join('\n');
  const list = quizFrom(table, { count: 6, types: ['choice'] }), all = table.match(/[^|\s-]+/g);
  assert.equal(list.length, 6);
  assert.ok(list.every((q) => q.options.every((o) => all.includes(o))));
  assert.ok(list.some((q) => q.q.includes('是什麼意思')) && list.some((q) => q.q.includes('的意思是')));
});
