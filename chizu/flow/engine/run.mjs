// 一次執行：照流程圖把步驟做完，並且隨時記下做到哪裡，讓重新整理、當機之後接得回來。
//
// 一步的一生（step）：確認權限與預覽（gate.mjs）→ 換好變數 → 執行（逾時、重試、備援）→ 存完整輸出 → 記進紀錄。
// 「停住」有三種：這一步在等（parked：等時間、等你回覆，不占位子也不算時間）、整條暫停（paused）、整條要結束（halt）。
import { signal } from '../../core/lib.mjs';
import { db } from '../../core/db.mjs';
import { store } from '../../core/store.mjs';
import { newId } from '../../core/id.mjs';
import { secrets } from '../../core/secrets.mjs';
import { settings } from '../../core/settings.mjs';
import { nameOfId } from '../../core/registry.mjs';
import { previewWords } from '../../core/preview.mjs';
import { nowISO, localTz, fmtDuration } from '../../core/time.mjs';
import { isoToZoned } from '../../cal/tz.mjs';
import { nodeType, portsOf, realPort } from '../registry.mjs';
import { parseDep } from '../model.mjs';
import { resolveParams, refsIn } from '../expr.mjs';
import { addSpent } from '../cost.mjs';
import { plan, parseKey } from './graph.mjs';
import { FlowError, stopError, readError, errorRecord, canRetry, isUnsure, backoff } from './errors.mjs';
import { sleepUntil, orStop, untilOnline, anySignal, reasonOf, Stopwatch, Slots } from './clock.mjs';
import { brief, plain } from './brief.mjs';
import { saveOpen, dropOpen, saveOut, dropOut } from './keep.mjs';
import { noteChanges, undoRun } from './undo.mjs';
import { markOrigin, startWork } from './origin.mjs';
import { passPermission, passBudget, passBatch, passEmergency, isOnce } from './gate.mjs';
import { runContainer } from './loops.mjs';
import { makeCtx, waitFor } from './ctx.mjs';
import { runSub } from './launch.mjs';

export const END = new Set(['completed', 'partial', 'failed', 'cancelled', 'timed_out', 'rolled_back']);
export const isEnded = (r) => END.has(r?.status);
// 畫面現在是不是簡體：看 <html lang>（shell/boot.js 與 core/lang.mjs 都寫在那裡）。不 import core/lang.mjs，那是畫面用的檔，一載入就聽視窗的事件，引擎在 Node 也要載得進來
const wantsHans = () => typeof document !== 'undefined' && document.documentElement.lang === 'zh-Hans';
const MAX_STEPS = 5000, MAX_LOG = 500, OFFLINE_WAIT = 12 * 3600000;
const free = { take: async () => {}, give: () => {} };                                // 子流程、試跑不排隊，也不占「同時跑幾條」的名額
const drop = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const seconds = (n) => fmtDuration(n / 60).replace(/^0 分鐘$/, `${n} 秒`);

const written = async () => { await store.flush(); await store.flush(); };                // 正好有別人在寫時，第一次會提早回來

export const childLayer = (up, parent, prefix, frame) => new Layer(up, parent, prefix, frame);
/** 一層：最外層，或迴圈的某一輪。failed 之後這一層（和它裡面的）不再開始新的步驟 */
class Layer {
  constructor(up, parent, prefix, frame) { Object.assign(this, { up, parent, prefix, frame, failed: null }); }
  get stopped() { return !!this.failed || !!this.up?.stopped; }
}

