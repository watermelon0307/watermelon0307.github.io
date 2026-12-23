// 排程：手寫情境。隨機行程與「一分鐘一格」的對照在 cal-schedule-random.test.mjs。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../chizu/cal/schedule.mjs';
import { expandAll, expand } from '../../chizu/cal/recur.mjs';
import { toMs } from '../../chizu/cal/tz.mjs';

const T = 'Asia/Taipei', D = '2026-12-24', NOW = '2026-12-23T12:00:00+08:00';
const ev = (id, date, a, b, more = {}) => ({ id, title: id, startAt: `${date}T${a}:00+08:00`, endAt: `${date}T${b}:00+08:00`, timezone: T, ...more });
const soft = { flexibility: 'flexible' };
const clock = (x) => `${x.startAt.slice(5, 16).replace('T', ' ')}–${x.endAt.slice(11, 16)}`;
const LUNCH = [{ label: '午餐', start: '12:00', end: '13:00' }];

test('衝突：重疊幾分鐘、建議移哪一邊、哪些不算', () => {
  const list = [ev('開會', D, '10:00', '11:00'), ev('讀書', D, '10:30', '12:00', soft), ev('午餐', D, '12:00', '13:00'), ev('取消', D, '10:00', '12:00', { status: 'cancelled' }), ev('有空', D, '10:00', '12:00', { busy: 'free' }), ev('做完', D, '10:00', '12:00', { status: 'done' }), { id: '生日', title: '生日', startAt: D, endAt: D, allDay: true, timezone: T }];
  const found = S.conflicts(list);
  assert.deepEqual(found.map(({ a, b, ...c }) => [a.id, b.id, c]), [['開會', '讀書', { minutes: 30, gap: 0, kind: 'overlap', move: 'b', text: '「開會」和「讀書」重疊 30 分鐘' }]]);
  assert.equal(found[0].a, list[0], 'a、b 就是傳進來的那兩筆');
  assert.deepEqual(S.conflicts([ev('a', D, '10:00', '11:00'), ev('b', D, '10:00', '11:00')])[0].move, null, '兩邊都固定就要自己決定');
  assert.equal(S.conflicts([ev('a', D, '10:00', '11:00', { ...soft, priority: 'high' }), ev('b', D, '10:00', '11:00', soft)])[0].move, 'b', '都能動時移比較不重要的');
  assert.equal(S.conflicts([list[6], ev('a', D, '10:00', '11:00')], { allDay: 'block' }).length, 1);
});

test('衝突：緩衝時間、背靠背、跨午夜、不同時區', () => {
  const list = [ev('a', D, '10:00', '11:00'), ev('b', D, '11:10', '12:00'), ev('c', D, '12:00', '13:00')];
  assert.deepEqual(S.conflicts(list), []);
  assert.deepEqual(S.conflicts(list, { buffer: 15 }).map((c) => [c.kind, c.minutes, c.gap, c.text]), [['tight', 0, 10, '「a」和「b」中間只隔 10 分鐘'], ['tight', 0, 0, '「b」和「c」中間沒有休息']]);
  assert.deepEqual(S.conflicts(list, { buffer: 10 }).map((c) => c.b.id), ['c'], '剛好隔 10 分鐘就夠了');
  const night = { ...ev('夜班', D, '22:00', '23:00'), endAt: '2026-12-25T02:00:00+08:00' }, ny = { id: '視訊', title: '視訊', startAt: '2026-12-24T12:30:00-05:00', endAt: '2026-12-24T13:30:00-05:00', timezone: 'America/New_York' };
  assert.deepEqual(S.conflicts([night, ny], { tz: T }).map((c) => c.minutes), [30], '紐約 12:30 是台北 01:30，夜班到 02:00');
});

test('衝突：重複日程要展開才比得到，自己的每一次不會互相衝突', () => {
  const weekly = ev('課', '2026-12-23', '16:00', '17:00', { recurrence: { freq: 'weekly' } }), other = ev('看牙', '2026-12-30', '16:30', '17:30'), range = { from: '2026-12-20', to: '2027-01-10' };
  assert.equal(S.conflicts([weekly, other]).length, 0);
  assert.deepEqual(S.conflicts(expandAll([weekly, other], range)).map((c) => [c.a.key, c.b.key]), [['課@2026-12-30', '看牙@2026-12-30']]);
  assert.equal(S.conflicts([weekly, other], range).length, 1, '給 from、to 就會自己展開');
  const long = { ...ev('長', '2026-12-23', '10:00', '11:00', { recurrence: { freq: 'daily' } }), endAt: '2026-12-24T12:00:00+08:00' };
  assert.equal(S.conflicts(expandAll([long], range)).length, 0);
});

