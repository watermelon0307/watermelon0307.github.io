// 自己開（不在餘溫裡）時的返回：深連結退到上一層、瀏覽器的返回先關浮層、不會退出芝芝
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const at = (p) => p.evaluate(() => location.hash);
const hashIs = (p, h) => p.waitForFunction((x) => location.hash === x, h, { timeout: 5000 });

test('返回', { timeout: 200000 }, async (t) => {
  await withBrowser(async ({ open }) => {
    const p = await open({ size: 'phone', path: '/chizu/#/today' }); await p.waitForSelector('html[data-ready]');
    const id = await p.evaluate(async () => { const { runTool } = await import('/chizu/core/registry.mjs'); const r = await runTool('add_inbox', { text: '主城的配色' }, { source: 'user' }); return r.ids[0]; });
    const back = () => p.evaluate(() => import('/chizu/core/router.mjs').then((m) => m.goBack()));

    await t.test('一頁一頁往回退，順序和走過的一樣', async () => {
      for (const h of ['#/inbox', '#/inbox/' + id, '#/themes']) { await p.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go(x)), h); await hashIs(p, h); }
      await back(); await hashIs(p, '#/inbox/' + id); await back(); await hashIs(p, '#/inbox'); await back(); await hashIs(p, '#/today');
    });

    await t.test('瀏覽器自己的返回也一樣', async () => {
      await p.evaluate(() => import('/chizu/core/router.mjs').then((m) => m.go('#/themes'))); await hashIs(p, '#/themes'); await p.goBack(); await hashIs(p, '#/today');
    });

    await t.test('手機上開著抽屜時，瀏覽器的返回只關抽屜', async () => {
      await p.evaluate(() => import('/chizu/core/ui.mjs').then((m) => { m.sheet(() => '內容', { title: '試試' }); })); await p.waitForSelector('.cz-sheet'); await p.waitForTimeout(400);
      await p.goBack(); await p.waitForFunction(() => !document.querySelector('.cz-sheet')); assert.equal(await at(p), '#/today');
    });

    await t.test('兩個模組用同一個畫面元件時，換過去不會變成空白', async () => {
      await p.evaluate(async () => { const { defineModule } = await import('/chizu/core/registry.mjs'), { html } = await import('/chizu/core/lib.mjs'); const Same = ({ hash }) => html`<div class="cz-page"><h1>${'共用 ' + hash}</h1></div>`; for (const id of ['zza', 'zzb']) defineModule({ id, name: id, icon: 'sun', load: async () => ({ default: Same }) }); });
      for (const h of ['#/zza', '#/zzb', '#/zza']) { await p.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go(x)), h); await p.waitForFunction((x) => document.querySelector('.sh-main h1')?.textContent === '共用 ' + x, h, { timeout: 4000 }); }
      await back(); await back(); await back(); await hashIs(p, '#/today');
    });

    await t.test('直接從連結打開某一則：返回到上一層，再到今日，不會離開芝芝', async () => {
      const q = await p.context().newPage(); await q.goto(p.url().split('#')[0] + '#/inbox/' + id); await q.waitForSelector('html[data-ready]');
      const b = () => q.evaluate(() => import('/chizu/core/router.mjs').then((m) => m.goBack()));
      await b(); await hashIs(q, '#/inbox'); await b(); await hashIs(q, '#/today'); await b(); await q.waitForTimeout(200); assert.equal(await at(q), '#/today'); await q.close();
    });

    assert.deepEqual(p.errors, []);
  });
});
