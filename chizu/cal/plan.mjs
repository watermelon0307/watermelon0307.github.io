// 安排新的事：把待排的放進空檔（suggest）、替重複的事找固定時刻（repeatSlots）、從截止日往回推（backward）。
// 全部只回「建議」，不改任何資料。共用選項見 schedule.mjs 開頭。
// 保護時段絕不佔用，每天至少留白 minFreeRatio，所以有些事會排不進去——會照實說原因。
import { dayNum, dayStr, toMin, fromMin, isDate, addDays, asList } from './day.mjs';
import { zone, toMs, isoToZoned } from './tz.mjs';
import { ruleDates } from './rule.mjs';
import { Board, MIN, rank, clip, moment, tzOf, estimateOf, leftOf } from './busy.mjs';
import { judge, whyNot } from './judge.mjs';
import { prerequisites, inOrder, push } from './order.mjs';
import { minutesText, quote, shortDay, listText } from './words.mjs';

const REST = 10;       // 沒指定時，自動排的事之間至少留十分鐘，也不會排在「一分鐘後」
const MAX_BLOCK = 120; // 一次專心最多兩小時，更長的待辦拆成幾次
const MAX_DAY = 360;   // 就算那天全空，一天自動排的也不超過六小時
/** 自動安排用的選項：沒給 buffer、lead 時留一點休息與準備的時間。 */
export const planOptions = (o) => ({ ...o, buffer: o.buffer ?? REST, lead: o.lead ?? REST });
const isWeekend = (d) => d.weekday > 5;
// 重新排一件已經在日曆上的事時，它原本的位子不能算成被佔用
const withOwn = (exclude, drafts) => [exclude, drafts.map((d) => d.id)].flat(2).filter((id) => id !== undefined && id !== null);

// ── 待排的事 ─────────────────────────────────────────────

/** 這件事要多久（分鐘）：durationMin → 估計時間扣掉已花的 → 起訖相減 → fallback。 */
export function lengthOf(draft, fallback) {
  const span = draft.startAt && draft.endAt && !isDate(draft.startAt) ? (toMs(draft.endAt, draft.timezone) - toMs(draft.startAt, draft.timezone)) / MIN : 0;
  const n = +draft.durationMin || (estimateOf(draft) ? Math.max(5, leftOf(draft)) : 0) || span;
  return n > 0 ? n : fallback;
}

/** 期限 → 毫秒：due（日期，可加 dueTime）或 deadline（日期或 ISO）；沒有期限回 Infinity。 */
export function dueOf(item, board) {
  const due = item.due ?? item.deadline;
  if (!due) return Infinity;
  const at = isDate(due) && item.dueTime ? board.z.toMs(dayNum(due), toMin(item.dueTime)) : moment(board.z, due, true);
  return Number.isFinite(at) ? at : Infinity;
}

// 草稿的日期與條件 → 可以排的範圍。date 是使用者說了哪天做，due 是最晚哪天
function boundsOf(draft, board) {
  const limit = { ...draft.constraints };
  let lo = board.lo, hi = Math.min(board.hi, dueOf(draft, board));
  if (isDate(draft.date)) {
    lo = Math.max(lo, moment(board.z, draft.date));
    hi = Math.min(hi, moment(board.z, isDate(draft.endDate) && draft.endDate > draft.date ? draft.endDate : draft.date, true));
    limit.anyDay = true;
  }
  if (isDate(draft.start)) lo = Math.max(lo, moment(board.z, draft.start)); // 待辦的 start 是「從哪天可以開始做」，草稿的 start 是時刻
  return { lo, hi, limit };
}

const timesOf = (draft) => asList(draft.fuzzy).filter((f) => f.field === 'start').flatMap((f) => asList(f.suggest));

// 已經說了幾點的不用找，照原本的時間放進計畫裡佔位子
function fixedAt(draft, board, minutes) {
  let at = NaN;
  if (draft.startAt && !isDate(draft.startAt)) at = toMs(draft.startAt, draft.timezone ?? board.tz);
  else if (isDate(draft.date) && /^\d{1,2}:\d{2}$/.test(draft.start ?? '')) at = board.z.toMs(dayNum(draft.date), toMin(draft.start));
  return Number.isFinite(at) ? { lo: at, hi: at + minutes * MIN } : null;
}

