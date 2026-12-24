// 開始一次執行：排隊、名額、別的分頁看得到、當掉之後有人接手。
import { signal, batch } from '../../core/lib.mjs';
import { db } from '../../core/db.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { fmtDuration, nowISO } from '../../core/time.mjs';
import { normalize } from '../model.mjs';
import { FlowRun, isEnded } from './run.mjs';
import { FlowError, stopError } from './errors.mjs';
import { orStop } from './clock.mjs';
import { alone, aliveTabs, askTabs, hear, openHub, tabId, tell } from './tabs.mjs';
import { allOpen, dropOpen, readOpen, readOuts, saveOut } from './keep.mjs';
import { listenChanges } from './undo.mjs';
import { emergencyOn } from './gate.mjs';

export const live = signal(new Map());                                              // 正在跑的、剛跑完的，還有別的分頁在跑的
export const runs = new Map();                                                      // 由這一頁負責跑的
export const onEnd = new Set(), onFar = new Set(), onChange = new Set();            // 這一頁跑完、別的分頁跑完、有變動時要通知的
const MAX_DEPTH = 5, MAX_QUEUE = 20, DAY = 86400000, SHOW_MINUTES = 10;

// ---------- 同時跑幾條 ----------
const seats = { used: 0, line: [] }, maxRuns = () => Math.min(10, Math.max(1, Number(settings.peek('flow.maxRuns', 3)) || 3));
/** 一次執行一個名額；全部步驟都在等的時候會先還回來，所以等你確認的流程不會卡住別人 */
export function seatFor(first = false) {
  let has = false, asking = null;
  const next = () => { while (seats.line.length && seats.used < maxRuns()) { seats.used++; seats.line.shift()(); } };
  return {
    take(signal) {
      if (has) return Promise.resolve(); if (asking) return asking;
      asking = orStop(new Promise((ok) => { const mine = () => { has = true; ok(); }; mine.drop = () => { seats.line = seats.line.filter((f) => f !== mine); }; if (seats.used < maxRuns()) { seats.used++; mine(); } else { seats.line[first ? 'unshift' : 'push'](mine); signal?.addEventListener('abort', mine.drop, { once: true }); } }), signal).finally(() => { asking = null; });
      return asking;
    },
    give() { if (!has) return; has = false; seats.used--; next(); }
  };
}

// ---------- 開始 ----------
const queued = new Map(), turns = new Map();
export const waitingOf = (flowId) => queued.get(flowId) || 0;
// 同一條流程照開始的先後排。開始之前要先存紀錄、找觸發的內容，每一次花的時間不一樣；只靠「誰先排到鎖」的話，後來的會搶在前面
function takeTurn(run, line) {
  const before = turns.get(line) || Promise.resolve(); let leave; const mine = new Promise((ok) => { leave = ok; }), all = before.then(() => mine);
  turns.set(line, all); all.then(() => { if (turns.get(line) === all) turns.delete(line); }); run.turn = before; run.endTurn = leave;
}
const show = (id, run) => { if (live.peek().get(id) !== run) live.value = new Map(live.peek()).set(id, run); };
export const handleOf = (run) => ({ id: run.id, run: run.record, done: run.done, cancel: () => run.stop('cancelled'), pause: () => run.pause(), resume: () => run.resume() });
/** 讓一次執行跑起來。queue：同一條流程一次只跑一份，其餘排隊。before：開始之前要先準備好的事 */
export function launch(run, { queue = true, before = null } = {}) {
  const line = queue && run.flow.id; if (line && waitingOf(line) >= MAX_QUEUE) throw new FlowError(`「${run.flow.title}」已經有 ${MAX_QUEUE} 次在排隊了，等前面的跑完再試。`, 'limit');
  // 當下就算進去，一口氣進來很多次也擋得住
  if (line) { queued.set(line, waitingOf(line) + 1); run.leaveLine = () => { run.leaveLine = () => {}; queued.set(line, waitingOf(line) - 1); }; takeTurn(run, line); }
  run.tab = tabId; listenChanges(); runs.set(run.id, run); show(run.id, run.record); let told = 0; const news = () => { told = 0; tell('saved', { id: run.id }); };
  run.onSaved = () => { told ||= setTimeout(news, 200); for (const f of onChange) f(run.now); };
  run.done = (async () => {
    try {
      openHub(); await before; await run.keepOpen(); await run.save(); if (run.saved) await saveOut(run.id, '$trigger', run.data);
      return line ? await inLine(run) : await run.go();
    } catch (e) { run.ending ||= null; if (!run.halt) console.error('執行到一半，引擎自己出了錯', e); return run.watch ? run.finish(run.halt ? null : e) : giveUp(run, e); } finally { run.leaveLine?.(); run.endTurn?.(); runs.delete(run.id); run.seat.give(); clearTimeout(told); news(); setTimeout(() => forgetLive(run.id), SHOW_MINUTES * 60000); }
  })();
  if (run.saved) run.done.then((r) => { for (const f of onEnd) try { f(r, run); } catch (e) { console.error(e); } });
  return handleOf(run);
}
// 還在排隊就被停掉
async function giveUp(run, e) { const halt = run.halt, status = halt?.status || 'failed'; run.set({ status, error: status === 'cancelled' ? null : { node: null, message: e.message, code: e.code || 'internal' }, endedAt: nowISO() }); run.log(status === 'cancelled' ? '還在排隊時就停掉了' : e.message, status === 'cancelled' ? 'info' : 'error'); await run.flush(); await dropOpen(run.id); return run.now; }
async function inLine(run) {
  const slow = setTimeout(() => run.log('前面還有別的在跑，先排隊'), 300);
  try { await orStop(run.turn, run.ctl.signal); return await alone(`run:${run.flow.id}`, async () => { clearTimeout(slow); run.leaveLine(); return run.go(); }, run.ctl.signal); } finally { clearTimeout(slow); }
}
const forgetLive = (id) => { const s = live.peek().get(id); if (!s || !isEnded(s.peek())) return; const next = new Map(live.peek()); next.delete(id); live.value = next; };

