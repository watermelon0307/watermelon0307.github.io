// 調整已經排好的：臨時有事時重新安排（rearrange）、前一件延後時連動（dependency）、兩地之間補交通時間（travelBuffer）。
// 只回「建議」，不改資料；使用者按下套用時，用 movePatch 換成要寫回去的欄位。共用選項見 schedule.mjs 開頭。
import { dayNum, dayStr, addDays, fromMin, weekdayOf } from './day.mjs';
import { zone } from './tz.mjs';
import { Board, MIN, DEFAULTS, clip, moment, toBlocks, tzOf, takesTime } from './busy.mjs';
import { judge, isMovable, whyNot } from './judge.mjs';
import { planOptions, dueOf } from './plan.mjs';
import { prerequisites, inOrder, push } from './order.mjs';
import { minutesText, quote, shortDay, textOf } from './words.mjs';

const place = (item) => ({ startAt: item.startAt, endAt: item.endAt });
const refOf = (b) => ({ id: b.id, key: b.key, title: b.event.title ?? '', originalDate: b.item.originalDate ?? null });
const whenText = (z, ms) => { const { day, min } = z.local(ms); return `${shortDay(dayStr(day))}${fromMin(min)}`; };
const isTimed = (b) => !b.whole && b.hi > b.lo && b.event.status !== 'cancelled';
const keptWhy = (e, running) => (e.status === 'done' ? '已經完成' : e.status === 'started' || running ? '已經開始了' : e.locked ? '鎖定的行程不會自動移動' : '固定行程不會自動移動');

/** 把一筆 moves 換成要寫回去的欄位，直接給 store.update(id, patch)。重複日程只改那一次（寫進 overrides），不會整串跟著跑；待辦改 plannedAt。 */
export function movePatch(event, move) {
  if (event?.kind === 'task') return { plannedAt: move.to.startAt };
  if (!event?.recurrence || !move.originalDate) return { ...move.to };
  return { overrides: { ...event.overrides, [move.originalDate]: { ...event.overrides?.[move.originalDate], ...move.to } } };
}

// ── 找最接近原本的位子 ───────────────────────────────────────

// 要搬的一件：原本在哪、可以搬到哪個範圍
function unitOf(b, blocks, after, board) {
  // 重複日程的這一次只能在下一次之前補，不然兩次會疊在一起
  const next = b.event.recurrence ? blocks.find((x) => x.id === b.id && x.lo > b.lo) : null;
  return { block: b, event: b.event, origin: b.lo, minutes: Math.round((b.hi - b.lo) / MIN), rank: b.rank, limit: b.event.constraints ?? {}, lo: Math.max(after, board.lo), hi: Math.min(board.hi, next?.lo ?? Infinity, dueOf(b.event, board)), repeats: !!next };
}

// 盡量靠近原本的日子與時刻；平日的工作與學習不搬到週末
function nearest(board, unit) {
  const { z } = board, home = z.local(unit.origin), weekdayWork = ['work', 'study'].includes(unit.event.category) && weekdayOf(home.day) < 6, size = unit.minutes * MIN;
  // 原本就排在工作時間以外的（晚上九點半的閱讀），搬到別天也留在差不多的時刻
  const limit = { ...unit.limit, also: { a: Math.max(0, home.min - 60), b: Math.min(1440, home.min + unit.minutes + 60) } };
  // 一般的搬動：隔一天和差五小時差不多。今天漏掉的盡量當天補；在等前一件的，當天接得上就越快越好
  const clock = (lo) => Math.abs(z.local(lo).min - home.min) / 30, due = unit.after === undefined ? null : z.local(unit.after).day;
  const distance = (day, lo) => (due === null ? Math.abs(day - home.day) * (unit.late ? 30 : 10) + clock(lo) : day === due ? (lo - unit.after) / (60 * MIN) : 15 + (day - due) * 10 + clock(lo));
  let best = null;
  for (const d of board.days) {
    if (board.load(d).room < unit.minutes) continue;
    for (const gap of clip(board.gaps(d, { limit, need: unit.minutes }), unit.lo, unit.hi)) for (const lo of [z.toMs(d.day, home.min), ...board.starts(gap, unit.minutes)]) {
      const hi = lo + size, away = distance(d.day, lo) + (weekdayWork && d.weekday > 5 ? 25 : 0);
      if (lo < gap[0] || hi > gap[1] || (best && away >= best.cost)) continue;
      const { score, reasons } = judge(board, d, lo, hi, gap), cost = away + (100 - score) * 0.03;
      if (!best || cost < best.cost) best = { lo, hi, cost, reasons };
    }
  }
  return best;
}

