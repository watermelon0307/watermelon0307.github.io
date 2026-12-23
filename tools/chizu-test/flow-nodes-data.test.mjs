// 資料類節點：讀的是真的資料、快到期的排前面、空資料與填錯時說白話。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withLab } from './flow-nodes-kit.mjs';

const seed = async () => {
  const A = await import('/chizu/core/time.mjs'), { store } = T, t = A.today(), d = (n) => A.addDays(t, n), P = store.create('project', { title: '創作企劃' }), F = store.create('folder', { title: '創作' }), F2 = store.create('folder', { title: '遊戲', parentId: F.id });
  store.create('event', { title: '工作會議', startAt: A.atISO(t, '10:00'), endAt: A.atISO(t, '11:00'), category: 'work', location: '線上會議' }); store.create('event', { title: '日文複習', startAt: A.atISO(d(-7), '16:00'), endAt: A.atISO(d(-7), '17:00'), category: 'study', recurrence: { freq: 'daily', interval: 1 } }); store.create('event', { title: '取消的會', startAt: A.atISO(t, '13:00'), endAt: A.atISO(t, '14:00'), status: 'cancelled' });
  store.create('task', { title: '整理房間' }); store.create('task', { title: '買菜', due: t, dueTime: '18:00' }); store.create('task', { title: '交報告', due: d(-2), priority: 'high', projectId: P.id }); store.create('task', { title: '寄信', status: 'done', doneAt: A.nowISO(), projectId: P.id });
  const n = store.create('note', { title: '遊戲企劃', folderId: F2.id, tags: ['創作'], excerpt: '開放世界' }); store.link(store.create('note', { title: '日文單字', tags: ['日文'] }).id, n.id); store.create('note', { title: '私密遊戲日記', secret: true });
  Object.assign(window, { A, t, d, P, F, n });
};

test('行程、空檔、待辦：時間對、取消的不算、過期和快到期的在最上面', () => withLab(async (page) => {
  await page.evaluate(seed); const r = await page.evaluate(async () => ({ ev: await T.run('calendar.get_events', { range: 'today' }), study: await T.run('calendar.get_events', { range: 'next7', category: 'study' }), slots: await T.run('calendar.free_slots', { range: 'tomorrow', minutes: 60 }), today: await T.run('tasks.get_pending', { scope: 'today' }), all: await T.run('tasks.get_pending', { scope: 'all' }), mine: await T.run('tasks.get_pending', { scope: 'all', projectId: P.id }), done: await T.run('tasks.done', { range: 'today' }), gone: await T.run('calendar.get_events', { range: 'custom', from: d(-90), to: d(-80) }) }));
  assert.deepEqual(r.ev.events.map((e) => e.title), ['工作會議', '日文複習']); assert.equal(r.study.count, 7); assert.match(r.ev.text, /10:00.*工作會議/); assert.ok(r.slots.slots.every((s) => s.minutes >= 60)); assert.ok(!r.slots.slots.some((s) => s.start < '17:00' && s.end > '16:00'), '日文複習那段不是空檔');
  assert.deepEqual(r.today.pending.map((x) => x.title), ['交報告', '買菜']); assert.equal(r.today.overdue.length, 1); assert.ok(r.today.text.indexOf('交報告') < r.today.text.indexOf('買菜')); assert.equal(r.all.count, 3); assert.equal(r.mine.count, 1); assert.deepEqual([r.done.count, r.done.done[0].title], [1, '寄信']); assert.ok(!/false|undefined|null/.test(r.done.text)); assert.equal(r.gone.count, 0); assert.match(r.gone.text, /沒有/);
}));

