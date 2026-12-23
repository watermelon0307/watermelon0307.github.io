// 造物的瀏覽器測試共用：裝好範例應用，並讓 #/genesis/app、#/genesis/build 直接打開執行環境與編輯器（不靠模組其他頁）
export const until = async (fn, ms = 6000) => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) return null; await new Promise((r) => setTimeout(r, 60)); } };
export const boot = (page, what = 'build', rest = '') => page.evaluate(async ([what, rest]) => {
  const G = await import('/chizu/genesis/index.mjs'), { defineModule } = await import('/chizu/core/registry.mjs'), { html } = await import('/chizu/core/lib.mjs'), { go } = await import('/chizu/core/router.mjs'), B = await import('/chizu/modules/genesis/builder/index.mjs'), S = await import('/chizu/modules/genesis/builder/state.mjs'), { store } = await import('/chizu/core/store.mjs');
  const app = G.installApp(G.animeApp, { by: 'template' }); Object.assign(window, { G, go, store, appId: app.id, ed: S.editorOf(app.id) });
  defineModule({ id: 'genesis', name: '造物', icon: 'wand-sparkles', group: 'make', load: async () => ({ default: ({ path, query }) => { const p = [].concat(path || []).flatMap((x) => String(x).split('/')).filter(Boolean); return p[0] === 'app' ? html`<${G.AppScreen} id=${p[1]} path=${p.slice(2)} query=${query} />` : html`<${B.default} id=${p[1] || app.id} path=${p.slice(2)} query=${query} />`; } }) });
  go(`#/genesis/${what}/${app.id}${rest}`); return app.id;
}, [what, rest]);
/** 開一個分頁，測完才關 */
export function keepOpen(withBrowser, opts, start) { let ok, stop, page; const ready = new Promise((r) => { ok = r; }), end = new Promise((r) => { stop = r; }); const run = withBrowser(async (b) => { page = await b.open({ path: '/chizu/#/today', ...opts }); await start(page); ok(); await end; }); return { ready: Promise.race([ready, run]), get page() { return page; }, close: async () => { stop(); await run; } }; }