export class FlowRun {
  /**
   * flow 已經 normalize 過。o：{ id, mode, source, data, chain, depth, up（上一層的執行）, due, only, real, resumeOf, record, open, seat }
   * record、open 有給就是接著之前的跑（見 restore）。
   */
  constructor(flow, o = {}) {
    this.flow = flow; this.id = o.id || newId('run'); this.mode = o.mode || 'live'; this.source = o.source || 'manual'; this.data = o.data || {};
    this.chain = o.chain || (flow.id ? [flow.id] : []); this.depth = o.depth || 0; this.up = o.up || null; this.due = o.due || null; this.only = o.only || null; this.real = !!o.real; this.forError = !!o.forError;
    this.seat = o.seat || free; this.outs = new Map(); this.busy = new Map(); this.doubt = new Set(); this.doors = new Map(); this.kids = new Set();
    this.memo = {}; this.allow = new Set(); this.batch = null; this.count = 0; this.halt = null; this.paused = false; this.waiters = new Set(); this.used = 0; this.stored = new Set();
    this.ctl = new AbortController(); this.slots = new Slots(flow.limits.maxParallelNodes); this.saved = !o.only && o.mode !== 'test';
    const nodes = Object.fromEntries(flow.nodes.filter((n) => !n.parent).map((n) => [n.id, { status: 'idle' }])), safe = secrets.redact(structuredClone(flow));
    this.record = signal({ id: this.id, flowId: flow.id || null, name: flow.title, version: flow.version, mode: this.mode, source: this.source, trigger: { type: flow.trigger.type, data: brief(this.data) }, status: 'queued', startedAt: nowISO(), endedAt: null, ms: 0, cost: 0, nodes, log: [], flow: safe, error: null, resumeOf: o.resumeOf || null, ...(this.due ? { due: this.due } : {}), ...(this.up ? { parentRun: this.up.id } : {}) });
  }

  // ---------- 紀錄 ----------
  get now() { return this.record.peek(); }
  stateOf(key) { return this.now.nodes[key]; }
  set(patch) { this.record.value = { ...this.now, ...patch }; this.save(); }
  patch(key, change) { this.set({ nodes: { ...this.now.nodes, [key]: drop({ ...this.now.nodes[key], ...change }) } }); }
  log(text, level = 'info', node = null) {
    const line = { at: nowISO(), level, node, text: secrets.redact(String(text ?? '')).slice(0, 4000) }, log = this.now.log;
    this.set({ log: log.length < MAX_LOG ? [...log, line] : [...log.slice(0, 50), ...log.slice(51), line] });   // 太長時保留開頭，拿掉中間最舊的
  }
  /** 存檔合併著做：正在存的時候又有新的，存完再存一次就好。迴圈跑很多輪時不要每一步都寫 */
  save() {
    if (!this.saved) return null; this.dirty = true;
    return (this.saving ||= (async () => { try { while (this.dirty) { this.dirty = false; await db.write('runs', [this.now]); if (Object.keys(this.now.nodes).length > 200 && !this.hurry) await new Promise((ok) => setTimeout(ok, 300)); } } catch (e) { console.error('執行紀錄沒有存成功', e); } finally { this.saving = null; this.onSaved?.(this.now); } })());
  }
  async flush() { this.hurry = true; try { await this.save(); if (this.dirty) await this.save(); } finally { this.hurry = false; } }
  keepOpen() { return this.saved && !isEnded(this.now) ? saveOpen(this.id, { tab: this.tab, flowId: this.flow.id || null, data: this.data, chain: this.chain, depth: this.depth, up: this.up?.id || null, due: this.due, used: this.watch?.used || this.used, memo: this.memo, allow: [...this.allow], batch: this.batch, paused: this.paused, forError: this.forError }) : Promise.resolve(); }
  /** 整條現在是什麼狀態：看正在進行的那幾步 */
  mood() {
    if (this.halt || isEnded(this.now)) return; const list = [...this.busy.values()].map((b) => b.mood), has = (s) => list.includes(s);
    const status = this.paused ? 'paused' : has('approval') || has('unknown') ? 'approval' : has('running') ? 'running' : has('retrying') ? 'retrying' : has('waiting') ? 'waiting' : 'running';
    if (status !== this.now.status) this.set({ status });
  }
  setStep(box, change) { if (change.status) box.mood = change.status; this.patch(box.key, change); this.mood(); }