test('筆記：文字、標籤、資料夾（含子資料夾）、孤立筆記；上鎖的讀不到', () => withLab(async (page) => {
  await page.evaluate(seed); const r = await page.evaluate(async () => ({ word: await T.run('notes.search', { query: '遊戲' }), tag: await T.run('notes.search', { tags: ['日文'] }), folder: await T.run('notes.search', { folderId: F.id }), alone: await T.run('notes.search', { orphan: true }), get: await T.run('notes.get', { noteId: n.id }), like: await T.run('notes.similar', { text: '開放世界的遊戲企劃' }), locked: await T.fail('notes.get', { noteId: T.store.all('note').find((x) => x.secret)?.id || 'x' }), lost: await T.fail('notes.get', { noteId: 'note_nothere' }), empty: await T.fail('notes.get', {}) }));
  assert.deepEqual(r.word.notes.map((x) => x.title), ['遊戲企劃']); assert.deepEqual(r.tag.notes.map((x) => x.title), ['日文單字']); assert.deepEqual(r.folder.notes.map((x) => x.title), ['遊戲企劃']); assert.ok(!r.alone.notes.some((x) => x.title === '遊戲企劃'), '有別的筆記連過來就不算孤立'); assert.equal(r.get.title, '遊戲企劃'); assert.equal(r.like.notes[0].title, '遊戲企劃');
  for (const k of ['locked', 'lost', 'empty']) assert.match(r[k].message, /[\u4e00-\u9fff]/, k); assert.ok(!r.word.text.includes('私密'));
}));

test('收件箱：只列還沒整理的，說好之後再看的不算', () => withLab(async (page) => {
  const r = await page.evaluate(async () => { const { store } = T, empty = await T.run('inbox.list', {}); store.create('inbox', { title: '一個想法', content: '內容', type: 'text' }); store.create('inbox', { title: '參考網址', url: 'https://example.com', type: 'link' }); store.create('inbox', { title: '整理過的', state: 'done' }); store.create('inbox', { title: '下個月再看', remindAt: '2099-01-01T09:00:00+08:00' }); return { empty, all: await T.run('inbox.list', {}), links: await T.run('inbox.list', { type: 'link', days: 1 }) }; });
  assert.deepEqual([r.empty.count, r.empty.text], [0, '收件箱都整理好了。']); assert.deepEqual(r.all.items.map((x) => x.title).sort(), ['一個想法', '參考網址'].sort()); assert.deepEqual(r.links.items.map((x) => [x.title, x.url]), [['參考網址', 'https://example.com']]); assert.match(r.all.text, /2 筆還沒整理/);
}));

test('清單：篩選、排序、合併、轉換、去重、統計、變數、算式', () => withLab(async (page) => {
  const r = await page.evaluate(async () => {
    const list = [{ title: '乙', n: 5, c: '食' }, { title: '甲', n: 1, c: '食' }, { title: '丙', n: 10, c: '行' }], steps = { data: { out: { rows: list }, type: 'data.query' } }, L = '{{data.rows}}';
    return { filter: await T.run('data.filter', { list: L, conditions: { op: 'and', rules: [{ left: '{{item.n}}', op: 'gt', right: '2' }] } }, { steps }), sort: await T.run('data.sort', { list: L, by: 'n', dir: 'desc', limit: 2 }, { steps }), join: await T.run('data.merge', { mode: 'join', a: [{ id: 1, x: 1 }, { id: 2, x: 2 }], b: [{ id: 1, y: 9 }], key: 'id' }), concat: await T.run('data.merge', { mode: 'concat', a: [1], b: [2] }), text: await T.run('data.transform', { list: L, as: 'text', template: '- {{item.title}}：{{item.n}}' }, { steps }), csv: await T.run('data.transform', { list: L, as: 'csv', map: { 名稱: '{{item.title}}', 數量: 'n' } }, { steps }), dedupe: await T.run('data.dedupe', { list: ['a', 'b', 'a'] }), sum: await T.run('data.aggregate', { list: L, by: 'c', calc: 'sum', field: 'n' }, { steps }), set: await T.run('data.set', { vars: { 標題: '日報', 幾件: '{{data.rows}}' } }, { steps }), calc: await T.run('calc.formula', { expr: '{{data.rows.length}} * 2 + 1' }, { steps }), calcBad: await T.fail('calc.formula', { expr: '3 +* 2' }), empty: await T.run('data.filter', { list: [], conditions: { op: 'and', rules: [] } }) };
  });
  assert.deepEqual(r.filter.items.map((x) => x.title), ['乙', '丙']); assert.equal(r.filter.rest.length, 1); assert.deepEqual(r.sort.items.map((x) => x.n), [10, 5]); assert.equal(r.join.items.find((x) => x.id === 1).y, 9); assert.deepEqual(r.concat.items, [1, 2]); assert.equal(r.text.text, '- 乙：5\n- 甲：1\n- 丙：10'); assert.match(r.csv.text, /^\ufeff?名稱,數量\r?\n乙,5/); assert.deepEqual([r.dedupe.items.length, r.dedupe.removed.length], [2, 1]);
  assert.deepEqual(r.sum.groups.map((g) => [g.name, g.value]), [['行', 10], ['食', 6]]); assert.equal(r.set.標題, '日報'); assert.equal(r.calc.value, 7); assert.match(r.calcBad.message, /[\u4e00-\u9fff]/); assert.equal(r.empty.count, 0);
}));

