// 值班：好幾個分頁只有一頁負責。時間到了、事情發生了就開始流程；芝芝關著時錯過的留下來問你。
// 每一條流程自己的限制（最短間隔、每天幾次、不重複、例外日期）也在這裡擋。
import { effect, signal } from '../../core/lib.mjs';
import { db } from '../../core/db.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { nowISO, today, hm, atISO, addDays } from '../../core/time.mjs';
import { inQuiet } from '../../core/remind.mjs';
import { triggerType } from '../registry.mjs';
import { missed } from '../triggers.mjs';
import { cleanRuns } from '../runs.mjs';
import { saveAllVersions, watchVersions } from '../versions.mjs';
import { runFlow } from '../runner.mjs';
import { hear, openHub, stand, tell } from './tabs.mjs';
import { TIMED, FOLLOW, timesOf, dataTimes, chosenTimes, dayAllowed } from './schedule.mjs';
import { listenTo, listenChosen, dataOf, newFiles, markAt, flowEnded } from './listen.mjs';
import { mirrorAll, onEnd, onFar, rescue, runs, waitingOf } from './launch.mjs';
import { cleanKept } from './keep.mjs';
import { emergencyOn, masterOn } from './gate.mjs';
import { flushHeld, noticeStop } from './notice.mjs';

const BRAKE = 100, TICK = 20000, GRACE = 600000, LOOK_BACK = 14 * 86400000, REMEMBER = 30 * 86400000, FILES_EVERY = 30000;
const HERE = new Set(['hotkey', 'voice', 'app.open', 'nfc']);                         // 跟著畫面走的，每一頁都要聽
const NET = new Set(['mail', 'webhook', 'rss', 'github']);                             // 沒有網路時先不要去問
const active = () => store.all('flow').filter((f) => f.enabled && !f.deletedAt && f.executionMode !== 'manual');
const ms = (iso) => Date.parse(iso) || 0;                                             // 時間的寫法不只一種（帶時差、Z 結尾），一律換成毫秒再比

