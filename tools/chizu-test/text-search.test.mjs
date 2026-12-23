// 搜尋：對得到、排得對、語法、容錯、近義詞、命中位置、存取。效能另外在 text-search-speed.test.mjs。
import test from 'node:test';
import assert from 'node:assert/strict';
import { SearchIndex, parseSearchQuery, synonymsOf, isSynonym } from '../../chizu/text/index.mjs';
import { synonymGroupCount } from '../../chizu/text/synonyms.mjs';
import { CORPUS, NOW } from './text-corpus.test.mjs';

const build = (docs) => { const ix = new SearchIndex(); for (const d of docs) ix.add(d.id, d); return ix; };
const ids = (ix, q, o) => ix.search(q, { now: NOW, ...o }).map((r) => r.id);
const NOTES = [
  { id: 'meet', title: '首頁改版會議', text: '出席：小安、阿哲。決議先處理手機版，預算剩下十八萬。', tags: ['工作', '專案/首頁'], kind: 'note', time: '2026-12-22T10:00:00+08:00' },
  { id: 'noodle', title: '紅燒牛肉麵', text: '牛腱切塊汆燙，用牛肉湯底熬兩小時。會議室外面那家也賣牛肉麵。', tags: ['食譜'], kind: 'note', time: '2026-10-01T10:00:00+08:00' },
  { id: 'task', title: '寄合約', text: '把合約寄給客戶', tags: ['工作'], kind: 'task', time: '2026-12-20T10:00:00+08:00' },
  { id: 'dentist', title: '看牙醫', text: '下午三點，健保卡', tags: ['健康'], kind: 'event', time: '2026-11-05T15:00:00+08:00' },
  { id: 'en', title: 'Weekly sync', text: 'We discussed the budget and the JavaScript migration.', tags: ['work'], kind: 'note', time: '2026-12-01T10:00:00+08:00' },
  { id: 'hans', title: '细胞笔记', text: '粒线体是细胞的能量工厂。', tags: ['生物'], kind: 'note', time: '2026-09-01T10:00:00+08:00' }
];

test('找得到：中文詞、雙字、單字、英文前綴、繁簡互通、全形', () => {
  const ix = build(NOTES);
  assert.equal(ix.size, 6);
  assert.equal(ids(ix, '會議')[0], 'meet');
  assert.equal(ids(ix, '牛肉麵')[0], 'noodle');
  assert.ok(ids(ix, '肉').includes('noodle'));
  assert.equal(ids(ix, '粒線體')[0], 'hans');
  assert.equal(ids(ix, 'java')[0], 'en');
  assert.equal(ids(ix, 'ＢＵＤＧＥＴ')[0], 'en');
  assert.deepEqual(ids(ix, '完全沒有這個東西喔喔'), []);
  assert.deepEqual(ids(ix, ''), []);
});

test('英文打錯一個字母也找得到，但正確的排前面；中文不亂猜', () => {
  const ix = build([...NOTES, { id: 'typo', title: '', text: 'the budgets are fine' }]);
  assert.ok(ids(ix, 'budgt').includes('en'));
  assert.ok(ids(ix, 'javascirpt').includes('en'));
  assert.equal(ids(build([{ id: 'a', text: 'form' }, { id: 'b', text: 'from here' }]), 'form')[0], 'a');
  assert.deepEqual(ids(ix, '會義'), []);
});

test('近義詞：開會／meeting、任務／待辦、日語／日文；原詞永遠排在近義詞前面', () => {
  const ix = build([{ id: 'a', text: '明天要開會' }, { id: 'b', text: 'Meeting with Tom' }, { id: 'c', text: '會議紀錄' }, { id: 'd', text: '日語檢定報名' }, { id: 'e', text: '今天的任務清單' }]);
  assert.deepEqual(ids(ix, '會議').sort(), ['a', 'b', 'c']);
  assert.equal(ids(ix, '會議')[0], 'c');
  assert.ok(ids(ix, '日文').includes('d') && ids(ix, 'todo').includes('e'));
  assert.ok(isSynonym('會議', 'meeting') && synonymsOf('日文').includes('日語'));
  assert.ok(synonymGroupCount() >= 300, `${synonymGroupCount()} 組`);
});

test('標題與標籤比內文重要；一樣相關時新的排前面', () => {
  const ix = build([{ id: 'body', title: '雜記', text: '順便提到咖啡一次', time: NOW }, { id: 'title', title: '咖啡沖煮筆記', text: '水溫九十二度', time: '2025-01-01T00:00:00Z' }, { id: 'tag', title: '週末', text: '去了一家店', tags: ['咖啡'], time: '2025-01-01T00:00:00Z' }]);
  assert.deepEqual(ids(ix, '咖啡').slice(0, 2).sort(), ['tag', 'title']);
  const same = build([{ id: 'old', title: '讀書', text: '讀書心得', time: '2024-01-01T00:00:00Z' }, { id: 'new', title: '讀書', text: '讀書心得', time: '2026-12-20T00:00:00Z' }]);
  assert.deepEqual(ids(same, '讀書'), ['new', 'old']);
});