function toUnits(drafts, board, maxBlock = MAX_BLOCK) {
  return drafts.flatMap((draft, index) => {
    const minutes = lengthOf(draft, board.opts.durationMin), one = { draft, id: draft.id ?? '#' + index, index, minutes, part: 1, parts: 1, rank: rank(draft), times: timesOf(draft), ...boundsOf(draft, board), fixed: fixedAt(draft, board, minutes) };
    // 日程（會議、課）本來就是一整段，只有待辦能拆
    if (one.fixed || minutes <= maxBlock || !(draft.split ?? draft.kind !== 'event')) return [one];
    const parts = Math.ceil(minutes / maxBlock), each = Math.ceil(minutes / parts / 5) * 5;
    return Array.from({ length: parts }, (_, i) => ({ ...one, part: i + 1, parts, minutes: Math.min(each, minutes - each * i) }));
  });
}

/**
 * 把先後關係算進每件事：waits＝在等誰（end＝那件已經在日曆上時的結束時間）、depth＝後面還排著幾層、
 * hi＝後面有人在等時要提早到什麼時候做完（before 是那件的標題）。loops 是互相在等的，沒有先後可言。
 */
function linkUnits(units, board) {
  const waits = prerequisites(units.map((u) => ({ ...u.draft, id: u.id }))), mine = new Map(), next = new Map(), known = new Map(), open = new Set(), loops = [];
  for (const u of units) push(mine, u.id, u);
  for (const [id, list] of waits) for (const p of list) if (mine.has(id) && mine.has(p.id)) push(next, p.id, { id, lag: p.lag });
  const latest = (id) => {
    if (known.has(id)) return known.get(id);
    const out = { hi: mine.get(id)[0].hi, depth: 0, before: null };
    open.add(id);
    for (const f of next.get(id) ?? []) {
      const them = mine.get(f.id), { draft, fixed } = them[0];
      if (open.has(f.id)) { loops.push([draft.title, mine.get(id)[0].draft.title]); continue; }
      const rest = latest(f.id), start = (fixed ? fixed.lo : rest.hi - them.reduce((sum, u) => sum + u.minutes, 0) * MIN) - f.lag * MIN;
      out.depth = Math.max(out.depth, rest.depth + 1);
      if (start < out.hi) Object.assign(out, { hi: start, before: draft.title });
    }
    open.delete(id);
    known.set(id, out);
    return out;
  };
  const placed = (p) => (mine.has(p.id) ? undefined : board.blocks.find((b) => b.id === p.id));
  const linked = units.map((u) => ({ ...u, own: u.hi, waits: (waits.get(u.id) ?? []).map((p) => ({ ...p, end: placed(p)?.hi, title: (mine.get(p.id)?.[0].draft ?? placed(p)?.event)?.title })), ...(next.has(u.id) ? latest(u.id) : { depth: 0, before: null }) }));
  return { units: linked, loops };
}

// 期限近的先排，再看重要程度，再排比較長的（長的最難找位子）
const byUrgency = (a, b) => a.hi - b.hi || b.rank - a.rank || b.minutes - a.minutes || a.index - b.index || a.part - b.part;

// ── 三種排法 ─────────────────────────────────────────────