test('新的一筆會撞到誰', () => {
  const weekly = ev('課', '2026-12-23', '15:00', '16:00', { recurrence: { freq: 'weekly' } }), occ = expandAll([weekly, ev('看牙', '2027-01-06', '15:30', '17:00')], { from: '2026-12-20', to: '2027-01-20' });
  const draft = { title: '新會議', startAt: '2026-12-30T14:30:00+08:00', endAt: '2026-12-30T15:30:00+08:00' }, [hit] = S.conflictsWith(draft, occ);
  assert.deepEqual([hit.with.key, hit.date, hit.minutes, hit.text], ['課@2026-12-30', '2026-12-30', 30, '「新會議」和「課」重疊 30 分鐘']);
  assert.deepEqual(S.conflictsWith(weekly, occ, { from: '2026-12-20', to: '2027-01-20' }).map((c) => [c.date, c.with.event.id]), [['2027-01-06', '看牙']], '自己不會跟自己比');
  assert.deepEqual(S.conflictsWith(occ[0], occ), []);
  assert.deepEqual(S.conflictsWith(draft, []), []);
});

test('空檔：工作時間、保護時段、緩衝，現在以前的不算', () => {
  const list = [ev('會議', D, '10:00', '11:00')], options = { from: D, to: D, workHours: { start: '09:00', end: '15:00' }, protect: LUNCH };
  assert.deepEqual(S.freeGaps(list, options).map(clock), ['12-24 09:00–10:00', '12-24 11:00–12:00', '12-24 13:00–15:00']);
  assert.deepEqual(S.freeGaps(list, { ...options, buffer: 15 }).map(clock), ['12-24 09:00–09:45', '12-24 11:15–12:00', '12-24 13:00–15:00'], '保護時段前後不用再留緩衝');
  assert.deepEqual(S.freeGaps(list, { ...options, minMinutes: 90 }).map(clock), ['12-24 13:00–15:00']);
  assert.deepEqual(S.freeGaps(list, { ...options, now: `${D}T11:40:00+08:00` }).map(clock), ['12-24 13:00–15:00'], '剩 20 分鐘的不列');
  assert.deepEqual(S.freeGaps([], { from: '2026-12-26', to: '2026-12-28', workHours: { start: '09:00', end: '10:00', weekdays: [1, 2, 3, 4, 5] } }).map((g) => g.date), ['2026-12-28']);
  assert.deepEqual(S.freeGaps([], { from: '2026-12-26', to: '2026-12-28', workHours: { 6: { start: '09:00', end: '10:00' }, 7: null, 1: { start: '08:00', end: '09:00' } } }).map(clock), ['12-26 09:00–10:00', '12-28 08:00–09:00']);
  // 跨午夜的保護時段（睡覺）兩頭都要擋
  assert.deepEqual(S.freeGaps([], { from: D, to: D, workHours: { start: '06:00', end: '24:00' }, protect: [{ start: '23:00', end: '07:30' }] }).map(clock), ['12-24 07:30–23:00']);
  // 晚班的人可以把工作時間設成跨午夜
  assert.deepEqual(S.freeGaps([], { from: D, to: D, workHours: { start: '20:00', end: '02:00' } }).map((g) => g.startAt.slice(5, 16) + ' ' + g.endAt.slice(5, 16)), ['12-24T20:00 12-25T00:00']);
});

test('空檔：全天日程只有跨兩天以上又標忙碌的才擋掉整天；暫定的可以選擇當成有空', () => {
  const day = { from: D, to: D, workHours: { start: '09:00', end: '12:00' } }, birthday = { id: 'x', title: '生日', startAt: D, endAt: D, allDay: true, busy: 'busy', timezone: T }, trip = { ...birthday, endAt: '2026-12-26' };
  assert.equal(S.freeGaps([birthday], day).length, 1);
  assert.equal(S.freeGaps([birthday], { ...day, allDay: 'block' }).length, 0);
  assert.equal(S.freeGaps([trip], day).length, 0);
  assert.equal(S.freeGaps([{ ...trip, busy: 'free' }], day).length, 1);
  const maybe = ev('可能', D, '09:00', '12:00', { flexibility: 'tentative' });
  assert.equal(S.freeGaps([maybe], day).length, 0);
  assert.equal(S.freeGaps([maybe], { ...day, tentative: 'free' }).length, 1);
  assert.equal(S.freeGaps([maybe], { ...day, exclude: '可能' }).length, 1);
});

