// 筆記的關聯建議只取使用者這次選的範圍。私密、已連線與已變動的內容不重複寫入。
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ||= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.BroadcastChannel = undefined;
const root = '../../chizu/';
const { store, ready } = await import(root + 'core/store.mjs');
const { defineKind } = await import(root + 'core/registry.mjs');
const { newBlock } = await import(root + 'fmt/blocks.mjs');
const { makeNote, mentions, linkMention } = await import(root + 'modules/notes/data.mjs');
const { compare } = await import(root + 'modules/notes/related-run.mjs');
const { connectionData, scopeFor, uniquePairs, stillCurrent, connectPairs } = await import(root + 'modules/notes/related-data.mjs');
const { findGaps, knowledgeGaps } = await import(root + 'graph/gaps.mjs');
await ready;
defineKind({ kind: 'note', name: '筆記' });
const note = (title, content, values) => makeNote({ title, blocks: [newBlock('paragraph', { content })], ...values });
const pair = (a, b) => ({ from: a.id, to: b.id });
const others = id => store.linksOf(id).map(o => o.id).sort();

test('只整理選取範圍。別名、雙向物件關聯及正文連結都算已連線', async () => {
  const a = note('陶藝記錄', '上了粉紅釉。', { aliases: ['色票本'] });
  const b = note('陶藝課', '參考 [[色票本]] 和 [[陶藝記錄]]');
  const c = note('窯溫', '[時間表](#/notes/' + b.id + ')');
  const outside = note('清單外', '不應讀入');
  const off = [{ secret: true }, { locked: true }, { archived: true }].map(v => note('略過', '不列入', v));
  const removed = note('回收站', '刪去的內容');
  store.remove(removed.id);
  store.link(b.id, a.id);
  store.link(b.id, outside.id);
  const scope = scopeFor([a, store.peek(b.id), c, a, ...off, store.peek(removed.id), store.create('task', {title:'其他工具'})]);
  assert.equal(scope.size, 3);
  const data = await connectionData(scope);
  assert.deepEqual(data.nodes.map(x => x.id), [a.id, b.id, c.id]);
  assert.deepEqual(data.edges, [pair(b, a), pair(c, b)]);
  assert.ok(!JSON.stringify(data).includes('不列入'));
  const duplicates = [pair(b, a), pair(a, b), pair(c, b), pair(a, a), pair(outside, b)];
  const candidates = [{ pairs: [...duplicates, pair(a, c), pair(c, a)] }];
  assert.deepEqual(uniquePairs(candidates, data.linked).map(({from,to}) => ({from,to})), [pair(a, c)]);
  for (const p of duplicates) assert.equal(connectPairs(scope, [p]), false);
  assert.equal(connectPairs(scope, [pair(a, c), pair(c, a)]), false);
  assert.deepEqual(others(c.id), []);
});

test('選擇兩組才寫入，連線可從兩端查看，兩組一起復原，原文沒有變動', async () => {
  const a = note('陶藝課的釉色', '試了淺綠的色票。', { tags: ['陶藝', '釉色'] });
  const b = note('週末陶藝練習', '比較釉色。', { tags: ['陶藝', '釉色'] });
  const c = note('薄荷的扦插日記', '先用水培。', { tags: ['薄荷', '扦插'] });
  const d = note('花園裡的薄荷', '長出了新葉。', { tags: ['薄荷', '扦插'] });
  const all = [a, b, c, d], scope = scopeFor(all), data = await connectionData(scope);
  const pairs = uniquePairs(await compare(data, new AbortController().signal), data.linked);
  assert.equal(pairs.length, 2);
  assert.match(pairs.map(p => p.why).join(' '), /釉色/);
  assert.match(pairs.map(p => p.why).join(' '), /扦插/);
  assert.ok(all.every(n => !others(n.id).length));
  assert.ok(connectPairs(scope, pairs));
  assert.deepEqual(others(a.id), [b.id]);
  assert.deepEqual(others(b.id), [a.id]);
  assert.deepEqual(others(c.id), [d.id]);
  assert.deepEqual(others(d.id), [c.id]);
  for (const n of all) assert.deepEqual(store.peek(n.id).blocks, n.blocks);
  assert.ok(!connectPairs(scope, pairs));
  assert.equal(store.undo(), '連起相關筆記');
  assert.ok(all.every(n => !others(n.id).length));
});