// ---------- 子流程 ----------
export async function runSub(run, box, flowId, data, { wait = true } = {}) {
  const raw = store.peek(flowId); if (!raw || raw.deletedAt) throw new FlowError('找不到要執行的那條流程，可能已經刪掉了。', 'notfound');
  const names = [...run.chain, flowId].map((id) => `「${store.peek(id)?.title || '沒有名稱'}」`).join(' → ');
  if (run.chain.includes(flowId)) throw new FlowError(`這樣會繞回自己，停不下來：${names}。`, 'limit', { loop: true });
  if (run.depth + 1 > MAX_DEPTH) throw new FlowError(`流程裡面再執行流程，最多 ${MAX_DEPTH} 層：${names}。`, 'limit');
  const memo = run.memoOf(box, 'sub'), before = memo.get()?.id; let child = before && (runs.get(before) || (await adopt(before, { up: run, upBox: box })));
  if (before && !child) { const r = await db.get('runs', before); if (isEnded(r)) return r; }
  if (!child) { child = new FlowRun(normalize(raw), { mode: run.mode, real: run.real, source: 'subflow', data, chain: [...run.chain, flowId], depth: run.depth + 1, up: wait ? run : null }); child.upBox = box; await memo.set({ id: child.id }); launch(child, { queue: !wait }); }
  if (!wait) return child.now;
  run.kids.add(child); try { return await run.park(box, { status: 'waiting', why: 'subflow', child: child.id }, () => orStop(child.done, box.signal)); } finally { run.kids.delete(child); }
}