// day：排在這一天要付出多少代價，越小越好；slot：同一天裡挑哪一段。同一件事拆成好幾次時分在不同天，比較不累
// 十幾分鐘的小事不用為了平均而拖到最後一天，所以越短的事越看重「早一點」
const evenly = { day: ({ after, again, d, minutes }) => after * 100 * Math.min(1, minutes / 45) + again * 60 + d.index * 1.2, slot: (s) => (100 - s.score) * 0.3 };
const STRATEGIES = [
  { id: 'spread', name: '平均分配', ...evenly, desc: (days) => (days.length > 1 ? `分散在 ${days.length} 天，一天最多 ${minutesText(Math.max(...days.map((x) => x.minutes)))}，步調比較輕鬆。` : '事情不多，一天就排得完。') },
  {
    id: 'pack', name: '集中完成', day: ({ after, opened, d }) => (opened ? 0 : 50 + 30 * after) + d.index * 2, slot: (s) => s.clock / 60 + (100 - s.score) * 0.03,
    desc: (days) => `集中在 ${listText(days.map((x) => shortDay(x.date)), { max: 4, unit: '天' })}做完，其他天空下來。`
  },
  {
    id: 'weekdays', name: '保留週末', allow: (d) => !isWeekend(d), ...evenly,
    desc: (days, board) => { const off = board.days.filter(isWeekend).map((d) => shortDay(d.date)); return off.length ? `只排週一到週五，${listText(off, { max: 4, unit: '天' })}完全不動。` : '這段期間沒有週末，全部排在平日。'; }
  }
];

function bestSpot(board, unit, plan, state) {
  let best = null;
  for (const d of board.days) {
    const load = board.load(d);
    if ((plan.allow && !plan.allow(d) && !unit.limit.anyDay) || load.room < unit.minutes || (state.minutes.get(d.day) ?? 0) + unit.minutes > state.maxPerDay) continue;
    const day = plan.day({ d, minutes: unit.minutes, after: load.work ? (load.used + unit.minutes) / load.work : 1, again: state.done.get(unit.index)?.has(d.day) ? 1 : 0, opened: state.opened.has(d.day) });
    for (const gap of clip(board.gaps(d, { limit: unit.limit, need: unit.minutes }), unit.lo, unit.hi)) for (const lo of board.starts(gap, unit.minutes)) {
      const hi = lo + unit.minutes * MIN, mark = judge(board, d, lo, hi, gap, { times: unit.times, focus: state.focus }), cost = day + plan.slot({ ...mark, clock: board.z.local(lo).min });
      if (hi <= gap[1] && (!best || cost < best.cost)) best = { d, lo, hi, cost, reasons: mark.reasons };
    }
  }
  return best;
}

const itemOf = (board, unit, { lo, hi, reasons }) => ({ draft: unit.draft, date: board.dateOf(lo), startAt: board.iso(lo), endAt: board.iso(hi), minutes: Math.round((hi - lo) / MIN), part: unit.part, parts: unit.parts, reasons });

// 只有「不用趕在後面那件之前就排得進去」時，才說是後面那件的關係
function whyStuck(board, unit, plan, state, lo) {
  const rushed = unit.before !== null && bestSpot(board, { ...unit, lo, hi: unit.own }, plan, state);
  return (rushed ? `要在${quote(unit.before)}之前做完，` : '') + whyNot(board, { ...unit, lo, hi: rushed ? unit.hi : unit.own ?? unit.hi, allow: plan.allow });
}

// 前面那幾件做完以後才輪到它。ended：這次排好的事幾點做完，排不進去的是 null
function afterWaits(unit, ended) {
  const stuck = unit.waits.find((p) => ended.get(p.id) === null);
  if (stuck) return { stuck: stuck.title };
  const ends = unit.waits.map((p) => ({ title: p.title, at: (ended.get(p.id) ?? p.end ?? -Infinity) + p.lag * MIN })).sort((a, b) => b.at - a.at);
  return { lo: Math.max(unit.lo, ends[0]?.at ?? -Infinity), last: ends[0]?.at > -Infinity ? ends[0].title : null };
}

// 後面還有人在等的先用前段時間找，留時間給它們；前段真的沒有位子才往後找
function spotFor(board, unit, plan, state, lo) {
  const early = unit.depth ? bestSpot(board, { ...unit, lo, hi: lo + (unit.hi - lo) / (unit.depth + 1) }, plan, state) : null;
  return early ?? bestSpot(board, { ...unit, lo }, plan, state);
}

