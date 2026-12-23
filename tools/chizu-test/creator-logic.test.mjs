// 創作工坊的純邏輯：名字自動變連結、設定的矛盾檢查、企劃書的數值表、抽卡的句子、素材授權、動畫補間。
import test from 'node:test';
import assert from 'node:assert/strict';
import { findNames, linkBlocks, linkText, mentioned, nameList } from '../../chizu/modules/creator/names.mjs';
import { birthOf, checkWorld } from '../../chizu/modules/creator/check.mjs';
import { balance, planDone, tableRows } from '../../chizu/modules/creator/gdd-math.mjs';
import { DECKS, callIt, drawAll, sayIt } from '../../chizu/modules/creator/spark-words.mjs';
import { creditLine, credits, lacking, rightsOf } from '../../chizu/modules/assets/licenses.mjs';
import { dropKey, ease, gifTimes, moveKey, onion, poseAt, putKey, snap } from '../../chizu/modules/story/anim-model.mjs';

const names = nameList([{ id: 'a', title: '沈渡', aliases: ['小渡'] }, { id: 'b', title: '沈' }, { id: 'c', title: '晚潮郵局', aliases: ['郵局'] }, { id: 'd', title: 'Lu' }]);

test('內文裡的名字：長的先認，別名也算，英文名字不會從單字中間切出來', () => {
  const hit = findNames('沈渡和小渡走進晚潮郵局，Lu 看著 Luna。', names).map((h) => [h.id, h.text]);
  assert.deepEqual(hit, [['a', '沈渡'], ['a', '小渡'], ['c', '晚潮郵局'], ['d', 'Lu']]);
});
test('名字變成連結：已經是連結的不重複包，每個名字只連第一次', () => {
  const once = linkText('沈渡看著沈渡的影子。', names), again = linkText(once, names);
  assert.equal((once.match(/\[\[/g) || []).length, 1); assert.equal(again, once); assert.match(once, /\[\[[^\]]*沈渡/);
  const blocks = [{ id: '1', type: 'paragraph', content: '郵局關了' }, { id: '2', type: 'code', content: '沈渡 = 1' }], out = linkBlocks(blocks, names);
  assert.match(out[0].content, /\[\[/); assert.equal(out[1].content, '沈渡 = 1'); assert.equal(linkBlocks(out, names), out);
  assert.deepEqual(mentioned('[[沈渡]] 在 [[晚潮郵局|郵局]]', names).sort(), ['a', 'c']);
});
test('世界觀檢查：過世之後又出現、年齡和出生年對不上、沒問題就不亂報', () => {
  const people = [{ id: 'a', title: '沈渡', birth: 395, age: 17 }, { id: 'b', title: '白鷺', birth: 371, died: { year: 405 } }];
  assert.equal(birthOf({ age: 20 }, 412), 392);
  assert.deepEqual(checkWorld({ now: 412, people, lore: [] }), []);
  const wrongAge = checkWorld({ now: 412, people: [{ ...people[0], age: 30 }], lore: [] }); assert.equal(wrongAge.length, 1); assert.deepEqual(wrongAge[0].ids, ['a']);
  const ghost = checkWorld({ now: 412, people, lore: [{ id: 'e', title: '重新開張', type: 'event', year: 410, people: ['b'] }] }); assert.equal(ghost.length, 1); assert.equal(ghost[0].level, 'bad'); assert.ok(ghost[0].ids.includes('b') && ghost[0].ids.includes('e'));
});
test('數值表：一欄一條公式，可以用別欄和上一列；寫錯的只壞那一欄', () => {
  const t = tableRows({ axis: '等級', start: 1, count: 3, cols: [{ id: 'hp', name: '血量', formula: '100 + ({等級} - 1) * 20' }, { id: 'sum', name: '累計', formula: '{上一列 累計} + {血量}' }, { id: 'bad', name: '壞掉', formula: '{沒有這欄} + 1' }] });
  assert.deepEqual(t.rows.map((r) => [r.at, r.cells.hp, r.cells.sum]), [[1, 100, 100], [2, 120, 220], [3, 140, 360]]); assert.ok(t.errors.bad); assert.ok(!t.errors.hp && !t.errors.sum);
});
test('經濟與進度：一天存多少、幾天買得起、花比賺多就說買不起', () => {
  const b = balance({ sources: [{ id: 1, name: '打工', per: 50, times: 2 }], sinks: [{ id: 2, name: '吃飯', per: 40 }], goods: [{ id: 'x', name: '相機', price: 300 }] });
  assert.equal(b.net, 60); assert.equal(b.goods[0].days, 5); assert.equal(balance({ sources: [], sinks: [{ id: 1, name: '房租', per: 10 }], goods: [{ id: 'x', name: '船', price: 5 }] }).goods[0].days, null);
  const p = planDone([{ id: 1, name: '原型', items: [{ done: true }] }, { id: 2, name: '第一章', items: [{ done: true }, { done: false }] }]); assert.deepEqual([p.done, p.all, p.next.name], [2, 3, '第一章']);
});
test('抽卡：四疊都有足夠的牌、不重複；鎖住的不會被換掉；句子讀得通', () => {
  assert.deepEqual(DECKS.map((d) => d.id), ['who', 'want', 'place', 'but']);
  for (const d of DECKS) { const list = d.cards.map((c) => c.t); assert.ok(list.length >= 40, d.id); assert.equal(new Set(list).size, list.length, d.id); }
  const first = drawAll(), kept = drawAll({}, { who: first.who }); assert.equal(kept.who, first.who); const line = sayIt(first); assert.ok(line.includes(first.who) && line.includes(first.place)); assert.ok(!/。。|undefined/.test(line)); assert.ok([...callIt(first.who)].length >= 2);
});
test('素材授權：沒寫授權、要標示卻沒寫作者都會列出來；自己做的不用標', () => {
  assert.ok(lacking({ title: '海浪', kind: 'sound' }).length); assert.equal(lacking({ title: '紙', kind: 'image', license: 'own' }).length, 0);
  const by = { id: 1, title: '石板', kind: 'image', license: 'by', author: '' }; assert.ok(lacking(by).length); assert.equal(lacking({ ...by, author: '阿禾', source: 'https://example.com/a' }).length, 0); assert.equal(rightsOf(by).credit, true);
  assert.match(creditLine({ ...by, author: '阿禾' }), /石板.*阿禾/); assert.match(credits([{ ...by, author: '阿禾' }, { title: '紙', kind: 'image', license: 'own' }], [{ id: 'image', name: '圖片' }]), /石板/); assert.doesNotMatch(credits([{ title: '紙', kind: 'image', license: 'own' }], [{ id: 'image', name: '圖片' }]), /紙/);
});
test('動畫：關鍵影格之間補間、移動和刪除影格、洋蔥皮前後各一張、GIF 不超過 25 格', () => {
  let l = { type: 'image', keys: [] }; l = putKey(l, 0, { x: 0, o: 1, e: 'line' }); l = putKey(l, 1, { x: 100, o: 0, e: 'line' });
  assert.equal(poseAt(l, 0.5).x, 50); assert.equal(poseAt(l, 0.5).o, 0.5); assert.equal(poseAt(l, 5).x, 100); assert.equal(poseAt(l, -1).x, 0); assert.equal(ease('hold', 0.99), 0); assert.equal(Math.round(ease('bounce', 1)), 1);
  assert.equal(moveKey(l, 1, 2).keys.at(-1).t, 2); assert.equal(dropKey(l, 1).keys.length, 1); const o = onion(l, 0.5); assert.ok(o.before && o.after); assert.equal(snap(0.51, 12), 0.5);
  const g = gifTimes(2, 60); assert.ok(g.ms >= 40); assert.equal(g.times[0], 0); assert.ok(g.times.length <= 50);
});
