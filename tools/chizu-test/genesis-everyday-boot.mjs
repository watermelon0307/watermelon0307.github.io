// 裝好「動漫收藏館」和「數字看板」，打開真的造物頁面。genesis-everyday-*.test.mjs 共用
import { withBrowser } from './browser.mjs';
import { keepOpen, until } from './genesis-run-boot.mjs';
export async function openMade() {
  const t = keepOpen(withBrowser, { size: 'desktop' }, async (p) => {
    await p.waitForSelector('html[data-ready]', { state: 'attached', timeout: 60000 });
    await p.evaluate(async () => {
      const [{ installApp }, { TEMPLATES }, { store }, { go }, S, { moreReady }] = await Promise.all(['genesis/index', 'modules/genesis/templates/index', 'core/store', 'core/router', 'modules/genesis/builder/state', 'core/registry'].map((m) => import(`/chizu/${m}.mjs`))); await moreReady();
      const mk = (n) => installApp(TEMPLATES.find((x) => x.name === n).make(), { rows: true, by: 'template' }), a = mk('動漫收藏館'), d = mk('數字看板'); Object.assign(window, { store, go, ed: S.editorOf(a.id), appId: a.id, dash: d.id });
    });
  }); await t.ready; const page = t.page, app = (fn, x) => page.evaluate(fn, x);
  return {
    page, app, close: () => t.close(), go: async (hash, sel) => { await page.evaluate((h) => go(h), hash); if (sel) await page.locator(sel).first().waitFor(); },
    row: (text) => page.locator('.gb-flows article', { hasText: text }), press: (name) => page.locator('[role=dialog] button, [role=alertdialog] button', { hasText: name }).last().click(),
    /** 在頁面裡拿作品那張表來用：works('(s, x) => …', x) */
    works: (fn, x) => app(new Function('x', `return import('/chizu/genesis/index.mjs').then(({ appTables }) => { const src = appTables(appId)[0].source; return (${fn})(src, x); })`), x)
  };
}
export { until };