test('找時段：理由是白話、照分數排、互不重疊、對齊整刻', () => {
  const list = [ev('設計對稿', D, '14:00', '15:00'), ev('晚餐', D, '18:00', '19:30')], slots = S.freeSlots(list, { from: D, to: '2026-12-25', durationMin: 60, protect: LUNCH, limit: 6 });
  assert.equal(slots.length, 6);
  for (const [i, s] of slots.entries()) {
    assert.ok(i === 0 || slots[i - 1].score >= s.score);
    assert.ok(s.score >= 0 && s.score <= 100 && s.reasons.length >= 1 && s.reasons.length <= 3);
    assert.ok(+s.startAt.slice(14, 16) % 15 === 0);
    assert.ok(slots.every((o) => o === s || toMs(o.endAt) <= toMs(s.startAt) || toMs(o.startAt) >= toMs(s.endAt)));
  }
  const reasons = S.freeSlots([ev('a', D, '09:00', '10:00'), ev('b', D, '12:00', '13:00')], { from: D, to: D, durationMin: 60, workHours: { start: '09:00', end: '13:00' }, step: 30 });
  assert.deepEqual([clock(reasons[0]), reasons[0].reasons], ['12-24 10:30–11:30', ['前後都有 30 分鐘空檔']]);
  assert.match(S.freeSlots([ev('開會', D, '09:00', '10:00'), ev('看診', D, '11:00', '12:00')], { from: D, to: D, durationMin: 60, workHours: { start: '09:00', end: '12:00' } })[0].reasons[0], /緊接在「開會」後面，中間沒有休息/);
});

test('找時段：想要的時刻、專注時段、自己的條件', () => {
  const day = { from: D, to: '2026-12-26' };
  assert.equal(S.freeSlots([], { ...day, prefer: ['15:00'], limit: 1 })[0].startAt.slice(11, 16), '15:00');
  assert.ok(S.freeSlots([], { ...day, prefer: ['15:00'], limit: 1 })[0].reasons.includes('就是你想要的 15:00'));
  assert.ok(S.freeSlots([], { ...day, focus: { start: '10:00', end: '12:00' }, limit: 1 })[0].reasons.includes('在你的專注時段'));
  const evening = S.freeSlots([], { ...day, constraints: { notBefore: '19:00', avoidWeekdays: [4] } });
  assert.ok(evening.length && evening.every((s) => s.startAt.slice(11, 16) >= '19:00' && s.date !== D));
  // 平常只排到六點，但明講「晚上八點以後」時要找得到
  assert.ok(S.freeSlots([], { ...day, workHours: { start: '09:00', end: '18:00' }, constraints: { notBefore: '20:00' } }).every((s) => s.startAt.slice(11, 16) >= '20:00'));
  assert.ok(S.freeSlots([], { ...day, workHours: { start: '09:00', end: '18:00' }, constraints: { notBefore: '20:00' } }).length);
  assert.deepEqual(S.freeSlots([ev('滿', D, '09:00', '21:00')], { from: D, to: D }), []);
  // 有給留白比例時，會超過的那天不列
  assert.deepEqual(S.freeSlots([ev('多', D, '09:00', '18:00')], { from: D, to: D, minFreeRatio: 0.2 }), []);
});

test('空檔：換夏令時間那天少一小時，也不會算錯', () => {
  const day = { tz: 'America/New_York', from: '2026-03-08', to: '2026-03-08', workHours: { start: '00:00', end: '06:00' } };
  assert.deepEqual(S.freeGaps([], day).map((g) => [g.startAt, g.endAt, g.minutes]), [['2026-03-08T00:00:00-05:00', '2026-03-08T06:00:00-04:00', 300]]);
});