  // ---------- 接著之前的跑 ----------
  /** 還原紀錄與中間結果。沒做完的重來；「對外、不能重做」而且已經開始的，先問你有沒有送出去 */
  restore({ record, open = {}, outs, states }) {
    const nodes = {}; let redo = false;
    for (const [key, s] of Object.entries(states || record.nodes)) {
      const node = this.flow.nodes.find((n) => n.id === parseKey(key).id), def = node && nodeType(node.type); if (!node) continue;
      const once = def && isOnce(def, s.input || node.params), sending = ['running', 'retrying'].includes(s.status), parked = ['waiting', 'approval'].includes(s.status);
      if (once && ((s.began && sending) || (s.acts && parked) || s.status === 'unknown' || (s.status === 'failed' && s.error?.unsure))) { this.doubt.add(key); nodes[key] = { ...s, status: 'idle', error: undefined }; continue; }
      const settled = s.status === 'done' || s.status === 'skipped' || (s.status === 'failed' && s.passed !== undefined && s.passed !== null);
      const over = key.split('.').slice(0, -1).some((_, i, l) => { const o = outs?.get(l.slice(0, i + 1).join('.')); return o && !o.hidden; });   // 迴圈這一輪已經整輪做完，不會再用到裡面的結果
      const out = outs?.get(key), lost = !over && s.status === 'done' && !def?.container && (!out || out.hidden) && s.output !== null && s.output !== undefined;
      if (settled && lost && def && def.level === 'read' && !once) redo = true;        // 讀取類的重讀一次最準，不必勉強用截短過的內容
      nodes[key] = settled && !(lost && def?.level === 'read' && !once) ? drop({ ...s }) : { status: 'idle' };
      if (nodes[key].status === 'done') this.outs.set(key, out && !out.hidden ? out.out : out?.out ?? s.output ?? null); else if (settled) this.outs.set(key, s.passed === 'error' ? { error: s.error } : null);
    }
    for (const n of this.flow.nodes) if (!n.parent) nodes[n.id] ||= { status: 'idle' };
    this.kept = outs; this.memo = open.memo || {}; this.allow = new Set(open.allow || []); this.batch = open.batch?.answer ? open.batch : null; this.used = open.used || 0; this.paused = !!open.paused;
    this.record.value = { ...this.now, startedAt: record.startedAt, cost: record.id === this.id ? record.cost || 0 : 0, log: record.id === this.id ? record.log : [], nodes: Object.fromEntries(Object.entries(nodes).map(([k, s]) => [k, drop(s)])) };
    return redo;
  }

  // ---------- 從頭到尾 ----------
  async go() {
    const limit = this.flow.limits.timeoutSeconds;
    this.watch = new Stopwatch(limit * 1000, () => this.stop('timed_out', new FlowError(`整條流程跑了 ${seconds(limit)}還沒做完，到了設定的上限，先停下來。`, 'timeout', { whole: true })), this.used);
    this.set({ status: this.paused ? 'paused' : 'running' }); await this.keepOpen();
    let error = null; try { await (this.only ? this.single() : this.layer(new Layer(null, null, '', null))); } catch (e) { error = e; }
    return this.finish(error);
  }
  /** 只試跑一步：不看前面有沒有做完，迴圈裡的這一筆由 frames 給 */
  single() {
    const node = this.flow.nodes.find((n) => n.id === this.only); let layer = new Layer(null, null, '', null);
    for (const f of this.frames || []) layer = new Layer(layer, f.id, '', f.frame);
    return this.step(layer, node, node.id);
  }
  /** 一層的主迴圈：看圖決定現在能開始哪幾步，有一步做完就再看一次 */
  async layer(layer) {
    const going = new Map(), BUSY = { status: 'running' };
    for (;;) {
      await this.open();
      if (!this.halt && !layer.stopped) {
        const { ready, skip } = plan(this.flow, layer.parent, (id) => (going.has(id) ? BUSY : this.stateOf(layer.prefix + id)));
        let moved = false;
        for (const s of skip) { this.outs.set(layer.prefix + s.id, null); this.patch(layer.prefix + s.id, { status: 'skipped', why: s.why }); moved = true; }
        for (const id of ready) { const node = this.flow.nodes.find((n) => n.id === id); going.set(id, this.step(layer, node, layer.prefix + id).catch((e) => { if (!layer.failed) this.failLayer(layer, e); }).finally(() => going.delete(id))); }
        if (moved) continue;
      }
      if (!going.size) break;
      await Promise.race(going.values());
    }
    if (layer.failed) throw layer.failed;
  }
  /** 這一層有一步失敗、不能往下：已經在做的讓它做完，還在等的先收起來（接著跑時會重新等） */
  failLayer(layer, error) {
    layer.failed = error;
    for (const box of this.busy.values()) if (!box.free && !box.def?.container && box.layer.stopped) box.ctl.abort(new FlowError('前面有一步沒有成功，先停在這裡。', 'stopped', { aside: true }));
  }
  /** 暫停中就停在這裡，直到繼續或要結束 */
  async open() { while (this.paused && !this.halt) await new Promise((ok) => this.waiters.add(ok)); }
  wake() { for (const f of this.waiters) f(); this.waiters.clear(); }
  pause() { if (this.paused || this.halt || isEnded(this.now)) return false; this.paused = true; this.log('你暫停了，正在做的這一步做完就停'); this.mood(); this.keepOpen(); for (const k of this.kids) k.pause(); return true; }
  resume() { if (!this.paused) return false; this.paused = false; this.log('繼續執行'); this.wake(); this.mood(); this.keepOpen(); for (const k of this.kids) k.resume(); return true; }
  /** 要結束整條：status 是最後的狀態。正在做的會收到停止訊號 */
  stop(status, error = null) { if (this.halt || isEnded(this.now)) return false; this.halt = { status, error }; this.ctl.abort(error || stopError()); this.wake(); for (const k of this.kids) k.stop('cancelled', stopError('上一層的流程停下來了')); return true; }

