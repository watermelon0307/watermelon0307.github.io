// 會議的規則：時間、議程、投票、紀錄、一句話的指令。純函式，不開瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../chizu/modules/meeting/logic.mjs';
import { readAction } from '../../chizu/modules/meeting/read.mjs';
import { say } from '../../chizu/modules/meeting/words.mjs';

const T = Date.parse('2026-12-23T14:00:00+08:00'), min = (n) => T + n * 60000, base = () => ({ title: '週會', agenda: [{ id: 'a', title: '進度', minutes: 10 }, { id: 'b', title: '預算', minutes: 20 }, { id: 'c', title: '其他', minutes: 5 }], entries: [], polls: [], asks: [], people: [] });
const ctx = { now: '2026-12-23T10:00:00+08:00', tz: 'Asia/Taipei', prefs: { defaultDuration: 60, morning: '09:00', noon: '12:00', afternoon: '14:00', evening: '19:00' } };

test('計時：換項目、暫停、加時間、結束，每一項花的時間都對', () => {
  let m = { ...base() }; m = { ...m, ...L.startClock(m, T) }; assert.equal(L.currentOf(m).id, 'a'); assert.equal(L.leftOf(m, m.agenda[0], min(4)), 6 * 60000);
  m = { ...m, ...L.goTo(m, 'b', min(12)) }; assert.equal(m.agenda[0].spent, 12 * 60000); assert.ok(m.agenda[0].done); assert.equal(L.upNext(m).id, 'c');
  m = { ...m, ...L.holdClock(m, min(15)) }; assert.equal(L.spentOf(m, m.agenda[1], min(60)), 3 * 60000, '暫停時不會往下走');
  m = { ...m, ...L.runClock(m, min(60)) }; assert.equal(L.spentOf(m, m.agenda[1], min(62)), 5 * 60000);
  m = { ...m, ...L.moreTime(m, 'b', 5) }; assert.equal(L.leftOf(m, m.agenda[1], min(62)), 20 * 60000); assert.equal(L.endsAt(m, min(62)), min(62 + 20 + 5));
  m = { ...m, ...L.endClock(m, min(65)) }; assert.equal(m.state, 'done'); assert.equal(m.clock, null); assert.equal(m.agenda[1].spent, 8 * 60000); assert.ok(!m.agenda[2].done);
});
test('回頭談跳過的那一項，花的時間接著算', () => {
  let m = base(); m = { ...m, ...L.startClock(m, T) }; m = { ...m, ...L.goTo(m, 'b', min(3)) }; m = { ...m, ...L.goTo(m, 'a', min(5)) };
  assert.equal(L.currentOf(m).done, false); assert.equal(L.spentOf(m, m.agenda[0], min(6)), 4 * 60000);
});
test('忘了按結束：很久沒動靜才問，剛記過東西不問', () => {
  let m = base(); m = { ...m, ...L.startClock(m, T) }; assert.equal(L.forgotten(m, min(100)), false); assert.equal(L.forgotten(m, min(200)), true);
  m.entries = [{ id: 'x', type: 'note', text: '還在談', at: new Date(min(190)).toISOString() }]; assert.equal(L.forgotten(m, min(200)), false); assert.equal(L.lastSign(m), min(190));
});
test('議程一行一項：編號、分鐘、報告的人', () => {
  assert.deepEqual(L.readAgenda('1. 預算 15分 @小美\n二、場地（半小時）\n- 3 月的活動 一小時\n\n(4) 十分重要的事'), [{ title: '預算', minutes: 15, who: '小美' }, { title: '場地', minutes: 30, who: '' }, { title: '3 月的活動', minutes: 60, who: '' }, { title: '十分重要的事', minutes: 10, who: '' }]);
});
test('要做的事：誰、什麼時候前、做什麼', () => {
  const read = (t) => readAction(t, { names: ['小美', '阿哲'], others: ['安', '林書豪'], ctx });
  assert.deepEqual(read('小美 週五前 報價單'), { text: '報價單', who: '小美', due: '2026-12-25' }); assert.deepEqual(read('請阿哲明天打電話給印刷廠'), { text: '打電話給印刷廠', who: '阿哲', due: '2026-12-24' });
  assert.deepEqual(read('我來訂會議室'), { text: '訂會議室', who: '我', due: null }); assert.equal(read('@王經理 確認合約').who, '王經理'); assert.deepEqual(read('整理海報'), { text: '整理海報', who: '', due: null });
  assert.equal(read('小美的海報要重印').who, '', '說到小美的東西，不是交給小美'); assert.deepEqual(read('安排場地'), { text: '安排場地', who: '', due: null }, '名片夾裡有人叫安，也不會被切開'); assert.equal(read('林書豪 明天 帶球').who, '林書豪');
  assert.equal(read('小華 週五前 印傳單').who, '小華', '名單上沒有的人'); assert.equal(read('小卡 週五前 印好').who, ''); assert.equal(read('我們要再約一次').who, ''); assert.deepEqual(read('小美會議室要訂'), { text: '會議室要訂', who: '小美', due: null });
});
test('投票：改票不會變兩票，結束後不能投，平手照實說', () => {
  let p = { id: 'p', q: '哪天', options: [{ id: 'x', text: '週六' }, { id: 'y', text: '週日' }], votes: [], open: true };
  p = L.castVote(p, ['x'], '1'); p = L.castVote(p, ['y'], '1'); assert.equal(L.tally(p).total, 1); p = L.castVote(p, ['x'], '2'); assert.match(L.pollLine(p), /一樣多/); p = L.castVote(p, ['x', 'y'], '3'); assert.equal(L.tally(p).rows[0].n, 2, '單選只收一個'); assert.equal(L.castVote(p, ['沒有這個'], '4'), p);
  assert.equal(L.castVote({ ...p, open: false }, ['y'], '9').votes.length, 3); assert.match(L.pollLine(p), /週六，2 票（3 人投）/);
});
test('匿名提問：順序和送出的先後無關，回答過的排後面', () => {
  const asks = [{ id: 'z', text: '1' }, { id: 'a', text: '2' }, { id: 'm', text: '3', done: true }]; assert.deepEqual(L.shuffled(asks).map((a) => a.id), ['a', 'z', 'm']);
});
test('紀錄寫成一篇字：有決定的原因，沒有的段落不出現', () => {
  const m = { ...base(), goal: '定下場地', people: [{ name: '小美' }], entries: [{ type: 'decision', text: '辦在三樓', why: '有投影機' }, { type: 'action', text: '訂場地', who: '小美', due: '2026-12-30' }, { type: 'note', text: '二樓比較吵' }], asks: [{ id: 'q', text: '有停車場嗎' }] }, t = L.recap(m, { when: { startAt: '2026-12-23T14:00:00+08:00', endAt: '2026-12-23T15:00:00+08:00' } });
  assert.match(t, /1\. 辦在三樓\n　原因：有投影機/); assert.match(t, /小美：訂場地（12\/30 前）/); assert.match(t, /還沒有答案的問題\n・有停車場嗎/); assert.ok(!/投票|過程/.test(t)); assert.match(L.recap(m, { md: true, notes: true }), /## 過程\n- 二樓比較吵/);
});
test('沒有模型也有草稿：記下的決定、分工、問題排成幾句，投票結果已經寫成決定就不再重複', () => {
  const m = { ...base(), entries: [{ type: 'decision', text: '辦在三樓。' }, { type: 'action', text: '訂場地', who: '小美', due: '2026-12-30' }, { type: 'action', text: '寄邀請', done: true }], asks: [{ id: 'q', text: '有停車場嗎' }], polls: [{ id: 'p', q: '哪一樓', options: [{ id: 'x', text: '三樓' }, { id: 'y', text: '二樓' }], votes: [{ o: ['x'], k: '1' }], open: false }] };
  assert.equal(L.plainRecap(m), '決定：辦在三樓。\n接下來：小美訂場地（12/30 前）。\n還沒有答案：有停車場嗎'); assert.equal(L.plainRecap(base()), '');
});
test('整理出來的和記過的一樣就不重複', () => { assert.ok(L.same('辦在三樓。', '辦在三樓')); assert.ok(L.same('場地辦在三樓', '辦在三樓')); assert.ok(!L.same('辦在三樓', '辦在二樓')); });
test('壞掉的資料不會讓頁面掛掉', () => { for (const bad of [{}, { agenda: null, entries: 'x', polls: [null, { q: 1 }], clock: 5, people: [null] }, { agenda: [{}], clock: { item: 'x' } }]) { L.recap(bad); L.wordsOf(bad); L.endsAt(bad, T); L.upNext(bad); L.forgotten({ ...bad, state: 'live' }, T); L.pollsOf(bad).forEach(L.tally); } });
test('一句話的指令：現在就開的才接，有說時間的留給日曆', () => {
  assert.deepEqual(say.start('開始會議：春季活動').args, { title: '春季活動' }); assert.deepEqual(say.start('開會').args, {}); for (const t of ['明天三點開會', '開會通知', '開會地點在哪', '提醒我開會', '下午開會討論預算', '開完會']) assert.equal(say.start(t), null, t);
  assert.deepEqual(say.decision('決定辦在三樓，因為有投影機', true).args, { text: '辦在三樓', why: '有投影機' }); assert.equal(say.decision('決定辦在三樓', false), null, '沒有在開會就不接'); assert.equal(say.agenda('加議程：預算 15分、場地').args.items.length, 2); assert.equal(say.action('行動事項：小美 週五前 報價單').args.title, '小美 週五前 報價單'); assert.ok(say.summary('整理剛才的會議重點')); assert.equal(say.summary('整理明天三點的會議'), null); assert.equal(say.start('開會討論重點').args.title, '重點');
});