const movedTo = (board, unit, spot, why) => ({
  ...refOf(unit.block), from: place(unit.block.item), to: { startAt: board.iso(spot.lo), endAt: board.iso(spot.hi) },
  why: `${why}，從 ${whenText(board.z, unit.origin)} 移到 ${whenText(board.z, spot.lo)}`, reasons: spot.reasons
});
const byNewTime = (a, b) => (a.to.startAt < b.to.startAt ? -1 : 1);

// ── 重新安排 ─────────────────────────────────────────────

// 重要的排不進去時，請比它不重要、還沒動過的彈性行程讓位；讓位的那件也要找得到新時間才算數
function makeRoom(board, unit, { after, canYield, unitFor }) {
  const rivals = board.blocks.filter((b) => !b.planned && isTimed(b) && b.rank < unit.rank && b.lo >= after && isMovable(b.event) && canYield(b)).sort((a, b) => a.rank - b.rank || a.lo - b.lo);
  for (const rival of rivals) {
    board.remove(rival);
    const spot = nearest(board, unit);
    if (spot && spot.lo < rival.hi && spot.hi > rival.lo) {
      const other = { ...unitFor(rival), because: `讓位給比較重要的${quote(unit.event.title)}` }, held = board.add({ ...spot, event: unit.event }), works = nearest(board, other);
      board.remove(held);
      if (works) return { spot, other };
    }
    board.add(rival);
  }
  return null;
}

// 誰在等誰，換成一段一段的時間：before(b) 是它在等的、after(b) 是在等它的。重複日程的每一次各自對到前面最近的那一次
function linksOf(blocks) {
  const waits = prerequisites(blocks.map((b) => b.event)), pre = new Map(), post = new Map();
  for (const b of blocks) for (const { id, lag } of waits.get(b.id) ?? []) {
    const near = blocks.filter((x) => x.id === id && x.hi <= b.lo).pop();
    if (near) { push(pre, b, { block: near, lag }); push(post, near, { block: b, lag }); }
  }
  return { before: (b) => pre.get(b) ?? [], after: (b) => post.get(b) ?? [] };
}

/**
 * 重要的先挑位子，但在等別人的一定排在那件之後；搬走以後，後面在等它的來不及了就跟著往後。
 * 讓位出來的那件緊接著排，剛才確認過的位子才不會被別人拿走。canMove／isOver：這段時間能不能搬、是不是已經開始或做完了。
 */
function settle(board, queue, { all, after, why, displace, canMove, isOver }) {
  const links = linksOf(all), now = new Map(), pos = (b) => now.get(b) ?? b, moves = [], failed = [];
  const sorted = (list) => inOrder(list, (u) => list.filter((x) => links.before(u.block).some((p) => p.block === x.block)));
  let units = sorted(queue);
  const waiting = (b) => units.some((u) => u.block === b);
  // 等的那幾件做完才能開始；後面那件如果不能搬，就要趕在它之前做完
  const bounded = (unit) => {
    const lo = Math.max(unit.lo, ...links.before(unit.block).filter((p) => p.block.event.status !== 'done').map((p) => pos(p.block).hi + p.lag * MIN));
    const wall = links.after(unit.block).filter((p) => !isOver(p.block) && (now.has(p.block) || !canMove(p.block))).map((p) => ({ at: pos(p.block).lo - p.lag * MIN, title: p.block.event.title })).sort((a, b) => a.at - b.at)[0];
    return { ...unit, lo, ...(unit.follows && { after: lo }), ...(wall?.at < unit.hi && { hi: wall.at, own: unit.hi, before: wall.title }) };
  };
  const helpers = { after, canYield: (b) => !waiting(b) && !links.before(b).some((p) => waiting(p.block)), unitFor: (b) => bounded(unitOf(b, all, after, board)) };
  while (units.length) {
    const unit = bounded(units.shift());
    if (unit.follows) board.remove(unit.block);
    let spot = nearest(board, unit), other = null;
    if (!spot && displace) ({ spot, other } = makeRoom(board, unit, helpers) ?? { spot: null, other: null });
    if (!spot) {
      if (unit.follows) board.add(unit.block); // 找不到新位子就還留在原本的時間，別人不能搬進來
      failed.push({ ...refOf(unit.block), ...place(unit.block.item), why: failText(board, unit) });
      continue;
    }
    board.add({ lo: spot.lo, hi: spot.hi, event: unit.event, id: unit.block.id, rank: unit.rank, planned: true });
    now.set(unit.block, spot);
    moves.push(movedTo(board, unit, spot, unit.because ?? why));
    const late = links.after(unit.block).filter((p) => canMove(p.block) && !now.has(p.block) && !waiting(p.block) && p.block.lo < spot.hi + p.lag * MIN);
    units = sorted([...late.map((p) => ({ ...unitOf(p.block, all, after, board), follows: true, because: `要等${quote(unit.event.title)}做完` })), ...units]);
    if (other) units.unshift(other);
  }
  return { moves: moves.sort(byNewTime), failed };
}