// ---------- 能不能開始 ----------
const FIRED = 'flow.fired:', lines = new Map();
const inTurn = (id, fn) => { const next = (lines.get(id) || Promise.resolve()).catch(() => {}).then(fn); lines.set(id, next); return next; };
// 這個記號記過了嗎。同一個時刻可能寫成不同的時差（流程換過時區），要照時刻認
const seen = (keys, key) => !!key && (!!keys[key] || (key.startsWith('time:') && Object.keys(keys).some((k) => k.startsWith('time:') && ms(k.slice(5)) === ms(key.slice(5)))));
async function readFired(id) { const s = (await db.kvGet(FIRED + id)) || {}, old = Date.now() - REMEMBER; return { last: s.last || null, day: s.day === today() ? s.day : today(), count: s.day === today() ? s.count || 0 : 0, keys: Object.fromEntries(Object.entries(s.keys || {}).filter(([, t]) => t > old).slice(-500)) }; }
/** 開始一條流程；不該開始的回 null。force：使用者自己決定要做（補做錯過的），不看次數與安靜時段 */
export const fire = (flowId, o) => inTurn(flowId, async () => {
  const flow = store.peek(flowId), { data = {}, key = null, at = nowISO(), source = 'event', chain = [], force = false } = o; if (!flow || flow.deletedAt) return null;
  if (!force && (!flow.enabled || !masterOn() || emergencyOn() || flow.executionMode === 'manual')) return null;
  if (chain.includes(flowId)) return sayLoop(flow, chain);
  const s = await readFired(flowId), g = flow.trigger.guard || {}; if (seen(s.keys, key) && (force || g.dedupe !== false || key.startsWith('new:') || key.startsWith('time:'))) return null;
  if (!force) {
    if (!dayAllowed(flow, nowISO()) || (g.perDay > 0 && s.count >= g.perDay) || (g.minGapMinutes > 0 && s.last && Date.now() - Date.parse(s.last) < g.minGapMinutes * 60000)) return null;
    const quiet = settings.peek('flow.quiet', {}); if (quiet?.on && quiet.mode === 'hold' && inQuiet()) { await setLater(`${flowId}|quiet`, { flowId, at: quietEnd(), data, key, chain, source }); return null; }
    if (source === 'schedule' && waitingOf(flowId) > 0) return null;                  // 前一次還沒跑完、已經有一次在排：不要越積越多
  }
  if (!force && tooOften(flow)) return null;
  if (key) s.keys[key] = Date.now(); await db.kvSet(FIRED + flowId, { ...s, last: nowISO(), count: s.count + 1 });
  try { return runFlow(flowId, { source, data: { at, ...data }, chain, due: at }); } catch (e) { sayFull(flowId, e.message); return null; }
});
// 排隊滿了：在正在跑的那一次的紀錄裡說，一次就好
const full = new Set();
function sayFull(flowId, text) { for (const run of runs.values()) if (run.flow.id === flowId && !full.has(run.id)) { full.add(run.id); run.log(`${text}後面進來的這幾次沒有執行。`, 'warn'); return; } }
/** 最後一道煞車：十分鐘內被觸發一百次，多半是停不下來了（例如自訂程式改到自己在聽的東西）。先暫停，再告訴你 */
const lately = new Map();
function tooOften(flow) {
  const now = Date.now(), list = (lately.get(flow.id) || []).filter((t) => now - t < 600000); list.push(now); lately.set(flow.id, list); if (list.length <= BRAKE) return false;
  lately.delete(flow.id); store.update(flow.id, { enabled: false }, { label: `暫停「${flow.title}」` }); noticeStop(flow, `十分鐘內被觸發了 ${BRAKE} 次，先幫你暫停。請檢查它是不是一直觸發自己。`); return true;
}
function sayLoop(flow, chain) { for (const run of runs.values()) if (run.chain.at(-1) === chain.at(-1)) run.log(`這次的變動也符合「${flow.title}」的觸發條件，但變動就是它造成的，所以沒有再觸發，免得停不下來`); return null; }
function quietEnd() { const to = settings.peek('remind.quiet', {})?.to || '07:30'; return atISO(to > hm() ? today() : addDays(today(), 1), to); }

// ---------- 等一下才算數的（筆記還在寫、安靜時段） ----------
let later = null;
const laterMap = async () => (later ||= new Map(Object.entries((await db.kvGet('flow.later')) || {}))), keepLater = () => db.kvSet('flow.later', Object.fromEntries(later));
async function setLater(slot, item) { (await laterMap()).set(slot, item); await keepLater(); plan(); }
async function runLater() {
  const now = nowISO(), map = await laterMap(), due = [...map].filter(([, x]) => Date.parse(x.at) <= Date.parse(now)); if (!due.length) return; for (const [slot] of due) map.delete(slot); await keepLater();
  for (const [, x] of due) { const flow = store.peek(x.flowId), o = x.id && store.peek(x.id); if (!flow || (x.id && (!o || o.deletedAt))) continue; await fire(x.flowId, { source: x.source || 'event', key: x.key, chain: x.chain, data: x.id ? await dataOf(flow.trigger, x.id) : x.data }); }
}