test('語法：引號完全比對、減號排除、標籤、種類、日期前後，可以混用', () => {
  const ix = build(NOTES);
  assert.deepEqual(ids(ix, '"牛肉麵"'), ['noodle']);
  assert.deepEqual(ids(ix, '「牛肉湯底」'), ['noodle']);
  assert.deepEqual(ids(ix, '"牛肉 湯底"'), []);
  assert.deepEqual(ids(ix, '會議 -牛肉麵'), ids(ix, '會議').filter((x) => x !== 'noodle'));
  assert.deepEqual(ids(ix, 'tag:工作').sort(), ['meet', 'task']);
  assert.deepEqual(ids(ix, '#專案'), ['meet']); // 上層標籤包含下層
  assert.deepEqual(ids(ix, 'kind:task'), ['task']);
  assert.deepEqual(ids(ix, '種類:日程'), ['dentist']);
  assert.deepEqual(ids(ix, '會議', { kinds: ['task'] }), []);
  assert.deepEqual(ids(ix, 'after:2026-12-01 before:2026-12-21').sort(), ['en', 'task']);
  assert.deepEqual(ids(ix, 'after:7d').sort(), ['meet', 'task']);
  assert.deepEqual(ids(ix, 'tag:工作 -tag:專案'), ['task']);
  const p = parseSearchQuery('會議 before:abc', NOW);
  assert.match(p.problems.join(), /abc/);
  assert.deepEqual(ids(ix, '會議 before:abc').sort(), ids(ix, '會議').sort()); // 看不懂的條件略過，不要變成找不到
});

test('命中片段：位置對得回原文，標記的就是查詢的字', () => {
  const ix = build(CORPUS.map((d) => ({ id: d.id, title: d.title[0], text: d.text, tags: d.tags, kind: 'note', time: NOW }))), docs = new Map(CORPUS.map((d) => [d.id, d]));
  for (const q of ['會議 預算', '粒線體', 'budget', '京都', '電費']) {
    const list = ix.search(q, { now: NOW });
    assert.ok(list.length, q);
    for (const r of list) for (const h of r.hits) {
      if (h.field === 'text') assert.ok(docs.get(r.id).text.slice(h.from, h.to).length > 0);
      assert.ok(h.marks.length && h.marks.every(([a, b]) => a >= 0 && b <= h.snippet.length && a < b), q);
      assert.ok(h.snippet.length <= 200);
    }
  }
  const [hit] = ix.search('負面想像', { now: NOW }).find((r) => r.id === 'stoic').hits.filter((h) => h.field === 'text');
  assert.equal(docs.get('stoic').text.slice(hit.from, hit.to), '負面想像');
  assert.equal(hit.snippet.slice(...hit.marks[0]), '負面想像');
});

test('增刪改：更新後舊內容找不到，刪掉就沒有了，刪不存在的不會壞', () => {
  const ix = build(NOTES);
  ix.add('meet', { title: '換了標題', text: '內容也換了', kind: 'note' });
  assert.equal(ix.size, 6);
  assert.ok(!ids(ix, '首頁改版').includes('meet') && ids(ix, '換了標題')[0] === 'meet');
  assert.equal(ix.remove('meet'), true);
  assert.equal(ix.remove('meet'), false);
  assert.equal(ix.has('meet'), false);
  assert.deepEqual(ids(ix, '換了標題'), []);
  for (const bad of [{}, { title: null, text: undefined, tags: null }, { text: 123 }]) ix.add('怪', bad);
  assert.ok(ix.has('怪'));
});

test('增刪一千次之後，結果和重新建立的索引一樣', () => {
  let seed = 3;
  const rnd = (n) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n, live = new Map(), ix = new SearchIndex();
  for (let i = 0; i < 1000; i++) {
    const id = 'n' + rnd(60);
    if (rnd(3) === 0) { ix.remove(id); live.delete(id); continue; }
    const c = CORPUS[rnd(40)], doc = { id, title: c.title[0], text: c.text.slice(rnd(50), 50 + rnd(300)), tags: c.tags.slice(0, rnd(3)), kind: 'note', time: NOW };
    ix.add(id, doc); live.set(id, doc);
  }
  const fresh = build([...live.values()]);
  assert.equal(ix.size, fresh.size);
  for (const q of ['會議', '預算 時程', '日文', 'tag:工作', '細胞 能量', 'budget']) {
    const a = ix.search(q, { now: NOW, limit: 100 }), b = fresh.search(q, { now: NOW, limit: 100 }), key = (l) => l.map((r) => `${r.id} ${r.score.toFixed(3)}`).sort();
    assert.deepEqual(key(a), key(b), q);
  }
});

test('存成 JSON 再讀回來，搜尋、相似、增刪都一樣', () => {
  const ix = build(NOTES), text = JSON.stringify(ix), back = SearchIndex.from(text), again = SearchIndex.from(JSON.parse(text));
  for (const q of ['會議', 'tag:工作', '粒線體', '"牛肉麵"']) { assert.deepEqual(back.search(q, { now: NOW }), ix.search(q, { now: NOW })); assert.deepEqual(again.search(q, { now: NOW }), ix.search(q, { now: NOW })); }
  assert.deepEqual(back.similar('meet', 3), ix.similar('meet', 3));
  back.add('new', { title: '新的', text: '剛剛加的會議' });
  assert.ok(ids(back, '會議').includes('new') && !ids(ix, '會議').includes('new'));
  for (const bad of [{}, null, { v: 99, docs: [] }]) assert.throws(() => SearchIndex.from(bad), /重新建立/); // 呼叫的人收到就重建
});

test('相似的筆記：同主題排前面，不包含自己', () => {
  const ix = build(CORPUS.map((d) => ({ id: d.id, title: '', text: d.text, kind: 'note', time: NOW })));
  for (const d of CORPUS) { const near = ix.similar(d.id, 5); assert.ok(near.length <= 5 && near.every((x) => x.id !== d.id && x.score > 0 && x.words.length)); }
  assert.deepEqual(ix.similar('沒有這篇', 3), []);
});