// 只有「不用趕在後面那件之前就排得進去」時，才說是後面那件的關係
function failText(board, unit) {
  const rushed = !!unit.before && !!nearest(board, { ...unit, hi: unit.own }), limit = rushed || !unit.before ? unit : { ...unit, hi: unit.own };
  return (unit.follows ? unit.because + '，後面' : rushed ? `要在${quote(unit.before)}之前做完，` : '') + whyNot(board, limit) + (unit.repeats ? '；下一次之前補不了，可以跳過這次' : '');
}

const summaryOf = ({ moves, kept, failed }) => {
  const stuck = kept.filter((k) => k.blocked).length;
  return [moves.length ? `移動 ${moves.length} 件` : '沒有需要移動的行程', stuck && `${stuck} 件固定的要你決定`, failed.length && `${failed.length} 件排不進去`].filter(Boolean).join('，');
};

/**
 * 臨時有事時重新安排：from～until 這段時間空不出來（until 沒給＝from 那天剩下的時間），裡面彈性、暫定的行程移到之後的空檔，
 * 固定、鎖定、已經開始的不動。重要的先挑；排不進去時可以請優先度更低的彈性行程讓位（displace:false 關掉）。
 * 有先後關係的（dependsOn、blockedBy…，見 dependency）不會顛倒：後面在等的彈性行程會跟著往後，後面是固定行程時要趕在它之前。
 * missed:true 會把 from 當天更早、還沒完成的彈性行程一起補排；只想補排、後面的時間都還能用時，until 給跟 from 一樣。
 * 選項放 opts 裡或直接放都可以：共用選項，to 或 days＝最遠排到哪（預設 7 天內）。
 * 回傳 {
 *   moves:  [{ id, key, title, originalDate, from:{ startAt, endAt }, to:{ startAt, endAt }, why, reasons }]，照新時間排
 *   kept:   [{ id, key, title, originalDate, startAt, endAt, why, blocked }]   from～until 裡沒有動的；blocked＝和那段時間撞到，要自己決定
 *   failed: [{ id, key, title, originalDate, startAt, endAt, why }]，summary:'移動 2 件，1 件固定的要你決定'
 * }
 */
export function rearrange(occurrences, { from, until, reason = '', missed = false, displace = true, opts = {}, ...rest } = {}) {
  const { now, days = DEFAULTS.days, ...options } = planOptions({ ...rest, ...opts }), z = zone(tzOf(occurrences, options.tz)), lo = moment(z, from ?? now);
  const hi = !Number.isFinite(lo) ? NaN : until === undefined || until === null ? z.toMs(z.local(lo).day + 1, 0) : moment(z, until, true), gone = hi > lo;
  if (!Number.isFinite(hi)) throw new Error('看不懂要從什麼時候開始重排，請用 2026-12-24T15:00 這種寫法');
  const board = new Board(occurrences, { ...options, from: z.iso(lo), to: options.to ?? dayStr(z.local(Math.max(lo, hi - 1)).day + days) }), all = board.blocks;
  // 做到一半的不搬：人已經在做了，要停要續由使用者決定
  const clock = now === undefined ? lo : moment(z, now), running = (b) => b.lo < clock, inside = gone ? all.filter((b) => isTimed(b) && b.lo < hi && b.hi > lo) : [];
  const late = missed ? all.filter((b) => isTimed(b) && b.lo >= z.toMs(z.local(lo).day, 0) && b.hi <= lo && isMovable(b.event)) : [], moving = inside.filter((b) => isMovable(b.event) && !running(b)), queue = [...late, ...moving];
  const kept = inside.filter((b) => !moving.includes(b)).map((b) => ({ ...refOf(b), ...place(b.item), why: keptWhy(b.event, running(b)), blocked: b.event.status !== 'done' && b.event.busy !== 'free' }));
  for (const b of queue) board.remove(b);
  if (gone) board.add({ lo, hi, event: { title: reason || '這段時間' }, planned: true });
  const isOver = (b) => running(b) || ['started', 'done', 'cancelled'].includes(b.event.status), canMove = (b) => isTimed(b) && isMovable(b.event) && !running(b);
  const units = queue.map((b) => ({ ...unitOf(b, all, lo, board), ...(late.includes(b) && { late: true, because: '原本的時間已經過了' }) })).sort((a, b) => b.rank - a.rank || a.hi - b.hi || a.origin - b.origin);
  const result = { ...settle(board, units, { all, after: lo, why: reason || '原本的時間空不出來', displace, canMove, isOver }), kept };
  return { ...result, summary: summaryOf(result) };
}

