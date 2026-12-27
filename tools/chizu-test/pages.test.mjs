// 每一頁都走過一次：同一個分頁一路換下去，不能空白、不能左右超出、不能有錯誤
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({ open }) => {
  await Promise.all(['phone', 'desktop'].map((size) => test(`每一頁走一次（${size}）`, async () => {
    const p = await open({ size, path: '/chizu/' }), bad = []; await p.waitForSelector('.cz-page');
    await p.waitForSelector('html[data-ready]');
    const ids = await p.evaluate(async () => (await import('/chizu/core/registry.mjs')).moduleList().map((m) => m.id)); assert.ok(ids.length > 18);
    for (const id of ids) {
      const n = p.errors.length; await p.evaluate((h) => { location.hash = h; }, '#/' + id);
      const ok = await p.waitForFunction((x) => {
        // 備忘錄是筆記的指定分頁，驗收實際輸入表單，不把過場或筆記首頁當成成功。
        const memo=x==='memo',target=memo?'notes':x;
        const v=document.querySelector('.p-'+target+' > .sh-view');
        if(memo&&(location.hash!=='#/notes?view=memo'||!v?.querySelector('.nt-memo')))return false;
        return v && !v.querySelector('.sh-wait') && v.textContent.trim().length > 0;
      }, id, { timeout: 4000 }).catch(() => null);
      await p.waitForTimeout(60); const o = await overflow(p); if (!ok || o.length || p.errors.length > n) bad.push({ id, 空白: !ok, 超出: o, 錯誤: p.errors.slice(n) });
    }
    assert.deepEqual(bad, []);
  })));
});