test('每天多滿：重疊只算一次、工作時間以外也算忙、待辦估計、整天不在', () => {
  const list = [ev('a', D, '09:00', '12:00'), ev('b', D, '11:00', '13:00'), ev('夜跑', D, '21:00', '22:00'), ev('暫定', D, '15:00', '16:00', { flexibility: 'tentative' }), { id: '旅行', title: '花蓮旅行', startAt: '2026-12-25', endAt: '2026-12-26', allDay: true, busy: 'busy', timezone: T }];
  const [thu, fri, , sun] = S.capacity(list, { from: D, to: '2026-12-27', workHours: { start: '09:00', end: '19:00' }, protect: [{ start: '12:00', end: '13:00' }], tasks: [{ due: D, estimateMinutes: 90, spentMinutes: 30, status: 'todo' }, { due: D, estimateMinutes: 60, status: 'done' }] });
  assert.deepEqual([thu.busyMinutes, thu.taskMinutes, thu.tentativeMinutes, thu.count, thu.freeMinutes, thu.longestFree, thu.level, thu.weekday], [300, 60, 60, 3, 360, 360, '剛好', 4]);
  assert.equal(thu.text, '3 個行程共 5 小時，待辦估計 1 小時，還有 6 小時可以用');
  assert.deepEqual([fri.away, fri.freeMinutes, fri.text], ['花蓮旅行', 0, '整天是「花蓮旅行」，沒有行程']);
  assert.deepEqual([sun.busyMinutes, sun.level, sun.text], [0, '輕鬆', '沒有行程，還有 9 小時可以用']);
  const level = (hours) => S.capacity([ev('x', D, '09:00', `${9 + hours}:00`)], { from: D, to: D, workHours: { start: '09:00', end: '19:00' } })[0].level;
  assert.deepEqual([3, 4, 6, 7, 8, 9, 10].map(level), ['輕鬆', '剛好', '剛好', '偏滿', '偏滿', '過載', '過載']);
  assert.equal(S.capacityText(S.capacity(list, { from: D, to: '2026-12-27' })), '最滿的是 12/24（四），剛好；最空的是 12/27（日）');
  assert.equal(S.capacityText([]), '');
});

test('自動安排：三種排法的差別、說明、排不進去的原因', () => {
  const drafts = [{ id: '考試', title: '準備考試', durationMin: 480 }, { id: '回信', title: '回信', durationMin: 15 }, { id: '房間', title: '整理房間' }], busy = expandAll([ev('上課', D, '10:00', '12:00')], { from: '2026-12-23', to: '2026-12-31' });
  const plans = S.suggest(drafts, busy, { now: NOW, days: 7, protect: LUNCH }), [spread, pack, weekdays] = plans;
  assert.deepEqual(plans.map((p) => [p.id, p.name]), [['spread', '平均分配'], ['pack', '集中完成'], ['weekdays', '保留週末']]);
  assert.ok(spread.days.length > pack.days.length, `平均 ${spread.days.length} 天、集中 ${pack.days.length} 天`);
  assert.ok(weekdays.items.every((i) => !['2026-12-26', '2026-12-27'].includes(i.date)));
  assert.match(weekdays.desc, /12\/26（六）和12\/27（日）完全不動/);
  for (const p of plans) {
    assert.equal(p.failed.length, 0);
    assert.equal(p.items.filter((i) => i.draft.id === '考試').reduce((n, i) => n + i.minutes, 0), 480);
    assert.deepEqual(p.items.filter((i) => i.draft.id === '考試').map((i) => i.part), [1, 2, 3, 4]);
    assert.ok(p.notes.includes('「準備考試」比較長，拆成 4 次做。') && p.notes.includes('「整理房間」沒有說要多久，先抓 1 小時。'));
    assert.ok(p.items.every((i) => i.reasons.length && i.startAt > NOW));
  }
  const [tight] = S.suggest([{ title: '大工程', durationMin: 300, split: false }], [ev('滿', D, '09:00', '18:00')], { from: D, to: D });
  assert.deepEqual([tight.items, tight.desc, tight.failed[0].why], [[], '這段期間排不進去。', '需要 5 小時，最長的空檔只有 2 小時 50 分鐘']);
  assert.match(tight.notes.join(), /有 1 件排不進去：「大工程」/);
});

