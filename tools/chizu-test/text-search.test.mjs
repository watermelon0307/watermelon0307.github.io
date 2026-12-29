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

test('引號與排除詞共用逐字折疊，不能跨欄或跳過字，保留重疊開頭與長句', () => {
  const long = '時間表'.repeat(16) + '終點';
  const ix = build([
    { id: 't', title: '請確認負面想像', tags: ['每週會議'], text: 'ＡＡＡＢ！星星星球🧀' + long },
    { id: 's', title: '負面', tags: ['想像'], text: '負面想，面想像，每週 會議，星星的星球' },
    { id: 'e', title: '🧀', text: '空白' }
  ]);
  for (const term of ['负面想像', '每周會議', 'aaab!', '星星星球', '星球🧀', long, '！']) {
    assert.deepEqual(ids(ix, '"' + term + '"'), ['t'], term);
  }
  assert.deepEqual(ids(ix, '-"負面想像"').sort(), ['e', 's']);
  assert.deepEqual(ids(ix, '"🧀"').sort(), ['e', 't']);
  ix.add('t', { title: '負面想' });
  assert.deepEqual(ids(ix, '"負面想像"'), []);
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

test('同主題比較只共享本次的詞形與頻率，修改或移除後會重算', () => {
  const docs = [
    { id: 'a', title: '旅行計畫', text: '京都旅行、交通預算和車票。' },
    { id: 'b', title: '京都', text: '京都旅行、交通預算和車票。'.repeat(3) },
    { id: 'c', title: '交通預算', text: '比較京都的車票和旅館。' },
    { id: 'd', title: '專案', text: '首頁改版的進度和開會時間。' }
  ];
  const ix = build(docs);
  assert.ok(ix.similar('a').some(r => r.id === 'b'));
  const moved = { id: 'b', title: '音樂', text: '演唱會時間和場地。' };
  ix.add('b', moved);
  const next = build([docs[0], moved, ...docs.slice(2)]);
  assert.deepEqual(ix.similar('a'), next.similar('a'));
  ix.remove('b');
  assert.deepEqual(ix.similar('a'), build([docs[0], ...docs.slice(2)]).similar('a'));
  assert.deepEqual(ix.similar('a'), SearchIndex.from(JSON.stringify(ix)).similar('a'));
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

test('壓縮編號時跳過刪除的文件，仍保留跨越長距離的詞頻與多欄位命中', () => {
  const ix = new SearchIndex();
  const row = { title:'旅行筆記', tags:['旅行'], text:'旅行 旅行 旅行 東京' };
  ix.add('頭',row);
  for (let i=0;i<1100;i++) ix.add('筆'+i,{ title:'手記' });
  ix.add('尾',{...row,text:'東京 旅行'});
  ix.remove('筆0');
  ix.remove('筆100');
  const back = SearchIndex.from(JSON.stringify(ix));
  assert.equal(back.size,1100);
  assert.ok(!back.has('筆0') && !back.has('筆100'));
  for (const q of ['旅行','東京','tag:旅行 旅行','旅行 東京']) {
    assert.deepEqual(back.search(q),ix.search(q));
  }
  back.add('新',{title:'東京'});
  assert.deepEqual(new Set(ids(back,'東京')), new Set(['頭','尾','新']));
});

test('只改日期與種類時搜尋立即更新，標籤和內文變動時舊命中不殘留', () => {
  const ix = new SearchIndex(), row = { title:'手帳', text:'抄寫旅費', tags:['舊資料'] };
  ix.add('a',{...row,kind:'task',time:'2025-02-01T09:30:00Z'});
  ix.add('b',{...row,kind:'note',time:'2025-03-01T09:30:00Z'});
  assert.equal(ids(ix,'旅費')[0],'b');
  ix.add('a',{...row,kind:'note',time:'2026-01-01T09:30:00Z'});
  assert.deepEqual(ix.search('旅費',{kinds:['note']}).map(x=>x.id),['a','b']);
  ix.add('a',{...row,tags:['新資料'],text:'抄寫日期'});
  assert.deepEqual(ids(ix,'旅費'),['b']);
  assert.deepEqual(ids(ix,'tag:舊資料'),['b']);
  assert.deepEqual(ids(ix,'tag:新資料'),['a']);
});

test('改名與移除會清掉字首表的舊詞，其他文件、其他欄位還用得到的仍可用單字搜尋', () => {
  const ix = new SearchIndex();
  ix.add('a', {title:'旅費',tags:['旅費'],text:'旅費'});
  ix.add('b', {title:'旅費'});
  for (let i=0;i<1000;i++) ix.add('a', {title:'案'+String.fromCharCode(0x4e00+i),text:'旅費'});
  assert.equal(ix.docFreq('旅'),2);
  ix.remove('b');
  assert.equal(ix.docFreq('旅'),1);
  assert.deepEqual(ids(ix,'旅'),['a']);
  assert.equal(ix.heads.get('案').size,1);
  ix.remove('a');
  assert.equal(ix.heads.size,0);
  assert.equal(ix.docFreq('旅'),0);
  ix.add('c', {tags:['旅費']});
  assert.deepEqual(ids(ix,'旅'),['c']);
  const other=SearchIndex.from(JSON.stringify(ix));
  other.remove('c');
  assert.equal(other.heads.size,0);
});

test('整批加入與逐筆改寫保留相同的詞頻、重複英文詞和搜尋位置', () => {
  const docs = [
    { id: 'a', title: 'Draft 旅費', text: 'draft C++ 旅費'.repeat(31), tags: ['C++', 'draft'] },
    { id: 'b', title: '旅行 11 月', text: '旅費 38,420'.repeat(38), tags: ['旅行'] },
    { id: 'c', title: 'C++ notes', text: 'C++ travel 收據', tags: ['draft'] }
  ];
  const a = build(docs), b = build(docs.map(d => ({ id: d.id, title: '空', text: '初稿', tags: ['暫存'] })));
  for (const d of docs) b.add(d.id, d);
  for (const q of ['C++', 'draft', '旅行', '38420', '旅', '旅費']) {
    assert.deepEqual(a.search(q, { now: NOW }), b.search(q, { now: NOW }));
  }
  assert.deepEqual(a.similar('a'), b.similar('a'));
  const ix = SearchIndex.from(JSON.stringify(a));
  assert.equal(ix.vocab.get('draft'), 2);
  ix.add('a', { ...docs[0], title: 'C++', tags: [] });
  assert.equal(ix.vocab.get('draft'), 2); // 內文仍有
  ix.add('c', { ...docs[2], title: 'C++', tags: [] });
  assert.equal(ix.vocab.get('draft'), 1);
  ix.add('a', { title: 'draft', text: '收據', tags: [] });
  assert.equal(ix.vocab.get('draft'), 1);
  assert.equal(ix.vocab.get('c++'), 1);
  ix.remove('a');
  assert.equal(ix.vocab.has('draft'), false);
  ix.add('d', { title: 'search', text: 'search'.repeat(30), tags: ['search'] });
  assert.equal(ix.vocab.get('search'), 1);
  assert.deepEqual(ids(ix, 'draft'), []);
  assert.deepEqual(ids(ix, 'search'), ['d']);
});

test('長索引在分段交界遇到跨兩字元的編號，刪除空位再存檔也不會截斷', () => {
  const ix = new SearchIndex();
  for (let i = 0; i <= 5301; i++) {
    ix.add('n' + i, { text: i < 4095 || i >= 5300 ? 'entry' : '' });
  }
  for (const drop of ['n4900', 'n4700']) {
    ix.remove(drop);
    const data = ix.toJSON(), text = data.text.find(([key]) => key === 'entry')[1];
    assert.equal(text.length, 4098); // 4095 筆，跨段的兩字元一筆，最後一筆
    const back = SearchIndex.from(JSON.stringify(data));
    assert.deepEqual(back.toJSON(), data);
    assert.equal(back.docFreq('entry'), 4097);
    assert.deepEqual(ids(back, 'entry', { limit: 2 }), ['n5301', 'n5300']);
    back.remove('n5300');
    assert.equal(back.docFreq('entry'), 4096);
  }
});

test('同分跨過粗排名額，保留時間與文件編號的次序，重用空位後不帶入舊值', () => {
  const docs = Array.from({ length: 280 }, (_, i) => ({
    id: 'n' + i, kind: 'note', title: '起司錢包', text: '芝芝 報告', time: NOW
  }));
  const ix = build(docs), top = { limit: 4 };
  assert.deepEqual(ids(ix, '起司錢包', top), ['n279', 'n278', 'n277', 'n276']);
  const compare = () => {
    const clean = build(docs), saved = SearchIndex.from(JSON.stringify(ix));
    for (const q of ['起司錢包', '芝芝 報告', 'kind:note after:2026-12', '行程', '芝芝']) {
      for (const opts of [top, { limit: 92, now: NOW }]) {
        const expected = clean.search(q, opts);
        assert.deepEqual(ix.search(q, opts), expected);
        assert.deepEqual(saved.search(q, opts), expected);
      }
    }
  };
  ix.remove('n273');
  docs[273] = { ...docs[273], id: 'new', text: '行程'.repeat(180), title: '起司錢包'.repeat(15), time: '2199-09-01' };
  ix.add('new', docs[273]);
  compare();
  docs[273] = { ...docs[273], text: '芝芝', time: '2000-01-01', title: '行程', kind: 'task' };
  ix.add('new', docs[273]);
  compare();
});

test('先選定可看的文件，再限制筆數。查整句、只篩種類與日期也一樣', () => {
  const docs = Array.from({ length: 310 }, (_, i) => ({
    id: 'n' + i, kind: 'note', title: '會議', text: '決議', tags: ['工作'], time: NOW
  }));
  const ix = build(docs);
  const acceptId = id => id === 'n2' || id === 'n3';
  for (const q of ['會議', '"決議"', '#工作', 'kind:note after:2026-01', '會議 #工作', '會議 -地點']) {
    const selected = ids(ix, q, { acceptId, limit: 1 });
    assert.equal(selected.length, 1);
    assert.ok(acceptId(selected[0]));
    assert.deepEqual(ids(ix, q, { acceptId: () => false }), []);
  }
  assert.deepEqual(ids(ix, '會議', { limit: 1 }), ['n309']);
  ix.add('n309', { ...docs[309], text: '取消記錄' });
  ix.add('n308', { ...docs[308], tags: ['草稿'] });
  for (const q of ['會議 -草稿 -取消記錄', 'kind:note -草稿 -取消記錄', '會議 -草稿 -取消記錄 -會議室']) {
    const matches = ids(ix, q, { limit: 320 });
    assert.equal(matches.length, 308);
    assert.ok(!matches.includes('n309') && !matches.includes('n308'));
  }
});

test('搜尋的日期參考值支援毫秒、含時區的字串與日期物件，資料無效時仍可指定年月', () => {
  const ms = Date.parse('2026-12-23T22:00:00Z');
  const ix = build([{ id: 'a', title: '前一天', time: '2026-12-22' }, { id: 'b', title: '今天', time: ms }]);
  assert.deepEqual(ids(ix, 'after:今天', { now: ms }), ['b']);
  assert.deepEqual(ids(ix, 'before:今天', { now: new Date(ms) }), ['a']);
  assert.equal(parseSearchQuery('after:今天', '2026-12-24T06:00:00+08:00').after, '2026-12-24');
  assert.equal(parseSearchQuery('after:今天', 0).after, '1970-01-01');
  assert.equal(parseSearchQuery('after:2026-12').after, '2026-12-01');
  assert.equal(parseSearchQuery('after:昨天', NaN).problems.length, 1);
});

test('大量增加內文時，重複字、同槽異字、獨字和表情符號與逐篇編輯的結果相同', () => {
  const ix = new SearchIndex(), edited = new SearchIndex();
  // 「一」「渀」相差 8192，接上同一個字時會使用相同的暫存位置。
  const rows = Array.from({length: 83}, (_, i) => ({
    text: ['一貓', '渀貓', '語', '芝芝🧀', 'かな', '저장', '開會', '支付'][i % 8].repeat(38)
      + ' 茶 茶 茶 🐱 中文 English C++ 8,200 0912-345-678',
    time: NOW, tags: ['帳本']
  }));
  // 預先佔位，更新非空的文字必須經過舊詞與新詞的差異比對。
  rows.forEach((_, i) => edited.add(i, { text: '。' }));
  rows.forEach((row, i) => { ix.add(i, row); edited.add(i, row); });
  assert.deepEqual(ix.toJSON(), edited.toJSON());
  for (const q of ['一貓','渀貓','語','🧀','芝芝🧀','かな','저장','茶','貓','English','0912345678','8200']) {
    assert.deepEqual(ix.search(q), edited.search(q), q);
  }
  // 一般搜尋也會列出部分符合的筆記，雙引號才限定完整字詞。
  for (const [term, rest] of [['一貓', 0], ['渀貓', 1]]) {
    const found = ids(ix, '"' + term + '"');
    assert.equal(found.length, 11);
    assert.ok(found.every(n => n % 8 === rest));
  }
  // 一併清掉一個詞最後的紀錄，再於同一編號和全新的編號加入同樣的詞。
  const old = { text: '獨特標籤'.repeat(40) };
  ix.add(83, old);
  assert.deepEqual(ids(ix, '獨特標籤'), [83]);
  ix.remove(83);
  assert.deepEqual(ids(ix, '獨特標籤'), []);
  ix.add(84, old);
  ix.add(85, old);
  ix.add(84, { text: '。' });
  assert.deepEqual(ids(ix, '獨特標籤'), [85]);
  assert.deepEqual(ids(SearchIndex.from(ix.toJSON()), '獨特標籤'), [85]);
});

test('長筆記局部改寫與逐篇重建一致，包括詞頻封頂、同名標籤、數字和中日韓文末尾', () => {
  const lines = Array.from({length:52},(_,i)=>'會議第 '+i+' 節。重要事項 C++ 1,200。');
  const doc = { id:'memo', title:'Invoice 物品', tags:['ear','house'], text:lines.join('\n') };
  const docs = [{id:'first',text:'今天買了牛奶 C#'},doc,{id:'last',text:'單價 42 元'}];
  let ix = build(docs);
  function same() {
    const fresh = build(docs);
    for (const key of ['post','heads','vocab','total']) assert.deepEqual(ix[key],fresh[key],key);
    for (const q of ['會議','物品','milk','1200','單價','Invoice','學','お茶','배송'])
      assert.deepEqual(ix.search(q,{now:NOW}),fresh.search(q,{now:NOW}),q);
  }
  for (const [i,line] of [
    [22,'會議第 22 節。耳機 ear 1,200 C#。'],
    [0,'發票單號 Invoice 12-04-25 放在 house 抽屜。'],
    [27,'取件。下午去買お茶與牛奶 배송'],
    [51,'明天重新買 milk。'],
    [1,''], [22,'會議第 22 節。重要事項 C++ 1,200。'], [0,'只剩標題和標籤']
  ]) {
    lines[i]=line;
    doc.text=lines.join('\n');
    ix.add(doc.id,doc);
    same();
    if (i===27) ix=SearchIndex.from(ix.toJSON());
  }
  for (const [title,tags,tail] of [
    ['發票',[], ' t #tag 21,423.20 元'],
    ['單價',['milk'],' 出門便條 milk 500'],
    ['單價',['milk'],''],
    ['單價',['milk'],' 42+41=83']
  ]) {
    Object.assign(doc,{title,tags,text:lines.join('\n')+tail});
    ix.add(doc.id,doc);
    same();
  }
});

test('改寫後刪掉最後一處命中，再追加或重用編號時，雙字清單仍與重建一致', () => {
  const body = word => '今天待辦。'.repeat(45) + word + '。' + '明天行程。'.repeat(45);
  const rows = Array.from({ length: 40 }, (_, id) => ({ id, text: body('測試') }));
  rows.push({ id: 40, text: body('一貓 배송 お茶') });
  let ix = build(rows);
  function check() {
    const fresh = build(rows);
    for (const key of ['post', 'heads', 'vocab']) assert.deepEqual(ix[key], fresh[key], key);
    for (const query of ['"一貓"', '"渀貓"', '貓', '배송', 'お茶', '語', 'Test', '20,800']) {
      assert.deepEqual(ix.search(query, { now: NOW }), fresh.search(query, { now: NOW }), query);
    }
  }
  function write(id, text) {
    rows[id] = { id, text };
    ix.add(id, rows[id]);
  }
  // 中間一行走局部比對，追加走快速路徑。兩個「貓」詞的首字剛好相差 8192。
  write(40, body('渀貓'));
  write(41, body('一貓 배송 お茶'));
  check();
  ix = SearchIndex.from(ix.toJSON());
  write(14, '一貓'.repeat(30) + ' Test 語 20,800');
  write(40, '渀貓'.repeat(40));
  write(41, '語 배송');
  check();
  ix.remove(14);
  rows[14] = { id: 63, text: body('お茶') };
  ix.add(63, rows[14]);
  write(42, '渀貓 一貓 Test 語 20,800');
  check();
});