// ---------- 時間到了 ----------
let cursor = null, timer = 0, sweeping = null, saved = 0, filesAt = 0, onDuty = false;
export const sweep = () => (sweeping ||= (async () => { try { await look(); } catch (e) { console.error('看時間的時候出錯', e); } finally { sweeping = null; plan(); } })());
async function look() {
  if (!onDuty) return; const now = nowISO(), since = new Date(Math.max(Date.parse(cursor || now), Date.now() - LOOK_BACK)).toISOString(); let hits = 0;
  for (const flow of active()) try { if (TIMED.has(flow.trigger.type)) hits += await byClock(flow, since, now); else if (FOLLOW.has(flow.trigger.type)) hits += await byData(flow, since, now); } catch (e) { console.warn(`「${flow.title}」的時間設定有問題，這次先跳過：${e.message}`); }   // 一條寫壞了，不能連累別條
  for (const hit of chosenTimes(since, now)) { const flow = store.peek(hit.flowId); if (flow?.enabled && !flow.deletedAt && ms(hit.at) > ms(flow.enabledAt)) { hits++; await onTime(flow, hit, hit.trigger); } }   // 日程上自己選的流程
  // 有時間到了的就馬上記下看到哪裡：這時關掉再打開，剛做過、剛被限制擋下的才不會又被當成錯過
  if (hits || Date.now() - saved > 55000 || Date.parse(now) - Date.parse(cursor || now) > 60000) { saved = Date.now(); await db.kvSet('flow.clock', now); } cursor = now;
  await runLater(); await lookFiles(); await flushHeld();
}
// 從上次看到的地方接著看；啟用以前的不算
const startOf = (flow, since) => (ms(flow.enabledAt) > ms(since) ? flow.enabledAt : since), farDone = (flow, at) => ms(flow.lastRun?.due) >= ms(at);
/** 到點的流程 → 這段時間裡有幾次 */
async function byClock(flow, since, now) {
  const list = timesOf(flow, { from: startOf(flow, since), until: now, count: 2000 }), at = list.at(-1); if (!at || farDone(flow, at)) return list.length;   // 另一台裝置已經做過這一次
  if (Date.now() - ms(at) <= GRACE) await fire(flow.id, { source: 'schedule', data: { at }, key: `time:${at}`, at }); else await tooLate(flow, at, list.length); return list.length;
}
async function byData(flow, since, now) { const hits = dataTimes(flow, startOf(flow, since), now).slice(-20); for (const hit of hits) await onTime(flow, hit, flow.trigger); return hits.length; }
/** 跟著待辦、日程走的那一刻到了：剛到的就開始，太久以前的留下來問 */
async function onTime(flow, hit, trigger) {
  const data = () => dataOf(trigger, hit.id, hit); if (Date.now() - Date.parse(hit.at) <= GRACE) return void (await fire(flow.id, { data: { ...(await data()), at: hit.at }, key: hit.key, at: hit.at }));
  if (!hit.occurrence || Date.parse(hit.occurrence.endAt || hit.occurrence.startAt) > Date.now()) await tooLate(flow, hit.at, 1, { key: hit.key, data: await data() });   // 已經結束的日程就不用再提了
}
/** 錯過的那一次的記號：和準時開始時記的一樣，所以分得出做過了沒有 */
export const lateKey = (m) => m.key || `time:${m.at}`;
const handled = async (flowId, key) => seen((await readFired(flowId)).keys, key);
/** 按了「略過」：記成處理過了，之後不會再拿出來問。不算進今天跑了幾次 */
export const letGo = (m) => inTurn(m.flowId, async () => { const s = await readFired(m.flowId); await db.kvSet(FIRED + m.flowId, { ...s, keys: { ...s.keys, [lateKey(m)]: Date.now() } }); });
/** 芝芝關著時錯過的：照設定略過、自動補一次，或列出來問。不管錯過幾次，一條流程最多補一次 */
async function tooLate(flow, at, count, more = {}) {
  const how = settings.peek('flow.missed', 'ask'), key = lateKey({ at, ...more }); if (!masterOn() || how === 'skip' || (await handled(flow.id, key))) return;   // 開始過的（可能還停在等你確認）不是錯過
  if (how === 'run') return void (await fire(flow.id, { source: 'schedule', data: { ...more.data, at, late: true }, key, at }));
  const old = missed.peek().find((m) => m.flowId === flow.id); setMissed([...missed.peek().filter((m) => m.flowId !== flow.id), { flowId: flow.id, at, count: count + (old?.count || 0), ...more }].sort((a, b) => ms(a.at) - ms(b.at)));
}
export function setMissed(list, quiet = false) { missed.value = list; if (quiet) return; db.kvSet('flow.late', list).then(() => tell('late')).catch((e) => console.error(e)); }
const stillLate = async (m) => { const f = store.peek(m.flowId); return !!f && !f.deletedAt && f.enabled && (m.key || !farDone(f, m.at)) && !(await handled(m.flowId, lateKey(m))); };
/** 讀回錯過的清單。流程不在了、停用了、那一次其實做過了的都拿掉；save：順便把清單改對 */
export async function readMissed({ save = false } = {}) { const list = (await db.kvGet('flow.late')) || [], ok = await Promise.all(list.map(stillLate)), left = list.filter((_, i) => ok[i]); setMissed(left, true); if (save && left.length < list.length) await db.kvSet('flow.late', left); }
hear('late', () => { readMissed(); return undefined; });
function plan() {
  clearTimeout(timer); if (!onDuty) return; let next = Date.now() + TICK;
  for (const flow of active()) if (TIMED.has(flow.trigger.type)) { try { const at = timesOf(flow, { count: 1 })[0]; if (at) next = Math.min(next, Date.parse(at)); } catch { /* 排程寫錯了，驗證會說 */ } }
  for (const x of [...chosenTimes(nowISO(), new Date(next).toISOString()), ...(later?.values() || [])]) next = Math.min(next, Date.parse(x.at)); timer = setTimeout(sweep, Math.max(30, next - Date.now() + 15));
}

