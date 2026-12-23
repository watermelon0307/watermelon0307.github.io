// 節點庫測試共用：在真的瀏覽器裡載入節點，單獨執行一個節點。
// 頁面裡用 T：T.run(type, params, 選項)、T.preview(…)、T.undo(…)、T.fail(…)、T.store。引擎不參與，所以只測節點自己。
import { withBrowser } from './browser.mjs';

const setup = async () => {
  const [R, X, S, N, K] = await Promise.all(['flow/registry.mjs', 'flow/expr.mjs', 'core/store.mjs', 'flow/nodes/index.mjs', 'core/registry.mjs'].map((p) => import('/chizu/' + p)));
  await import('/chizu/core/kinds.mjs'); await S.ready;
  const plain = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v))), clean = ({ $port, $undo, $stop, $cost, ...o }) => o;
  // steps：前面的步驟 { 代號: { type, name, out } }，會接在要測的節點前面
  const ctxOf = (type, params = {}, { steps = {}, trigger = {}, flowId = 'flow_test', runId = 'run_1', startedAt = new Date().toISOString(), id = 'me', name, dependsOn, scope = {}, nodes = {}, ...more } = {}) => {
    const def = R.nodeType(type); if (!def) throw new Error('沒有這個節點：' + type);
    const before = Object.entries(steps).map(([k, s]) => ({ id: k, type: s.type || 'data.set', name: s.name || k, params: s.params || {}, dependsOn: s.dependsOn || [] })), node = { id, type, name: name || def.name, params, dependsOn: dependsOn || Object.keys(steps) };
    const all = { trigger, vars: {}, item: null, index: null, current_date: new Date().toLocaleDateString('sv'), current_time: '07:00', ...Object.fromEntries(Object.entries(steps).map(([k, s]) => [k, s.out])), ...scope }, logs = [];
    all.$main = Object.fromEntries(before.map((n) => { const d = R.nodeType(n.type), o = typeof d?.outputs === 'function' ? d.outputs(n.params) : d?.outputs; return [n.id, o?.[0]?.id]; }));
    const ctx = { params: X.resolveParams({ ...R.defaultsOf(def), ...params }, def.fields, all), node, flow: { id: flowId, title: '測試流程', nodes: [...before, node], variables: [] }, run: { id: runId, startedAt, nodes }, scope: all, item: null, index: null, mode: 'live', logs, log: (text, level = 'info') => logs.push({ text, level }), progress: () => {}, signal: new AbortController().signal,
      tool: (n, a) => K.runTool(n, a, { source: 'flow', confirm: async () => true }), complete: async () => { throw Object.assign(new Error('還沒有可以用的模型'), { code: 'none' }); }, wait: async () => ({ at: new Date().toISOString() }), approve: async (ask) => ({ ok: true, value: ask.value }), connection: () => null, sub: async () => ({}), ...more };
    return { def, ctx };
  };
  const run = async (type, params, o) => { const { def, ctx } = ctxOf(type, params, o), raw = await def.run(ctx); return { ...plain(clean(raw)), $port: raw.$port ?? null, $undo: raw.$undo ?? null, $stop: raw.$stop ?? null, logs: ctx.logs }; };
  const preview = async (type, params, o) => { const { def, ctx } = ctxOf(type, params, o); return def.preview(ctx); }, undo = (type, out, o) => { const { def, ctx } = ctxOf(type, {}, o); return def.undo(out, ctx); };
  const fail = async (type, params, o) => { try { await run(type, params, o); return null; } catch (e) { return { message: e.message, code: e.code || '' }; } };
  // 換掉 fetch：map 是 { 網址片段: 內容 | (url, init) => 內容 }，沒有對到就當作連不到
  const real = window.fetch, calls = []; const net = (map) => { calls.length = 0; window.fetch = async (u, init = {}) => { const url = String(u?.url || u); if (url.startsWith(location.origin)) return real(u, init); calls.push({ url, method: init.method || 'GET', headers: Object.fromEntries(new Headers(init.headers || {})), body: typeof init.body === 'string' ? init.body : init.body ? String(init.body) : null }); const hit = Object.entries(map).find(([k]) => url.includes(k)); if (!hit) throw new TypeError('Failed to fetch'); const v = typeof hit[1] === 'function' ? await hit[1](url, init) : hit[1]; return v instanceof Response ? v : new Response(typeof v === 'string' ? v : JSON.stringify(v), { status: 200, headers: { 'content-type': typeof v === 'string' ? 'text/plain' : 'application/json' } }); }; };
  window.T = { ...R, ...X, N, store: S.store, ctxOf, run, preview, undo, fail, net, calls, plain, sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)) };
};

/** withLab(async (page) => …)：page.evaluate 裡可以直接用 T */
export const withLab = (fn, options = {}) => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/DEV.md', ...options }); await page.evaluate(setup); await fn(page, open);
});
