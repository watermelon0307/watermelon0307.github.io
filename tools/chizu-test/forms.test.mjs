// 表單的邏輯：條件、算式、驗證、回覆代碼、外來資料、統計。跑法：node --test tools/chizu-test/forms.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { route, problem, finalAnswers, textOf } from '../../chizu/modules/forms/fill/logic.mjs';
import { pack, unpack, findCodes, newKeys, lock, unlock, cut, joinParts, ANSWER } from '../../chizu/modules/forms/fill/pack.mjs';
import { cleanAnswers, cleanParcel } from '../../chizu/modules/forms/clean.mjs';
import { statOf, splitBy } from '../../chizu/modules/forms/stats.mjs';
import { quickDesign, build, cleanDesign, TEMPLATES } from '../../chizu/modules/forms/make.mjs';
import { calculate } from '../../chizu/calc/formula.mjs';

after(() => { setTimeout(() => process.exit(), 100).unref(); });                      // 資料庫的廣播頻道會讓程式不結束
const opt = (...n) => n.map((name, i) => ({ id: 'o' + (i + 1), name }));
const form = { id: 'f1', title: '聚餐', questions: [
  { id: 'come', type: 'single', title: '會來嗎', required: true, options: opt('會', '不會') },
  { id: 'n', type: 'number', title: '幾位', integer: true, min: 1 },
  { id: 'food', type: 'multi', title: '吃什麼', options: opt('火鍋', '燒肉', '都不要'), other: true, max: 2 },
  { id: 'why', type: 'long', title: '為什麼不來' },
  { id: 'sum', type: 'calc', title: '訂金', formula: '{n} * 300', money: true }
], rules: [
  { id: 'r1', if: [{ q: 'come', op: 'is', v: ['o2'] }], do: 'show', to: ['why'] },
  { id: 'r2', if: [{ q: 'come', op: 'is', v: ['o2'] }], do: 'hide', to: ['n', 'food', 'sum'] }
] };
const shown = (a, f = form) => route(f, a, { calculate }).list.map((q) => q.id);