// ---------- 有新檔案（每一條流程各記各的看到哪裡） ----------
const FILES = 'flow.files:', newer = (a, b) => (a > b ? a : b);                              // 檔案的編號依時間排，字比較大的就是比較新的
/** 啟用的那一刻就記住從現在開始。勾了「停用期間的也要處理」的，接著上次看到的地方 */
export async function filesFromNow(flow) { if (flow.trigger.catchUp && (await db.kvGet(FILES + flow.id))) return; await db.kvSet(FILES + flow.id, markAt(Date.now())); }
/** 這條流程看到哪裡了。在別台啟用的、剛換成這種觸發方式的還沒有記號：從啟用或最後一次修改算起。以前全部流程共用一個記號（flow.files） */
async function fileMark(flow) {
  const own = await db.kvGet(FILES + flow.id), on = markAt(ms(flow.enabledAt)); if (own) return flow.trigger.catchUp ? own : newer(own, on);
  return newer(newer(on, markAt(ms(flow.updatedAt))), (await db.kvGet('flow.files')) || '');
}
async function lookFiles() {
  const flows = active().filter((f) => f.trigger.type === 'file.added'); if (!flows.length || Date.now() - filesAt < FILES_EVERY) return; filesAt = Date.now(); const { originOf } = await import('./origin.mjs');
  for (const flow of flows) {
    if (flow.trigger.catchUp && !masterOn()) continue;                                 // 總開關關著也算停用：先不往前看，打開之後才補得到
    const mark = await fileMark(flow), { files, last } = await newFiles(flow.trigger, mark); for (const data of files) await fire(flow.id, { data, key: `new:${data.fileId}`, chain: originOf({ id: data.fileId }) });
    if (last !== (await db.kvGet(FILES + flow.id))) await db.kvSet(FILES + flow.id, last);
  }
}