function runPlan(plan, units, base, { focus, maxPerDay = MAX_DAY }) {
  const board = base.clone(), state = { done: new Map(), opened: new Set(), minutes: new Map(), focus, maxPerDay }, items = [], failed = [], notes = [], ended = new Map();
  const put = (unit, spot) => { board.add({ lo: spot.lo, hi: spot.hi, event: { title: unit.draft.title }, rank: unit.rank }); items.push(itemOf(board, unit, spot)); if (ended.get(unit.id) !== null) ended.set(unit.id, Math.max(spot.hi, ended.get(unit.id) ?? 0)); };
  const drop = (unit, why) => { failed.push({ draft: unit.draft, part: unit.part, parts: unit.parts, minutes: unit.minutes, why }); ended.set(unit.id, null); };
  for (const unit of units.filter((u) => u.fixed)) {
    const hit = board.blocks.find((b) => board.occupies(b) && !b.whole && b.lo < unit.fixed.hi && b.hi > unit.fixed.lo);
    if (hit) notes.push(`${quote(unit.draft.title)}和${quote(hit.event.title)}時間重疊，要自己決定怎麼調整。`);
    put(unit, { ...unit.fixed, reasons: ['已經說好時間，照原本的排'] });
  }
  const movable = units.filter((u) => !u.fixed).sort(byUrgency);
  for (const unit of inOrder(movable, (u) => movable.filter((x) => u.waits.some((p) => p.id === x.id)))) {
    const { stuck, lo, last } = afterWaits(unit, ended), spot = stuck === undefined ? spotFor(board, unit, plan, state, lo) : null;
    if (stuck !== undefined) { drop(unit, `要等${quote(stuck)}做完，但它排不進去`); continue; }
    if (!spot) { drop(unit, whyStuck(board, unit, plan, state, lo)); continue; }
    put(unit, last === null ? spot : { ...spot, reasons: [`排在${quote(last)}後面`, ...spot.reasons].slice(0, 3) });
    state.opened.add(spot.d.day);
    state.minutes.set(spot.d.day, (state.minutes.get(spot.d.day) ?? 0) + unit.minutes);
    state.done.set(unit.index, (state.done.get(unit.index) ?? new Set()).add(spot.d.day));
  }
  return { board, items, failed, notes };
}

function planNotes(units, failed, plan, board) {
  const out = [], guessed = units.filter((u) => !u.fixed && lengthOf(u.draft, 0) === 0).map((u) => quote(u.draft.title));
  if (guessed.length) out.push(`${listText(guessed)}沒有說要多久，先抓 ${minutesText(board.opts.durationMin)}。`);
  for (const u of units) if (u.parts > 1 && u.part === 1) out.push(`${quote(u.draft.title)}比較長，拆成 ${u.parts} 次做。`);
  if (failed.length) out.push(`有 ${failed.length} 件排不進去：${listText(failed.map((f) => quote(f.draft.title) + (f.parts > 1 ? `第 ${f.part} 次` : '')))}。`);
  if (failed.length && plan.allow && board.days.some(isWeekend)) out.push('平日排不下，要用到週末才排得完。');
  return out;
}

const signature = (plan) => plan.items.map((i) => i.startAt + '/' + (i.draft.id ?? i.draft.title)).join('|');

/**
 * 把待排的事排進空檔，給三種排法讓使用者選：平均分配、集中完成、保留週末。
 * drafts 可以是自然語言的 Draft、待辦、或 { title, durationMin }。認得的欄位：
 *   durationMin 或待辦的 estimate（要多久，會扣掉 spentMinutes）、date＋endDate（只能排在這幾天）、due＋dueTime 或 deadline（最晚）、start 是日期（最早哪天）、
 *   date＋start:'HH:mm' 或 startAt（已經說好時間，照放）、constraints、fuzzy 的建議時刻、priority、recurrence（見 repeatSlots）、split:false（不准拆）、
 *   blockedBy／dependsOn（要等哪幾件做完，見 order.mjs；對方在 drafts 裡或已經在 occurrences 裡都算）。做完或不做了的會略過，自己原本的位子不算撞到。
 * 選項：共用選項，加 maxBlock（待辦一次最多幾分鐘，超過就拆；預設 120）、maxPerDay（一天最多自動排幾分鐘，預設 360）、focus:{ start, end }。
 * 沒給 buffer 時前後留 10 分鐘。
 * 回傳 [{ id:'spread'|'pack'|'weekdays', name, desc, items:[{ draft, date, startAt, endAt, minutes, part, parts, reasons }],
 *         notes:[], failed:[{ draft, part, parts, minutes, why }], days:[{ date, minutes }], sameAs }]
 * sameAs＝結果和前面哪一種完全一樣（名稱，沒有就 null），畫面可以收起來。
 */
