// 索引在哪裡跑：能開 Worker 就在 Worker，不行就在這裡分小段跑。用起來一樣：await engine.call('search', q, opts)
const BOOT_MS = 8000;
export async function openEngine(here = false) {
  const far = here ? null : await startWorker().catch(() => null); if (far) return far;
  const { createEngine } = await import('./engine.mjs'), engine = createEngine();
  return { here: true, call: async (act, ...args) => engine[act](...args), close() {} };
}
function startWorker() {
  return new Promise((ok, no) => {
    if (typeof Worker !== 'function' || typeof document === 'undefined') return no();
    const w = new Worker(new URL('./worker.mjs', import.meta.url), { type: 'module', name: 'chizu-search' }), waiting = new Map(); let n = 0, up = false;
    const fail = (e) => { const err = new Error('搜尋的背景程式停了：' + (e?.message || '沒有回應')); waiting.forEach((p) => p.no(err)); waiting.clear(); w.terminate(); no(err); }, late = setTimeout(fail, BOOT_MS);
    w.onerror = fail; w.onmessageerror = fail;
    w.onmessage = ({ data }) => {
      if (!up) { up = true; clearTimeout(late); ok({ here: false, close: () => w.terminate(), call: (act, ...args) => new Promise((yes, nope) => { waiting.set(++n, { ok: yes, no: nope }); w.postMessage({ n, act, args }); }) }); return; }
      const p = waiting.get(data.n); if (!p) return; waiting.delete(data.n); if (data.err) p.no(new Error(data.err)); else p.ok(data.ok);
    };
  });
}
