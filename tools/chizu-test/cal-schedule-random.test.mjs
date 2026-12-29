// 排程的性質檢查：隨機產生行事曆，用「一分鐘一格」的笨方法另外算一次來比（完全不用引擎的區段運算），
// 再檢查自動安排與重排不管遇到什麼行事曆都守規矩：不碰保護時段、不重疊、留白夠、固定的不動、每件事都有下落。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../chizu/cal/schedule.mjs';

const T = 'Asia/Taipei', DAY0 = Date.UTC(2026, 11, 20, 16) / 60000; // 台北 2026-12-21（週一）00:00，單位分鐘
const DAYS = 7, SIZE = DAYS * 1440;
const minuteOf = (iso) => Date.parse(iso) / 60000 - DAY0;
const isoOf = (m) => new Date((DAY0 + m + 480) * 60000).toISOString().slice(0, 19) + '+08:00';
const dateOf = (day) => isoOf(day * 1440).slice(0, 10);

function random(seed) {
  let s = seed;
  const next = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  return { int: (a, b) => a + Math.floor(next() * (b - a + 1)), chance: (p) => next() < p, pick: (list) => list[Math.floor(next() * list.length)] };
}
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

// daytime：只放在白天的時段。整天均勻亂放的行事曆太鬆，測不到「排不下」「要讓位」
function calendar(r, count, daytime) {
  return Array.from({ length: count }, (_, i) => {
    const a = daytime ? r.int(0, DAYS - 1) * 1440 + r.int(18, 38) * 30 : r.int(0, SIZE / 5 - 40) * 5, length = r.int(1, 48) * 5;
    return {
      id: 'e' + i, title: '行程' + i, startAt: isoOf(a), endAt: isoOf(a + length), timezone: T, busy: r.pick(['busy', 'busy', 'busy', 'free', 'tentative']), status: r.pick(['scheduled', 'scheduled', 'scheduled', 'cancelled', 'done']),
      flexibility: r.pick(['fixed', 'flexible', 'flexible', 'tentative']), priority: r.pick(['low', 'normal', 'high', 'critical']), ...(r.chance(0.1) && { locked: true })
    };
  });
}
const tight = (r, o) => { const start = r.int(18, 26) * 30; return { ...o, workHours: { ...o.workHours, start: hhmm(start), end: hhmm(start + r.int(6, 14) * 30) } }; };
const settings = (r) => ({ tz: T, from: dateOf(0), to: dateOf(DAYS - 1), workHours: { start: hhmm(r.int(12, 20) * 30), end: hhmm(r.int(32, 47) * 30), ...(r.chance(0.3) && { weekdays: [1, 2, 3, 4, 5] }) }, protect: r.chance(0.7) ? [{ start: '12:00', end: '13:00' }, { start: '23:00', end: '07:30' }] : [], buffer: r.pick([0, 0, 10, 15, 30]) });

// 笨方法：每一分鐘各自判斷能不能用
const inSpan = (m, start, end) => { const [a, b] = [start, end].map((t) => +t.slice(0, 2) * 60 + +t.slice(3)); return a < b ? m >= a && m < b : m >= a || m < b; };
function grid(events, o, { buffer = o.buffer } = {}) {
  const open = new Uint8Array(SIZE), busy = new Uint8Array(SIZE);
  for (let m = 0; m < SIZE; m++) {
    const weekday = Math.floor(m / 1440) % 7 + 1, clock = m % 1440;
    open[m] = inSpan(clock, o.workHours.start, o.workHours.end) && (!o.workHours.weekdays || o.workHours.weekdays.includes(weekday)) && !o.protect.some((p) => inSpan(clock, p.start, p.end)) ? 1 : 0;
  }
  for (const e of events) if (e.busy !== 'free' && e.status !== 'cancelled') for (let m = Math.max(0, minuteOf(e.startAt) - buffer); m < Math.min(SIZE, minuteOf(e.endAt) + buffer); m++) busy[m] = 1;
  return { open, busy, free: open.map((x, m) => (x && !busy[m] ? 1 : 0)) };
}
const cover = (items) => { const g = new Uint8Array(SIZE); for (const i of items) for (let m = minuteOf(i.startAt); m < minuteOf(i.endAt); m++) if (m >= 0 && m < SIZE) g[m]++; return g; };

