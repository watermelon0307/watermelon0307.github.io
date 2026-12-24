// 一次執行。誰可以開始由 graph.mjs 的 plan 決定；這裡負責排隊、重試、逾時、暫停、確認、迴圈、費用與紀錄。
//
// 一個步驟的狀態存在 run.nodes[key]，迴圈裡的 key 是 'loop1[2].summary'。已經 done 的不會再跑，
// 所以「從失敗的地方接著跑」「關掉分頁再打開」都只是把上次的狀態放回來再走一次 plan。
import { signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { runTool, permFor, tools } from '../../core/registry.mjs';
import { secrets } from '../../core/secrets.mjs';
import { nowISO, today, hm, localTz } from '../../core/time.mjs';
import { parseDep, permOf, isContainer } from '../model.mjs';
import { nodeType, portsOf, realPort } from '../registry.mjs';
import { resolveParams } from '../expr.mjs';
import { saveRun, slimRun } from '../runs.mjs';
import { addSpent, limitsLeft } from '../cost.mjs';
import { keepUndo, undoWrite } from '../nodes/util.mjs';
import { permInfo } from '../nodes/perms.mjs';
import { plan, lastNodes, SETTLED } from './graph.mjs';
import { listen, tell } from './bus.mjs';

export const END = ['completed', 'partial', 'failed', 'cancelled', 'timed_out', 'rolled_back'], ended = (r) => END.includes(r?.status);
const MAX_STEPS = 3000;
// 再試一次也一樣的錯：要人去改設定、補權限、換內容
const FINAL = new Set(['permission', 'input', 'empty', 'notfound', 'denied', 'setup', 'auth', 'forbidden', 'missing', 'unsupported', 'format', 'bad', 'budget', 'quota', 'none', 'limit', 'code', 'subflow', 'approval_timeout', 'cors', 'url', 'refusal', 'model']);
export const outputsOf = (n) => { const d = nodeType(n.type); return (typeof d?.outputs === 'function' ? d.outputs(n.params || {}) : d?.outputs) || []; };
const err = (message, code, more) => Object.assign(new Error(message), { code, ...more });
const aborted = () => Object.assign(new Error('已停止'), { name: 'AbortError', code: 'abort' });
const clean = (e) => ({ message: secrets.redact(e?.message || '出了點狀況'), code: e?.code || (e?.name === 'ExprError' ? 'expr' : 'error'), status: e?.status || 0, ...(e?.steps?.length ? { steps: e.steps } : {}), ...(e?.field ? { field: e.field } : {}), ...(e?.detail ? { detail: secrets.redact(String(e.detail)).slice(0, 400) } : {}), ...(e?.line ? { line: e.line } : {}) });
/** 允許過的權限有沒有包含這一項。對象是變數時存成 *，代表任何對象 */
export const isGranted = (granted, perm) => { const s = String(perm), i = s.indexOf(':'); return granted.includes(s) || (i > 0 && granted.includes(s.slice(0, i) + ':*')); };

export class Runner {
  /** record 是完整的執行紀錄（新的，或要接著跑的） */
  constructor(record, { sub, depth = 0, only = null, onEnd } = {}) {
    this.flow = record.flow; this.run = signal(record); this.sub = sub; this.depth = depth; this.only = only; this.onEnd = onEnd;
    this.ctl = new AbortController(); this.doors = new Map(); this.active = 0; this.slots = []; this.count = 0; this.busyMs = 0; this.agreed = false; this.halt = null; this.wake = null; this.paused = false; this.bodyFailed = 0;
    this.done = new Promise((ok) => { this.finish = ok; });
  }
  get id() { return this.run.peek().id; }

  // ---------- 狀態與紀錄 ----------
  set(patch) { this.run.value = { ...this.run.peek(), ...patch }; this.save(); }
  state(key) { return this.run.peek().nodes[key]; }
  step(key, patch) { const r = this.run.peek(); this.run.value = { ...r, nodes: { ...r.nodes, [key]: { ...r.nodes[key], ...patch } } }; this.derive(); }
  log(text, level = 'info', node = null) { const l = this.run.peek().log; if (l.length < 1000) this.set({ log: [...l, { at: nowISO(), level, node, text: secrets.redact(String(text)).slice(0, 1000) }] }); }
  // 整體狀態由每一步推出來：有在動的就是執行中，都在等的才說在等
  derive() {
    if (ended(this.run.peek())) return; const by = Object.values(this.run.peek().nodes).map((n) => n.status), has = (s) => by.includes(s);
    const working = Object.entries(this.run.peek().nodes).some(([k, n]) => n.status === 'running' && !this.holds?.has(k)); this.set({ status: this.paused ? 'paused' : has('approval') ? 'approval' : has('retrying') ? 'retrying' : working ? 'running' : has('waiting') ? 'waiting' : 'running' });
  }
  save(now) {
    const send = () => { this.timer = 0; const s = slimRun(this.run.peek()); tell({ t: 'run', run: s }); return this.run.peek().mode === 'test' ? null : saveRun(s); };
    if (now) { clearTimeout(this.timer); this.timer = 0; return Promise.resolve(send()).catch((e) => console.warn('執行紀錄沒有存成功', e)); }
    this.timer ||= setTimeout(() => Promise.resolve(send()).catch((e) => console.warn('執行紀錄沒有存成功', e)), 300);
  }

  // ---------- 開始 ----------
  async start() {
    const f = this.flow, r = this.run.peek(); this.t0 = performance.now(); this.holds = new Set(); this.set({ status: 'running', startedAt: r.startedAt || nowISO() });
    const base = this.scope = { trigger: r.trigger.data, vars: { ...Object.fromEntries((f.variables || []).map((v) => [v.name, v.value])), ...r.vars }, user: { preferred_language: 'zh-TW', notification_channel: settings.peek('flow.notify', 'app'), quiet_hours: quietText(), max_execution_cost: f.limits.maxCostRainbowCoins }, current_date: today(), current_time: hm(), user_timezone: f.timezone || localTz(), workspace_id: 'main', execution_id: r.id, $main: {} };
    for (const n of f.nodes) { base.$main[n.id] = outputsOf(n)[0]?.id; base[n.id] = n.parent ? null : r.nodes[n.id]?.output ?? null; }
    if (r.outputs) for (const [id, v] of Object.entries(r.outputs)) base[id] = v;
    this.clock = setInterval(() => this.tick(), 1000);
    let status = 'completed', error = null;
    try {
      if (this.only) { const n = f.nodes.find((x) => x.id === this.only); await this.runNode(n, n.id, { ...base, ...this.onlyScope }); const s = this.state(n.id); if (s.status === 'failed') { status = 'failed'; error = { node: n.id, ...s.error }; } }
      else { await this.frame(null, '', base); const h = this.halt; if (h?.status) { status = h.status; error = h.error || null; } else { const all = Object.values(this.run.peek().nodes); if (all.some((n) => n.status === 'failed') || this.bodyFailed) status = 'partial'; } }
    } catch (e) { if (this.halt) { status = this.halt.status; error = this.halt.error || null; } else { status = e.name === 'AbortError' ? 'cancelled' : 'failed'; error = status === 'failed' ? { node: null, ...clean(e) } : null; } }
    clearInterval(this.clock); await this.end(status, error); this.finish(this.run.peek()); return this.run.peek();
  }
  async end(status, error) {
    const left = this.run.peek().nodes, nodes = Object.fromEntries(Object.entries(left).map(([k, n]) => [k, ['running', 'retrying', 'waiting', 'approval'].includes(n.status) ? { ...n, status: n.sending ? 'unknown' : 'idle', progress: undefined, ask: undefined, until: undefined } : n]));
    this.run.value = { ...this.run.peek(), nodes };
    if (status === 'failed' && this.flow.errorPolicy === 'rollback' && this.run.peek().mode === 'live') { const r = await this.rollback(); this.log(`已經把改過的 ${r.undone} 處改回去${r.kept.length ? `；收不回來的有：${r.kept.join('、')}` : ''}`, 'warn'); if (!r.kept.length) status = 'rolled_back'; }
    this.set({ status, error, endedAt: nowISO(), ms: Math.round(performance.now() - this.t0) + (this.before || 0) }); await this.save(true); await this.onEnd?.(this.run.peek());
  }
  // 等你確認、等時間的時候不算進時間上限
  tick() {
    const n = Object.entries(this.run.peek().nodes).filter(([k, x]) => (x.status === 'running' || x.status === 'retrying') && !this.holds.has(k)).length; if (!n || this.paused) return; this.busyMs += 1000;
    if (this.busyMs > this.flow.limits.timeoutSeconds * 1000) this.stop('timed_out', { node: Object.keys(this.run.peek().nodes).find((k) => this.state(k).status === 'running') || null, message: `執行超過 ${this.flow.limits.timeoutSeconds} 秒的上限，先停下來。`, code: 'timeout' });
  }
  stop(status, error = null) { if (this.halt || ended(this.run.peek())) return; this.halt = { status, error }; this.ctl.abort(); for (const d of this.doors.values()) d({ ok: false, stopped: true }); this.wake?.(); }
  pause() { if (ended(this.run.peek()) || this.paused) return false; this.paused = true; this.gate = new Promise((ok) => { this.open = ok; }); this.log('你按了暫停；正在做的那一步做完就停。'); this.derive(); return true; }
  resume() { if (!this.paused) return false; this.paused = false; this.open?.(); this.log('接著執行。'); this.derive(); return true; }
  answer(key, a) { const d = this.doors.get(key); if (!d) return false; this.doors.delete(key); d(a); return true; }

  // ---------- 一層（最外層或迴圈的一輪）----------
  frame(parent, prefix, scope) {
    const f = this.flow, st = (id) => this.state(prefix + id), going = new Set(); let fails = 0;
    return new Promise((ok, no) => {
      const next = () => {
        if (this.ctl.signal.aborted) { if (!going.size) no(aborted()); return; }
        const p = plan(f, parent, st);
        for (const s of p.skip) this.step(prefix + s.id, { status: 'skipped', why: s.why });
        if (p.skip.length) return next();
        for (const id of p.ready) {
          if (going.has(id)) continue; going.add(id); const n = f.nodes.find((x) => x.id === id), key = prefix + id;
          this.runNode(n, key, scope).then((good) => { going.delete(id); if (!good) { fails++; if (this.state(key).passed === null && f.errorPolicy !== 'continue') { if (parent) { if (!going.size) ok({ fails, broken: key }); else this.waitAll(going, () => ok({ fails, broken: key })); return; } const e = this.state(key).error; this.stop('failed', { node: key, ...e }); } } next(); }, (e) => { going.delete(id); if (this.halt) { if (!going.size) no(e); else next(); } else no(e); });
        }
        if (!going.size) ok({ fails });
      };
      next();
    });
  }
  waitAll(going, fn) { const t = setInterval(() => { if (!going.size || this.ctl.signal.aborted) { clearInterval(t); fn(); } }, 50); }

  // ---------- 一個步驟 ----------
  async room(free) { if (free) return () => {}; if (this.active >= this.flow.limits.maxParallelNodes) await new Promise((ok) => this.slots.push(ok)); else this.active++; let used = true; return () => { if (!used) return; used = false; const n = this.slots.shift(); if (n) n(); else this.active--; }; }
  /** 回傳 true＝成功；false＝失敗但已經記好了（passed 說明後面怎麼走） */
  async runNode(n, key, scope) {
    const def = nodeType(n.type), big = !!def && (isContainer(n) || def.pause || n.type === 'logic.wait' || n.type === 'logic.subflow'), leave = await this.room(big); if (big) this.holds.add(key);
    try {
      if (this.paused) { await Promise.race([this.gate, new Promise((ok) => this.ctl.signal.addEventListener('abort', ok, { once: true }))]); } if (this.ctl.signal.aborted) throw aborted(); if (++this.count > MAX_STEPS) throw err(`這次已經做了 ${MAX_STEPS} 步，可能停不下來，先停住。`, 'budget');
      const max = def && onceOf(def, n.params) ? 0 : Math.min(n.onError.retries || 0, this.flow.limits.maxRetries); let e;
      for (let i = 0; i <= max; i++) {
        try { await this.attempt(n, def, key, scope, i + 1); return true; } catch (x) { if (x.name === 'AbortError' && this.ctl.signal.aborted) throw x; e = x; }
        if (FINAL.has(e.code) || i === max) break; const wait = Math.min(600, (e.retryAfter || (n.onError.waitSeconds || 5) * 2 ** i)); this.step(key, { status: 'retrying', error: clean(e) }); this.log(`沒有成功：${e.message}。${wait} 秒後再試第 ${i + 2} 次。`, 'warn', key); await this.sleep(wait * 1000);
      }
      const fb = n.onError.fallback; if (fb?.type && nodeType(fb.type) && !['permission', 'budget'].includes(e.code)) { this.log(`沒有成功：${e.message}。改用備用的作法。`, 'warn', key); try { await this.attempt({ ...n, type: fb.type, params: fb.params || {} }, nodeType(fb.type), key, scope, max + 2); return true; } catch (x) { if (this.ctl.signal.aborted) throw x; e = x; } }
      const mode = n.onError.mode, passed = mode === 'skip' ? portsOf(n)[0].id : mode === 'branch' ? 'error' : null; this.step(key, { status: this.state(key).sending && ['timeout', 'net', 'offline', 'unreachable', 'abort'].includes(e.code) ? 'unknown' : 'failed', error: clean(e), passed, sending: undefined, progress: undefined, ms: Math.round(performance.now() - (this.began?.get(key) || performance.now())) });
      if (this.state(key).status === 'unknown') { this.step(key, { status: 'failed', unknown: true }); this.log('送出去之後沒有收到結果，不確定有沒有成功。先看過對方那邊，再決定要不要重做。', 'error', key); } this.log(e.message, 'error', key); scope[n.id] = null; return false;
    } finally { leave(); this.holds.delete(key); }
  }
  sleep(ms) { return new Promise((ok, no) => { const end = Date.now() + ms, stop = () => { clearTimeout(t); no(aborted()); }; let t; const go = () => { const left = end - Date.now(); if (left <= 0) { this.ctl.signal.removeEventListener('abort', stop); ok(); } else t = setTimeout(go, Math.min(left, 60000)); }; if (this.ctl.signal.aborted) return no(aborted()); this.ctl.signal.addEventListener('abort', stop, { once: true }); go(); }); }

  async attempt(n, def, key, scope, tries) {
    const f = this.flow, mode = this.run.peek().mode, live = mode === 'live'; (this.began ||= new Map()).set(key, performance.now());
    if (!def) throw err(`這個步驟（${n.type}）需要的功能沒有安裝或被關掉了。`, 'missing');
    this.step(key, { status: 'running', startedAt: nowISO(), tries, error: undefined, passed: undefined, unknown: undefined, output: undefined, input: undefined, port: undefined });
    const params = resolveParams(n.params, def.fields, scope), miss = (def.fields || []).find((x) => x.required && (!x.when || x.when(params)) && (params[x.id] === null || params[x.id] === undefined || (typeof params[x.id] === 'string' && !params[x.id].trim()) || (Array.isArray(params[x.id]) && !params[x.id].length && x.type !== 'list')));
    if (miss) throw err(n.params?.[miss.id] ? `「${miss.label}」用到的內容是空的，前面的步驟沒有給。` : `還沒填「${miss.label}」。`, 'input', { field: miss.id });
    this.step(key, { input: slimInput(params) });
    const lack = permOf({ ...n, params }).filter((p) => !isGranted(f.granted, p)); if (lack.length && mode !== 'draft' && !this.free) throw err(`這一步需要你先允許：${lack.map((p) => permInfo(p).name).join('、')}`, 'permission', { perms: lack });
    const changes = def.level !== 'read', ctx = this.context(n, def, key, params, scope);
    if (changes && (mode === 'draft' || (mode === 'test' && !this.real))) { const text = await Promise.resolve(def.preview?.(ctx)).catch((e) => `還看不出會做什麼：${e.message}`); return this.settle(n, key, scope, { ...Object.fromEntries(outputsOf(n).map((o) => [o.id, structuredClone(o.sample ?? null)])), $draft: true, $preview: text || `會執行「${n.name}」` }); }
    if (changes && live && f.executionMode === 'approval' && (!this.agreed || def.always)) await this.consent(n, def, key, ctx, scope);
    if (this.ctl.signal.aborted) throw aborted();
    if (onceOf(def, params)) this.step(key, { sending: true });
    const secs = this.holds.has(key) ? 0 : n.timeoutSeconds || f.limits.timeoutSeconds, cut = new AbortController(), end = () => cut.abort(); this.ctl.signal.addEventListener('abort', end, { once: true }); ctx.signal = cut.signal; let timer, out;
    try { out = await Promise.race([Promise.resolve(def.run(ctx)), new Promise((_, no) => { if (secs) timer = setTimeout(() => { no(err(`這一步超過 ${secs} 秒還沒做完。`, 'timeout')); cut.abort(); }, secs * 1000); this.ctl.signal.addEventListener('abort', () => no(aborted()), { once: true }); })]); } finally { clearTimeout(timer); this.ctl.signal.removeEventListener('abort', end); }
    this.settle(n, key, scope, out || {});
  }
  settle(n, key, scope, out) {
    const { $port, $undo, $draft, $preview, ...output } = out, port = realPort(n, $port || 'out') || portsOf(n)[0].id; scope[n.id] = output;
    this.step(key, { status: 'done', output, port, ms: Math.round(performance.now() - (this.began.get(key) || 0)), undoId: $undo || null, sending: undefined, progress: undefined, ask: undefined, until: undefined, ...($draft ? { draft: true, preview: $preview } : {}) });
  }

  // 「確認後執行」：動手之前，把後面會改東西的步驟一次列給你看
  async consent(n, def, key, ctx, scope) {
    if (this.asking && !def.always) { await this.asking; if (this.agreed) return; throw aborted(); }
    const first = !this.agreed, one = async (x, d, c) => { try { return (await d.preview?.(c)) || `會執行「${x.name}」`; } catch { return `會執行「${x.name}」，內容要等前面做完才知道。`; } };
    const job = (async () => {
      const list = [{ id: n.id, name: n.name, icon: def.icon, text: await one(n, def, ctx) }];
      if (first) for (const x of this.flow.nodes) { const d = nodeType(x.type); if (x.id === n.id || x.off || !d || d.level === 'read' || this.state(x.id) && SETTLED.has(this.state(x.id).status)) continue; const ready = x.dependsOn.every((dep) => this.state(parseDep(dep).id)?.status === 'done'); let text = `會執行「${x.name}」，內容要等前面做完才知道。`; if (ready && !x.parent) { try { const params = resolveParams(x.params, d.fields, scope); text = await one(x, d, { ...this.context(x, d, x.id, params, scope) }); } catch { /* 內容還沒齊 */ } } list.push({ id: x.id, name: x.name, icon: d.icon, text, always: !!d.always }); }
      const r = await ctx.approve({ kind: 'plan', title: first ? `「${this.flow.title}」要開始動手了` : n.name, list }); if (!r.ok) { this.stop('cancelled'); throw aborted(); } this.agreed = true;
    })();
    this.asking = job.catch(() => {}); try { await job; } finally { this.asking = null; }
  }

  // ---------- 給步驟用的東西 ----------
  context(n, def, key, params, scope) {
    const me = this, f = this.flow, index = scope.index, item = scope.item;
    const spend = (coins, own) => { if (!(coins > 0)) return; me.step(key, { cost: (me.state(key).cost || 0) + coins }); me.set({ cost: me.run.peek().cost + coins }); addSpent(f.id || 'draft', coins); void own; };
    const allow = (max) => { const left = limitsLeft(f), used = me.run.peek().cost, mine = me.state(key).cost || 0; if (used >= f.limits.maxCostRainbowCoins) throw err(`這次已經花了 ${used} 虹幣，到了單次上限。`, 'budget'); if (max > 0 && mine >= max) throw err(`這一步已經花了 ${mine} 虹幣，到了你訂的上限。`, 'budget'); if (left.day <= 0) throw err('今天的虹幣上限已經用完，明天再繼續，或到「費用與預算」調高。', 'budget'); if (left.month <= 0) throw err('這個月的虹幣上限已經用完，可以到「費用與預算」調高。', 'budget'); };
    const model = async (id) => { if (!id) return undefined; const { providers, usable } = await import('../../ai/providers.mjs'), p = providers().find((x) => x.id === id); if (!usable(p)) { me.log(`${p ? `「${p.name}」現在不能用` : '指定的模型已經不在了'}，改用別的。`, 'warn', key); return undefined; } return p; };
    const ctx = {
      params, node: n, key, flow: f, run: this.run.peek(), item, index, signal: this.ctl.signal, mode: this.run.peek().mode, scope,
      log: (t, l) => me.log(t, l, key), progress: (p) => me.step(key, { progress: Math.max(0, Math.min(1, p)) }),
      before: () => { const out = [], seen = new Set(), go = (x) => { for (const dep of x.dependsOn) { const { id } = parseDep(dep), s = f.nodes.find((k) => k.id === id); if (!s || seen.has(id)) continue; seen.add(id); if (s.off || ['logic.if', 'logic.switch'].includes(s.type)) { go(s); continue; } const o = scope[id]; if (o === null || o === undefined) continue; out.push({ id, name: s.name, output: o, value: o[scope.$main[id]] ?? null }); } }; go(n); if (!out.length && n.parent) out.push({ id: 'item', name: '這一筆', output: item, value: item }); return out; },
      failure: () => { const pre = key.slice(0, key.length - n.id.length); for (const dep of n.dependsOn) { const { id } = parseDep(dep), s = me.state(pre + id); if (s?.status === 'failed') return { ...s.error, name: f.nodes.find((x) => x.id === id)?.name }; } return null; },
      fill: (text, host) => secrets.fill(text, host), stop: (status, message) => { if (message) me.log(message, 'info', key); queueMicrotask(() => setTimeout(() => me.stop(status, status === 'failed' ? { node: key, message: message || '流程自己停下來了。', code: 'stopped' } : null), 0)); },
      rollback: () => me.rollback(),
      tool: async (name, args) => {
        const t = tools.get(name), perm = 'tool.' + name; if (!t) throw err(`「${name}」這個工具沒有安裝或被關掉了。`, 'missing'); if (!me.free && !isGranted(f.granted, perm)) throw err(`這條流程還沒有允許使用「${t.title}」。`, 'permission', { perms: [perm] }); if (permFor(t, { source: 'flow' }) === 'deny') throw err(`你在權限設定裡關掉了「${t.title}」。`, 'denied');
        const seen = [], off = store.on((e) => { if (e.type === 'change') seen.push(e); }); let r; try { r = await runTool(name, args, { source: 'flow', who: f.title, signal: ctx.signal, confirm: async () => true }); } finally { off(); } const hit = r.undoId && seen.find((e) => e.id === r.undoId); return { ...r, undoId: hit ? await keepUndo(hit) : r.undoId };
      },
      complete: async ({ provider, maxCost, ...o }) => { allow(maxCost); const { complete } = await import('../../ai/agent.mjs'); return complete({ signal: ctx.signal, ...o, provider: await model(provider), onUse: (r) => { spend(r.coins || 0); allow(maxCost); } }); },
      chat: async ({ provider, maxCost, ...o }) => { allow(maxCost); const { chat } = await import('../../ai/providers.mjs'), r = await chat({ use: 'chat', signal: ctx.signal, ...o, provider: await model(provider) }); spend(r.coins || 0); return r; },
      connection: (id) => id,
      body: (v) => me.body(n, key, scope, v),
      sub: (flowId, data, o) => me.sub(flowId, data, { ...o, depth: me.depth + 1, signal: ctx.signal }),
      approve: (ask) => new Promise((ok, no) => {
        const until = me.state(key).until || new Date(Date.now() + (ask.minutes || 7 * 1440) * 60000).toISOString(); me.holds.add(key); me.step(key, { status: 'approval', ask: secrets.redact(ask), until, sending: undefined }); let t; const watch = () => { const left = Date.parse(until) - Date.now(); if (left <= 0) { me.answer(key, { ok: false, timeout: true }); } else t = setTimeout(watch, Math.min(left, 60000)); }; watch();
        me.doors.set(key, (a) => { clearTimeout(t); if (a.stopped) return no(aborted()); if (!isPause(def)) me.holds.delete(key); me.step(key, { status: 'running', ask: undefined, until: undefined }); me.log(a.timeout ? '等太久沒有回覆。' : a.ok ? '你同意了。' : '你沒有同意。', 'info', key); ok(a); }); me.onAsk?.(me.run.peek(), key);
      }),
      wait: ({ until, event }) => new Promise((ok, no) => {
        const at = me.state(key).until || until; me.step(key, { status: 'waiting', until: at }); let t, off; const done = (r) => { clearTimeout(t); off?.(); me.ctl.signal.removeEventListener('abort', stop); me.step(key, { status: 'running', until: undefined }); ok({ at: nowISO(), ...r }); }, stop = () => { clearTimeout(t); off?.(); no(aborted()); }; me.ctl.signal.addEventListener('abort', stop, { once: true });
        const watch = () => { const left = Date.parse(at) - Date.now(); if (left <= 0) done({ timeout: !!event }); else t = setTimeout(watch, Math.min(left, 60000)); }; if (event) off = listen((e) => { if (e.type === event.type) done({ data: e.data }); }); watch();
      })
    };
    return ctx;
  }
  /** 迴圈的一輪。回傳 { ok, value：最後一步的主要結果, scope } */
  async body(n, key, outer, { item, index }) {
    const prefix = `${key}[${index}].`, scope = { ...outer, item, index }; for (const x of this.flow.nodes) if (x.parent === n.id) scope[x.id] = this.state(prefix + x.id)?.output ?? null;
    const { broken } = await this.frame(n.id, prefix, scope); if (broken) { this.bodyFailed++; return { ok: false, value: null, scope }; }
    const last = lastNodes(this.flow, n.id).map((x) => scope[x.id]?.[scope.$main[x.id]]).filter((v) => v !== undefined && v !== null); return { ok: true, value: last.length > 1 ? last : last[0] ?? null, scope };
  }
  rollback() { return undoRun(this.run.peek(), (k) => this.step(k, { undone: true })); }
}
const isPause = (d) => !!d.pause, onceOf = (d, params) => d.once === true || (typeof d.once === 'function' && !!d.once(params || {}));
const quietText = () => { const q = settings.peek('remind.quiet', { on: true, from: '23:00', to: '07:30' }); return q.on ? `${q.from}–${q.to}` : ''; };
const slimInput = (p) => { let s; try { s = JSON.stringify(p); } catch { return null; } return s && s.length > 20000 ? { $cut: true, text: s.slice(0, 2000) + '…' } : p; };
/** 把一次執行改過的東西改回去，從最後做的開始。回傳 { undone 幾處, kept 收不回來的步驟名稱 } */
export async function undoRun(run, mark = () => {}) {
  let undone = 0; const kept = [];
  for (const [key, s] of Object.entries(run.nodes || {}).filter(([, s]) => s.status === 'done' && !s.undone && !s.draft).sort((a, b) => Date.parse(b[1].startedAt) - Date.parse(a[1].startedAt) || 0)) {
    const n = run.flow.nodes.find((x) => x.id === key.split('.').pop()), d = n && nodeType(n.type); if (!d || d.level === 'read') continue; let got = 0;
    if (s.undoId) for (const id of [].concat(s.undoId).reverse()) got += String(id).startsWith('fu_') ? await undoWrite(id) : store.undoStep(id) ? 1 : 0;
    if (got) { undone += got; mark(key); } else if (onceOf(d, n.params) || (!d.undo && d.level !== 'external' && n.type !== 'notification.send')) kept.push(n.name);
  }
  return { undone, kept: [...new Set(kept)] };
}