export function suggest(drafts, occurrences, options = {}) {
  const list = (drafts ?? []).filter((d) => d && d.status !== 'done' && d.status !== 'cancelled'), base = new Board(occurrences, { ...planOptions(options), exclude: withOwn(options.exclude, list) });
  const repeating = list.filter((d) => d.recurrence && !fixedAt(d, base, 0)), habits = repeating.map((draft) => placeHabit(draft, occurrences, base, options));
  const { units, loops } = linkUnits(toUnits(list.filter((d) => !repeating.includes(d)), base, options.maxBlock), base), looped = loops.map(([a, b]) => `${quote(a)}和${quote(b)}互相在等對方，先不管先後順序。`);
  const plans = STRATEGIES.map((plan) => {
    const { board, items, failed, notes } = runPlan(plan, units, base, options);
    items.push(...habits.flatMap((h) => h.item ?? []));
    failed.push(...habits.flatMap((h) => h.failed ?? []));
    items.sort((a, b) => toMs(a.startAt) - toMs(b.startAt));
    renumber(items);
    const perDay = new Map();
    for (const i of items) perDay.set(i.date, (perDay.get(i.date) ?? 0) + i.minutes);
    const days = [...perDay].map(([date, minutes]) => ({ date, minutes }));
    return { id: plan.id, name: plan.name, desc: days.length ? plan.desc(days, board) : '這段期間排不進去。', items, notes: [...notes, ...looped, ...habits.flatMap((h) => h.note ?? []), ...planNotes(units, failed, plan, board)], failed, days, sameAs: null };
  });
  plans.forEach((p, i) => { p.sameAs = plans.slice(0, i).find((q) => signature(q) === signature(p))?.name ?? null; });
  return plans;
}

// 重複的事先決定時刻，而且把每一次都佔起來，其他事才不會排到同一格
function placeHabit(draft, occurrences, base, options) {
  const minutes = lengthOf(draft, base.opts.durationMin), one = { draft, minutes, part: 1, parts: 1 }, best = repeatSlots(draft, occurrences, { ...options, limit: 1 })[0];
  if (!best) return { failed: { ...one, why: '找不到大部分日子都有空的時刻' } };
  const wanted = new Set(ruleDates(draft.recurrence, { start: isDate(draft.date) ? draft.date : base.days[0].date, to: base.days[base.days.length - 1].date }));
  for (const d of base.days) if (wanted.has(d.date)) { const lo = base.z.toMs(d.day, toMin(best.time)); base.add({ lo, hi: lo + minutes * MIN, event: { title: draft.title } }); }
  return { item: { ...one, date: base.dateOf(toMs(best.startAt)), startAt: best.startAt, endAt: best.endAt, reasons: best.reasons }, note: `${quote(draft.title)}會重複，固定排在 ${best.time}：${best.reasons[0]}。` };
}

// 拆成好幾次的事照時間重新編號，「第 1 次」才會是最早的那次
function renumber(items) {
  const seen = new Map();
  for (const i of items) if (i.parts > 1) { const n = (seen.get(i.draft) ?? 0) + 1; seen.set(i.draft, n); i.part = n; }
}

// ── 重複的事找固定時刻 ───────────────────────────────────────

