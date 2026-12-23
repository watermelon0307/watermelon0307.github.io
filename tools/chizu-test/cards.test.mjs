// 知識卡片的純邏輯：填空、對答案、今天的牌、考試模式、保留率、表格進出
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../chizu/modules/cards/model.mjs';
import * as P from '../../chizu/modules/cards/plan.mjs';
import * as T from '../../chizu/modules/cards/table.mjs';
const NOW = '2026-12-23T09:00:00+08:00', day = (n) => P.outlook({ cards: [], decks: [], now: NOW, days: 60 })[n].date;
const old = (id, due, more = {}) => ({ id, deckId: 'd', due: `${due}T04:00:00+08:00`, createdAt: id, srs: { state: 'review', stability: 10, difficulty: 5, reps: 3, lapses: 0, scheduledDays: 10, elapsedDays: 0, learningSteps: 0, lastReview: '2026-12-10T09:00:00+08:00' }, log: [], ...more });
const fresh = (n, more = {}) => Array.from({ length: n }, (_, i) => ({ id: `n${String(i).padStart(3, '0')}`, deckId: 'd', due: '2026-12-01', srs: null, createdAt: String(i).padStart(4, '0'), log: [], ...more }));

test('填空：提示、同號、巢狀、公式的大括號、還沒打完的', () => {
  const s = '水在 {{c1::100::數字}} 度{{c2::沸騰}}，{{c1::1 大氣壓}}';
  assert.deepEqual(M.clozeNumbers(s), [1, 2]); assert.equal(M.clozeSide(s, 1, 'q', { marks: false }), '水在 [數字] 度沸騰，[…]'); assert.equal(M.clozeAnswer(s, 1), '100、1 大氣壓'); assert.equal(M.clozePlain(s), '水在 100 度沸騰，1 大氣壓');
  assert.equal(M.clozeAnswer('{{c1::$\\frac{1}{x^{2}}$}} 是答案', 1), '$\\frac{1}{x^{2}}$'); assert.equal(M.clozeAnswer('{{c1::台灣的{{c2::玉山}}}}', 1), '台灣的玉山'); assert.deepEqual(M.clozeNumbers('{{c1::還沒打完'), []); assert.equal(M.clozePlain('{{c1::還沒打完'), '{{c1::還沒打完');
  const a = M.addCloze('玉山很高', 0, 2); assert.equal(a.text, '{{c1::玉山}}很高'); assert.equal(M.addCloze(a.text, 10, 12).text, '{{c1::玉山}}{{c2::很高}}'); assert.equal(a.text.slice(a.from, a.to), '玉山');
});
test('一份內容拆成幾張；改內容時同一個空沿用原本那張', () => {
  assert.equal(M.cardsOf({ type: 'both', front: '犬', back: '狗' })[1].front, '狗'); assert.equal(M.cardsOf({ type: 'choice', front: '2+2', options: ['3', '', '4'], answer: [2] })[0].back, '4');
  const made = M.cardsOf({ type: 'cloze', text: '{{c1::一}}{{c2::二}}' }).map((c, i) => ({ ...c, id: 'k' + i })), r = M.planSave(made, { type: 'cloze', text: '{{c2::貳}}{{c3::三}}' });
  assert.deepEqual([r.update.map(([id, x]) => id + x.back), r.create.map((x) => x.ord), r.remove], [['k1貳'], [3], ['k0']]);
  assert.match(M.checkSpec({ type: 'cloze', text: '沒有挖空' }), /挖空/); assert.equal(M.checkSpec({ type: 'basic', front: 'a', back: 'b' }), null); assert.match(M.checkSpec({ type: 'choice', front: 'q', options: ['a', 'b'], answer: [] }), /哪一個/);
});
test('打字作答：大小寫全形標點不計較、多種寫法、標出錯在哪', () => {
  const ok = (a, b) => assert.ok(M.checkAnswer(a, b).ok, `${a} ＝ ${b}`); ok('PARIS', 'Paris'); ok('ｐａｒｉｓ。', 'Paris'); ok('蘋果', '苹果'); ok('colour', 'color / colour'); ok('たべる', '食べる（たべる）'); ok('巴黎', '**巴黎**');
  const near = M.checkAnswer('necesary', 'necessary'); assert.ok(near.near && !near.ok); assert.equal(near.grade, 2); assert.equal(near.parts.filter((p) => p.op === 'add').map((p) => p.text).join(''), 's'); assert.equal(near.parts.filter((p) => p.op !== 'del').map((p) => p.text).join(''), 'necessary');
  assert.ok(M.checkAnswer('cafe', 'café').near); assert.equal(M.checkAnswer('完全不同', '巴黎').grade, 1); assert.equal(M.checkAnswer('', '巴黎').grade, 1); assert.ok(!M.checkAnswer('cat', 'cut').near, '很短的字差一個就是錯');
});
test('老是忘的卡：看得出為什麼難記，能拆開', () => {
  const c = { front: '光合作用需要', back: '1. 光\n2. 水\n3. 二氧化碳' }; assert.equal(M.adviceFor(c)[0].action, 'split'); assert.deepEqual(M.clozeNumbers(M.splitSpec(c).text), [1, 2, 3]);
  assert.equal(M.adviceFor({ front: 'affect', back: '影響（動詞）' }, { front: 'effect' })[0].why.includes('effect'), true); assert.equal(M.lookAlike({ id: 'a', front: 'affect' }, [{ id: 'b', front: 'effect' }, { id: 'c', front: 'banana' }]).id, 'b');
  assert.deepEqual(M.duplicateCards([{ id: 'a', front: 'Apple', back: '蘋果' }, { id: 'b', front: 'apple ', back: '蘋果' }, { id: 'c', front: '梨', back: 'x', group: 'g' }, { id: 'd', front: '梨', back: 'x', group: 'g' }]), [{ ids: ['a', 'b'], why: '兩面都一樣' }]);
});
test('今天的牌：上限、暫停、同組不同天、學過的扣掉名額', () => {
  const decks = [{ id: 'd', title: '日文', perDay: 5 }, { id: 'k', title: '文法', parentId: 'd', perDay: 3 }, { id: 'p', title: '停', paused: true }], cards = [...fresh(10), ...fresh(10).map((c) => ({ ...c, id: 'k' + c.id, deckId: 'k' })), old('o1', '2026-12-20'), old('o2', '2026-12-25'), old('s', '2026-12-01', { srs: { ...old('x', '2026-12-01').srs, suspended: true } }), old('pp', '2026-12-01', { deckId: 'p' }), old('b', '2026-12-01', { bury: '2026-12-23' })];
  const q = P.queueOf({ cards, decks, now: NOW }); assert.deepEqual([q.counts.old, q.counts.fresh], [1, 5]); assert.equal(q.rest.fresh > 0, true); assert.equal(P.queueOf({ cards, decks, now: NOW, deckId: 'k' }).counts.fresh, 3); assert.equal(P.queueOf({ cards, decks, now: NOW, ahead: 3 }).counts.old, 2); assert.equal(P.queueOf({ cards, decks, now: NOW, more: 4 }).counts.fresh, 9);
  const pair = [fresh(1)[0], { ...fresh(1)[0], id: 'zz' }].map((c) => ({ ...c, group: 'g' })); assert.equal(P.queueOf({ cards: pair, decks, now: NOW }).counts.fresh, 1);
  let c = fresh(1)[0]; c = { ...c, ...P.answer(c, 3, NOW, {}, 4000) }; assert.equal(c.log[0][3], 0); const q2 = P.queueOf({ cards: [c, ...fresh(10).slice(1)], decks, now: '2026-12-23T09:01:00+08:00' }); assert.equal(q2.counts.fresh, 4); assert.equal(q2.waiting.length, 1); assert.equal(q2.done, 1); assert.equal(P.queueOf({ cards: [c], decks, now: '2026-12-23T09:30:00+08:00' }).list.length, 1);
  assert.deepEqual(P.weave([1, 2, 3, 4], ['a', 'b']), [1, 2, 'a', 3, 4, 'b']); const loop = P.deckTree([{ id: 'x', title: 'x', parentId: 'y' }, { id: 'y', title: 'y', parentId: 'x' }]); assert.equal(loop.kids(null).length, 2, '繞成一圈也不會消失');
});
test('考試日期：在那之前學完，考前一週都會再看一次，考完恢復', () => {
  const decks = [{ id: 'd', title: '期末', exam: '2027-01-02', perDay: 2 }], cards = fresh(40), plan = P.examPlan('2027-01-02', '2026-12-23', 40, 0); assert.deepEqual([plan.left, plan.learn, plan.perDay], [10, 7, 6]); assert.equal(P.queueOf({ cards, decks, now: NOW }).counts.fresh, 6);
  const out = P.outlook({ cards, decks, now: NOW, days: 10 }); assert.equal(out.reduce((n, d) => n + d.fresh, 0), 40); assert.ok(out.slice(7).every((d) => d.fresh === 0), '最後幾天不學新的');
  const rules = P.rulesFor(P.deckTree(decks), 'd'), far = Array.from({ length: 20 }, (_, i) => old('f' + i, '2027-03-01')), days = far.map((c) => P.dueOn(c, rules, NOW)); assert.ok(days.every((d) => d >= '2026-12-26' && d < '2027-01-02'), days.join()); assert.ok(new Set(days).size > 2, '分散在不同天'); assert.equal(P.srsOpts(rules, NOW).maxDays, 9);
  assert.equal(P.dueOn(far[0], rules, '2027-01-05T09:00:00+08:00'), '2027-03-01'); assert.equal(P.queueOf({ cards, decks, now: '2027-01-05T09:00:00+08:00' }).counts.fresh, 2);
});
test('記得住嗎：只算隔天以後到期才看的；時區用使用者的', () => {
  const at = (d, h) => Date.parse(`${d}T${h}:00+08:00`) / 1000, c = old('a', '2026-12-30', { log: [[at('2026-12-20', '23:30'), 3, 1, 0, 5000], [at('2026-12-21', '00:30'), 1, 0, 1, 5000], [at('2026-12-22', '08:00'), 3, 4, 2, 5000], [at('2026-12-23', '08:00'), 1, 0, 2, 5000]] });
  const days = P.reviewDays([c], NOW); assert.deepEqual([...days.keys()], ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23']); const r = P.keepRate(days, '2026-12-01', '2026-12-31'); assert.deepEqual([r.asked, r.kept, r.n], [2, 1, 4]); assert.equal(P.keepWeeks(days, NOW).at(-1).value, null, '太少就不下結論');
  assert.equal(day(1), '2026-12-24');
});
test('表格：CSV 標題列、Quizlet、引號換行、每行一種符號', () => {
  const a = T.readTable('單字,意思,標籤\napple,"蘋果, 水果",水果\n"two\nlines",兩行,'); assert.deepEqual(T.guessRoles(a), ['front', 'back', 'tags']); const s = T.toSpecs(a, T.guessRoles(a)); assert.equal(s.specs.length, 2); assert.equal(s.specs[0].back, '蘋果, 水果'); assert.equal(s.specs[1].front, 'two\nlines');
  const q = T.readTable('犬\t狗\n猫\t貓\n鳥\t鳥, 小鳥'); assert.equal(q.rows.length, 3); assert.equal(q.rows[2][1], '鳥, 小鳥'); assert.deepEqual(T.guessRoles(q), ['front', 'back']);
  assert.deepEqual(T.readTable('1. 光合作用：植物用光做養分\n2. 呼吸作用：分解養分').rows[0], ['光合作用', '植物用光做養分']); assert.deepEqual(T.readTable('dog - 狗\ncat - 貓').rows[1], ['cat', '貓']); assert.equal(T.readTable('只有一行沒有分隔'), null); assert.equal(T.readTable('   '), null);
});
test('匯出：CSV 一份內容一列，Anki 文字檔分成三種、換行與公式還在', () => {
  const both = M.cardsOf({ type: 'both', front: '犬', back: '狗' }).map((c) => ({ ...c, group: 'g', tags: ['N5 單字'] })), cards = [...both, { type: 'cloze', text: '{{c1::玉山}}', extra: '台灣', group: 'h', ord: 1 }, { type: 'basic', front: '**面積**', back: '$\\pi r^2$\n第二行' }, { type: 'mask', front: 'x', back: '' }];
  const csv = T.toCsv(cards, { deckName: () => '日文' }); assert.equal(csv.split('\n').filter((l) => l.startsWith('日文')).length, 4); const out = T.toAnkiText(cards, { deckName: () => '日文 › N5' }); assert.deepEqual(out.files.map((f) => [f.name, f.count]), [['基本', 1], ['雙向', 1], ['填空', 1]]); assert.equal(out.skipped, 1); assert.match(out.files[0].text, /日文::N5\t<strong>面積<\/strong>\t\\\(\\pi r\^2\\\)<br>第二行/); assert.match(out.files[1].text, /N5_單字/);
  const back = T.readTable(out.files[0].text); assert.equal(back.html, true); assert.equal(back.rows.length, 1);
});