// ---------- 事情發生了 ----------
const online = signal(globalThis.navigator?.onLine !== false); addEventListener('online', () => { online.value = true; sweep(); }); addEventListener('offline', () => { online.value = false; });
/** 讓每條啟用中的流程都有人在聽；流程改了、關了、離線了就跟著換 */
function keepListening(mine, stopSignal) {
  const now = new Map(), end = (id) => { now.get(id)?.stop(); now.delete(id); };
  const off = effect(() => {
    const on = settings.get('flow.on', true) !== false, up = online.value, want = new Map(); store.all('flow');
    if (on) for (const f of active()) { const type = f.trigger.type; if (!TIMED.has(type) && !FOLLOW.has(type) && mine(type) && (up || !NET.has(type))) { const { guard, x, y, ...core } = f.trigger, lack = lackFor(f); want.set(f.id, { sig: JSON.stringify([core, lack]), flow: f, lack }); } }
    for (const [id, o] of now) if (want.get(id)?.sig !== o.sig) end(id); for (const [id, w] of want) if (!now.has(id)) now.set(id, { sig: w.sig, stop: w.lack.length ? tellLack(w.flow) : begin(w.flow) });
  });
  stopSignal?.addEventListener('abort', () => { off(); for (const id of [...now.keys()]) end(id); }, { once: true });
}
const lackFor = (f) => { const p = triggerType(f.trigger.type)?.perm, list = [].concat((typeof p === 'function' ? p(f.trigger) : p) || []); return list.filter((x) => !(f.granted || []).includes(x)); };
const say = (flow, text) => { const put = (v) => import('../nodes/triggers.mjs').then((m) => m.report(flow.id, v)).catch(() => {}); put({ ok: false, text }); return () => put(null); };
const tellLack = (flow) => say(flow, '還沒有允許這個觸發方式要用的權限，所以沒有在聽。');
const begin = (flow) => { try { return listen(flow); } catch (e) { console.warn(`「${flow.title}」的觸發方式沒有開始聽`, e); return say(flow, `沒有開始聽：${e.message}`); } };
const listen = (flow) => listenTo({ trigger: flow.trigger, flow, emit: (data, o = {}) => (o.later ? setLater(`${flow.id}|${o.later.slot}`, { flowId: flow.id, id: o.later.id, key: o.key, chain: o.chain, at: new Date(Date.now() + o.later.minutes * 60000).toISOString() }) : fire(flow.id, { data, key: o.key || null, chain: o.chain || [], at: data?.at || nowISO() })) });

// ---------- 開機 ----------
let started = null;
/** 每一頁開機都呼叫一次；輪到這一頁負責時才真的開始值班 */
export const startDuty = () => (started ||= (async () => {
  await openHub(); await readMissed({ save: true }); await mirrorAll(); keepListening((type) => HERE.has(type)); await stand((lost) => { takeOver(lost).catch((e) => console.error('自動化沒有接上班', e)); });
})());
async function takeOver(lost) {
  onDuty = true; lost.addEventListener('abort', () => { onDuty = false; later = null; clearTimeout(timer); }, { once: true });
  const passOn = (r, run) => flowEnded(r, run?.chain || (r.flowId ? [r.flowId] : [])); onEnd.add(passOn); onFar.add(passOn); lost.addEventListener('abort', () => { onEnd.delete(passOn); onFar.delete(passOn); }, { once: true });
  cursor = (await db.kvGet('flow.clock')) || nowISO(); await laterMap(); await rescue(); if (lost.aborted) return;
  keepListening((type) => !HERE.has(type), lost); const chosen = listenChosen((id, o) => fire(id, o)); lost.addEventListener('abort', chosen, { once: true }); watchVersions(lost); await sweep();
  const help = () => { if (!lost.aborted) rescue().catch((e) => console.error('接手沒跑完的執行時出錯', e)); }, noBye = hear('bye', () => { setTimeout(help, 1500); return undefined; }); setTimeout(help, 3000);   // 剛關掉的分頁要一點時間才會放開
  const wake = () => { if (!document.hidden) { sweep(); help(); } }; document.addEventListener('visibilitychange', wake); const often = setInterval(help, 60000), tidy = () => cleanRuns().then(cleanKept).then(saveAllVersions).catch((e) => console.warn('整理舊紀錄時出錯', e)), rarely = setInterval(tidy, 6 * 3600000), first = setTimeout(tidy, 8000);
  const off = effect(() => { store.all('flow'); queueMicrotask(plan); }); lost.addEventListener('abort', () => { document.removeEventListener('visibilitychange', wake); clearInterval(often); clearInterval(rarely); clearTimeout(first); off(); noBye(); }, { once: true });
}