// ---------- 重新整理、當機之後接手 ----------
/** 紀錄裡的流程遮掉了機密；流程沒改過就用原本的，改過的話只把被遮掉的那幾步換回來 */
export function wholeFlow(record) {
  const now = store.peek(record.flowId); if (!now) return normalize(record.flow); const cur = normalize(now); if (now.updatedAt === record.flow.updatedAt) return cur;
  const masked = (n) => JSON.stringify(n).includes('•••'); return normalize({ ...record.flow, granted: cur.granted, nodes: record.flow.nodes.map((n) => (masked(n) ? cur.nodes.find((x) => x.id === n.id && x.type === n.type) || n : n)) });
}
/** 接手一次沒跑完的執行。原本那一頁還活著、或別頁先接走了就不動它 */
export const adopt = (id, extra = {}) => alone(`adopt:${id}`, async () => {
  if (runs.has(id)) return runs.get(id); const open = await readOpen(id); if (!open) return null;
  if (open.tab && open.tab !== tabId && (await aliveTabs()).has(open.tab)) return null;
  const record = await db.get('runs', id); if (!record || isEnded(record)) { await dropOpen(id); return null; }
  const outs = await readOuts(id), run = new FlowRun(wholeFlow(record), { id, mode: record.mode, source: record.source, data: outs.get('$trigger')?.out || open.data || {}, chain: open.chain, depth: open.depth, due: open.due, resumeOf: record.resumeOf, forError: open.forError, seat: extra.up ? undefined : seatFor(), ...(extra.up ? { up: extra.up } : {}) });
  run.upBox = extra.upBox; run.restore({ record, open, outs }); for (const k of outs.keys()) run.stored.add(k);
  const age = Date.now() - Date.parse(lastWord(record)), idle = ['waiting', 'approval', 'paused', 'queued'].includes(record.status);
  if (!idle && age > DAY) { run.paused = true; run.log(`這次執行在 ${fmtDuration(Math.round(age / 60000))}前中斷了。隔太久，先暫停，要接著跑請按「繼續」。`, 'warn'); } else if (emergencyOn() && !idle) { run.paused = true; run.log('緊急停止開著，先暫停。', 'warn'); } else if (record.status !== 'queued') run.log('芝芝重新打開了，從上次做完的地方接著跑');
  await run.keepOpen(); launch(run, { queue: !extra.up }); return run;
});
const lastWord = (r) => r.log?.at(-1)?.at || r.startedAt;
/** 找出沒有人在跑的，一個一個接手（子流程由上一層接） */
export async function rescue() {
  const alive = await aliveTabs(), list = (await allOpen()).filter((o) => !runs.has(o.id) && !(o.tab && alive.has(o.tab) && o.tab !== tabId)), ids = new Set(list.map((o) => o.id));
  for (const o of list) if (!(o.up && ids.has(o.up))) await adopt(o.id).catch((e) => console.error('接手沒跑完的執行時出錯', o.id, e));
  return list.length;
}

// ---------- 別的分頁在跑的 ----------
async function mirror(id) {
  if (runs.has(id)) return; const record = await db.get('runs', id); for (const f of onChange) f(record || { id }); if (!record) return;
  const old = live.peek().get(id); if (old) old.value = record; else if (!isEnded(record)) show(id, signal(record));
  if (isEnded(record)) { if (old) for (const f of onFar) f(record); setTimeout(() => forgetLive(id), SHOW_MINUTES * 60000); }
}
const catching = new Map();
hear('saved', ({ id }) => { if (!catching.has(id)) catching.set(id, setTimeout(() => { catching.delete(id); mirror(id).catch(() => {}); }, 60)); });
/** 剛打開的分頁：把別頁正在跑的也列出來 */
export const mirrorAll = async () => { const list = await allOpen(); await Promise.all(list.map((o) => mirror(o.id))); };
/** 對一次執行下指令：自己在跑就直接做，別的分頁在跑就請它做，沒有人在跑就先接手 */
export async function order(id, name, args = []) {
  const here = runs.get(id); if (here) return commands[name](here, ...args);
  const got = await askTabs('order', { id, name, args }); if (got !== null) return got;
  const run = await adopt(id); return run ? commands[name](run, ...args) : false;
}
const commands = {
  approve: (run, key, answer) => (run.stateOf(key)?.status === 'approval' ? run.answer(key, answer) : false),
  sure: (run, sent) => { let n = 0; for (const [key, s] of Object.entries(run.now.nodes)) if (s.status === 'unknown') n += run.answer(key, { sent }) ? 1 : 0; run.resume(); return n > 0; },
  cancel: (run) => run.stop('cancelled', stopError('你停止了這次執行。')), pause: (run) => run.pause(), resume: (run) => run.resume()
};
hear('order', ({ id, name, args }) => { const run = runs.get(id); return run && commands[name] ? commands[name](run, ...args) : undefined; });
hear('stop-all', () => { stopHere(); return undefined; });
export function stopHere() { let n = 0; batch(() => { for (const run of runs.values()) if (run.stop('cancelled', stopError('你按了緊急停止。'))) n++; }); return n; }
export function stopEverywhere() { tell('stop-all'); return stopHere(); }