// ── 前後關係 ─────────────────────────────────────────────

function newSpan(z, b, { startAt, endAt, delayMinutes }) {
  const lo = startAt === undefined ? b.lo + (+delayMinutes || 0) * MIN : moment(z, startAt), hi = endAt === undefined ? lo + b.hi - b.lo : moment(z, endAt, true);
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi < lo) throw new Error('看不懂新的時間，請給 startAt、endAt 或 delayMinutes');
  return { lo, hi };
}

// 全天的往後挪整天；有時刻的接在後面最近的空檔
function followSpot(board, b, required) {
  if (!b.whole) { const spot = nearest(board, { ...unitOf(b, [], required, board), after: required }); return spot && { ...spot, to: { startAt: board.iso(spot.lo), endAt: board.iso(spot.hi) } }; }
  const { z } = board, at = z.local(required), day = at.day + (at.min || at.sec ? 1 : 0), span = Math.max(0, dayNum(b.item.endAt) - dayNum(b.item.startAt)) || 0, hi = z.toMs(day + span + 1, 0);
  return hi > dueOf(b.event, board) || dayStr(day + span) > (b.event.constraints?.to || '9999') ? null : { lo: z.toMs(day, 0), hi, to: { startAt: dayStr(day), endAt: addDays(dayStr(day), span) }, reasons: [] };
}

// 這一次改動會影響到誰：從 root 順著「誰在等它」往後走，排成前面的先算。loops＝繞成一圈、沒有先後可言的
function followers(root, blocks, waits) {
  // 重複日程的每一次各自對到它前面最近的那一次
  const matched = (id, b) => { const same = [root, ...blocks].filter((x) => x.id === id), earlier = same.filter((x) => x.lo <= b.lo); return earlier[earlier.length - 1] ?? same[0]; };
  const before = new Map(blocks.map((b) => [b, (waits.get(b.id) ?? []).map((p) => ({ block: matched(p.id, b), lag: p.lag })).filter((p) => p.block && p.block !== b)])), next = new Map();
  for (const [b, pres] of before) for (const p of pres) next.set(p.block, [...(next.get(p.block) ?? []), b]);
  const reach = (from) => { const seen = new Set(), stack = [from]; while (stack.length) for (const b of next.get(stack.pop()) ?? []) if (b !== root && !seen.has(b)) { seen.add(b); stack.push(b); } return seen; };
  const all = reach(root), left = new Map([...all].map((b) => [b, new Set(before.get(b).map((p) => p.block).filter((p) => p === root || all.has(p)))])), order = [], ready = [root];
  while (ready.length) { const done = ready.shift(); for (const b of next.get(done) ?? []) if (left.has(b) && left.get(b).delete(done) && !left.get(b).size) { left.delete(b); order.push(b); ready.push(b); } }
  return { order, loops: [...left.keys()], before, reach };
}

// 「延到」幾點：全天的說哪一天，後面還要等的另外講，才不會把等待時間說成那件事的結束時間
function untilText(z, { end, lag, event, whole }) {
  const when = whole ? shortDay(dayStr(z.local(end - 1).day)) : whenText(z, end);
  return `前面的${quote(event.title)}延到 ${when}${lag > 0 ? `，之後還要隔 ${minutesText(lag)}` : ''}`;
}

