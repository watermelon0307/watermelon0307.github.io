// 第二大腦不碰資料庫的部分：分主題、最近在想、編號、重溫、主題頁草稿、問答對照出處。
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTopics, recentThemes } from '../../chizu/modules/brain/topics.mjs';
import { dryness, nextZk, paraOf, pickRecall, planRecall, stageOf, zkCompare, zkParent } from '../../chizu/modules/brain/think.mjs';
import { cardsFrom, mocBlocks, mocDraft, months } from '../../chizu/modules/brain/moc.mjs';
import { chunk, cite, coreOf, rank, isFar } from '../../chizu/modules/brain/rag-logic.mjs';

const NOW = Date.parse('2026-12-23T10:00:00+08:00'), DAY = 864e5, ago = (d) => new Date(NOW - d * DAY).toISOString();
const DOCS = [['番茄鐘的做法', '二十五分鐘工作、五分鐘休息，四輪之後休息久一點。', ['專注'], 60], ['一次只做一件事', '同時做很多事其實是在快速切換，番茄鐘的做法有用是因為它逼人先決定要做哪一件。', ['專注'], 58], ['深度工作讀書心得', '專注力像肌肉要安排時間練，把手機放到另一個房間。', ['專注'], 90], ['京都三天兩夜', '清水寺看黃昏，嵐山騎腳踏車，咖啡店要訂位。', ['旅行'], 200], ['大阪美食清單', '章魚燒、串炸、大阪燒，順便去京都一日遊。', ['旅行'], 190], ['手沖咖啡參數', '水溫九十二度，粉水比一比十五，悶蒸三十秒。', ['咖啡'], 80], ['咖啡豆筆記', '衣索比亞的水洗豆有花香，手沖水溫可以低一點。', ['咖啡'], 12], ['拿鐵拉花練習', '奶泡要細，濃縮要新鮮。', ['咖啡'], 5]].map(([title, text, tags, d], i) => ({ id: 'n' + i, title, text, tags, time: ago(d) }));