test('衝突：300 個隨機行事曆，和兩兩逐分鐘比對一樣', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const r = random(seed), list = calendar(r, r.int(2, 24)), buffer = r.pick([0, 0, 15]), want = [], live = list.filter((e) => e.busy !== 'free' && e.status === 'scheduled');
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
      const [a, b] = [live[i], live[j]].map((e) => [minuteOf(e.startAt), minuteOf(e.endAt)]);
      let overlap = 0; for (let m = Math.max(a[0], b[0]); m < Math.min(a[1], b[1]); m++) overlap++;
      const apart = Math.max(a[0], b[0]) - Math.min(a[1], b[1]);
      if (overlap || apart < buffer) want.push(`${[live[i].id, live[j].id].sort()}:${overlap}`);
    }
    assert.deepEqual(S.conflicts(list, { buffer }).map((c) => `${[c.a.id, c.b.id].sort()}:${c.minutes}`).sort(), want.sort(), `seed ${seed}`);
  }
});

test('只查一筆：300 組行事曆，順序、間隔、同時開始與多筆重疊都和完整交叉比對相同', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const r = random(seed), list = calendar(r, 35, true);
    const draft = { ...r.pick(list), id:'草稿', title:'草稿', status:'scheduled', busy:'busy' };
    const at = minuteOf(draft.startAt);
    list.push({ ...draft, id:'短', endAt:isoOf(at+15) }, { ...draft, id:'長', endAt:isoOf(at+180) },
      { ...draft, id:'同時' }, { ...draft, id:'接上', startAt:draft.endAt, endAt:isoOf(minuteOf(draft.endAt)+45) });
    const opts = { tz:T, buffer:r.pick([0,5,30]), exclude:r.pick(['短','同時',[]]) };
    const show = ({a,b,minutes,gap,kind,move,text}) => [a.title,b.title,minutes,gap,kind,move,text];
    const want = S.conflicts([draft,...list],opts).filter(c => c.a === draft || c.b === draft);
    const got = S.conflictsWith(draft,list,opts);
    assert.deepEqual(got.map(x => x.with.id),want.map(x => x.a === draft ? x.b.id : x.a.id), '排列 ' + seed);
    assert.deepEqual(got.map(c=>show({...c,a:c.a.event || c.a,b:c.b.event || c.b})),want.map(show), '說明 ' + seed);
  }
});

test('空檔與每天份量：300 個隨機行事曆，和一分鐘一格算的一樣', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const r = random(seed * 7), o = settings(r), list = calendar(r, r.int(0, 24)), { free } = grid(list, o), gaps = S.freeGaps(list, { ...o, minMinutes: 1 });
    assert.deepEqual(Buffer.from(cover(gaps)).equals(Buffer.from(free)), true, `seed ${seed}`);
    const bare = grid(list, o, { buffer: 0 }), firm = grid(list.filter((e) => e.busy !== 'tentative' && e.flexibility !== 'tentative'), o, { buffer: 0 }), days = S.capacity(list, o);
    assert.equal(days.length, DAYS);
    for (const [d, x] of days.entries()) {
      const slice = (g) => g.slice(d * 1440, d * 1440 + 1440).reduce((a, b) => a + b, 0);
      assert.equal(x.busyMinutes, slice(firm.busy), `seed ${seed} ${x.date} 忙碌`);
      assert.equal(x.freeMinutes, slice(firm.free), `seed ${seed} ${x.date} 空閒`);
    }
    assert.ok(bare.busy.length === SIZE);
  }
});