/**
 * 前一件延後時，後面等著它的要怎麼連動。list 是展開後的每一次或不重複的日程。
 * 前後關係的寫法：日程的 dependsOn:['event_a'] 或 [{ id, lagMinutes }]；待辦的 blockedBy:['task_a']（先用 taskBlock 轉成一段時間）；或 links 裡 rel 是「前置」（我要等它）、「後續」（它要等我）。
 * change：{ id 或 key, startAt?, endAt? }＝前一件的新時間，或 { id, delayMinutes }＝延後幾分鐘。
 * 只移必要的（本來就排在後面的不動），一件推一件；固定、鎖定的不動，放進 failed 讓使用者決定。選項同 rearrange，days 預設 14。
 * 回傳 { moves, kept, failed, summary }，形狀同 rearrange。
 */
export function dependency(list, change = {}, { days = 14, ...rest } = {}) {
  const options = planOptions(rest), z = zone(tzOf(list, options.tz)), root = toBlocks(list, { tz: z.name }).find((b) => (change.key === undefined ? b.id === change.id : b.key === change.key));
  if (!root) throw new Error('找不到要延後的那一筆日程');
  const next = newSpan(z, root, change), board = new Board(list, { ...options, from: dayStr(z.local(Math.min(root.lo, next.lo)).day), to: options.to ?? dayStr(z.local(Math.max(root.hi, next.hi)).day + days) });
  for (const b of board.blocks) if (b.key === root.key) board.remove(b);
  const { order, loops, before, reach } = followers(root, board.blocks, prerequisites([root, ...board.blocks].map((b) => b.event))), now = new Map([[root, { ...root, ...next, planned: true }], ...board.blocks.map((b) => [b, b])]);
  if (!root.whole) board.add(now.get(root));
  const moves = [], kept = [], failed = loops.map((b) => ({ ...refOf(b), ...place(b.item), why: '前後關係繞成一圈，沒辦法自動算' }));
  for (const b of order) {
    const wait = before.get(b).map((p) => ({ ...p, end: now.get(p.block).hi, event: p.block.event, whole: p.block.whole })).sort((x, y) => y.end + y.lag * MIN - x.end - x.lag * MIN)[0], ready = wait.end + wait.lag * MIN, info = { ...refOf(b), ...place(b.item) };
    const taken = !b.whole && board.blocks.some((x) => x.planned && !x.whole && x.lo < b.hi && x.hi > b.lo);
    if (b.lo >= ready && !(taken && isMovable(b.event))) { kept.push({ ...info, why: '本來就排在後面，不用動', blocked: taken }); continue; }
    const why = untilText(z, wait);
    if (!isMovable(b.event)) { failed.push({ ...info, why: `${why}，但這是${b.event.locked ? '鎖定' : '固定'}的行程，要你決定` }); continue; }
    // 等著這一件的本來就要跟著往後，找位子時先不管它們，才不會為了閃開它們反而跳到隔天
    const behind = [...reach(b)].filter((x) => isMovable(x.event)).map((x) => now.get(x));
    for (const x of [b, ...behind]) board.remove(x);
    const spot = followSpot(board, b, ready), because = spot ? '' : whyNot(board, { minutes: (b.hi - b.lo) / MIN, limit: b.event.constraints, lo: ready, hi: dueOf(b.event, board) });
    for (const x of behind) board.add(x);
    if (!spot) { board.add(b); failed.push({ ...info, why: `${why}，後面${because}` }); continue; }
    now.set(b, board.add({ ...b, lo: spot.lo, hi: spot.hi, planned: true }));
    moves.push({ ...refOf(b), from: place(b.item), to: spot.to, why: `${why}，跟著移到 ${b.whole ? shortDay(spot.to.startAt) : whenText(z, spot.lo)}`, reasons: spot.reasons });
  }
  const result = { moves: moves.sort(byNewTime), kept, failed };
  return { ...result, summary: summaryOf(result) };
}

// ── 交通時間 ─────────────────────────────────────────────

const ONLINE = /^(?:線上|在線|线上|在线|遠端|远程|遠距|視訊|電話|online|remote|virtual|zoom|teams|microsoft ?teams|webex|google ?meet|meet\b|discord|skype|https?:)/i;
const ROOM = /^(?:b?\d{0,3}[a-z]?|[一二三四五六七八九十]+)(?:f|樓|室)?(?:大|小|第?[一二三四五六七八九十\d]+)?(?:會議室|教室|辦公室|研討室|meeting ?room|room)/i;
const plain = (s) => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[\s,，、()（）]+/g, '');

