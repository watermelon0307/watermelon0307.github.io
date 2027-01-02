import test from 'node:test';
import assert from 'node:assert/strict';
import {elapsedDays} from '../os/stage/story-clock.mjs';

test('uses story dates, independent of message count and wall time',()=>{
  assert.equal(elapsedDays('9月18日','10月1日'),13);
  assert.equal(elapsedDays('9月17日下午','１０月１日　傍晚'),14);
  assert.equal(elapsedDays('09/18 16:00','10月1號 早上8點半'),13);
  assert.equal(elapsedDays('9.18','10-01'),13);
  assert.equal(elapsedDays('2026-09-18','2026年10月1日'),13);
  assert.equal(elapsedDays('民國115年9月18日','2026/10/01'),13);
});

test('counts calendar boundaries, no timezone conversion or automatic year wrap',()=>{
  assert.equal(elapsedDays('2026-12-31T23:59:59+08:00','2027-01-01T00:01:00+08:00'),1);
  assert.equal(elapsedDays('9月18日清晨','9月18日 23:45'),0);
  assert.equal(elapsedDays('2026/09/18','2026.09.18'),0);
  assert.equal(elapsedDays('10/01','09/18'),null);
  assert.equal(elapsedDays('2027-01-01','2026-12-31'),null);
  assert.equal(elapsedDays('12月31日','1月1日'),null);
  assert.equal(elapsedDays('2026-09-18','10月1日'),null);
});

test('leap dates and century boundaries are checked without assuming today’s year',()=>{
  assert.equal(elapsedDays('2000-02-28','2000-03-01'),2);
  assert.equal(elapsedDays('1900-02-28','1900-03-01'),1);
  assert.equal(elapsedDays('2024-02-29','2024-03-01'),1);
  assert.equal(elapsedDays('2026-02-29','2026-03-01'),null);
  assert.equal(elapsedDays('2月28日','3月1日'),null);
  assert.equal(elapsedDays('2月27日','2月28日'),1);
});

test('ambiguous timestamps are left unanchored',()=>{
  for(const value of [null,42,undefined,'','昨天','07:45','星期三','前些天','9月18日或19日','9/18 到 9/20',
      '2026/9-1','0/17','3/32','2/30','9/0','09/18/26','9月18日25:90','9/18 12:75','2月29日']){
    assert.equal(elapsedDays(value,'10月1日'),null,String(value));
    assert.equal(elapsedDays('9月1日',value),null,String(value));
  }
});