function repeatReason(ok, total, hits, days) {
  const span = days % 7 ? `${days} 天` : `${days / 7} 週`, titles = [...new Set(hits.map((h) => h.title))];
  if (ok === total) return total === 1 ? '那天這個時間有空' : `接下來 ${span}的 ${total} 次都有空`;
  // 每次都是同一件事擋住時只說一次就好
  const rest = titles.length === 1 ? (titles[0] === null ? `另外 ${hits.length} 次不在可以排的時間` : `另外 ${hits.length} 次會碰到${quote(titles[0])}`) : `會碰到的是 ${listText(hits.map((h) => shortDay(h.date) + (h.title === null ? '' : quote(h.title))), { unit: '次' })}`;
  return `接下來 ${span}的 ${total} 次裡有 ${ok} 次有空，${rest}`;
}

/**
 * 重複的事（每天讀書一小時、每週三下午日文課）找一個每次都適合的時刻。draft 要有 recurrence，可以有 date、durationMin、constraints、fuzzy。
 * 看接下來 days 天裡的每一次（預設 28），至少一半有空的才列。
 * 回傳 [{ time, endTime, startAt, endAt, ok, total, conflicts:[{ date, title }], score, reasons }]，最好的在前；startAt 是第一次有空的那天。
 */
export function repeatSlots(draft, occurrences, options = {}) {
  const { days = 28, limit = 3 } = options, tz = tzOf(occurrences, options.tz ?? draft.timezone), begin = options.from ?? options.now ?? draft.date;
  const today = isoToZoned(begin, tz)?.date ?? begin, later = isDate(draft.date) && draft.date > today, start = later ? draft.date : today, to = addDays(start, days - 1);
  const board = new Board(occurrences, { ...planOptions(options), tz, from: later ? start : begin, to, exclude: withOwn(options.exclude, [draft]) }), need = lengthOf(draft, board.opts.durationMin);
  const wanted = new Set(ruleDates(draft.recurrence, { start, to })), limits = { ...draft.constraints, anyDay: true }, times = timesOf(draft), pad = board.opts.buffer * MIN, found = [];
  const dates = board.days.filter((d) => wanted.has(d.date) && !draft.constraints?.avoidWeekdays?.includes(d.weekday)).map((d) => ({ d, gaps: board.gaps(d, { limit: limits, need }) }));
  const inside = (list, lo) => list.find(([a, b]) => lo >= a && lo + need * MIN <= b);
  for (let min = 0; min + need <= 1440; min += Math.max(5, board.opts.step)) {
    const tries = dates.map(({ d, gaps }) => { const lo = board.z.toMs(d.day, min); return { d, lo, gap: inside(gaps, lo) }; }), ok = tries.filter((t) => t.gap);
    if (!ok.length || ok.length < dates.length / 2) continue;
    const marks = ok.map((t) => judge(board, t.d, t.lo, t.lo + need * MIN, t.gap, { times }).score), average = marks.reduce((a, b) => a + b, 0) / marks.length;
    const conflicts = tries.filter((t) => !t.gap).map((t) => ({ date: t.d.date, title: board.blocks.find((b) => board.occupies(b) && b.lo < t.lo + need * MIN + pad && b.hi > t.lo - pad)?.event.title ?? null }));
    found.push({ min, lo: ok[0].lo, ok: ok.length, conflicts, score: Math.round((ok.length / dates.length) * 70 + average * 0.3) });
  }
  const out = [];
  for (const f of found.sort((a, b) => b.score - a.score || a.min - b.min)) if (out.length < limit && !out.some((x) => Math.abs(x.min - f.min) < need)) out.push(f);
  return out.map((f) => ({ time: fromMin(f.min), endTime: fromMin((f.min + need) % 1440), startAt: board.iso(f.lo), endAt: board.iso(f.lo + need * MIN), ok: f.ok, total: dates.length, conflicts: f.conflicts, score: f.score, reasons: [repeatReason(f.ok, dates.length, f.conflicts, days)] }));
}

// ── 從截止日往回推 ─────────────────────────────────────────

