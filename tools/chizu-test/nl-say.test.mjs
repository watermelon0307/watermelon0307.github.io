// 日程的句子：請誰做事、每日每週是形容詞還是重複、句尾的期間、生日、分段提醒、不要排的日子、排程句子裡的工作量。
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSchedule, parseBirthday, parseQuery } from '../../chizu/nl/index.mjs';
import { readWork, lengthIn } from '../../chizu/modules/calendar/create/work.mjs';

// 2026-12-23 是週三
const CTX = { now: '2026-12-23T10:00:00', tz: 'Asia/Taipei' };
const one = (text) => { const l = parseSchedule(text, CTX).items; assert.equal(l.length, 1, `「${text}」變成 ${l.length} 件：${l.map((x) => x.title).join('／')}`); return l[0]; };

test('請老師簽名是自己要去找人；請幫我買牛奶是客氣話', () => {
  const table = { 請老師簽名: '請老師簽名', 請媽媽幫忙拿包裹: '請媽媽幫忙拿包裹', 明天請老師簽名: '請老師簽名', 請大家週五前交報告: '請大家交報告', 請志明幫忙搬家: '請志明幫忙搬家', 麻煩房東修水管: '麻煩房東修水管', 請幫我買牛奶: '買牛奶', 請你買牛奶: '買牛奶', 請買牛奶: '買牛奶', 請繳交報告: '繳交報告', 請確認聯絡人: '確認聯絡人' };
  for (const [text, title] of Object.entries(table)) { const d = one(text); assert.equal(d.title, title, text); assert.equal(d.kind, 'task', text); assert.ok(d.confidence >= 0.6, `${text} 的把握只有 ${d.confidence}`); }
  assert.equal(one('下午三點請老師演講').kind, 'event');
  assert.equal(one('請假').title, '請假');
});

test('完成每日筆記是哪一種筆記，不是每天做一次', () => {
  for (const text of ['完成每日筆記', '整理每週報告', '寫每月總結', '交每週作業', '更新每週進度表', '檢查每日待辦', '完成每天的筆記', '準備每週會議', '看每日新聞']) { const d = one(text); assert.equal(d.title, text); assert.equal(d.recurrence, null, text); }
  assert.equal(one('晚上寫每日筆記').title, '寫每日筆記');
  assert.deepEqual([one('明天整理每週報告').title, one('明天整理每週報告').date], ['整理每週報告', '2026-12-24']);
  const both = one('每週五下午三點整理每週報告'); assert.equal(both.title, '整理每週報告'); assert.deepEqual(both.recurrence.byWeekday, [5]);
  for (const [text, freq] of [['每日練習日文', 'daily'], ['提醒我每天吃藥', 'daily'], ['每天寫日記', 'daily'], ['寫日記每天', 'daily'], ['安排每日運動', 'daily'], ['每週寫報告', 'weekly'], ['每週三寫報告', 'weekly'], ['整理房間每週一次', 'weekly'], ['提醒我每月繳房租', 'monthly']]) assert.equal(one(text).recurrence?.freq, freq, text);
});

test('句尾單獨的一段期間或次數，是到什麼時候為止', () => {
  const yoga = one('隔週週四晚上八點瑜伽 三個月'); assert.equal(yoga.title, '瑜伽'); assert.equal(yoga.recurrence.interval, 2); assert.equal(yoga.recurrence.until, '2027-03-23');
  assert.equal(one('隔週週四晚上八點瑜伽，持續三個月').recurrence.until, '2027-03-23');
  const club = one('每週二晚上七點讀書會 十次'); assert.equal(club.title, '讀書會'); assert.equal(club.recurrence.count, 10);
  assert.equal(one('每天晚上九點寫日記 30 天').recurrence.until, '2027-01-21');
  assert.equal(one('每週三跑步 八週').recurrence.until, '2027-02-16');
  // 有一樣的字，但不是在說到什麼時候
  assert.equal(one('三個月後體檢').recurrence, null);
  assert.deepEqual([one('每三個月洗牙').recurrence.interval, one('每三個月洗牙').recurrence.until], [3, null]);
  const film = one('每週五晚上看電影 兩小時'); assert.equal(film.durationMin, 120); assert.equal(film.recurrence.until, null);
  assert.equal(one('每月出差兩天').recurrence.until, null);
  assert.equal(one('每天刷牙兩次').recurrence.count, null);
});

