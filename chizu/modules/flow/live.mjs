// 開機就在的小東西：引擎用到才載入，這裡只留兩個數字（等你確認、正在跑），給側欄、浮窗和小工具看。
import { signal, effect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';

export const waiting = signal(0), working = signal(0);
export const END = ['completed', 'partial', 'failed', 'cancelled', 'timed_out', 'rolled_back'];
export const ended = (run) => END.includes(run?.status);

let loading = null, starting = null;
// 引擎：第一次用到才下載
export const engine = () => (loading ||= import('../../flow/index.mjs').then(count, (e) => { loading = null; throw e; }));
// 排程與觸發器：整個 App 只啟動一次
export const start = () => (starting ||= engine().then(async (m) => { await m.startFlows(); return m; }).catch((e) => { starting = null; throw e; }));

function count(m) {
  effect(() => {
    const runs = [...m.live.value.values()].map((s) => s.value);
    waiting.value = runs.filter((r) => r.status === 'approval').length;
    working.value = runs.filter((r) => !ended(r)).length;
  });
  return m;
}

// 開機後閒下來才啟動；一條流程都沒有就先不載入
export function boot() {
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1200));
  let done = false;
  const stop = effect(() => {
    if (done || !store.all('flow').length) return;
    done = true;
    idle(() => { stop(); start().catch((e) => console.warn('自動化沒有啟動', e)); });
  });
}