// 沒說有哪些階段時的分法：三成準備、五成動手、兩成檢查
const DEFAULT_STAGES = [['準備', 0.3], ['動手做', 0.5], ['檢查與修改', 0.2]];
const defaultStages = (room) => DEFAULT_STAGES.map(([title, part]) => ({ title, days: Math.max(1, Math.round(Math.max(3, room) * part)) }));
const EVENING = 1080; // 晚上六點以後才截止，當天就還能用一整天

// 時間不夠時照比例縮短，每個階段至少一天
function squeeze(wanted, room) {
  const total = wanted.reduce((a, b) => a + b, 0);
  if (total <= room) return wanted;
  const out = wanted.map((n) => Math.max(1, Math.floor((n * room) / total)));
  for (let extra = room - out.reduce((a, b) => a + b, 0); extra > 0; extra--) out[out.reduce((best, n, i) => (wanted[i] - n > wanted[best] - out[best] ? i : best), 0)]++;
  return out;
}

/**
 * 從截止日往回推每個階段什麼時候做。stages：{ title, days }＝佔幾天，回全天的日期；{ title, hours }＝實際要幾小時，找空檔放。
 * stages 沒給就分準備、動手做、檢查與修改三段。deadline 是日期時當天算在內，是 ISO 時刻時只用到那一刻為止。
 * 選項：共用選項，加 bufferDays（截止前空幾天，預設 0）、compress:false（時間不夠時不要自動縮短）、maxBlock（一次最多幾分鐘，預設 120）、
 * maxPerDay（一天最多排幾分鐘，預設 180）。workHours 沒開放的日子（例如週末）和整天不在的日子不算。沒給 now 也沒給 from 就當作時間一定夠。
 * 回傳照時間排的 [{ title, startAt, endAt, allDay, project, stage, part, parts, days?, wantedDays?, warning }]；
 * 有問題時 warning 是白話原因，完全排不進去的 startAt、endAt 是 null。
 */
export function backward({ title = '', deadline, stages } = {}, occurrences, options = {}) {
  const { bufferDays = 0, compress = true, maxPerDay = 180, maxBlock = MAX_BLOCK, ...rest } = options, z = zone(tzOf(occurrences, rest.tz)), end = deadline ? moment(z, deadline, true) : NaN;
  if (!Number.isFinite(end)) throw new Error('要有截止日期才能往回推，請給 2026-12-31 這種日期');
  const last = z.local(end - 1), wholeLast = last.min >= EVENING, lastDay = last.day - (bufferDays > 0 ? bufferDays : wholeLast ? 0 : 1), given = asList(stages);
  const sizes = given.map((s) => (s.hours ? 0 : Math.max(1, Math.round(+s.days || 1)))), known = rest.from ?? rest.now, roomy = dayStr(lastDay - 30 - 3 * given.reduce((n, s, i) => n + (sizes[i] || +s.hours), 0));
  const board = new Board(occurrences, { ...planOptions(rest), from: known ?? roomy, to: bufferDays > 0 || wholeLast ? dayStr(lastDay) : deadline });
  const days = board.days.filter((d) => d.day <= lastDay && board.windows(d).length && !board.load(d).busy.some((b) => b.whole)), plan = given.length ? given : defaultStages(known ? days.length : 10), wanted = given.length ? sizes : plan.map((s) => s.days);
  const inDays = wanted.filter(Boolean), fitted = compress || !given.length ? squeeze(inDays, Math.max(0, days.length - (wanted.length - inDays.length))) : inDays, out = [];
  // 從最後一個階段往前放。left＝前面還有幾個完全沒用到的日子；partial＝用到一半的那天，只剩 end 之前
  const late = known !== undefined && end <= board.lo ? '截止時間已經過了' : null, asked = given.length ? wanted : fitted; // 三段的比例是我們抓的，湊整少一天不必說成「縮短」
  const ctx = { board, late, days, left: days.length, partial: board.days.find((d) => d.day > lastDay) ?? null, end: Math.min(end, board.hi), earliest: null, title, maxPerDay, maxBlock, used: new Map() };
  for (let i = plan.length - 1, k = fitted.length; i >= 0; i--) out.unshift(...(plan[i].hours ? hourStage(ctx, plan[i], i) : dayStage(ctx, plan[i], i, fitted[--k], asked[i])));
  return out;
}