  // ---------- 一步 ----------
  async step(layer, node, key) {
    const def = nodeType(node.type), box = { key, node, def, layer, ctl: new AbortController(), parked: false, mood: 'running', counts: {}, startedAt: nowISO(), from: Date.now(), ids: [] };
    const both = anySignal(this.ctl.signal, box.ctl.signal); box.signal = both.signal; this.busy.set(key, box);
    try {
      if (++this.count > MAX_STEPS) throw new FlowError(`這次執行已經做了 ${MAX_STEPS} 步，先停下來。請檢查迴圈是不是跑太多次。`, 'limit');
      if (!def) throw new FlowError(`「${node.name}」需要的功能（${node.type}）沒有安裝，或是被關掉了。`, 'missing', { type: node.type });
      if (this.doubt.has(key) && (await this.askDoubt(box))) return await this.passStep(box, null, { assumed: true });
      if (def.container) return await this.passStep(box, await runContainer(this, box));
      await this.passStep(box, await this.work(box));
    } catch (e) { await this.failStep(box, e); } finally { this.letGo(box); box.free?.(); this.watching(); both.done(); this.busy.delete(key); this.mood(); }
  }
  /** 正在改資料：記好是誰改的之前，觸發器先不要判斷（見 origin.mjs）。停下來等你的時候要放手，不然別的流程都不會動 */
  hold(box) { box.changing = true; box.work ||= startWork(`${this.id}/${box.key}`, this.chain); }
  letGo(box) { box.work?.(); box.work = null; }
  /** 占一個位子，真的開始做事 */
  async sit(box) { if (box.free) return; await orStop(this.seat.take(this.signalOf(box)), box.signal); const t = this.slots.take(); try { box.free = await orStop(t, box.signal); } catch (e) { t.then((f) => f()); throw e; } box.parked = false; this.watching(); }
  signalOf(box) { return box?.signal || this.ctl.signal; }
  /** 計時器只在有步驟真的在做事時走；全部都在等的時候，把「同時跑幾條」的名額讓給別的流程 */
  watching() {
    const list = [...this.busy.values()].filter((b) => !b.def?.container), active = list.some((b) => !b.parked && b.free);
    if (active) this.watch?.start(); else this.watch?.stop();
    if (list.length && list.every((b) => b.parked)) this.seat.give();
  }
  /** 等的時候讓出位子；等完再排隊坐回來 */
  async park(box, state, wait) {
    const from = Date.now(); this.letGo(box); box.free?.(); box.free = null; box.parked = true; box.timer?.stop(); this.setStep(box, state); this.watching(); await this.flush();
    try { return await wait(); } finally {
      if (['approval', 'unknown'].includes(state.status)) box.idle = (box.idle || 0) + Date.now() - from;   // 等人回答的時間不算這一步花的
      if (!box.signal.aborted) { await this.open(); if (!box.signal.aborted) await this.sit(box); }
      box.parked = false; box.timer?.start(); if (box.changing && !box.signal.aborted) this.hold(box); if (!box.signal.aborted) this.setStep(box, { status: 'running', until: undefined, ask: undefined, why: undefined });
    }
  }
  scopeOf(layer) {
    const { date, time } = isoToZoned(nowISO(), this.flow.timezone || localTz()), path = []; for (let l = layer; l; l = l.up) path.unshift(l);
    const s = { ...this.base(), current_date: date, current_time: time.slice(0, 5), $now: nowISO() };
    for (const l of path) { for (const n of this.flow.nodes) if ((n.parent || null) === l.parent) s[n.id] = this.outs.get(l.prefix + n.id) ?? null; if (l.frame) { s[l.parent] = { ...l.frame }; s.item = l.frame.item ?? null; s.index = l.frame.index; } }
    return s;
  }
  base() {
    if (this.basis) return this.basis; const { flow } = this, main = {}, names = {}, quiet = settings.peek('remind.quiet', null);
    for (const n of flow.nodes) { const d = nodeType(n.type), outs = typeof d?.outputs === 'function' ? d.outputs(n.params || {}) : d?.outputs || []; if (outs[0]) main[n.id] = outs[0].id; names[n.id] = n.name; }
    return (this.basis = { trigger: this.data, vars: Object.fromEntries((flow.variables || []).map((v) => [v.name, v.value])), user: { preferred_language: wantsHans() ? 'zh-CN' : 'zh-TW', notification_channel: settings.peek('flow.notify', {})?.ok || 'app', quiet_hours: quiet?.on ? `${quiet.from}–${quiet.to}` : '', max_execution_cost: flow.limits.maxCostRainbowCoins }, user_timezone: flow.timezone || localTz(), workspace_id: 'main', execution_id: this.id, $main: main, $names: names });
  }
  /** 把欄位裡的變數換成真的值。迴圈裡面的步驟不能從外面直接拿，先說清楚 */
  fill(box, node = box.node, def = box.def) {
    const scope = this.scopeOf(box.layer);
    for (const ref of refsIn(node.params)) { const root = String(ref).split(/[.[]/)[0], n = this.flow.nodes.find((x) => x.id === root); if (n?.parent && !(root in scope)) throw new FlowError(`「${n.name}」在迴圈裡面，外面拿不到單獨一輪的結果。請改用 {{${n.parent}.results}}。`, 'expr', { ref }); }
    return { scope, params: resolveParams(node.params, def.fields || [], scope) };
  }

  /** 真的執行：確認 → 試一次 → 該重試就等一下再試 → 都不行才換備援 */
  async work(box) {
    const { node, def } = box, tries = 1 + Math.min(node.onError.retries || 0, this.flow.limits.maxRetries);
    await passPermission(this, box); await this.sit(box);
    for (let n = 1; ; n++) {
      try { return await this.attempt(box, node, def, n); } catch (e) {
        const err = readError(e), once = isOnce(def, box.params || node.params); if (box.signal.aborted) throw reasonOf(box.signal);
        if (box.sent && once && isUnsure(err)) throw { ...err, unsure: true };
        if (err.code === 'offline' && !once) { await this.waitOnline(box); n--; continue; }
        if (n < tries && canRetry(err)) { const wait = backoff(err, n, node.onError.waitSeconds ?? 5), at = Date.now() + wait * 1000; this.log(`${err.message.replace(/。$/, '')}，${seconds(Math.ceil(wait))}後重試（第 ${n} 次，最多 ${tries - 1} 次）`, 'warn', box.key); await this.park(box, { status: 'retrying', until: new Date(at).toISOString(), attempt: n, error: errorRecord(err) }, () => sleepUntil(at, box.signal)); continue; }
        if (node.onError.fallback?.type && err.code !== 'stopped' && err.code !== 'denied') return this.useSpare(box, err);
        throw err;
      }
    }
  }
  async waitOnline(box) {
    this.log('現在沒有網路，等連上之後再繼續', 'warn', box.key); const at = Date.now() + OFFLINE_WAIT;
    await this.park(box, { status: 'waiting', why: 'offline', until: undefined }, () => Promise.race([untilOnline(box.signal), sleepUntil(at, box.signal).then(() => { throw new FlowError('等了 12 小時還是沒有網路，先停下來。連上網路後可以從這一步接著跑。', 'offline', { late: true }); })]));
  }
  async attempt(box, node, def, n) {
    const { scope, params } = this.fill(box, node, def); box.params = params; box.counts = {};
    passBudget(this, node, params); if (await passBatch(this, box, def, params)) return this.previewOf(box, node, def, params, scope);
    const once = isOnce(def, params), changing = def.level && def.level !== 'read'; if (once) passEmergency();
    if (once && globalThis.navigator?.onLine === false) await this.waitOnline(box);        // 還沒送出去之前先等網路，就不會卡在「到底有沒有送到」
    this.setStep(box, { status: 'running', startedAt: box.startedAt, tries: n, input: brief(params), began: once || undefined, error: undefined, until: undefined, progress: undefined }); if (once) await this.flush();
    if (changing) this.hold(box); const secs = Number(node.timeoutSeconds) || 0, ctl = new AbortController(), both = anySignal(box.signal, ctl.signal), was = box.signal;
    box.signal = both.signal; box.timer = new Stopwatch(secs * 1000, () => ctl.abort(new FlowError(`等了 ${seconds(secs)}還沒有做完，先停下來了。`, 'timeout'))); box.timer.start(); box.sent = true;
    try { return (await orStop(Promise.resolve(def.run(makeCtx(this, box, node, params, scope))), box.signal)) ?? {}; } catch (e) { throw ctl.signal.aborted && !was.aborted ? reasonOf(ctl.signal) : e; } finally { box.timer.stop(); box.timer = null; both.done(); box.signal = was; }
  }
  async previewOf(box, node, def, params, scope) {
    let text; try { text = previewWords(await def.preview?.(makeCtx(this, box, node, params, scope)), { title: nameOfId }); } catch (e) { text = `內容要等真的執行才知道（${readError(e).message}）`; }
    return { $draft: true, preview: text || `會執行「${def.name}」${def.summary ? `：${def.summary(params, { flow: this.flow })}` : ''}` };
  }
  /** 備援：換另一個節點做同一件事，結果用原本的名字交出去 */
  async useSpare(box, err) {
    const { type, params } = box.node.onError.fallback, def = nodeType(type); if (!def) throw err;
    this.log(`「${box.node.name}」沒有成功（${err.message.replace(/。$/, '')}），改用備援的「${def.name}」`, 'warn', box.key);
    const spare = { ...box.node, type, params: params || {} }, out = await this.attempt(box, spare, def, (this.stateOf(box.key)?.tries || 1) + 1), mainOf = (d, p) => (typeof d.outputs === 'function' ? d.outputs(p) : d.outputs || [])[0]?.id;
    const from = mainOf(def, spare.params), to = mainOf(box.def, box.node.params); box.spare = def.name;
    return to && from && out[to] === undefined ? { ...out, [to]: out[from] } : out;
  }

  // ---------- 一步的結果 ----------
  async passStep(box, raw, more = {}) {
    const { $port, $undo, $stop, $cost, ...out } = raw || {}, { key, node } = box, ids = [].concat(out.undoIds || [], $undo || [], out.undoId || [], box.ids).filter(Boolean);
    if ($cost) this.spend($cost, box);
    if (ids.length) { const touched = await noteChanges(this.id, key, node.name, ids); markOrigin([...ids, ...touched], this.chain); }
    const output = raw ? out : null; this.outs.set(key, output); if (this.mode === 'live') await written();   // 改動先真的寫進去才算做完，不然這時候關掉分頁，紀錄說做了、東西卻不見
    await this.keepOut(key, output); delete this.memo[key];
    this.patch(key, { status: 'done', startedAt: box.startedAt, ms: Date.now() - box.from - (box.idle || 0), output: brief(output), port: realPort(node, $port || 'out') || $port || 'out', undoId: ids.at(-1), error: undefined, until: undefined, progress: undefined, began: undefined, attempt: undefined, ask: undefined, why: undefined, ...(box.spare ? { spare: box.spare } : {}), ...more });
    if (box.def && isOnce(box.def, box.params || node.params)) await this.flush();
    if ($stop) this.stop($stop, $stop === 'failed' ? new FlowError(out.message || '流程設定在這裡停下來，並算作失敗。', 'ended') : null, (this.ending = { key, message: out.message }));
  }
  async failStep(box, e) {
    const { key, node, layer } = box, err = readError(e), begun = !!box.sent && isOnce(box.def || {}, box.params || node.params || {}), base = { startedAt: box.startedAt, ms: Date.now() - box.from - (box.idle || 0), until: undefined, ask: undefined, progress: undefined, attempt: undefined, why: undefined };
    if (box.ids.length) markOrigin([...box.ids, ...(await noteChanges(this.id, key, node.name, box.ids))], this.chain);
    if (!this.halt && (e?.aside || (layer.stopped && err.code === 'stopped'))) return this.patch(key, box.acts ? { ...base, status: 'failed', error: { code: 'stopped', message: '做到一半停下來了，不確定做到哪裡。', unsure: true } } : { ...base, status: 'idle', startedAt: undefined, ms: undefined });
    if (this.halt) {
      const whole = this.halt.error?.whole; if (whole) this.halt.key ||= key;
      if (!box.sent && !whole) return this.patch(key, { ...base, status: 'idle', startedAt: undefined, ms: undefined });
      if (this.ending && !(begun && !box.parked)) return this.patch(key, { ...base, status: 'skipped', why: 'ended' });
      return this.patch(key, { ...base, status: 'failed', error: begun && !box.parked ? { code: whole ? 'timeout' : 'stopped', message: '停下來的時候正在送出，不確定對方有沒有收到。', unsure: true } : { code: whole ? 'timeout' : 'stopped', message: whole ? '時間到了，這一步還沒做完。' : '停下來的時候還沒做完。' } });
    }
    const error = errorRecord(err); if (e?.unsure) error.unsure = true; if (!err.key || err.key === key) this.log(err.message, 'error', key);
    const state = { ...base, status: 'failed', error, began: undefined }, wired = this.flow.nodes.some((n) => (n.dependsOn || []).some((d) => { const p = parseDep(d); return p.id === node.id && p.port === 'error'; }));
    this.firstError ||= { node: err.key || key, message: err.message, code: err.code };
    if (node.onError.mode === 'branch' || wired) { this.outs.set(key, { error }); await this.keepOut(key, { error }); return this.patch(key, { ...state, passed: 'error' }); }
    if (node.onError.mode === 'skip') { this.outs.set(key, null); this.log(`「${node.name}」設定成出錯就略過，繼續往下`, 'warn', key); return this.patch(key, { ...state, passed: portsOf(node)[0].id }); }
    this.patch(key, state); if (this.flow.errorPolicy === 'continue') return;
    throw { ...err, key: err.key || key };
  }
  keepOut(key, value) { if (!this.saved) return Promise.resolve(); this.stored.add(key); return saveOut(this.id, key, value); }
  /** 一輪迴圈做完，裡面每一步的完整輸出就不用留了 */
  forget(prefix) {
    for (const k of this.outs.keys()) if (k.startsWith(prefix)) this.outs.delete(k); for (const k of Object.keys(this.memo)) if (k.startsWith(prefix)) delete this.memo[k];
    const old = [...this.stored].filter((k) => k.startsWith(prefix)); old.forEach((k) => this.stored.delete(k)); if (old.length) dropOut(this.id, old).catch(() => {});
  }
  /** 記虹幣：這一步、這次執行、上一層、日帳 */
  spend(coins, box, booked = false) {
    const n = Math.max(0, Math.round(Number(coins) || 0)); if (!n) return;
    this.set({ cost: this.now.cost + n }); if (box) this.patch(box.key, { cost: (this.stateOf(box.key)?.cost || 0) + n });
    if (!booked && this.flow.id) addSpent(this.flow.id, n); this.up?.spend(n, this.upBox, true);
  }
  async askDoubt(box) {
    if (this.sure !== undefined) { this.doubt.delete(box.key); return this.sure; }
    this.log(`上次在「${box.node.name}」中斷了，不確定有沒有送出去，等你確認`, 'warn', box.key);
    // 門先開好再把狀態亮出來：一看到「不確定」就回答的，答案才不會落空
    const door = orStop(new Promise((ok) => this.doors.set(box.key, ok)), box.signal); door.catch(() => {});
    const answer = await this.park(box, { status: 'unknown', error: { code: 'unknown', message: '上次執行到這裡中斷了，不確定對方有沒有收到。' } }, () => door).finally(() => this.doors.delete(box.key));
    this.doubt.delete(box.key); this.log(answer.sent ? '你確認已經送出，接著往下做' : '你確認沒有送出，重新做一次', 'info', box.key); return answer.sent;
  }

  // ---------- 問你、等待：都會記住，重新整理之後不會再問一次、也不會重新計時 ----------
  /** 這一步第幾次問、第幾次等：重跑到同一個地方時，拿回上次的結果 */
  memoOf(box, slot) {
    const n = (box.counts[slot] = (box.counts[slot] || 0) + 1), name = slot + n, all = () => (this.memo[box.key] ||= {});
    return { get: () => this.memo[box.key]?.[name], set: (v) => { all()[name] = v; return this.keepOpen(); } };
  }
  /** 停下來問你。同一步一次只問一件事 → { ok, value, note, timedOut } */
  async ask(box, ask, slot = 'own') {
    const before = box.asking; let release; box.asking = new Promise((ok) => { release = ok; }); await before;
    try {
      const memo = this.memoOf(box, slot), old = memo.get(), mine = ask.value ?? ask.show; if (old?.answer) return old.answer.same ? { ...old.answer, value: mine } : old.answer;
      const until = old?.until || ask.until || (Number(ask.timeoutMinutes) > 0 ? new Date(Date.now() + ask.timeoutMinutes * 60000).toISOString() : null), shown = secrets.redact(plain({ ...ask, until: undefined })); await memo.set({ until });
      // 門先開好再把「等你確認」亮出來：park 亮了狀態之後還要等存檔，那一小段時間裡按下去的答案以前會落空，整條就一直等
      const door = this.door(box, until); door.catch(() => {});
      const answer = await this.park(box, { status: 'approval', ask: shown, until: until || undefined }, () => door), same = JSON.stringify(answer.value) === JSON.stringify(shown.value ?? shown.show);
      await memo.set({ until, answer: { ...answer, ...(same ? { value: undefined, same } : {}) } }); if (answer.note) this.log(`你留了一句話：${answer.note}`, 'info', box.key);
      return same ? { ...answer, value: mine } : answer;
    } finally { release(); }
  }
  /** 等 approve() 從外面把答案送進來；有期限的時間到了就當作沒有回覆 */
  door(box, until) {
    const answer = new Promise((ok) => this.doors.set(box.key, ok)), stop = new AbortController(), late = until ? sleepUntil(Date.parse(until), stop.signal).then(() => ({ ok: false, timedOut: true }), () => new Promise(() => {})) : null;
    return orStop(late ? Promise.race([answer, late]) : answer, box.signal).finally(() => { stop.abort(); this.doors.delete(box.key); });
  }
  answer(key, a) { const open = this.doors.get(key); if (!open) return false; this.doors.delete(key); open(a); return true; }
  waitFor(box, o) { return waitFor(this, box, o); }
  runSub(box, flowId, data, o) { return runSub(this, box, flowId, data, o); }

  // ---------- 收尾 ----------
  async finish(error) {
    this.watch.stop(); const { halt } = this, failed = Object.values(this.now.nodes).filter((s) => s.status === 'failed'); let status, problem = null;
    if (halt) { status = halt.status; if (halt.error && status !== 'cancelled') problem = { node: this.ending?.key || halt.key || null, message: halt.error.message, code: halt.error.code }; }
    else if (error) { const err = readError(error); status = 'failed'; problem = { node: error.key || null, message: err.message, code: err.code }; }
    else { status = failed.length ? 'partial' : 'completed'; if (failed.length) problem = this.firstError || null; }
    if (this.flow.errorPolicy === 'rollback' && this.mode === 'live' && (status === 'failed' || status === 'timed_out') && (await this.undoAll())) status = 'rolled_back';
    const say = { rolled_back: '沒有完成，改過的東西已經還原', completed: this.ending?.message || '全部完成', partial: '做完了，但有幾步沒有成功', failed: '沒有完成', cancelled: this.ending?.message || halt?.error?.message || '已經停止', timed_out: problem?.message }[status]; if (say) this.log(say, status === 'completed' ? 'info' : status === 'cancelled' ? 'info' : 'warn');
    this.set({ status, error: problem, endedAt: nowISO(), ms: Math.round(this.watch.used) }); this.seat.give(); await this.flush(); await dropOpen(this.id);
    return this.now;
  }
  /** 出錯就全部還原（流程設定的 rollback）。還原不了的、你後來改過的照實寫進紀錄 */
  async undoAll() {
    await this.flush(); const { undone, kept, keys } = await undoRun(this.now), nodes = { ...this.now.nodes }; for (const k of keys) nodes[k] = { ...nodes[k], undone: true }; this.set({ nodes });
    if (undone) this.log(`照設定還原了 ${undone} 個變更`); for (const text of kept) this.log(text, 'warn'); await written(); return undone > 0;
  }
}