test('單純在說生日就是每年那一天，農曆照農曆；派對和買蛋糕是那一次的事', () => {
  const born = (t) => { const b = parseBirthday(t, CTX); return b && [b.title, b.who, b.md, !!b.lunar, b.year]; };
  assert.deepEqual(born('媽媽生日是 9 月 15 日'), ['媽媽生日', '媽媽', '09-15', false, null]);
  assert.deepEqual(born('媽媽的生日是9/15'), ['媽媽生日', '媽媽', '09-15', false, null]);
  assert.deepEqual(born('9/15 是媽媽生日'), ['媽媽生日', '媽媽', '09-15', false, null]);
  assert.deepEqual(born('每年 9 月 15 日是媽媽生日'), ['媽媽生日', '媽媽', '09-15', false, null]);
  assert.deepEqual(born('外婆農曆八月初三生日'), ['外婆生日', '外婆', '08-03', true, null]);
  assert.deepEqual(born('記一下阿公生日農曆五月初五'), ['阿公生日', '阿公', '05-05', true, null]);
  assert.deepEqual(born('我的生日是 1995/3/7'), ['我的生日', '我', '03-07', false, 1995]);
  assert.deepEqual(parseBirthday('9 月 15 日媽媽生日，提前一週提醒我', CTX).remind, [7]);
  for (const t of ['媽媽生日要買蛋糕', '9/15 晚上七點媽媽生日派對', '9/15 媽媽生日晚上七點', '9/15 幫媽媽慶生', '下週六小安生日聚餐', '生日快樂', '明天下午三點開會']) assert.equal(parseBirthday(t, CTX), null, t);
  assert.deepEqual(one('媽媽生日是 9 月 15 日').recurrence, { freq: 'yearly', interval: 1, byMonth: [9], byMonthDay: [15], until: null, count: null });
  assert.equal(one('外婆農曆八月初三生日').recurrence.freq, 'lunar-yearly');
  assert.equal(one('9/15 晚上七點媽媽生日派對').recurrence, null);
});

test('分了好幾段的提醒，每一段要說的話掛在自己那一次，備註不會多一個「提」', () => {
  const d = one('明天下午三點提交報名資料，提前一天提醒我準備報名資料，提前一小時提醒我檢查身分證與文件，提前十五分鐘提醒我');
  assert.deepEqual(d.reminders.map((r) => [r.offsetMinutes, r.text]), [[1440, '準備報名資料'], [60, '檢查身分證與文件'], [15, undefined]]);
  assert.equal(d.note, ''); assert.deepEqual(d.checklist, []); assert.equal(d.title, '提交報名資料');
  assert.equal(one('9 月 15 日繳稅，提前一週提醒我').note, '');
  // 只有一段的，後面說的還是要準備的東西
  assert.deepEqual(one('明天下午三點開會，提前一小時提醒我帶簡報').checklist.map((c) => c.title), ['簡報']);
});

test('國定假日不用、哪一天不用：不會變成備註，也不會多一件叫「不用」的事', () => {
  for (const t of ['每個平日早上七點半跑步，國定假日不用', '每個平日早上七點半跑步，國定假日除外', '每個平日早上七點半跑步，遇到國定假日跳過', '每週一早上八點瑜伽，放假日不用', '每週一早上八點瑜伽，遇到放假就不要']) { const d = one(t); assert.equal(d.skipHolidays, true, t); assert.equal(d.note, '', t); }
  assert.deepEqual(one('每週三晚上七點讀書會，12/30 不用').exceptionDates, ['2026-12-30']);
  assert.equal(one('每週三晚上七點讀書會').skipHolidays, false);
  assert.equal(one('國定假日去爬山').title.includes('爬山'), true);
});

test('請問開頭的還是在問日曆', () => {
  assert.deepEqual(parseQuery('請問明天幾點開會', CTX), parseQuery('明天幾點開會', CTX));
  assert.equal(parseQuery('請問明天有什麼行程', CTX).filters.query, undefined);
});

test('排程的句子讀得出每件事、時數、次數和期限', () => {
  const work = (t) => { const r = readWork(t, CTX); return { ...r, items: r.items.map((x) => [x.title, x.minutes, ...(x.deadline ? [x.deadline] : []), ...(x.maxBlock ? [`一次 ${x.maxBlock}`] : [])]) }; };
  assert.deepEqual(work('寫企劃書六小時、整理資料兩小時，週五前').items, [['寫企劃書', 360, '2026-12-25'], ['整理資料', 120, '2026-12-25']]);
  assert.deepEqual(work('讀書三次每次兩小時').items, [['讀書', 120], ['讀書', 120], ['讀書', 120]]);
  assert.equal(work('讀三章、每章兩小時').items[0][1], 360);
  assert.equal(lengthIn('兩個半小時'), 150);
});

test('貼上來的公告：名稱在上一行、時間和地方在下一行，還是同一件', () => {
  const l = parseSchedule('期末專題發表\n1/15（五）14:00-17:00\n地點：工程館 E203\n\n聖誕晚會\n12/27 晚上七點 活動中心\n\n迎新茶會\n1/18（一）下午兩點 系辦', CTX).items;
  assert.deepEqual(l.map((x) => [x.title, x.date, x.start, x.location]), [['期末專題發表', '2027-01-15', '14:00', '工程館 E203'], ['聖誕晚會', '2026-12-27', '19:00', '活動中心'], ['迎新茶會', '2027-01-18', '14:00', '系辦']]);
  assert.equal(one('明天整理辦公室').title, '整理辦公室');
});