// 「公司」和「公司 3F 會議室」是同一個地方；只寫會議室、教室的當作在同一棟
function samePlace(a, b) {
  const x = plain(a), y = plain(b);
  return x === y || (Math.min(x.length, y.length) > 1 && (x.startsWith(y) || y.startsWith(x))) || (ROOM.test(x) && ROOM.test(y));
}

// 時間不夠時，看能不能把其中一件挪開剛好的分鐘數又不撞到別人
function shiftFix(blocks, z, a, b, short) {
  const free = (lo, hi, self) => !blocks.some((x) => x !== self && x.state && !x.whole && x.lo < hi && x.hi > lo), by = Math.ceil(short / 5) * 5 * MIN;
  const move = (x, delta) => ({ ...refOf(x), from: place(x.item), to: { startAt: z.iso(x.lo + delta), endAt: z.iso(x.hi + delta) } });
  if (isMovable(b.event) && free(b.lo + by, b.hi + by, b)) return { ...move(b, by), text: `可以把${quote(b.event.title)}延後到 ${fromMin(z.local(b.lo + by).min)}` };
  if (isMovable(a.event) && free(a.lo - by, a.hi - by, a)) return { ...move(a, -by), text: `可以把${quote(a.event.title)}提早到 ${fromMin(z.local(a.lo - by).min)}` };
  return null;
}

/**
 * 同一天裡，前後兩個在不同地點的行程中間要留交通時間的建議。線上會議、同一棟樓、沒寫地點的不算。
 * 選項：tz、tentative（'free'＝暫定的不算）、travel(fromPlace, toPlace, a, b) → 分鐘（有地圖資料時給；回 null 就用預設）、defaultMinutes（預設 30）、margin（提早幾分鐘到，預設 5）。
 * 回傳 [{ a, b, from, to, gapMinutes, needMinutes, estimated, enough, shortBy, block, fix, text }]：
 *   a、b＝前後兩筆；estimated＝分鐘數是預設值不是查來的；block:{ title, startAt, endAt, location } 可以直接新增成日程（時間不夠時是 null）；
 *   fix＝時間不夠時的調整建議（形狀同 moves 的一筆，另有 text），沒有好辦法是 null。
 */
export function travelBuffer(list, { travel, defaultMinutes = 30, margin = 5, tentative, ...options } = {}) {
  const z = zone(tzOf(list, options.tz)), blocks = toBlocks(list, { ...options, tz: z.name }).filter((b) => takesTime(b.state, tentative) && isTimed(b)), there = blocks.filter((b) => { const p = textOf(b.event.location); return p && !ONLINE.test(p); }), out = [];
  for (let i = 1; i < there.length; i++) {
    const a = there[i - 1], b = there[i], from = textOf(a.event.location), to = textOf(b.event.location);
    if (b.lo < a.hi || z.local(a.hi).day !== z.local(b.lo).day || samePlace(from, to)) continue;
    const known = travel?.(from, to, a.item, b.item), estimated = !(Number.isFinite(known) && known >= 0), need = estimated ? defaultMinutes : Math.ceil(known);
    if (!need) continue;
    // 中間可能還夾著線上會議，真正能走路的只有最後那一段空檔
    const lastEnd = Math.max(a.hi, ...blocks.filter((x) => x !== b && x.lo < b.lo && x.hi <= b.lo).map((x) => x.hi)), gap = Math.round((b.lo - lastEnd) / MIN), enough = gap >= need, slack = Math.min(margin, gap - need);
    const block = enough ? { title: `前往 ${to}`, startAt: z.iso(b.lo - (need + slack) * MIN), endAt: z.iso(b.lo - slack * MIN), location: to } : null, fix = enough ? null : shiftFix(blocks, z, a, b, need - gap);
    const head = `從${quote(from)}到${quote(to)}${estimated ? '先抓' : '要'} ${minutesText(need)}`, text = enough ? `${head}，${fromMin(z.local(b.lo - (need + slack) * MIN).min)} 出發剛好` : `${head}，中間${gap ? `只有 ${minutesText(gap)}` : '沒有空檔'}，差 ${minutesText(need - gap)}。${fix ? fix.text : '要提早離開，或先跟對方說一聲'}`;
    out.push({ a: a.item, b: b.item, from, to, gapMinutes: gap, needMinutes: need, estimated, enough, shortBy: enough ? 0 : need - gap, block, fix, text });
  }
  return out;
}
