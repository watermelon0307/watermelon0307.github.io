// 句子裡的時間是在講別的事：要轉告別人的話、哪一份東西、已經做完的事。這些字要留在標題裡，也不要變成錯的日期。
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSchedule } from '../../chizu/nl/index.mjs';

// 2026-12-23 是週三
const CTX = { now: '2026-12-23T10:00:00', tz: 'Asia/Taipei' };
const read = (text) => parseSchedule(text, CTX).items;
const row = (d) => [d.kind, d.title, d.kind === 'task' ? d.due : d.date, d.start || d.dueTime || null];
const check = (table) => { for (const [text, ...want] of table) { const l = read(text); assert.equal(l.length, 1, `「${text}」變成 ${l.length} 件：${l.map((x) => x.title).join('／')}`); assert.deepEqual(row(l[0]), want, text); } };

test('要跟別人說的話：時間是話裡的，不是這件事的', () => check([
  ['跟媽媽說我晚上不回家', 'task', '跟媽媽說我晚上不回家', null, null],
  ['問老師下週考試範圍', 'task', '問老師下週考試範圍', null, null],
  ['通知大家會議改到下午三點', 'task', '通知大家會議改到下午三點', null, null],
  ['回信給客戶說下週二可以開會', 'task', '回信給客戶說下週二可以開會', null, null],
  ['提醒我明天早上九點繳電話費', 'reminder', '繳電話費', '2026-12-24', '09:00']
]));

test('先說時間、再說要轉告什麼：前面的時間照算', () => {
  const [d] = read('晚上八點提醒我跟媽媽說明天要早起'); assert.equal(d.title, '跟媽媽說明天要早起'); assert.equal(d.start || d.dueTime, '20:00'); assert.equal(d.date || d.due, '2026-12-23');
});

test('時間在說是哪一樣東西：字留著；說了「要交」「要用」才當期限', () => check([
  ['寫下週要交的報告', 'task', '寫下週要交的報告', read('寫下週要交的報告')[0].due, null],
  ['準備明天要用的投影片', 'task', '準備明天要用的投影片', '2026-12-24', null],
  ['整理昨天拍的照片', 'task', '整理昨天拍的照片', null, null],
  ['回覆早上收到的信', 'task', '回覆早上收到的信', null, null],
  ['老師說明天要交作業', 'task', '交作業', '2026-12-24', null]
]));

test('停課、停班是那一天的事；每週的課說哪天停課，是那一次不上', () => {
  check([['明天停課', 'event', '停課', '2026-12-24', null], ['下週一停班停課', 'event', '停班停課', '2026-12-28', null], ['老師說明天不用上課', 'event', '不用上課', '2026-12-24', null]]);
  const [d] = read('每週三下午四點日文課，12/30 停課'); assert.equal(d.title, '日文課'); assert.ok(d.recurrence); assert.ok(d.exceptionDates?.some((x) => String(x).startsWith('2026-12-30')), JSON.stringify(d.exceptionDates));
});

test('六月以前是六月開始以前；三個月後才是往後數', () => check([
  ['六月以前交報告', 'task', '交報告', '2027-05-31', null],
  ['三月前完成履歷', 'task', '完成履歷', '2027-02-28', null],
  ['一月前交作業', 'task', '交作業', '2026-12-31', null],
  ['下週前交企劃', 'task', '交企劃', '2026-12-27', null],
  ['一月內付清', 'task', '付清', '2027-01-31', null],
  ['六月底前交報告', 'task', '交報告', '2027-06-30', null],
  ['三個月後回診', 'event', '回診', '2027-03-23', null]
]));

test('讀完 1/2 本是一半，不是一月二號', () => check([
  ['讀完 1/2 本課本', 'task', '讀完 1/2 本課本', null, null],
  ['讀完 1/2 的課本', 'task', '讀完 1/2 的課本', null, null],
  ['還剩 1/3 沒做', 'task', '還剩 1/3 沒做', null, null],
  ['1/2 吃飯', 'event', '吃飯', '2027-01-02', null],
  ['寫完 12/26 的報告', 'task', read('寫完 12/26 的報告')[0].title, read('寫完 12/26 的報告')[0].due, null]
]));

test('說好、確定的是時間，名稱不留這幾個字', () => check([
  ['會議確定改在週五三點', 'event', '會議', '2026-12-25', '15:00'],
  ['聚餐確定在週六晚上七點', 'event', '聚餐', '2026-12-26', '19:00'],
  ['跟小明說好明天下午三點打球', 'event', '跟小明打球', '2026-12-24', '15:00'],
  ['我跟小美說好週六去看電影', 'event', '跟小美去看電影', '2026-12-26', null],
  ['講好明天八點出發', 'event', '出發', '2026-12-24', '08:00'],
  ['跟客戶確定明天三點的會議', 'event', '跟客戶確定會議', '2026-12-24', '15:00']
]));

test('做完一件事再做下一件：是一件，不拆成兩半', () => check([
  ['明天上完兩小時的課再去買菜', 'event', '上完兩小時的課再去買菜', '2026-12-24', null],
  ['明天晚上在餐廳吃飯後集合', 'event', '吃飯後集合', '2026-12-24', null],
  ['明天吃完飯後散步', 'event', '散步', '2026-12-24', null]
]));

test('加入夜曲的「入夜」不是時間', () => { const [d] = read('加入夜曲'); assert.match(d.title, /夜曲/); assert.equal(d.start, null); });