test('條件：依回答顯示、隱藏、跳題、結束；看不到的題目不會留下答案', () => {
  assert.deepEqual(shown({ come: 'o1' }), ['come', 'n', 'food', 'sum']); assert.deepEqual(shown({ come: 'o2' }), ['come', 'why']);
  assert.deepEqual(Object.keys(finalAnswers(form, { come: 'o2', n: 3, why: '有事' }, { calculate })), ['come', 'why']);
  const skip = { ...form, rules: [{ id: 's', if: [{ q: 'come', op: 'is', v: ['o2'] }], do: 'skip', to: ['why'] }] }; assert.deepEqual(shown({ come: 'o2' }, skip), ['come', 'why', 'sum']);
  const end = { ...form, rules: [{ id: 'e', if: [{ q: 'come', op: 'is', v: ['o2'] }], do: 'end', to: [], say: '下次見' }] }; assert.deepEqual(shown({ come: 'o2' }, end), ['come']); assert.ok(route(end, { come: 'o2' }).ended);
  const broken = { ...form, rules: [{ id: 'b', if: [{ q: '不見了', op: 'is', v: ['x'] }], do: 'hide', to: ['n'] }] }; assert.equal(shown({}, broken).includes('n'), true, '寫到一半的條件不作用');
});
test('計算題照回答算出金額，沒填完不亂給數字', () => {
  const a = finalAnswers(form, { come: 'o1', n: 4 }, { calculate }); assert.equal(a.sum, 1200); assert.equal(textOf(form.questions[4], 1200), 'NT$ 1,200');
});
test('驗證說人話：必填、信箱、最多選幾個、整數範圍、寫壞的格式不會當掉', () => {
  assert.ok(problem(form.questions[0], undefined)); assert.equal(problem(form.questions[0], 'o1'), '');
  assert.ok(problem({ id: 'e', type: 'short', format: 'email' }, 'abc')); assert.equal(problem({ id: 'e', type: 'short', format: 'email' }, 'a@b.tw'), '');
  assert.ok(problem(form.questions[2], ['o1', 'o2', { other: '粥' }])); assert.ok(problem(form.questions[1], 0)); assert.ok(problem(form.questions[1], 1.5));
  assert.equal(typeof problem({ id: 'p', type: 'short', format: 'pattern', pattern: '([' }, 'x'), 'string');
});
test('回覆代碼：混在聊天訊息、被換行切開都讀得到，少一個字會被發現', async () => {
  const data = { v: 1, f: 'f1', r: 'abc', a: { why: '出差'.repeat(80) } }, code = await pack(ANSWER, data); assert.ok(code.length < 260, `壓縮後 ${code.length} 字`);
  const chat = `《聚餐》的回覆\n${code.slice(0, 30)}\n${code.slice(30)}\n謝謝！`; const [found] = findCodes(chat); assert.deepEqual(await unpack(ANSWER, found), data);
  await assert.rejects(unpack(ANSWER, code.slice(0, 20) + (code[20] === 'a' ? 'b' : 'a') + code.slice(21)));
});
test('自動送回的內容只有這台打得開，分段亂序到達也拼得回來', async () => {
  const k = await newKeys(), other = await newKeys(), box = await lock(k.pub, '我不吃辣'.repeat(900)), parts = cut('m1', box); assert.ok(parts.length > 1); assert.ok(!box.includes('不吃辣'));
  const [m] = joinParts([...parts].reverse()); assert.ok(m.whole); assert.equal(await unlock(k.key, m.box), '我不吃辣'.repeat(900)); await assert.rejects(unlock(other.key, m.box)); assert.ok(!joinParts(parts.slice(1))[0]?.whole);
});
test('外來的回覆只留認得的：不存在的選項、多出來的欄位、假裝成圖片的網頁都不收', () => {
  const f = { ...form, questions: [...form.questions, { id: 'pic', type: 'file', accept: 'any' }] };
  const a = cleanAnswers(f, { come: 'o9', n: '4', food: ['o1', 'zz', { other: '粥' }], __proto__: { x: 1 }, evil: 1, sum: 999999, pic: [{ name: 'a.html', mime: 'text/html', size: 3, data: 'data:text/html;base64,PGI+' }] });
  assert.equal(a.come, undefined); assert.deepEqual(a.food, ['o1', { other: '粥' }]); assert.equal(a.evil, undefined); assert.equal(a.sum, undefined, '計算題自己算，不信對方給的'); assert.ok(!/html/.test(JSON.stringify(a.pic?.[0]?.mime || '')));
  assert.equal(cleanParcel({ v: 1, f: 'f1', a: 'x' }), null); assert.equal(cleanParcel(null), null);
});
test('統計：複選算人數不算票數的占比，其他寫的字留著；可以依一題分組', () => {
  const rows = [['o1', ['o1', 'o2']], ['o1', ['o1', { other: '粥' }]], ['o2', []]].map(([come, food], i) => ({ id: 'r' + i, title: '甲乙丙'[i], answers: { come, food } })), s = statOf(form.questions[2], rows);
  assert.equal(s.items.find((o) => o.id === 'o1').count, 2); assert.equal(s.n, 2); assert.ok(s.others.some((o) => o.text === '粥')); assert.equal(splitBy(form.questions[0], rows).map((g) => g.rows.length).join(), '2,1');
});
test('貼上現成的題目會變成表單：題號、選項、必填都認得；一句話也做得出來', () => {
  const d = build(quickDesign('班遊調查\n1. 你的名字\n2. 想去哪裡？\nA. 宜蘭\nB. 花蓮\nC. 台東\n3. 有什麼建議')); assert.equal(d.title, '班遊調查'); assert.equal(d.questions.length, 3); assert.deepEqual(d.questions[1].options.map((o) => o.name), ['宜蘭', '花蓮', '台東']); assert.equal(d.questions[1].type, 'single');
  const one = build(quickDesign('週末聚餐，想吃火鍋、燒肉還是義式')); assert.ok(one.questions.some((q) => q.options?.some((o) => o.name === '燒肉'))); for (const t of TEMPLATES) assert.ok(build(t).questions.length >= 2, t.name);
  const c = cleanDesign({ title: 'x', questions: [{ type: '不存在', title: '問' }, { type: 'single', title: '選', options: ['甲', '乙'] }] }); assert.ok(c.questions.length >= 1);
});
test('一句話裡括號內的選項是同一題的，不會被拆成好幾題；換一種標點、換一種寫法都一樣', () => {
  const ask = (t) => build(quickDesign(t)).questions.map((q) => [q.title, q.options?.map((o) => o.name).join('/') || q.type]);
  assert.deepEqual(ask('讀書會報名：姓名、幾點方便（早上、下午、晚上）、想讀的書'), [['姓名', 'short'], ['幾點方便', '早上/下午/晚上'], ['想讀的書', 'short']]);
  assert.deepEqual(ask('做一個報名表：姓名、T 恤尺寸（S、M、L）、素食（是／否）、想說的話'), [['姓名', 'short'], ['T 恤尺寸', 'S/M/L'], ['素食', '是/否'], ['想說的話', 'long']]);
  assert.deepEqual(ask('報名表：姓名、尺寸(S M L XL)、葷素【葷還是素】、交通（開車，火車；走路）').slice(1), [['尺寸', 'S/M/L/XL'], ['葷素', '葷/素'], ['交通', '開車/火車/走路']]);
  assert.deepEqual(ask('聚餐調查：姓名（必填）、哪天有空').map((x) => x[0]), ['姓名', '哪天有空'], '括號裡不是選項的，也不會多出一題');
  const d = build(quickDesign('幫我做一份問卷調查，問大家哪天有空')); assert.equal(d.title, '大家哪天有空'); assert.deepEqual(d.questions.map((q) => [q.title, q.type]), [['你的名字', 'short'], ['哪天有空', 'date']]);
});