test('自動安排：期限、指定哪天、已經說好時間的、不准拆、重複的事', () => {
  const options = { now: NOW, days: 7 }, first = (drafts, busy = []) => S.suggest(drafts, busy, options)[0];
  assert.ok(first([{ title: 'a', durationMin: 240, due: '2026-12-25', dueTime: '12:00' }]).items.every((i) => i.endAt <= '2026-12-25T12:00:00+08:00'));
  assert.ok(first([{ title: 'a', durationMin: 60, date: '2026-12-26' }]).items.every((i) => i.date === '2026-12-26'));
  assert.ok(S.suggest([{ title: 'a', durationMin: 60, date: '2026-12-26' }], [], options)[2].items.length === 1, '明講週六做的，保留週末也不能丟掉');
  assert.ok(first([{ title: 'a', estimateMinutes: 90, start: '2026-12-28' }]).items[0].date >= '2026-12-28', '待辦的開始日');
  const booked = first([{ title: 'b', durationMin: 30, date: D, constraints: { notBefore: '13:30', notAfter: '16:00' } }, { title: '面試', date: D, start: '14:00', durationMin: 60 }]);
  assert.deepEqual(booked.items.map((i) => [i.draft.title, clock(i)]), [['面試', '12-24 14:00–15:00'], ['b', '12-24 15:30–16:00']], '說好時間的先佔位子，別的再排旁邊');
  assert.match(first([{ title: '面試', date: D, start: '14:00', durationMin: 60 }], [ev('看牙', D, '14:30', '15:00')]).notes[0], /「面試」和「看牙」時間重疊/);
  assert.equal(first([{ title: '會議', kind: 'event', durationMin: 180 }]).items.length, 1, '日程本來就是一整段');
  assert.equal(first([{ title: '過期', durationMin: 30, due: '2026-12-20' }]).failed[0].why, '期限已經過了');
  const habit = first([{ title: '讀書', durationMin: 60, recurrence: { freq: 'daily' } }, { title: '工作', durationMin: 360 }]), at = habit.items.find((i) => i.draft.title === '讀書').startAt.slice(11, 16);
  assert.match(habit.notes.join(), new RegExp(`「讀書」會重複，固定排在 ${at}`));
  assert.ok(habit.items.filter((i) => i.draft.title === '工作').every((i) => i.endAt.slice(11, 16) <= at || i.startAt.slice(11, 16) >= `${String(+at.slice(0, 2) + 1).padStart(2, '0')}${at.slice(2)}`), '別的事不會排到讀書那一格');
  assert.deepEqual(S.suggest([], [], options).map((p) => p.items.length), [0, 0, 0]);
});

test('重複的事找固定時刻', () => {
  const occ = expandAll([ev('健身', '2026-12-23', '19:00', '20:00', { recurrence: { freq: 'weekly', byWeekday: [1, 3] } })], { from: '2026-12-20', to: '2027-02-20' }), read = { title: '讀書', durationMin: 60, recurrence: { freq: 'daily' }, constraints: { notBefore: '18:00' } };
  const slots = S.repeatSlots(read, occ, { now: NOW, buffer: 0 });
  assert.deepEqual(slots.map((s) => [s.time, s.endTime, s.ok, s.total]), [['18:00', '19:00', 28, 28], ['20:00', '21:00', 28, 28], ['19:00', '20:00', 20, 28]]);
  assert.equal(slots[0].reasons[0], '接下來 4 週的 28 次都有空');
  assert.equal(slots[2].reasons[0], '接下來 4 週的 28 次裡有 20 次有空，另外 8 次會碰到「健身」');
  assert.equal(slots[2].conflicts.length, 8);
  assert.equal(slots[2].startAt, '2026-12-24T19:00:00+08:00', '第一次有空的那天');
  assert.deepEqual(S.repeatSlots({ ...read, durationMin: 600, constraints: { notBefore: '20:00' } }, occ, { now: NOW }), []);
});

test('重新安排：只動彈性與暫定的，重要的先排，固定的列出來讓人決定', () => {
  const list = [ev('固定', D, '14:00', '15:00'), ev('鎖定', D, '15:00', '16:00', { ...soft, locked: true }), ev('彈性', D, '16:00', '17:00', soft), ev('暫定', D, '17:00', '18:00', { flexibility: 'tentative', priority: 'high' }), ev('做完', D, '13:00', '14:30', { ...soft, status: 'done' }), ev('明天', '2026-12-25', '16:00', '17:00'), ev('上午', D, '09:00', '10:00', soft)];
  const r = S.rearrange(list, { from: `${D}T14:00:00+08:00`, until: `${D}T18:00:00+08:00`, reason: '家裡有事' });
  assert.deepEqual(r.moves.map((m) => m.id).sort(), ['彈性', '暫定'].sort());
  assert.deepEqual(r.kept.map((k) => [k.id, k.why, k.blocked]).sort(), [['固定', '固定行程不會自動移動', true], ['做完', '已經完成', false], ['鎖定', '鎖定的行程不會自動移動', true]].sort());
  assert.ok(r.moves.every((m) => toMs(m.to.startAt) >= toMs(`${D}T18:00:00+08:00`) && toMs(m.to.endAt) - toMs(m.to.startAt) === 3600000));
  assert.match(r.moves[0].why, /^家裡有事，從 12\/24（四）\d\d:00 移到 /);
  assert.equal(r.summary, '移動 2 件，2 件固定的要你決定');
  assert.deepEqual(S.conflicts([...list.filter((e) => !r.moves.some((m) => m.id === e.id)), ...r.moves.map((m) => ({ id: m.id, ...m.to, timezone: T }))].filter((e) => e.id !== '做完')), []);
});

