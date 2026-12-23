// 用一句話改流程、用白話說明流程。改得到的要說改了什麼；改不到的原封不動，並說清楚。
import test from 'node:test';
import assert from 'node:assert/strict';

await import('../../chizu/flow/nodes/index.mjs');
const { generateFlow, editFlow, explainFlow, explainSteps } = await import('../../chizu/flow/generate.mjs'), { normalize, validate } = await import('../../chizu/flow/model.mjs');
const ctx = { now: '2026-12-23T10:00:00+08:00', tz: 'Asia/Taipei', place: '台北', flows: [], notes: [], projects: [], collections: [], folders: [{ id: 'f1', title: '日誌' }], connections: [] };
const make = async (text) => (await generateFlow(text, { ai: false, ctx })).flow;
const base = await make('每天早上七點整理行程和待辦，寫成晨間簡報'), has = (f, type) => f.nodes.find((n) => n.type === type), wait = (n, on) => n.dependsOn.some((d) => d === on || d.startsWith(on + ':'));
const edit = async (text, from = base) => { const r = await editFlow(from, text, { ai: false, ctx }), bad = validate(normalize(r.flow)).filter((x) => x.level === 'error' && !x.field); assert.deepEqual(bad, [], text); return r; };

test('改時間：只說「八點」時留在同一個半天', async () => {
  assert.equal((await edit('改成八點')).flow.trigger.time, '08:00'); assert.equal((await edit('改成八點', await make('每天晚上九點提醒我明天的行程'))).flow.trigger.time, '20:00'); assert.equal((await edit('提早半小時')).flow.trigger.time, '06:30');
  const week = (await edit('改成每週一早上九點')).flow.trigger; assert.deepEqual([week.every, week.days, week.time], ['week', [1], '09:00']); assert.deepEqual((await edit('週末不要跑')).flow.trigger.days, [1, 2, 3, 4, 5]);
});
test('加上天氣：拿到的資料會一起交給整理那一步', async () => {
  const { flow, changes } = await edit('加上天氣'), sky = has(flow, 'weather.forecast'), w = has(flow, 'ai.generate'); assert.ok(sky && w.params.input.includes(`{{${sky.id}.`) && wait(w, sky.id)); assert.deepEqual(changes, ['加上天氣']);
  assert.equal(has((await edit('天氣改看高雄', flow)).flow, 'weather.forecast').params.place, '高雄'); assert.ok(!has((await edit('不要天氣', flow)).flow, 'weather.forecast'));
});
test('拿掉一份資料時，用到它的地方一起清掉', async () => { const { flow } = await edit('不要待辦'); assert.ok(!has(flow, 'tasks.get_pending')); assert.doesNotMatch(JSON.stringify(flow), /\{\{tasks\./); assert.ok(has(flow, 'calendar.get_events')); });
test('不要通知我；最後一個會留下結果的步驟不能拿掉', async () => {
  const { flow } = await edit('不要通知我'); assert.ok(!has(flow, 'notification.send') && has(flow, 'note.create')); const only = await make('每天早上八點提醒我喝水'), r = await edit('不要通知我', only); assert.deepEqual(r.changes, []); assert.match(r.notes.join(''), /先留著/);
});
test('先給我看再存：存之前停下來，存的是你改過的版本', async () => { const { flow } = await edit('先給我看再存'), ok = has(flow, 'user.approval'), note = has(flow, 'note.create'); assert.ok(ok && note.dependsOn.includes(`${ok.id}:approved`)); assert.match(note.params.content, new RegExp(`\\{\\{${ok.id}\\.value\\}\\}`)); });
test('失敗重試、放到哪個資料夾、改名字', async () => {
  assert.equal(has((await edit('失敗的話重試三次')).flow, 'ai.generate').onError.retries, 3); assert.equal(has((await edit('存到「日誌」資料夾')).flow, 'note.create').params.folderId, 'f1'); assert.equal((await edit('名字改成 早安')).flow.title, '早安');
});
test('加條件：有行程才通知我', async () => { const { flow } = await edit('有行程才通知我'), check = has(flow, 'logic.if'); assert.ok(has(flow, 'notification.send').dependsOn.includes(`${check.id}:true`)); assert.ok(!wait(has(flow, 'note.create'), check.id)); });
test('多了送到外面的步驟，執行方式會變成先確認', async () => { const { flow } = await edit('也寄給 me@example.com', { ...base, executionMode: 'auto' }); assert.equal(has(flow, 'mail.send').params.to, 'me@example.com'); assert.equal(flow.executionMode, 'approval'); });
test('「最後面加一步」接在最後一步後面；沒說最後就和其他結果並排', async () => {
  const { flow } = await edit('最後面加一步放進收件箱'); assert.deepEqual(has(flow, 'inbox.add').dependsOn, [has(flow, 'notification.send').id]);
  const beside = (await edit('也放進收件箱')).flow; assert.deepEqual(has(beside, 'inbox.add').dependsOn, has(beside, 'note.create').dependsOn);
});
test('一句話改兩件事', async () => { const { flow, changes } = await edit('改成八點，加上花費'); assert.equal(flow.trigger.time, '08:00'); assert.ok(has(flow, 'ledger.summary')); assert.equal(changes.length, 2); });
test('看不懂就不動，並給例子', async () => { const r = await edit('幫我煮咖啡'); assert.equal(r.flow, base); assert.deepEqual(r.changes, []); assert.match(r.notes.join(''), /看不懂.*改成八點/); });
test('改了之後原本的流程不受影響', async () => { const before = JSON.stringify(base); await edit('加上天氣，不要通知我，改成八點'); assert.equal(JSON.stringify(base), before); });
test('白話說明：時間、順序、分支都說得出來', async () => {
  assert.equal(explainFlow(base), '每天 07:00，先讀取今天的行程和今天的待辦，接著寫晨間簡報，再存成筆記，最後通知你。');
  const rain = await make('每天晚上九點如果明天會下雨就提醒我帶傘，不然提醒我帶太陽眼鏡'); assert.match(explainFlow(rain), /如果明天會下雨，就提醒你帶傘；不然就提醒你帶太陽眼鏡/);
  assert.deepEqual(explainSteps(rain).map((s) => [s.depth, s.branch]), [[0, ''], [0, ''], [1, '成立時'], [1, '不成立時']]); assert.match(explainFlow({ ...base, nodes: [] }), /還沒有任何步驟/);
});
test.after(() => setTimeout(() => process.exit(process.exitCode || 0), 50));
