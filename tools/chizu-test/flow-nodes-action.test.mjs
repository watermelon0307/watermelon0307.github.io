// 會改資料的節點：預覽不動手、真的建立、同一天重跑不重複、撤銷真的還原、填錯說白話。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withLab } from './flow-nodes-kit.mjs';

const count = () => ({ note: T.store.all('note').length, task: T.store.all('task').length, event: T.store.all('event').length, inbox: T.store.all('inbox').length, card: T.store.all('card').length, deck: T.store.all('deck').length });

test('預覽不會真的動手', () => withLab(async (page) => {
  const r = await page.evaluate(async (count) => {
    const all = new Function('return (' + count + ')()'), n = T.store.create('note', { title: '舊筆記', tags: [] }), k = T.store.create('task', { title: '舊待辦' }), c = T.store.create('collection', { title: '書單', fields: [{ id: 'f1', name: '分數', type: 'number' }] }), before = all(), versions = T.store.everything().map((o) => o.version).join(), said = {};
    const cases = { 'note.create': { title: '甲', content: '乙' }, 'note.append': { noteId: n.id, content: '新的一段' }, 'note.tag': { noteId: n.id, tags: ['重要'] }, 'task.create': { list: ['甲', '乙'], due: 'tomorrow' }, 'task.update': { taskId: k.id, status: 'done' }, 'event.create': { title: '開會', start: '2027-01-05 09:00' }, 'inbox.add': { text: '想法' }, 'record.save': { collectionId: c.id, values: { title: '甲書', 分數: 5 } }, 'notification.send': { title: '嗨', body: '內容' }, 'mail.send': { to: 'a@example.com', subject: '主旨', body: '內容' }, 'mail.draft': { to: 'a@example.com', subject: '主旨', body: '內容' }, 'file.write': { name: 'a.md', content: '# 甲' }, 'cards.create': { list: [{ front: 'a', back: 'b' }] }, 'snapshot.create': {}, 'backup.run': { target: 'device' } };
    for (const [type, p] of Object.entries(cases)) said[type] = await T.preview(type, p); return { said, same: JSON.stringify(before) === JSON.stringify(all()) && versions === T.store.everything().map((o) => o.version).join() };
  }, count.toString());
  assert.ok(r.same, '預覽之後資料都沒有變'); for (const [k, v] of Object.entries(r.said)) { assert.match(String(v), /會|還沒/, k); assert.ok(!/undefined|\[object|NaN/.test(v), `${k}：${v}`); }
}));

test('筆記、待辦、日程、收件箱：建立、同一天重跑不重複、撤銷', () => withLab(async (page) => {
  const r = await page.evaluate(async () => {
    const { store } = T, out = {}, F = store.create('folder', { title: '日報' }), one = async (type, p, kind, id) => { const a = await T.run(type, p, { id }), n1 = store.all(kind).length, b = await T.run(type, p, { id, runId: 'run_2' }), n2 = store.all(kind).length; const back = await T.undo(type, a), n3 = store.all(kind).length; return { a, b, n1, n2, n3, back }; };
    out.note = await one('note.create', { title: '今天的重點', content: '# 重點\n- 第一件\n- 第二件', folderId: F.id, tags: ['日報'] }, 'note', 'n1'); out.task = await one('task.create', { list: [{ title: '寫週報', due: '2027-01-05', priority: 'high' }, '回信'] }, 'task', 'n2'); out.event = await one('event.create', { title: '看牙醫', start: '2027-01-05 15:00', end: '2027-01-05 16:00', category: 'life' }, 'event', 'n3'); out.inbox = await one('inbox.add', { text: '一個想法 https://example.com/a' }, 'inbox', 'n4');
    // 兩個步驟建立一樣標題的東西是故意的，不能當成重複
    await T.run('note.create', { title: '一樣', content: '1' }, { id: 'x1' }); await T.run('note.create', { title: '一樣', content: '2' }, { id: 'x2' }); out.twins = store.all('note').filter((n) => n.title === '一樣').length;
    // 迴圈裡每一輪各自建立
    for (const i of [0, 1, 2]) await T.run('task.create', { title: `第 ${i} 件` }, { id: 'loop', index: i }); out.loop = store.all('task').filter((t) => /^第/.test(t.title)).length; return T.plain(out);
  });
  assert.match(r.note.a.note.text || r.note.a.note.excerpt, /第一件/); assert.equal(r.note.b.noteId, r.note.a.noteId, '重跑時拿回同一則'); assert.equal(r.task.a.tasks[0].priority, 'high'); assert.equal(r.event.a.event.start, '15:00');
  for (const k of ['note', 'event', 'inbox']) assert.deepEqual([r[k].n1, r[k].n2, r[k].n3], [1, 1, 0], k); assert.deepEqual([r.task.n1, r.task.n2, r.task.n3], [2, 2, 0]); assert.equal(r.twins, 2); assert.equal(r.loop, 3);
}));

test('附加、加標籤、改待辦、存進資料庫：改得對，撤銷回到原樣', () => withLab(async (page) => {
  const r = await page.evaluate(async () => {
    const { store } = T, out = {}, made = await T.run('note.create', { title: '讀書筆記', content: '原本的內容' }), id = made.noteId, text = async () => (await T.run('notes.get', { noteId: id })).text; out.before = await text();
    const end = await T.run('note.append', { noteId: id, content: '- 加在最後' }, { id: 'a1' }); out.end = await text(); await T.run('note.append', { noteId: id, content: '- 加在最後' }, { id: 'a1', runId: 'run_2' }); out.again = await text(); const top = await T.run('note.append', { noteId: id, content: '加在最前', position: 'start' }, { id: 'a2' }); out.top = await text(); await T.undo('note.append', top); await T.undo('note.append', end); out.back = await text();
    const tag = await T.run('note.tag', { noteId: id, tags: ['重要', '讀書'] }); out.tags = store.peek(id).tags; await T.undo('note.tag', tag); out.noTags = store.peek(id).tags;
    const k = store.create('task', { title: '交報告', due: '2027-01-01' }), up = await T.run('task.update', { taskId: k.id, status: 'done', priority: 'high' }); out.done = [store.peek(k.id).status, store.peek(k.id).priority, !!store.peek(k.id).doneAt]; await T.undo('task.update', up); out.undone = [store.peek(k.id).status, store.peek(k.id).priority, store.peek(k.id).due];
    const c = store.create('collection', { title: '書單', fields: [{ id: 'f1', name: '狀態', type: 'select', options: [{ id: 'o1', name: '讀過' }] }, { id: 'f2', name: '分數', type: 'number' }] }), rec = await T.run('record.save', { collectionId: c.id, values: { title: '甲書', 狀態: '讀過', 分數: '5' } }), row = store.all('record')[0]; out.row = [row.title, row.props]; const edit = await T.run('record.save', { collectionId: c.id, recordId: row.id, values: { 分數: 3 } }, { id: 'r2' }); out.edited = store.peek(row.id).props; await T.undo('record.save', edit); out.restored = store.peek(row.id).props; const twin = await T.run('record.save', { collectionId: c.id, matchBy: '標題', values: { title: '甲書', 分數: 4 } }, { id: 'r3' }); out.twin = [store.all('record').length, store.peek(row.id).props.f2]; await T.undo('record.save', twin); await T.undo('record.save', rec); out.left = store.all('record').length; return T.plain(out);
  });
  assert.match(r.end, /原本的內容[\s\S]*加在最後/); assert.equal(r.again, r.end, '同一天重跑不會再加一次'); assert.match(r.top, /加在最前[\s\S]*原本的內容/); assert.equal(r.back.trim(), r.before.trim()); assert.deepEqual(r.tags, ['重要', '讀書']); assert.deepEqual(r.noTags, []);
  assert.deepEqual(r.done, ['done', 'high', true]); assert.deepEqual(r.undone, ['todo', 'normal', '2027-01-01']); assert.deepEqual(r.row, ['甲書', { f1: 'o1', f2: 5 }]); assert.deepEqual(r.edited, { f1: 'o1', f2: 3 }); assert.deepEqual(r.restored, { f1: 'o1', f2: 5 }); assert.deepEqual(r.twin, [1, 4], '標題一樣就更新，不會多一筆'); assert.equal(r.left, 0);
}));

test('記憶卡、通知、寫信（沒有信箱）、存檔案', () => withLab(async (page) => {
  const r = await page.evaluate(async () => {
    const { store } = T, out = {}, c = await T.run('cards.create', { list: [{ term: '光合作用', definition: '用光做養分' }, { q: '1+1', options: ['1', '2'], answer: '2', explain: '加法' }, '蘋果：apple', { title: '沒有答案' }] }); out.cards = c.cards; out.again = (await T.run('cards.create', { list: [{ front: '光合作用', back: '換句話說' }] }, { id: 'other' })).count; await T.undo('cards.create', c); out.left = store.all('card').length; out.none = await T.run('cards.create', { list: [] });
    out.sent = await T.run('notification.send', { title: '早安', body: '今天有 2 件事', channel: 'app' }); out.seen = JSON.stringify((await import('/chizu/core/remind.mjs')).alerts.peek()).includes('今天有 2 件事');
    out.mail = await T.run('mail.send', { to: 'a@example.com', subject: '主旨', body: '第一行\n第二行' }); out.box = store.all('inbox')[0]; out.badMail = await T.fail('mail.send', { to: '不是信箱', subject: 'a', body: 'b' }); out.noTo = await T.fail('mail.send', { subject: 'a', body: 'b' });
    const f = await T.run('file.write', { name: '報告', content: '# 內容' }); out.file = f.file; const read = await T.run('file.read', { fileId: f.file.id }); out.read = read.text; await T.undo('file.write', f); out.gone = await T.fail('file.read', { fileId: f.file.id }); return T.plain(out);
  });
  assert.equal(r.cards.length, 3); assert.match(r.cards[1].front, /A\. 1/); assert.equal(r.again, 0, '同一張不會再加'); assert.equal(r.left, 0); assert.match(r.none.text, /沒有/); assert.equal(r.sent.sent, true); assert.ok(r.seen, '通知卡在畫面的清單裡');
  assert.equal(r.mail.sent, false, '沒寄出就不能說寄出了'); assert.match(r.mail.text, /收件箱/); assert.match(JSON.stringify(r.box), /mailto:a@example\.com/); assert.match(r.badMail.message, /信箱|地址/); assert.match(r.noTo.message, /收件人/); assert.match(r.file.name, /報告/); assert.match(r.read, /內容/); assert.match(r.gone.message, /[\u4e00-\u9fff]/);
}));

test('通知：條列看得懂、念不出來或桌寵沒開就改用卡片、安靜時段先留著', () => withLab(async (page) => {
  const r = await page.evaluate(async () => {
    const { alerts } = await import('/chizu/core/remind.mjs'), { settings } = await import('/chizu/core/settings.mjs'), send = (p, o) => T.run('notification.send', { title: '早安', body: '- 10:00 會議\n- 18:00 買菜', ...p }, o), one = await send({}), body = alerts.peek().at(-1).body, pet = await send({ channel: 'pet' }, { id: 'p' }); let heard = null; const ear = (e) => { heard = e.detail.text; e.preventDefault(); }; addEventListener('chizu:say', ear); const taken = await send({ channel: 'pet' }, { id: 'p2' }); removeEventListener('chizu:say', ear); const sys = await send({ channel: 'system' }, { id: 's' }), long = await send({ title: '', body: '第一行\n第二行' }, { id: 't' });
    alerts.value = []; settings.set('flow.quiet', { on: true, mode: 'mute' }); settings.set('remind.quiet', { on: true, from: '00:00', to: '23:59' }); const held = await send({}, { id: 'q' }), none = alerts.peek().length, kept = settings.peek('flow.notices', []); await T.undo('notification.send', held); return { one, body, pet, heard, taken, sys, long, held, none, kept, left: settings.peek('flow.notices', []).length };
  });
  assert.equal(r.body, '10:00 會議；18:00 買菜'); assert.equal(r.pet.channel, 'app'); assert.equal(r.taken.channel, 'pet'); assert.match(r.heard, /早安/); assert.equal(r.sys.channel, 'app', '沒開系統通知就用卡片'); assert.match(JSON.stringify(r.sys.logs), /系統通知/); assert.deepEqual([r.held.sent, r.held.channel, r.none], [false, 'later', 0]); assert.equal(r.kept.length, 1); assert.match(r.kept[0].at, /T23:59/); assert.equal(r.left, 0);
}));

test('日程的結束寫「多久」：從開始時間算起，不是從現在；寫時刻就是那個時刻', () => withLab(async (page) => {
  const r = await page.evaluate(async () => {
    const len = async (end, start = '2027-01-05 15:00') => { const e = (await T.run('event.create', { title: '複習', start, end }, { id: 'n' + Math.random().toString(36).slice(2, 7) })).event; return [e.startAt.slice(11, 16), e.endAt.slice(0, 16).replace('T', ' ')]; };
    return { after: await len('25 分鐘後'), plain: await len('90 分鐘'), hour: await len('一小時後'), half: await len('半小時'), two: await len('兩個小時之後'), bare: await len('45'), clock: await len('16:30'), none: await len(''), mixed: await len('一個半小時後'), parts: await len('1 小時 30 分後'), noAfter: await len('一個小時三十分鐘'), big: await len('兩個半小時之後'), at: await len('下午五點半'), zero: await T.fail('event.create', { title: '複習', start: '2027-01-05 15:00', end: '0 分鐘' }) };
  });
  // 好幾個數字拼起來的長度（一個半小時後、1 小時 30 分後）以前會從「現在」算，開始時間在明天以後就變成「結束比開始早」
  assert.deepEqual([r.mixed, r.parts, r.noAfter, r.big, r.at], [['15:00', '2027-01-05 16:30'], ['15:00', '2027-01-05 16:30'], ['15:00', '2027-01-05 16:30'], ['15:00', '2027-01-05 17:30'], ['15:00', '2027-01-05 17:30']]); assert.match(r.zero?.message || '', /結束時間.+比開始時間早/, '0 分鐘不是一段長度，照舊說結束不能比開始早');
  for (const k of ['mixed', 'parts', 'noAfter', 'big', 'at', 'zero']) delete r[k];
  assert.deepEqual(r, { after: ['15:00', '2027-01-05 15:25'], plain: ['15:00', '2027-01-05 16:30'], hour: ['15:00', '2027-01-05 16:00'], half: ['15:00', '2027-01-05 15:30'], two: ['15:00', '2027-01-05 17:00'], bare: ['15:00', '2027-01-05 15:45'], clock: ['15:00', '2027-01-05 16:30'], none: ['15:00', '2027-01-05 16:00'] });
}));

// 「只寫了時刻就搬到開始那一天」以前用「句子裡沒有日子的字」判斷，清單裡沒有今晚、明早：開始在別天、結束寫「今晚八點」會被默默排到開始那天的晚上八點
test('日程的結束：只寫時刻就是開始那一天的那個時刻；有說是哪一天（今晚、明早、今天、週幾）就照說的，比開始早要講', () => withLab(async (page) => {
  const r = await page.evaluate(async () => {
    const start = '2027-01-05 15:00', made = async (end) => { const e = (await T.run('event.create', { title: '複習', start, end }, { id: 'n' + Math.random().toString(36).slice(2, 7) })).event; return e.endAt.slice(0, 16).replace('T', ' '); }, bad = async (end, from = start) => (await T.fail('event.create', { title: '複習', start: from, end }))?.message || '';
    const out = { moved: {}, said: {} };
    for (const end of ['下午五點半', '17:00', '晚上八點', '當天晚上八點', '5pm']) out.moved[end] = await made(end);
    for (const end of ['今晚八點', '今天下午五點', '明早九點', '今夜十點', '昨晚八點', '上午十點']) out.said[end] = await bad(end);
    out.tomorrow = await bad('今晚八點', '明天 15:00'); return out;
  });
  assert.deepEqual(r.moved, { 下午五點半: '2027-01-05 17:30', '17:00': '2027-01-05 17:00', 晚上八點: '2027-01-05 20:00', 當天晚上八點: '2027-01-05 20:00', '5pm': '2027-01-05 17:00' });
  for (const [end, message] of Object.entries(r.said)) assert.match(message, /結束時間.+比開始時間早/, end);
  assert.match(r.tomorrow, /結束時間.+比開始時間早/, '開始在明天、結束寫今晚：照實說，不是改成明天晚上');
}));

test('填錯的時候：說得出哪裡不對', () => withLab(async (page) => {
  const r = await page.evaluate(async () => ({ note: await T.fail('note.create', {}), append: await T.fail('note.append', { content: 'a' }), gone: await T.fail('note.append', { noteId: 'note_x', content: 'a' }), task: await T.fail('task.create', {}), update: await T.fail('task.update', { status: 'done' }), event: await T.fail('event.create', { title: '開會' }), when: await T.fail('event.create', { title: '開會', start: '不是時間' }), back: await T.fail('event.create', { title: '開會', start: '2027-01-05 15:00', end: '2027-01-05 14:00' }), rec: await T.fail('record.save', { values: {} }), inbox: await T.fail('inbox.add', {}) }));
  for (const [k, v] of Object.entries(r)) assert.ok(v && /[\u4e00-\u9fff]/.test(v.message), `${k}：${JSON.stringify(v)}`);
}));