test('資料庫、記憶卡、習慣、記帳、生日、訂閱、空間：有資料與沒資料', () => withLab(async (page) => {
  const none = await page.evaluate(async () => { const o = {}; for (const t of ['cards.due', 'habits.today', 'focus.stats', 'ledger.summary', 'storage.report', 'people.birthdays', 'subs.renewals', 'file.list']) o[t] = (await T.run(t, {})).text; o.query = await T.fail('data.query', {}); return o; });
  for (const [k, v] of Object.entries(none)) if (k !== 'query') { assert.ok(v && !/undefined|null|NaN|false/.test(v), `${k}：${v}`); } assert.match(none.query.message, /資料庫|選/);
  const r = await page.evaluate(async () => {
    const A = await import('/chizu/core/time.mjs'), { store } = T, t = A.today(), deck = store.create('deck', { title: '日文' }); store.create('card', { deckId: deck.id, front: '木漏れ日', back: '陽光', due: t }); store.create('card', { deckId: deck.id, front: '以後', back: '未來', due: A.addDays(t, 30), srs: { state: 'review', stability: 30, difficulty: 5, reps: 3, last: A.nowISO(), due: A.addDays(t, 30) } }); store.create('person', { title: '小明', birthday: '2000-' + A.addDays(t, 3).slice(5) }); store.create('expense', { title: '午餐', amount: 120, category: '飲食', date: t }); store.create('habit', { title: '喝水', target: 8 });
    const c = store.create('collection', { title: '書單', fields: [{ id: 'f1', name: '狀態', type: 'select', options: [{ id: 'o1', name: '讀過' }, { id: 'o2', name: '想讀' }] }, { id: 'f2', name: '分數', type: 'number' }] }); store.create('record', { collectionId: c.id, title: '甲書', props: { f1: 'o1', f2: 5 } }); store.create('record', { collectionId: c.id, title: '乙書', props: { f1: 'o2', f2: 3 } });
    const subs = store.create('collection', { title: '訂閱', system: 'subs', fields: [{ id: 'd', name: '下次扣款', type: 'date' }, { id: 'a', name: '金額', type: 'number' }] }); store.create('record', { collectionId: subs.id, title: '影音會員', props: { d: A.addDays(t, 2), a: 390 } });
    const rows = await T.run('data.query', { collectionId: c.id, conditions: { op: 'and', rules: [{ left: '{{item.狀態}}', op: 'eq', right: '讀過' }] } });
    return { rows, cards: await T.run('cards.due', {}), birth: await T.run('people.birthdays', { days: 7 }), money: await T.run('ledger.summary', { range: 'month' }), subs: await T.run('subs.renewals', { days: 7 }), habit: await T.run('habits.today', {}) };
  });
  assert.deepEqual(r.rows.rows.map((x) => x.title), ['甲書']); assert.equal(r.cards.count, 1); assert.match(r.birth.text, /小明/); assert.equal(r.money.total, 120); assert.match(r.subs.text, /影音會員.*390/s); assert.equal(r.habit.left[0].title, '喝水'); assert.ok(![r.habit, r.money].some((x) => /\n\n0/.test(x.text)));
}));
