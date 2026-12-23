// 有先後關係的事：待辦的 blockedBy、日程的 dependsOn。自動安排與重新安排都不能把後面的排到前面去。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { suggest, rearrange, repeatSlots, movePatch, taskBlock, toMs } from '../../chizu/cal/index.mjs';

const T = 'Asia/Taipei', D = '2026-12-24', NOW = '2026-12-24T08:00:00+08:00', options = { now: NOW, tz: T, workHours: { start: '09:00', end: '18:00' } };
const at = (time, date = D) => `${date}T${time}:00+08:00`, day = (n) => `2026-12-${24 + n}`;
const task = (id, title, minutes, more) => ({ kind: 'task', id, title, estimate: minutes, status: 'todo', ...more });
const flex = (id, title, start, end, more) => ({ kind: 'event', id, title, startAt: at(start), endAt: at(end), timezone: T, busy: 'busy', flexibility: 'flexible', status: 'scheduled', ...more });
const spans = (plan) => plan.items.map((i) => [i.draft.title, i.startAt.slice(5, 16), i.endAt.slice(11, 16)]);

test('自動安排：後面的排在前面的之後，前面的也跟著變急', () => {
  const plans = suggest([task('c', '上色', 60, { blockedBy: ['b'], due: day(1), dueTime: '12:00' }), task('b', '畫線稿', 60, { blockedBy: ['a'] }), task('a', '想構圖', 60)], [], { ...options, days: 5 });
  for (const plan of plans) {
    assert.deepEqual([plan.failed.length, plan.items.map((i) => i.draft.id).join('')], [0, 'abc'], plan.name);
    assert.ok(plan.items[2].endAt <= at('12:00', day(1)), `${plan.name}：期限內做完整串`);
    assert.equal(plan.items[1].reasons[0], '排在「想構圖」後面');
  }
});

test('自動安排：拆成好幾次的，每一次都做完才輪到後面；間隔也算', () => {
  const [plan] = suggest([task('b', '交稿', 30, { dependsOn: [{ id: 'a', lagMinutes: 120 }] }), task('a', '寫稿', 300)], [], { ...options, days: 3 }), a = plan.items.filter((i) => i.draft.id === 'a'), b = plan.items.find((i) => i.draft.id === 'b');
  assert.equal(a.length, 3);
  assert.ok(toMs(b.startAt) >= Math.max(...a.map((i) => toMs(i.endAt))) + 120 * 60000);
});

test('自動安排：前面那件已經在日曆上、或已經說好時間', () => {
  const meeting = flex('m', '討論會', '10:00', '11:00', { flexibility: 'fixed' });
  for (const plan of suggest([task('t', '整理紀錄', 30, { blockedBy: ['m'] })], [meeting], options)) assert.ok(plan.items[0].startAt >= at('11:00'), plan.name);
  for (const plan of suggest([task('b', '上台報告', 30, { startAt: at('14:00'), blockedBy: ['a'] }), task('a', '做簡報', 90)], [], options)) assert.deepEqual([plan.items.map((i) => i.draft.id).join(''), plan.failed.length, plan.items[0].endAt <= at('14:00')], ['ab', 0, true], plan.name);
});

test('自動安排：前面排不進去時說清楚，不硬排後面的', () => {
  const [plan] = suggest([task('b', '上色', 30, { blockedBy: ['a'] }), task('a', '畫線稿', 600, { split: false })], [], options);
  assert.deepEqual([plan.items.length, plan.failed.map((f) => [f.draft.id, f.why])], [0, [['a', '需要 10 小時，最長的空檔只有 9 小時'], ['b', '要等「畫線稿」做完，但它排不進去']]]);
  const [tight] = suggest([task('b', '上台報告', 30, { startAt: at('10:00'), blockedBy: ['a'] }), task('a', '做簡報', 90)], [], { ...options, now: at('09:00') });
  assert.match(tight.failed[0].why, /^要在「上台報告」之前做完，/);
});