test('寫到同一件事的分在一起，用標籤或最常出現的詞命名；說得出兩則為什麼像', () => {
  const r = buildTopics(DOCS, [{ from: 'n3', to: 'n4' }]); assert.deepEqual(r.topics.map((t) => t.name).sort(), ['咖啡', '專注', '旅行']); assert.equal(r.of.n0, r.of.n2); assert.notEqual(r.of.n0, r.of.n3);
  const p = r.near.find((x) => [x.a, x.b].sort().join() === 'n0,n1'); assert.ok(p.words.includes('番茄鐘')); assert.deepEqual(r.mentions, [{ from: 'n1', to: 'n0' }], '寫到別則的名字');
  assert.deepEqual(buildTopics([], []).topics, []); assert.equal(buildTopics([DOCS[0]], []).topics.length, 0, '一則還不成主題');
});
test('最近反覆出現的主題，順便帶出以前寫過的', () => { const [t] = recentThemes(DOCS, { now: NOW }); assert.equal(t.word, '咖啡'); assert.deepEqual(t.now.sort(), ['n6', 'n7']); assert.ok(t.old.includes('n5')); });
test('PARA：自己指定的優先，沒指定的看資料夾和專案', () => {
  const box = { f: { id: 'f', kind: 'folder', para: 'area' }, g: { id: 'g', kind: 'folder', parentId: 'f' }, p: { id: 'p', kind: 'project', status: 'active' } }, get = (id) => box[id];
  assert.equal(paraOf({ folderId: 'g' }, get), 'area'); assert.equal(paraOf({ folderId: 'g', para: 'resource' }, get), 'resource'); assert.equal(paraOf({ links: [{ to: 'p' }] }, get), 'project'); assert.equal(paraOf({ archived: true }, get), 'archive'); assert.equal(paraOf({}, get), 'resource');
});
test('常青筆記：長到哪裡、多久沒澆水', () => { assert.equal(stageOf({}, { size: 30 }), 'seed'); assert.equal(stageOf({}, { size: 900, links: 4 }), 'evergreen'); assert.equal(stageOf({ grow: 'seed' }, { size: 900, links: 4 }), 'seed'); const d = dryness({ updatedAt: ago(40) }, 'sprout', NOW); assert.deepEqual([d.days, d.over], [40, 10]); assert.equal(dryness({ updatedAt: ago(40), wateredAt: ago(1) }, 'sprout', NOW).days, 1); });
test('重溫：久沒看又重要的先出現，看過就往後排，說不用提就不再提', () => {
  const list = [{ o: { id: 'a', updatedAt: ago(100), pinned: true }, links: 5, size: 900 }, { o: { id: 'b', updatedAt: ago(100) }, links: 0, size: 40 }, { o: { id: 'c', updatedAt: ago(3) }, links: 5 }, { o: { id: 'd', updatedAt: ago(200), recall: { off: true } }, links: 5 }];
  const got = pickRecall(list, { now: NOW }); assert.equal(got[0].o.id, 'a'); assert.ok(!got.some((x) => ['c', 'd'].includes(x.o.id)));
  const one = planRecall(list[0].o, { grade: 3, now: NOW }); assert.ok(Date.parse(one.due) >= NOW + 21 * DAY); assert.equal(Date.parse(planRecall(list[0].o, { every: 3, now: NOW }).due), NOW + 3 * DAY); const two = planRecall({ recall: one }, { grade: 3, now: Date.parse(one.due) }); assert.ok(Date.parse(two.due) - Date.parse(one.due) > 21 * DAY, '第二次隔更久');
});
test('卡片盒的編號接著長', () => { assert.equal(nextZk([]), '1'); assert.equal(nextZk(['1', '1a', '1b', '1a1', '2'], '1'), '1c'); assert.equal(nextZk(['1a1'], '1a'), '1a2'); assert.equal(zkParent('1a2'), '1a'); assert.deepEqual(['2', '1a10', '1a2', '1', '10'].sort(zkCompare), ['1', '1a2', '1a10', '2', '10']); });
test('主題頁草稿分節、每一條都連回去；演進記得哪個月開始、什麼時候連在一起', () => {
  const r = buildTopics(DOCS, []), t = r.topics.find((x) => x.name === '專注'), info = (id) => ({ title: DOCS.find((d) => d.id === id).title, line: '一句', words: r.words[id] }), d = mocDraft(t, { info, near: r.near, wants: ['冥想'] }), b = mocBlocks(d, (type, f) => ({ type, ...f }));
  assert.equal(d.sections.length, 1); assert.ok(b.some((x) => x.content === '[[番茄鐘的做法]]　一句')); assert.ok(b.some((x) => x.content === '[[冥想]]'));
  const m = months(DOCS, { of: r.of, links: [{ from: 'n3', to: 'n5' }], now: '2026-12-23' }); assert.equal(m.length, 13); assert.equal(m.at(-1).total, 8); assert.equal(m.flatMap((x) => x.born).length, 3); assert.equal(m.flatMap((x) => x.met).length, 1);
});
test('長筆記拆成一張一件事', () => { const c = cardsFrom([{ id: '1', type: 'heading', content: '步驟' }, { id: '2', type: 'bullet', content: '先磨豆' }, { id: '3', type: 'bullet', content: '再悶蒸三十秒' }, { id: '4', type: 'paragraph', content: '' }, { id: '5', type: 'heading', content: '為什麼' }, { id: '6', type: 'paragraph', content: '悶蒸讓氣體先跑掉，後面才萃得均勻。' }], (b) => b.content || ''); assert.deepEqual(c.map((x) => x.title), ['步驟', '為什麼']); assert.deepEqual(c[0].ids, ['1', '2', '3']); });
test('問答：抓得到問題的重點，段落排得對，回答的每一句要對得到出處', () => {
  assert.equal(coreOf('我之前寫過的番茄鐘怎麼做？').replace(/\s/g, ''), '番茄鐘'); const list = DOCS.map((d) => ({ id: d.id, title: d.title, text: d.text })); assert.equal(rank('手沖咖啡的水溫是多少？', list)[0].id, 'n5');
  const src = [{ n: 1, title: '番茄鐘的做法', text: DOCS[0].text }, { n: 2, title: '一次只做一件事', text: DOCS[1].text }], c = cite('番茄鐘是二十五分鐘工作、五分鐘休息[1]。 它有用是因為逼人先決定要做哪一件。[2] 發明的人是義大利人。 他後來寫了一本書[9]。', src);
  assert.deepEqual(c.map((x) => [x.refs, x.ok]), [[[1], true], [[2], true], [[], false], [[], false]], '沒有出處、編號不存在的要標出來');
  const parts = chunk([{ text: '短句一', block: 'a' }, { text: '短句二', block: 'b' }, { text: '長'.repeat(500) + '。' + '文'.repeat(400) + '。', block: 'c' }]); assert.equal(parts[0].block, 'a'); assert.ok(parts[0].text.includes('短句二')); assert.ok(parts.length > 2);
});
test('問的事沒寫到：只提到一個詞的不當成答案', () => {
  const far = rank('手沖咖啡的水溫是多少？', [{ id: 'k', title: '京都三天兩夜', text: '第二天嵐山騎腳踏車。咖啡店記得先訂位。' }]), near = rank('手沖咖啡的水溫是多少？', [{ id: 'k', title: '京都三天兩夜', text: '咖啡店記得先訂位。' }, { id: 'c', title: '手沖咖啡參數', text: '水溫 92 度，粉水比 1:15。' }]);
  assert.equal(isFar(far), true); assert.equal(isFar(near), false); assert.equal(near[0].id, 'c'); assert.equal(isFar([]), false);
});
