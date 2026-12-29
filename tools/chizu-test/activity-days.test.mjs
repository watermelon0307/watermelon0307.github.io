import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activityDays, activityDate, completedAt, completedDays, completedIn, loggedTimes, reopenTask
} from '../../chizu/core/activity-days.mjs';
import { ymd, today, addDays } from '../../chizu/core/time.mjs';

test('舊備份能混用純日期、日期欄與時間欄，按照本機日曆計算', () => {
  const a = '2024-02-29', b = '2024-03-01', at = b + 'T13:25:00';
  const t = {status:'done', doneAt:at, repeat:true, doneLog:[a, {date:a}, {at:b}, {at}]};
  assert.deepEqual([...completedDays(t)].sort(), [a,b]);
  assert.equal(loggedTimes(t).length, 3);
  assert.ok(completedIn(t, a));
  assert.ok(completedIn(t, b));
  assert.ok(completedIn(t, '2024-02-28',b));
  assert.equal(completedIn(t, '2024-03-02', '2024-03-03'), false);
  assert.equal(activityDate('2026-12-19T16:30:00Z'), ymd(new Date('2026-12-19T16:30:00Z')));
  assert.equal(activityDate(a),a);
});

test('無效的歷史值不阻斷其他日期，也不被誤轉成下一個月', () => {
  const doneLog = [null, undefined, 123, {}, {at:'2026-02-30'}, {date:'2026-02-30T12:00Z'},
    'not a date', [], {at:{date:'2026-03-04'}}, {date:'2026-03-07'}];
  const t = {status:'done', doneAt:'2026-13-01', doneLog};
  assert.equal(completedAt(t),null);
  assert.deepEqual([...completedDays(t)], ['2026-03-07']);
  assert.equal(loggedTimes(t).length, 1);
  assert.equal(completedIn(t,'2026-03-02'), false);
  assert.equal(completedIn(t,'2026-03-07'), true);
  assert.deepEqual(loggedTimes({doneLog: {}}), []);
  assert.equal(completedIn({status:'todo', doneAt:'2026-03-04'},'2026-03-04'), false);
});

test('取消最後一次完成保留較早的次數，不改動原始資料', () => {
  const doneAt = '2026-12-24T10:00:00+08:00';
  const t = {repeat:true, status:'done', doneAt, doneLog:['2026-12-23', {at:'2026-12-24T02:00:00Z'}]};
  assert.deepEqual(reopenTask(t, 'doing'), {status:'doing', doneAt:null, doneLog:['2026-12-23']});
  assert.deepEqual(reopenTask({...t, repeat:null}), {status:'todo', doneAt:null});
  assert.equal(t.doneLog.length, 2);
});

test('工具還在下載時只暫存來源與日期，接手後保留改期前後，沒有重複掛載', () => {
  const calls = [], store = { on:fn => calls.push(fn) };
  const days = activityDays(store), d = today(), before = addDays(d, -8);
  const task = {kind:'task', status:'done', doneAt:before, note:'不應保留'};
  calls[0]({changes:[{before:task, after:{...task, doneAt:d}}]});
  assert.deepEqual(days, new Map([['tasks',new Set([before,d])]]));
  let changes = 0;
  assert.equal(activityDays(store, () => changes++),days);
  calls[0]({changes:[{after:{kind:'health', type:'water', date:d}},
    {after:{kind:'session',startAt:before}}, {after:{kind:'entry',date:d}},
    {after:{kind:'health',type:'sleep',date:addDays(d,1)}}]});
  assert.equal(changes,1);
  assert.deepEqual([...days.keys()],['tasks','water','focus']);
  assert.equal(calls.length,1);
  assert.ok(!JSON.stringify([...days]).includes('不應保留'));
});