test('重新安排：讓位、進行中的不動、補今天漏掉的、真的排不下要說明', () => {
  const day = { from: `${D}T13:30:00+08:00`, until: `${D}T15:00:00+08:00`, workHours: { start: '09:00', end: '18:00' }, minFreeRatio: 0 };
  const list = [ev('交件', D, '14:00', '15:00', { ...soft, priority: 'critical', due: D }), ev('讀書', D, '16:00', '18:00', { ...soft, priority: 'low' }), ev('看診', D, '15:00', '16:00')], r = S.rearrange(list, day);
  assert.deepEqual(r.moves.map((m) => [m.id, m.to.startAt.slice(5, 16)]), [['交件', '12-24T16:15'], ['讀書', '12-25T16:00']]);
  assert.match(r.moves[1].why, /^讓位給比較重要的「交件」/);
  const stay = S.rearrange(list, { ...day, displace: false });
  assert.deepEqual([stay.moves.length, stay.failed[0].id, stay.summary], [0, '交件', '沒有需要移動的行程，1 件排不進去']);
  const running = S.rearrange([ev('寫作', D, '13:00', '15:00', soft)], { from: `${D}T14:00:00+08:00` });
  assert.deepEqual([running.moves, running.kept.map((k) => [k.why, k.blocked])], [[], [['已經開始了', true]]]);
  assert.equal(S.rearrange([ev('寫作', D, '13:00', '15:00', soft)], { from: `${D}T14:00:00+08:00`, now: `${D}T10:00:00+08:00` }).moves.length, 1, '還沒開始的可以搬');
  const missed = S.rearrange([ev('運動', D, '09:00', '10:00', soft), ev('寫作', D, '15:00', '16:00', soft)], { from: `${D}T14:00:00+08:00`, until: `${D}T14:00:00+08:00`, missed: true });
  assert.deepEqual(missed.moves.map((m) => [m.id, m.to.startAt.slice(0, 10)]), [['運動', D]]);
  assert.match(missed.moves[0].why, /^原本的時間已經過了/);
  const full = S.rearrange([ev('三天', D, '09:00', '18:00', soft)], { from: D, days: 1, workHours: { start: '09:00', end: '12:00' } });
  assert.equal(full.failed.length, 1);
  assert.match(full.failed[0].why, /最長的空檔只有/);
});

test('重新安排：重複日程只改那一次，而且在下一次之前補完', () => {
  const daily = ev('日文', '2026-12-23', '15:00', '16:00', { ...soft, recurrence: { freq: 'daily' } }), weekly = { ...daily, id: '週課', recurrence: { freq: 'weekly' } }, range = { from: '2026-12-23', to: '2027-01-10' };
  const r = S.rearrange(expandAll([weekly], range), { from: '2026-12-30T14:00:00+08:00', reason: '回診' });
  assert.deepEqual([r.moves[0].key, r.moves[0].originalDate, r.moves[0].to.startAt], ['週課@2026-12-30', '2026-12-30', '2026-12-31T15:00:00+08:00']);
  const patch = S.movePatch(weekly, r.moves[0]);
  assert.deepEqual(patch, { overrides: { '2026-12-30': { startAt: '2026-12-31T15:00:00+08:00', endAt: '2026-12-31T16:00:00+08:00' } } });
  assert.deepEqual(expand({ ...weekly, ...patch }, range).map((o) => o.date), ['2026-12-23', '2026-12-31', '2027-01-06']);
  assert.deepEqual(S.movePatch(ev('單次', D, '15:00', '16:00'), { to: { startAt: 'x', endAt: 'y' } }), { startAt: 'x', endAt: 'y' });
  const stuck = S.rearrange(expandAll([daily], range), { from: D, workHours: { start: '15:00', end: '17:00' } });
  assert.match(stuck.failed[0].why, /下一次之前補不了，可以跳過這次/);
});