test('找時段：每一個都在真正的空檔裡，沒有漏掉放得下的日子', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const r = random(seed * 13), o = settings(r), list = calendar(r, r.int(0, 24)), { free } = grid(list, o), durationMin = r.pick([15, 30, 60, 90, 180]), slots = S.freeSlots(list, { ...o, durationMin, limit: 200 }), taken = cover(slots);
    for (const s of slots) {
      const a = minuteOf(s.startAt);
      assert.equal(minuteOf(s.endAt) - a, durationMin);
      for (let m = a; m < a + durationMin; m++) assert.ok(free[m] && taken[m] === 1, `seed ${seed} ${s.startAt}`);
    }
    for (let d = 0; d < DAYS; d++) {
      let run = 0, longest = 0;
      for (let m = d * 1440; m < (d + 1) * 1440; m++) { run = free[m] ? run + 1 : 0; longest = Math.max(longest, run); }
      // 每一段空檔從它的開頭就能排，所以最長的一段夠長就一定要有
      if (longest >= durationMin) assert.ok(slots.some((s) => s.date === dateOf(d)), `seed ${seed} ${dateOf(d)} 有 ${longest} 分鐘卻沒列`);
      else assert.ok(!slots.some((s) => s.date === dateOf(d)));
    }
  }
});

test('自動安排：不重疊、不碰保護時段、留白夠、期限內、每一分鐘都有下落', () => {
  let placed = 0, missed = 0;
  for (let seed = 1; seed <= 120; seed++) {
    const r = random(seed * 17), plain = settings(r), o = { ...(seed % 2 ? tight(r, plain) : plain), minFreeRatio: r.pick([0, 0.2, 0.4]) }, list = calendar(r, r.int(0, 30), seed % 2), { free, open } = grid(list, o), used = grid(list, o, { buffer: 0 });
    const drafts = Array.from({ length: r.int(1, 7) }, (_, i) => ({ id: 'd' + i, title: '事' + i, durationMin: r.pick([15, 30, 60, 90, 200, 360]), priority: r.pick(['low', 'normal', 'high']), ...(r.chance(0.3) && { due: dateOf(r.int(1, 6)) }), ...(r.chance(0.2) && { constraints: { avoidWeekdays: [r.int(1, 7)] } }) }));
    for (const plan of S.suggest(drafts, list, o)) {
      const taken = cover(plan.items);
      for (let m = 0; m < SIZE; m++) if (taken[m]) assert.ok(taken[m] === 1 && free[m], `seed ${seed} ${plan.name} 第 ${m} 分鐘`);
      for (const x of plan.items) {
        const draft = x.draft;
        if (draft.due) assert.ok(x.date <= draft.due);
        assert.ok(!draft.constraints?.avoidWeekdays.includes(Math.floor(minuteOf(x.startAt) / 1440) % 7 + 1));
        if (plan.id === 'weekdays') assert.ok(Math.floor(minuteOf(x.startAt) / 1440) % 7 < 5);
      }
      for (const d of drafts) assert.equal([...plan.items, ...plan.failed].filter((x) => x.draft === d).reduce((n, x) => n + x.minutes, 0), d.durationMin, `seed ${seed} ${plan.name} ${d.id}`);
      for (let d = 0; d < DAYS; d++) {
        const sum = (g) => g.slice(d * 1440, d * 1440 + 1440).reduce((a, b) => a + b, 0), work = sum(open), added = sum(taken);
        if (added) assert.ok(sum(used.free) - added >= work * o.minFreeRatio - 1e-6, `seed ${seed} ${plan.name} ${dateOf(d)} 留白不夠`);
        assert.ok(added <= 360);
      }
      placed += plan.items.length; missed += plan.failed.length;
      assert.ok(plan.failed.every((f) => f.why.length > 4) && plan.desc);
    }
  }
  assert.ok(placed > 500 && missed > 50, `兩種情況都要測到：排進 ${placed}、排不進 ${missed}`);
});