test('等待期間上鎖、封存、編輯、移動或刪除任一輸入，都不能在舊結果上按確認', () => {
  for (const change of [{secret:true}, {locked:true}, {archived:true}, {title:'新標題'}, {folderId:'other'}, null]) {
    const a = note('速寫本', '窗邊'), b = note('構圖練習', '色票'), c = note('素描課', '畫紙');
    const scope = scopeFor([a, b, c]);
    assert.ok(stillCurrent(scope));
    if (change) store.update(c.id, change); else store.remove(c.id);
    assert.equal(stillCurrent(scope), false);
    assert.equal(connectPairs(scope, [pair(a, b)]), false);
    assert.deepEqual(others(a.id), []);
  }
});

test('舊段落不能覆寫另一分頁的修改，上鎖、唯讀與已改名的來源都不再沿用', () => {
  const a = note('藍色的明信片', '窗邊');
  const b = note('旅行', '這是藍色的明信片。');
  const m = () => mentions(a.id).find(r => r.o.id === b.id);
  const hit = m();
  assert.ok(hit);
  store.update(b.id, { locked: true });
  assert.equal(m(), undefined);
  assert.equal(linkMention(hit, a.id), false);
  store.update(b.id, { locked: false });
  const newer = m();
  assert.ok(newer);
  store.update(a.id, { title: '整本相冊' });
  assert.equal(linkMention(newer, a.id), false);
  assert.deepEqual(store.peek(b.id).blocks, b.blocks);
  store.update(a.id, { title: a.title });
  assert.ok(linkMention(m(), a.id));
  assert.match(store.peek(b.id).blocks[0].content, /\[\[藍色的明信片\]\]/);
  store.update(a.id, { secret: true });
  assert.deepEqual(mentions(a.id), []);
});

test('很多筆記都有相同標籤時，仍以稀有的共同主題選出最相關的，遇到同分依序排列', async () => {
  const nodes = Array.from({ length: 260 }, (_, i) => ({
    id: 'n' + String(i).padStart(3, '0'), title: '第 ' + i + ' 頁',
    tags: ['未分類', '私人', '筆記', '閱讀', '記錄', '主題' + Math.floor(i / 4)]
  }));
  const options = { of: new Map(), limit: 260 }, gaps = knowledgeGaps(nodes, [], options);
  assert.deepEqual(await findGaps(nodes, [], options), gaps);
  assert.equal(gaps.length, 260);
  for (const row of gaps) {
    const id = Number(row.id.slice(1)), start = Math.floor(id / 4) * 4;
    assert.equal(row.kind, 'orphan');
    assert.deepEqual(row.pairs.map(p => Number(p.to.slice(1))), [start, start + 1, start + 2, start + 3].filter(n => n !== id).slice(0, 2));
  }
});

test('開始前已取消的請求，短清單也會停止，不產生建議', async () => {
  const ctrl = new AbortController();
  ctrl.abort();
  await assert.rejects(findGaps([], [], {signal:ctrl.signal}), {name:'AbortError'});
  await assert.rejects(connectionData(new Map(), ctrl.signal), {name:'AbortError'});
  await assert.rejects(compare({nodes:[],edges:[]}, ctrl.signal), {name:'AbortError'});
});

test('傳往背景的只有標題、標籤、節錄和編號，權限中途變動會拒絕整批寫入', async () => {
  const a = note('植物水彩','葉脈'.repeat(1000) + '不需要的尾段',{tags:['淡彩',null],props:{hidden:'其他資料'}});
  const b = note('水彩練習','畫葉子的背面');
  const scope=scopeFor([a,b]);
  const {nodes} = await connectionData(scope);
  assert.deepEqual(nodes[0],{id:a.id,title:a.title,tags:['淡彩'],text:'葉脈'.repeat(750)});
  assert.equal(stillCurrent(scope,()=>true),true);
  assert.equal(stillCurrent(scope,()=>false),false);
  assert.equal(connectPairs(scope,[pair(a,b)],()=>false),false);
  assert.deepEqual(others(a.id),[]);
});
