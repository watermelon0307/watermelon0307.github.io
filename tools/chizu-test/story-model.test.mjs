// 分支劇情的規則：檢查、結局路線、試玩、匯出、讀回 Twee。
import test from 'node:test';
import assert from 'node:assert/strict';
import { check, link, makeNode, readLines, routes, stats, tidy, wires } from '../../chizu/modules/story/model.mjs';
import { begin, choose, fill, look, next, replay } from '../../chizu/modules/story/run.mjs';
import { toJSON, toRenpy, toRows, toTwee, toYarn } from '../../chizu/modules/story/formats.mjs';
import { fromTwee } from '../../chizu/modules/story/twee-read.mjs';
import { tale } from '../../chizu/modules/story/tale.mjs';

const story = { title: '晚潮郵局', ...tale() }, cast = new Map([['shen', { title: '沈渡', color: '#7d8fa3' }], ['egret', { title: '白鷺' }], ['zhou', { title: '周晚' }], ['deng', { title: '阿燈' }]]), who = (id) => cast.get(id)?.title, end = (s) => story.doc.nodes.find((n) => n.type === 'end' && n.data.title === s);

test('四個結局都走得到，照那條路試玩真的會停在那個結局', () => {
  const { found, full } = routes(story); assert.equal(full, true); assert.equal(found.size, 4);
  for (const [id, picks] of found) assert.equal(look(story, replay(story, picks)).node, id);
  assert.equal(stats(story).ends, 4);
});
test('範例劇情沒有任何要修的地方', () => assert.deepEqual(check(story, who), []));
test('檢查找得到：走不到、沒接、變數不見、退場又說話、太長', () => {
  const s = structuredClone(story), lost = makeNode('talk', { lines: [{ id: 'x', who: null, text: '字'.repeat(95) }] }); s.doc.nodes.push(lost); const pick = s.doc.nodes.find((n) => n.type === 'pick'); s.doc.edges = s.doc.edges.filter((e) => e.from.port !== pick.data.options[0].id); s.vars = s.vars.filter((v) => v.id !== 'oil');
  const first = s.doc.nodes.find((n) => n.type === 'talk'), gone = makeNode('do', { sets: [], out: ['egret'] }); s.doc.nodes.push(gone); const e = s.doc.edges.find((x) => x.from.node === first.id), to = e.to.node; e.to.node = gone.id; s.doc.edges.push(link(gone.id, 'out', to));
  const text = check(s, who).map((i) => i.text).join('\n'); for (const want of ['走不到', '沒有接下去', '不存在的變數', '白鷺已經退場', '超過 90 個字']) assert.match(text, new RegExp(want));
});
test('條件不成立的選項不能選；變數照選項變', () => {
  let s = begin(story); const run = () => { while (look(story, s).kind === 'line') s = next(story, s); return look(story, s); }; let v = run(); assert.equal(v.kind, 'pick'); s = choose(story, s, v.options[1].id); assert.equal(s.state.trust, 2); v = run(); const lamp = v.options.find((o) => o.id === 'o6'); assert.equal(lamp.ok, false); assert.equal(choose(story, s, 'o6'), s);
  s = choose(story, s, 'o5'); v = run(); assert.equal(v.options.length, 2); s = choose(story, s, 'o8'); assert.equal(run().title, '沒有寄出的信'); assert.equal(s.log.filter((l) => l.pick).length, 3);
});
test('存檔是普通資料：存起來再讀，接著玩結果一樣', () => { let s = begin(story); for (let i = 0; i < 6; i++) s = next(story, s); const back = JSON.parse(JSON.stringify(s)); assert.deepEqual(look(story, next(story, back)), look(story, next(story, s))); });
test('台詞裡的 {變數} 會換成現在的值', () => assert.equal(fill('你有 {燈油} 罐，{沒有這個}', { oil: 3 }, story.vars), '你有 3 罐，{沒有這個}'));
test('貼上對話：認得角色、表情、旁白', () => {
  const list = readLines('沈渡（驚訝）：可是鐘還沒……\n旁白：門開了\n海退了。\n陌生人：你好', [{ id: 'shen', title: '沈渡' }]); assert.deepEqual(list.map((l) => [l.who, l.face || '', l.text]), [['shen', '驚訝', '可是鐘還沒……'], [null, '', '門開了'], [null, '', '海退了。'], [null, '', '陌生人：你好']]);
});
test('Twee 來回一趟：結局、選法、條件都還在', () => {
  const text = toTwee(story, cast), back = fromTwee(text, [...cast].map(([id, p]) => ({ id, title: p.title }))), again = { title: back.title, vars: back.vars, doc: back.doc }; assert.equal(back.title, '晚潮郵局'); assert.deepEqual(back.notes, []);
  const { found } = routes(again), names = [...found.keys()].map((id) => again.doc.nodes.find((n) => n.id === id).data.title).sort(); assert.deepEqual(names, ['寄給十年前的自己', '明天見', '沒有寄出的信', '漲潮'].sort()); assert.ok(again.doc.nodes.some((n) => n.data.lines?.some((l) => l.who === 'zhou')));
});
test('一般的 Twine 檔也讀得進來，看不懂的會說', () => {
  const r = fromTwee(':: StoryTitle\n洞穴\n\n:: StoryData\n{"start":"入口"}\n\n:: 入口 {"position":"10,20"}\n很黑。\n[[往左->左邊]]\n[[往右|右邊]]\n\n:: 左邊\n<<audio "drip" play>>掉下去了。\n\n:: 右邊\n[[不見了的段落]]'); assert.equal(r.title, '洞穴'); assert.equal(r.doc.nodes.filter((n) => n.type === 'pick').length, 1); assert.equal(r.notes.length, 2); assert.throws(() => fromTwee('隨便一段字'), /不是 Twee/);
});
test('Ren’Py、Yarn、試算表：每個節點都在，跳轉的目標都存在', () => {
  const py = toRenpy(story, cast), labels = new Set([...py.matchAll(/^label (\w+):/gm)].map((m) => m[1])); for (const m of py.matchAll(/jump (\w+)/g)) assert.ok(labels.has(m[1]), m[1]); assert.match(py, /define c1 = Character\("沈渡", color="#7d8fa3"\)/); assert.match(py, /if v2 >= 1:/);
  const yarn = toYarn(story, cast), nodes = new Set([...yarn.matchAll(/^title: (\w+)$/gm)].map((m) => m[1])); for (const m of yarn.matchAll(/<<jump (\w+)>>/g)) assert.ok(nodes.has(m[1]), m[1]);
  const rows = toRows(story, cast); assert.equal(rows.filter((r) => r[1] === '選項').length, 8); assert.equal(JSON.parse(toJSON(story, cast)).nodes.length, story.doc.nodes.length); assert.ok(wires(tidy(story.doc)).size);
});
