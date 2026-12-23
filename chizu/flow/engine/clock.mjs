// 等待與計時。電腦睡著、分頁在背景時計時器會停，所以一律看「現在幾點」，不相信計時器有準時。
import { stopError } from './errors.mjs';

const STEP = 30000;                                                                // 每 30 秒回頭看一次時鐘：睡醒之後最多晚半分鐘
/** 等到某個時刻（毫秒）。中途停止會丟 stopped。 */
export function sleepUntil(at, signal) {
  return new Promise((ok, no) => {
    let timer = 0; const end = (fn, v) => { clearTimeout(timer); signal?.removeEventListener('abort', stop); wake.delete(look); fn(v); }, stop = () => end(no, reasonOf(signal));
    const look = () => { clearTimeout(timer); const left = at - Date.now(); if (left <= 0) return end(ok); timer = setTimeout(look, Math.min(left, STEP)); };
    if (signal?.aborted) return no(reasonOf(signal)); signal?.addEventListener('abort', stop, { once: true }); wake.add(look); look();
  });
}
export const sleep = (ms, signal) => sleepUntil(Date.now() + ms, signal);
export const reasonOf = (signal) => (signal?.reason instanceof Error && signal.reason.code ? signal.reason : stopError());
// 回到畫面、網路恢復時馬上看一次時鐘，不用等下一個 30 秒
const wake = new Set();
if (typeof addEventListener === 'function') { const all = () => { for (const f of [...wake]) f(); }; addEventListener('online', all); if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden) all(); }); }

/** 等網路回來；本來就有網路就馬上繼續。 */
export function untilOnline(signal) {
  if (globalThis.navigator?.onLine !== false) return Promise.resolve();
  return new Promise((ok, no) => { const end = (fn, v) => { removeEventListener('online', back); signal?.removeEventListener('abort', stop); fn(v); }, back = () => end(ok), stop = () => end(no, reasonOf(signal)); if (signal?.aborted) return no(reasonOf(signal)); addEventListener('online', back); signal?.addEventListener('abort', stop, { once: true }); });
}
/** 停止訊號一來就不再等那個工作（工作本身可能不理會訊號）。 */
export function orStop(promise, signal) {
  if (!signal) return promise;
  return new Promise((ok, no) => { const stop = () => no(reasonOf(signal)); if (signal.aborted) stop(); else signal.addEventListener('abort', stop, { once: true }); Promise.resolve(promise).then(ok, no).finally(() => signal.removeEventListener('abort', stop)); });
}
/** 幾個停止訊號合成一個。（舊瀏覽器沒有 AbortSignal.any） */
export function anySignal(...list) {
  const ctl = new AbortController(), offs = [], on = list.filter(Boolean); const fire = (s) => { offs.forEach((f) => f()); ctl.abort(s.reason); };
  for (const s of on) { if (s.aborted) { fire(s); break; } const f = () => fire(s); s.addEventListener('abort', f, { once: true }); offs.push(() => s.removeEventListener('abort', f)); }
  return { signal: ctl.signal, abort: (why) => { offs.forEach((f) => f()); ctl.abort(why); }, done: () => offs.forEach((f) => f()) };
}

/** 只算「真的在做事」的時間：等你確認、等時間、電腦睡著都不算。到上限就呼叫 onEnd。 */
export class Stopwatch {
  constructor(limitMs, onEnd, used = 0) { this.limit = limitMs; this.onEnd = onEnd; this.used = used; this.timer = 0; this.last = 0; }
  start() { if (this.timer || !(this.limit > 0)) return; this.last = Date.now(); this.timer = setInterval(() => this.#tick(), Math.min(1000, Math.max(20, this.limit / 10))); }
  // 一次跳過超過 70 秒＝裝置睡著了（背景分頁的計時器最慢一分鐘一次）
  #tick() { const now = Date.now(), gap = now - this.last; this.last = now; if (gap < 70000) this.used += Math.max(0, gap); if (this.used >= this.limit) { this.stop(); this.onEnd(); } }
  stop() { if (!this.timer) return; clearInterval(this.timer); this.timer = 0; const gap = Date.now() - this.last; if (gap < 70000) this.used += Math.max(0, gap); }
}
/** 同時最多幾個：take() 等到輪到自己，回傳放開的函式。 */
export class Slots {
  constructor(n) { this.free = Math.max(1, n); this.line = []; }
  take() { if (this.free > 0) { this.free--; return Promise.resolve(this.#ticket()); } return new Promise((ok) => this.line.push(ok)); }
  #ticket() { let used = false; return () => { if (used) return; used = true; const next = this.line.shift(); if (next) next(this.#ticket()); else this.free++; }; }
}