test('前一件延後，後面跟著動：只推必要的，固定的要人決定', () => {
  const chain = [ev('草圖', D, '09:00', '11:00'), ev('上色', D, '11:00', '12:00', { ...soft, dependsOn: ['草圖'] }), ev('校稿', D, '14:00', '15:00', { ...soft, links: [{ to: '上色', rel: '前置' }] }), ev('交稿', D, '16:00', '17:00', { dependsOn: [{ id: '校稿', lagMinutes: 30 }] }), ev('慶功', '2026-12-26', '10:00', '11:00', { ...soft, dependsOn: ['交稿'] })];
  const two = S.dependency(chain, { id: '草圖', delayMinutes: 120 });
  assert.deepEqual(two.moves.map((m) => [m.id, clock(m.to)]), [['上色', '12-24 13:15–14:15'], ['校稿', '12-24 14:30–15:30']], '校稿讓出位子一起往後，而不是上色跳到隔天');
  assert.deepEqual([two.failed, two.kept.map((k) => k.id), two.summary], [[], ['交稿', '慶功'], '移動 2 件']);
  const five = S.dependency(chain, { id: '草圖', startAt: `${D}T14:00:00+08:00` });
  assert.deepEqual(five.failed.map((f) => [f.id, f.why]), [['交稿', '前面的「校稿」延到 12/24（四）19:30，之後還要隔 30 分鐘，但這是固定的行程，要你決定']]);
  // 草圖從兩小時變成七小時，那天只再放得下一件，再多就不到兩成留白，校稿移到隔天
  assert.deepEqual(S.dependency(chain, { id: '草圖', endAt: `${D}T16:00:00+08:00` }).moves.map((m) => m.to.startAt.slice(0, 10)), ['2026-12-24', '2026-12-25']);
  assert.deepEqual(S.dependency(chain, { id: '草圖', delayMinutes: 0 }).moves, []);
  assert.deepEqual(S.dependency([ev('a', D, '09:00', '10:00', { links: [{ to: 'b', rel: '後續' }] }), ev('b', D, '10:00', '11:00', soft)], { id: 'a', delayMinutes: 30 }).moves.map((m) => m.id), ['b'], '反方向的關聯也認得');
  assert.throws(() => S.dependency(chain, { id: '不存在', delayMinutes: 10 }), /找不到要延後的那一筆/);
});

test('連動：全天的往後挪整天、繞成一圈要說、旁邊沒有先後關係的不會被動到', () => {
  const day = (id, a, b, more) => ({ id, title: id, startAt: a, endAt: b, allDay: true, timezone: T, ...more });
  const r = S.dependency([day('印刷', '2026-12-26', '2026-12-27'), day('寄送', '2026-12-28', '2026-12-29', { ...soft, dependsOn: ['印刷'] })], { id: '印刷', endAt: '2026-12-29' });
  assert.deepEqual([r.moves[0].to, r.moves[0].why], [{ startAt: '2026-12-30', endAt: '2026-12-31' }, '前面的「印刷」延到 12/29（二），跟著移到 12/30（三）']);
  const loop = S.dependency([ev('a', D, '09:00', '10:00'), ev('b', D, '10:00', '11:00', { ...soft, dependsOn: ['a', 'c'] }), ev('c', D, '11:00', '12:00', { ...soft, dependsOn: ['b'] })], { id: 'a', delayMinutes: 60 });
  assert.deepEqual([loop.moves, loop.failed.map((f) => f.why)], [[], ['前後關係繞成一圈，沒辦法自動算', '前後關係繞成一圈，沒辦法自動算']]);
  const side = S.dependency([ev('a', D, '09:00', '10:00'), ev('b', D, '10:00', '11:00', { ...soft, dependsOn: ['a'] }), ev('路人', D, '11:00', '12:00', soft)], { id: 'a', delayMinutes: 60 });
  assert.deepEqual(side.moves.map((m) => [m.id, clock(m.to)]), [['b', '12-24 12:15–13:15']]);
});

test('從截止日往回推', () => {
  const back = (plan, more) => S.backward(plan, [], { tz: T, now: NOW, ...more }), brief = (list) => list.map((s) => [s.title, s.startAt?.slice(0, 16) ?? null, s.endAt?.slice(0, 16) ?? null, s.warning]);
  const plan = back({ title: '報告', deadline: '2026-12-31', stages: [{ title: '找資料', days: 3 }, { title: '寫', hours: 6 }, { title: '檢查', hours: 1 }] });
  assert.deepEqual([plan[0], plan.at(-1)].map((s) => [s.title, s.project, s.allDay]), [['找資料', '報告', true], ['檢查', '報告', false]]);
  assert.equal(plan.filter((s) => s.title === '寫').reduce((n, s) => n + (toMs(s.endAt) - toMs(s.startAt)) / 3600000, 0), 6);
  for (let i = 1; i < plan.length; i++) assert.ok(plan[i - 1].endAt.slice(0, 16) <= plan[i].startAt.slice(0, 16), '前一個階段做完才輪到下一個');
  assert.ok(plan.every((s) => s.warning === null && s.endAt.slice(0, 10) <= '2026-12-31'));
  assert.deepEqual(brief(back({ title: '報告', deadline: '2026-12-31' })), [['準備', '2026-12-23', '2026-12-25', null], ['動手做', '2026-12-26', '2026-12-30', null], ['檢查與修改', '2026-12-31', '2026-12-31', null]]);
  assert.deepEqual(brief(back({ deadline: '2026-12-31', stages: [{ title: 'a', days: 2 }] }, { bufferDays: 2 })), [['a', '2026-12-28', '2026-12-29', null]]);
  assert.deepEqual(brief(back({ deadline: '2026-12-28', stages: [{ title: 'a', days: 2 }] }, { workHours: { start: '09:00', end: '18:00', weekdays: [1, 2, 3, 4, 5] } })), [['a', '2026-12-25', '2026-12-28', null]], '週末不開放就跳過');
});