const stageBase = (ctx, stage, i) => ({ title: stage.title ?? `階段 ${i + 1}`, project: ctx.title, stage: i });

function dayStage(ctx, stage, i, size, wantedDays) {
  const base = { ...stageBase(ctx, stage, i), allDay: true, part: 1, parts: 1, days: size, wantedDays }, picked = ctx.days.slice(Math.max(0, ctx.left - size), ctx.left);
  if (!picked.length && !ctx.earliest) return [{ ...base, startAt: null, endAt: null, warning: ctx.late ?? '截止之前已經沒有可以用的日子' }];
  // 天數比階段還少時，前面的階段只好和後一個共用最早的那天
  const days = picked.length ? picked : [ctx.earliest], short = picked.length < size ? `只剩 ${picked.length} 天，原本要 ${wantedDays} 天` : size < wantedDays ? `時間不夠，原本 ${wantedDays} 天縮短成 ${size} 天` : null;
  Object.assign(ctx, { left: ctx.left - picked.length, partial: null, earliest: days[0], end: ctx.board.z.toMs(days[0].day, 0) });
  return [{ ...base, startAt: days[0].date, endAt: days[days.length - 1].date, warning: picked.length ? short : '時間不夠，和下一個階段擠在同一天' }];
}

function hourStage(ctx, stage, i) {
  const { board } = ctx, total = Math.round(stage.hours * 60), found = [];
  let rest = total;
  while (rest > 0) {
    const d = ctx.partial ?? ctx.days[ctx.left - 1];
    if (!d) break;
    if (!ctx.partial) { ctx.left--; ctx.partial = d; }
    rest -= fillDay(ctx, d, rest, stage, found);
    if (rest > 0) ctx.partial = null; // 這天放滿了，往更早的日子找
  }
  found.sort((a, b) => a.lo - b.lo);
  if (found.length) Object.assign(ctx, { end: found[0].lo, earliest: board.days.find((d) => d.date === board.dateOf(found[0].lo)) });
  const base = { ...stageBase(ctx, stage, i), allDay: false }, short = rest <= 0 ? null : ctx.late ?? (rest === total ? '截止之前已經沒有空檔' : `截止前的空檔只排得下 ${minutesText(total - rest)}，還差 ${minutesText(rest)}`);
  if (!found.length) return [{ ...base, startAt: null, endAt: null, part: 1, parts: 1, warning: short }];
  return found.map((s, n) => ({ ...base, startAt: board.iso(s.lo), endAt: board.iso(s.hi), part: n + 1, parts: found.length, warning: n ? null : short }));
}

// 在這一天放進最多 want 分鐘，回傳實際放了幾分鐘
function fillDay(ctx, d, want, stage, found) {
  let done = 0;
  while (done < want) {
    const used = ctx.used.get(d.day) ?? 0, spot = bestBefore(ctx.board, d, Math.min(want - done, ctx.maxBlock, ctx.maxPerDay - used), ctx.end);
    if (!spot) break;
    const minutes = (spot.hi - spot.lo) / MIN;
    ctx.board.add({ ...spot, event: { title: stage.title } });
    ctx.used.set(d.day, used + minutes);
    found.push(spot);
    done += minutes;
  }
  return done;
}

// 這天期限以前最好的一段。放不下整段就縮短一點，但半小時以下太零碎，不排
function bestBefore(board, d, want, end) {
  const most = Math.floor(Math.min(want, board.load(d).room) / 5) * 5;
  for (let need = most; need >= Math.min(30, want) && need > 0; need -= 15) {
    let best = null;
    for (const gap of clip(board.gaps(d, { need }), -Infinity, end)) for (const lo of board.starts(gap, need)) {
      const hi = lo + need * MIN, { score } = judge(board, d, lo, hi, gap);
      if (hi <= gap[1] && (!best || score > best.score)) best = { lo, hi, score };
    }
    if (best) return { lo: best.lo, hi: best.hi };
  }
  return null;
}