test('自動安排：互相等對方不會卡住，會說一聲', () => {
  const [plan] = suggest([task('a', '甲', 30, { blockedBy: ['b'] }), task('b', '乙', 30, { blockedBy: ['a'] })], [], options);
  assert.equal(plan.items.length, 2);
  assert.ok(plan.notes.includes('「甲」和「乙」互相在等對方，先不管先後順序。'), plan.notes.join());
  assert.equal(suggest([task('a', '甲', 30, { blockedBy: ['a', 'zz', null] })], [], options)[0].items.length, 1, '等自己、等不存在的都不理');
});

test('自動安排：做完、不做了的不用排；自己原本的位子不算撞到', () => {
  const t = task('a', '寫報告', 60, { plannedAt: at('09:00') }), old = taskBlock(t, T), wall = flex('w', '一整天的課', '10:00', '18:00', { flexibility: 'fixed' }), only = { ...options, to: D, minFreeRatio: 0, buffer: 0, lead: 0 };
  assert.deepEqual(spans(suggest([t], [old, wall], only)[0]), [['寫報告', '12-24T09:00', '10:00']]);
  assert.deepEqual(suggest([{ ...t, status: 'done' }, { ...t, id: 'b', status: 'cancelled' }], [], only)[0].items, []);
  const habit = flex('h', '晨讀', '09:00', '10:00', { recurrence: { freq: 'daily', interval: 1 } });
  assert.equal(repeatSlots({ ...habit, startAt: undefined, endAt: undefined, date: D, durationMin: 60 }, [habit], { ...options, from: D, days: 3, workHours: { start: '09:00', end: '10:00' }, buffer: 0, minFreeRatio: 0 })[0]?.time, '09:00');
});

test('重新安排：前面的搬走，後面在等的跟著往後；固定的當界線', () => {
  const a = flex('a', '畫線稿', '09:00', '10:00'), b = flex('b', '上色', '13:00', '14:00', { dependsOn: ['a'] }), wall = flex('w', '上課', '10:00', '12:30', { flexibility: 'fixed' }), quick = { ...options, buffer: 0, minFreeRatio: 0 };
  const r = rearrange([a, wall, b], { from: at('09:00'), until: at('10:00'), reason: '臨時會議', opts: { ...quick, now: at('08:30') } }), to = Object.fromEntries(r.moves.map((m) => [m.id, m.to]));
  assert.ok(to.a && to.b && to.b.startAt >= to.a.endAt, JSON.stringify(r.moves));
  assert.match(r.moves.find((m) => m.id === 'b').why, /^要等「畫線稿」做完，從 12\/24（四）13:00 移到 /);
  const fixed = rearrange([a, wall, { ...b, flexibility: 'fixed' }], { from: at('09:00'), until: at('10:00'), opts: { ...quick, now: at('08:30') } });
  assert.deepEqual([fixed.moves.length, fixed.failed[0].why], [0, '要在「上色」之前做完，需要 1 小時，最長的空檔只有 30 分鐘']);
  const swap = rearrange([a, flex('b', '上色', '10:00', '11:00', { dependsOn: ['a'], priority: 'critical' })], { from: at('09:00'), until: at('11:00'), opts: { ...quick, now: at('08:30') } });
  assert.deepEqual(swap.moves.map((m) => [m.id, m.to.startAt]), [['a', at('11:00')], ['b', at('12:00')]], '後面的比較重要也不能搶先');
});

// 可重現的亂數
function random(seed) {
  let s = seed >>> 0;
  const next = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const int = (a, b) => a + Math.floor(next() * (b - a + 1));
  return { int, pick: (list) => list[int(0, list.length - 1)], chance: (p) => next() < p };
}
const waitsOf = (e) => [].concat(e.blockedBy ?? [], e.dependsOn ?? []).map((x) => (x.id ? { id: x.id, lag: x.lagMinutes ?? 0 } : { id: x, lag: 0 }));