test('重新安排：固定的一件都不動、搬完不重疊、每一件都有下落', () => {
  let moved = 0, failed = 0, displaced = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const r = random(seed * 23), o = { ...tight(r, settings(r)), minFreeRatio: r.pick([0, 0.2]) }, list = calendar(r, r.int(20, 60), true), day = r.int(0, 3), a = day * 1440 + r.int(16, 30) * 30, b = a + r.int(1, 10) * 60, { open } = grid([], o);
    const { from, ...rest } = o, to = dateOf(Math.min(DAYS - 1, day + r.int(0, 3))), result = S.rearrange(list, { from: isoOf(a), until: isoOf(b), ...rest, to }), byId = new Map(list.map((e) => [e.id, e])), ids = new Set(result.moves.map((m) => m.id));
    assert.equal(ids.size, result.moves.length, '同一件只會移一次');
    for (const m of result.moves) {
      const e = byId.get(m.id), lo = minuteOf(m.to.startAt), hi = minuteOf(m.to.endAt);
      assert.ok(e.flexibility !== 'fixed' && !e.locked && e.status === 'scheduled', `seed ${seed} 動到不該動的 ${m.id}`);
      assert.equal(hi - lo, minuteOf(e.endAt) - minuteOf(e.startAt), '長度不變');
      assert.ok(lo >= b, '要移到那段時間之後');
      assert.deepEqual(m.from, { startAt: e.startAt, endAt: e.endAt });
    }
    // 搬完之後：搬過的彼此不重疊，也不壓到沒搬的（原本就重疊的兩件固定行程不歸我們管）
    const rests = list.filter((e) => !ids.has(e.id) && !result.failed.some((f) => f.id === e.id)), blocked = grid(rests, o, { buffer: o.buffer }).busy, taken = cover(result.moves.map((m) => m.to));
    for (let m = 0; m < SIZE; m++) if (taken[m]) assert.ok(taken[m] === 1 && !blocked[m], `seed ${seed} 第 ${m} 分鐘撞到`);
    // 那段時間裡的每一件不是搬走、就是留著、就是說明為什麼不行
    const inside = list.filter((e) => e.status !== 'cancelled' && minuteOf(e.startAt) < b && minuteOf(e.endAt) > a);
    for (const e of inside) assert.equal([ids.has(e.id), result.kept.some((k) => k.id === e.id), result.failed.some((f) => f.id === e.id)].filter(Boolean).length, 1, `seed ${seed} ${e.id} 沒有下落`);
    moved += result.moves.length; failed += result.failed.length; displaced += result.moves.filter((m) => m.why.startsWith('讓位')).length;
    assert.ok(open.length === SIZE);
  }
  assert.ok(moved > 120 && failed > 50 && displaced > 3, `每種情況都要測到：移動 ${moved}、失敗 ${failed}、讓位 ${displaced}`);
});

test('連動：移動後先後順序一定對，固定的不動', () => {
  let moved = 0;
  for (let seed = 1; seed <= 250; seed++) {
    const r = random(seed * 31), base = calendar(r, r.int(4, 12)).map((e) => ({ ...e, status: 'scheduled', busy: 'busy' })), list = base.map((e, i) => ({ ...e, dependsOn: i && r.chance(0.6) ? [{ id: 'e' + r.int(0, i - 1), lagMinutes: r.pick([0, 0, 30]) }] : [] })), o = settings(r);
    const { from, to, ...rest } = o, delay = r.int(1, 40) * 30, result = S.dependency(list, { id: 'e0', delayMinutes: delay }, { ...rest, minFreeRatio: 0 }), at = new Map(list.map((e) => [e.id, [minuteOf(e.startAt), minuteOf(e.endAt)]]));
    at.set('e0', at.get('e0').map((m) => m + delay));
    for (const m of result.moves) { assert.ok(!list.find((e) => e.id === m.id).locked && list.find((e) => e.id === m.id).flexibility !== 'fixed'); at.set(m.id, [minuteOf(m.to.startAt), minuteOf(m.to.endAt)]); }
    const failed = new Set(result.failed.map((f) => f.id));
    // 只要有列進 moves 或 kept，就一定排在它等的那件之後
    for (const x of [...result.moves, ...result.kept]) for (const p of list.find((e) => e.id === x.id).dependsOn) assert.ok(at.get(x.id)[0] >= at.get(p.id)[1] + p.lagMinutes, `seed ${seed} ${x.id} 跑到 ${p.id} 前面`);
    assert.ok([...failed].every((id) => !result.moves.some((m) => m.id === id)));
    moved += result.moves.length;
  }
  assert.ok(moved > 100, `真的有移動到：${moved}`);
});
