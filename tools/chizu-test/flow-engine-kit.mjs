// 自動化引擎的測試共用：開一個空白頁、載入引擎，登記幾個測試用的節點（t.*）。
import { withBrowser } from './browser.mjs';

/** 在頁面裡準備好 F（引擎）、store、db、settings、T（測試用的計數與開關） */
export async function setup(page) {
  await page.evaluate(async () => {
    const [F, S, D, { settings }, { defineNode }, util, time] = await Promise.all([import('/chizu/flow/index.mjs'), import('/chizu/core/store.mjs'), import('/chizu/core/db.mjs'), import('/chizu/core/settings.mjs'), import('/chizu/flow/registry.mjs'), import('/chizu/flow/nodes/util.mjs'), import('/chizu/core/time.mjs')]);
    await S.ready; const T = { calls: [], now: 0, peak: 0, tries: {}, open: {} }; Object.assign(window, { F, store: S.store, db: D.db, settings, T, time });
    const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), out = [{ id: 'value', name: '值', type: 'json' }, { id: 'text', name: '文字', type: 'text' }], any = [{ id: 'value', label: '值', type: 'any', vars: true }, { id: 'ms', label: '毫秒', type: 'number' }];
    window.wait = wait; window.until = async (fn, ms = 45000) => { for (const end = Date.now() + ms; Date.now() < end;) { const v = await fn(); if (v) return v; await wait(20); } throw new Error('等不到：' + fn); };
    window.sent = () => Number(localStorage.getItem('t.sent') || 0);
    defineNode({ type: 't.echo', name: '回聲', group: 'data', icon: 'repeat', level: 'read', fields: any, outputs: out, run: async ({ params, node, index }) => { T.calls.push(node.id + (index ?? '')); T.now++; T.peak = Math.max(T.peak, T.now); await wait(params.ms || 1); T.now--; return { value: params.value ?? null, text: String(params.value ?? '') }; } });
    defineNode({ type: 't.fail', name: '會失敗', group: 'data', icon: 'x', level: 'read', fields: [{ id: 'times', label: '失敗幾次', type: 'number', default: 99 }, { id: 'code', label: '代號', type: 'text' }, { id: 'status', label: '狀態碼', type: 'number' }, { id: 'retryAfter', label: '等幾秒', type: 'number' }, { id: 'message', label: '訊息', type: 'text' }], outputs: out, run: async ({ params, node }) => { const n = (T.tries[node.id] = (T.tries[node.id] || 0) + 1); T.calls.push(node.id); (T.times ||= {})[node.id] = [...(T.times?.[node.id] || []), Date.now()]; if (n <= params.times) throw Object.assign(new Error(params.message || '測試用的錯誤'), { ...(params.code ? { code: params.code } : {}), ...(params.status ? { status: params.status } : {}), ...(params.retryAfter ? { retryAfter: params.retryAfter } : {}) }); return { value: n, text: `第 ${n} 次成功` }; } });
    defineNode({ type: 't.send', name: '送出去', group: 'action', icon: 'send', level: 'external', once: true, perm: 'mail.send', fields: [...any, { id: 'hang', label: '卡住', type: 'text' }, { id: 'code', label: '錯誤', type: 'text' }], outputs: out, preview: async ({ params }) => `會送出：${params.value}`, run: async ({ params }) => { localStorage.setItem('t.sent', window.sent() + 1); if (params.hang && localStorage.getItem('t.hang')) await new Promise(() => {}); if (params.code) throw Object.assign(new Error('送出時出錯'), { code: params.code }); return { value: params.value, text: '送出了' }; } });
    defineNode({ type: 't.note', name: '寫筆記', group: 'action', icon: 'note', level: 'create', perm: 'notes.write', fields: [{ id: 'title', label: '標題', type: 'text', vars: true }], outputs: [{ id: 'noteId', name: '編號', type: 'text' }], undo: util.undoOf, preview: async ({ params }) => `會新增「${params.title}」`, run: async (ctx) => { const { value, undoId } = await util.write('新增筆記', () => S.store.create('note', { title: ctx.params.title, ...util.stamp(ctx, null, 1) })); return { noteId: value.id, undoId }; } });
    defineNode({ type: 't.rename', name: '改標題', group: 'action', icon: 'pencil', level: 'update', perm: 'notes.write', fields: [{ id: 'noteId', label: '筆記', type: 'text', vars: true }, { id: 'title', label: '標題', type: 'text', vars: true }], outputs: [{ id: 'noteId', name: '編號', type: 'text' }], undo: util.undoOf, run: async (ctx) => { const { undoId } = await util.write('改標題', () => S.store.update(ctx.params.noteId, { title: ctx.params.title })); return { noteId: ctx.params.noteId, undoId }; } });
    defineNode({ type: 't.cost', name: '花虹幣', group: 'ai', icon: 'coins', level: 'read', cost: (p) => [Number(p.low) || 0, Number(p.coins) || 0], fields: [{ id: 'coins', label: '多少', type: 'number' }, { id: 'low', label: '最少', type: 'number' }], outputs: out, run: async (ctx) => { T.calls.push(ctx.node.id); ctx.spend(ctx.params.coins); return { value: ctx.params.coins, text: '' }; } });
    /** 一條測試用的流程。nodes 可以只寫 { id, type, params, dependsOn } */
    window.flow = (nodes, more = {}) => ({ title: '測試', enabled: false, executionMode: 'auto', timezone: 'Asia/Taipei', trigger: { type: 'manual' }, granted: ['mail.send', 'notes.write', 'flow.run', 'flow.undo', 'code.run'], variables: [], errorPolicy: 'stop_and_notify', ...more, limits: { timeoutSeconds: 60, maxRetries: 3, maxParallelNodes: 3, maxCostRainbowCoins: 300, maxCostPerDay: 1000, maxCostPerMonth: 10000, ...more.limits }, nodes: nodes.map((n) => ({ params: {}, dependsOn: [], name: n.id, ...n })) });
    window.save = (nodes, more) => store.create('flow', window.flow(nodes, more)).id;
    window.run = async (nodes, more, o) => { T.calls.length = 0; T.tries = {}; T.peak = 0; return F.runFlow(window.flow(nodes, more), o).done; };
    window.stat = (r) => Object.fromEntries(Object.entries(r.nodes).map(([k, s]) => [k, s.status]));
  });
  return page;
}
/** 開一頁準備好的引擎。fn({ page, more })：more() 在同一個使用者底下再開一頁 */
export const withEngine = (fn, options = {}) => withBrowser(async ({ open }) => {
  // 瀏覽器工具關掉 service worker 時，會在隔離的 iframe 裡丟一個和我們無關的錯
  const errors = [], watch = (p) => { p.on('pageerror', (e) => { if (!/serviceWorker.*sandboxed/.test(e.message)) errors.push(e.message); }); return p; };
  const page = watch(await open({ path: '/chizu/DEV.md', ...options })); await setup(page);
  const more = async () => { const p = watch(await page.context().newPage()); if (options.init) await p.addInitScript(options.init); await p.goto(page.url()); return setup(p); };
  await fn({ page, more, errors, again: async (p = page) => { await p.reload(); return setup(p); } });
  if (errors.length) throw new Error(`頁面裡有沒接住的錯誤：${errors.join('｜')}`);
});