test('隨機的先後關係：自動安排從來不顛倒，前面沒排到的後面也不排', () => {
  let pairs = 0, stuck = 0;
  for (let seed = 1; seed <= 150; seed++) {
    const r = random(seed), n = r.int(2, 9), drafts = Array.from({ length: n }, (_, i) => task('t' + i, '事' + i, r.pick([15, 30, 60, 90, 200, 300]), { priority: r.pick(['low', 'normal', 'high', 'critical']), due: r.chance(0.4) ? day(r.int(0, 6)) : null, blockedBy: Array.from({ length: i }, (_, j) => 't' + j).filter(() => r.chance(0.3)), split: r.chance(0.2) ? false : undefined }));
    const busy = Array.from({ length: r.int(0, 8) }, (_, i) => { const h = r.int(9, 16), d = day(r.int(0, 5)); return flex('e' + i, '會' + i, `${String(h).padStart(2, '0')}:00`, `${String(h + r.int(1, 2)).padStart(2, '0')}:00`, { startAt: at(`${String(h).padStart(2, '0')}:00`, d), endAt: at(`${String(h + 1).padStart(2, '0')}:00`, d) }); });
    for (const plan of suggest([...drafts].sort(() => (r.chance(0.5) ? 1 : -1)), busy, { ...options, days: 7 })) {
      const failed = new Set(plan.failed.map((f) => f.draft.id)), of = (id) => plan.items.filter((i) => i.draft.id === id);
      for (const d of drafts) {
        assert.ok(of(d.id).length || failed.has(d.id), `${seed} ${plan.name} ${d.id} 沒有下落`);
        for (const p of waitsOf(d)) {
          if (failed.has(p.id)) { assert.equal(of(d.id).length, 0, `${seed} ${plan.name}：${p.id} 沒排到，${d.id} 卻排了`); stuck++; continue; }
          for (const i of of(d.id)) { assert.ok(toMs(i.startAt) >= Math.max(...of(p.id).map((x) => toMs(x.endAt))), `${seed} ${plan.name}：${d.id} 排在 ${p.id} 前面`); pairs++; }
        }
      }
    }
  }
  assert.ok(pairs > 500 && stuck > 20, `比過 ${pairs} 對、${stuck} 對前面排不進去`);
});

test('隨機的先後關係：重新安排後，原本對的順序還是對的，也不會重疊', () => {
  let checked = 0, moved = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const r = random(seed * 7), list = [];
    for (let i = 0, min = 540; i < 14; i++) { // 一件接一件，所以前面的一定在前
      const d = Math.floor(i / 5), start = i % 5 === 0 ? (min = 540) : min, end = start + r.pick([30, 45, 60]), hm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
      min = end + r.pick([0, 15, 45]);
      list.push(flex('e' + i, '事' + i, '09:00', '10:00', { startAt: at(hm(start), day(d)), endAt: at(hm(end), day(d)), flexibility: r.chance(0.7) ? 'flexible' : 'fixed', priority: r.pick(['low', 'normal', 'high', 'critical']), dependsOn: Array.from({ length: i }, (_, j) => 'e' + j).filter(() => r.chance(0.15)) }));
    }
    const from = r.pick(['09:00', '10:00', '11:00']), result = rearrange(list, { from: at(from), until: r.chance(0.5) ? undefined : at('12:00'), missed: r.chance(0.5), opts: { ...options, now: at(from), buffer: r.pick([0, 10]) } }), failed = new Set(result.failed.map((f) => f.id));
    const after = new Map(list.map((e) => [e.id, { ...e, ...movePatch(e, result.moves.find((m) => m.id === e.id) ?? { to: {} }) }]));
    moved += result.moves.length;
    const begun = (e) => e.startAt < at(from); // 已經在做的，前面那件補到後面也沒辦法
    for (const e of list) for (const p of waitsOf(e)) if (!begun(e) && !failed.has(e.id) && !failed.has(p.id)) { assert.ok(toMs(after.get(e.id).startAt) >= toMs(after.get(p.id).endAt), `${seed}：${e.id} 跑到 ${p.id} 前面`); checked++; }
    const rest = [...after.values()].filter((e) => !failed.has(e.id)), hit = result.moves.map((m) => after.get(m.id)).find((e) => rest.some((x) => x.id !== e.id && x.startAt < e.endAt && x.endAt > e.startAt));
    assert.equal(hit, undefined, `${seed}：搬過去又撞到`);
  }
  assert.ok(checked > 2000 && moved > 500, `比過 ${checked} 對、搬了 ${moved} 件`);
});