test('往回推：時間不夠、中午就截止、已經過期、沒有截止日', () => {
  const back = (plan, more) => S.backward(plan, [], { tz: T, now: NOW, ...more });
  assert.deepEqual(back({ deadline: D, stages: [{ title: 'a', days: 5 }, { title: 'b', days: 5 }, { title: 'c', days: 1 }] }).map((s) => s.warning), ['時間不夠，和下一個階段擠在同一天', '時間不夠，原本 5 天縮短成 1 天', null]);
  const noon = back({ deadline: '2026-12-25T12:00:00+08:00', stages: [{ title: '做', hours: 5 }, { title: '練習', hours: 1 }] });
  assert.ok(noon.every((s) => toMs(s.endAt) <= toMs('2026-12-25T12:00:00+08:00') && !s.warning));
  assert.deepEqual(back({ deadline: '2026-12-20', stages: [{ title: '做', hours: 5 }, { title: '練', days: 1 }] }).map((s) => [s.startAt, s.warning]), [[null, '截止時間已經過了'], [null, '截止時間已經過了']]);
  assert.match(back({ deadline: D, stages: [{ title: '做', hours: 40 }] })[0].warning, /截止前的空檔只排得下 .*，還差 /);
  assert.throws(() => S.backward({ title: 'x' }, [], { now: NOW }), /要有截止日期/);
});

test('交通時間：不同地點才算、夠不夠、可以怎麼調', () => {
  const at = (id, a, b, location, more) => ev(id, D, a, b, { location, ...more });
  const [ok] = S.travelBuffer([at('對稿', '10:00', '11:00', '公司'), at('看展', '13:00', '15:00', '松菸')]);
  assert.deepEqual([ok.enough, ok.gapMinutes, ok.needMinutes, ok.estimated, ok.block.title, clock(ok.block)], [true, 120, 30, true, '前往 松菸', '12-24 12:25–12:55']);
  const [late] = S.travelBuffer([at('對稿', '10:00', '11:00', '公司'), at('看展', '11:10', '12:00', '松菸', soft)], { travel: () => 25 });
  assert.deepEqual([late.enough, late.shortBy, late.block, clock(late.fix.to), late.estimated], [false, 15, null, '12-24 11:25–12:15', false]);
  assert.match(late.text, /要 25 分鐘，中間只有 10 分鐘，差 15 分鐘。可以把「看展」延後到 11:25/);
  const none = [['公司', '公司 3F 會議室'], ['公司', '線上'], ['https://meet.example.com', '松菸'], ['', '松菸'], ['A 會議室', 'B 會議室']];
  for (const [x, y] of none) assert.deepEqual(S.travelBuffer([at('a', '10:00', '11:00', x), at('b', '11:10', '12:00', y)]), [], `${x} → ${y}`);
  assert.deepEqual(S.travelBuffer([at('a', '10:00', '11:00', '公司'), { ...at('b', '10:00', '11:00', '家'), startAt: '2026-12-25T09:00:00+08:00', endAt: '2026-12-25T10:00:00+08:00' }]), [], '隔一天不用算');
  // 中間夾一個線上會議，能走路的只剩後面那段
  assert.equal(S.travelBuffer([at('a', '10:00', '11:00', '公司'), at('線上會', '11:00', '11:50', '線上'), at('b', '12:00', '13:00', '松菸')])[0].gapMinutes, 10);
});

test('沒給範圍或看不懂時有白話錯誤；壞資料略過', () => {
  assert.throws(() => S.freeSlots([], {}), /要說從哪一天開始找/);
  assert.throws(() => S.freeSlots([], { from: '明天' }), /看不懂要找的日期範圍/);
  assert.throws(() => S.rearrange([], { from: '下午' }), /看不懂要從什麼時候開始重排/);
  assert.deepEqual(S.conflicts([null, undefined, {}, { startAt: 'x' }, 5]), []);
  assert.equal(S.freeGaps([null, {}, { startAt: 'x', endAt: 'y' }], { from: D, to: D }).length, 1);
  assert.deepEqual(S.freeGaps([], { from: '2026-12-25', to: D }), []);
  assert.deepEqual(S.conflicts(undefined), []);
});
