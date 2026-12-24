// 每一個功能都打開一次（放了範例資料）：手機和電腦都有內容、沒有程式錯誤、不會左右捲動。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const HALF = 2, TOOL = /serviceWorker.*sandboxed/s;   // 測試工具會擋掉 service worker，外掛的沙盒小視窗因此多一句抱怨，和芝芝無關
test('每一個功能都打得開', { timeout: 230000 }, () => withBrowser(async ({ open }) => {
  const walk = async (size, part) => {
    const page = await open({ size, path: '/chizu/#/today' }), bad = [];
    await page.waitForSelector('html[data-ready]', { state: 'attached', timeout: 60000 });
    await page.evaluate(async () => { await (await import('/chizu/core/registry.mjs')).moreReady(); await (await import('/chizu/core/samples.mjs')).addSamples(); });
    const ids = (await page.evaluate(async () => (await import('/chizu/core/registry.mjs')).moduleList().map((m) => m.id))).filter((_, i) => i % HALF === part);
    for (const id of ids) {
      page.errors.length = 0; await page.evaluate((h) => import('/chizu/core/router.mjs').then((r) => r.go(h)), '#/' + id);
      const see = () => page.evaluate((x) => { const v = [...document.querySelectorAll('.sh-pane .sh-view')].at(-1), d = document.documentElement; return { here: location.hash.startsWith('#/' + x), text: (v?.innerText || '').trim().length, wait: !!v?.querySelector('.sh-wait'), broke: !!v?.querySelector('.cz-guard'), wide: Math.max(0, d.scrollWidth - d.clientWidth) }; }, id);
      let s; for (let n = 0; n < 40; n++) { s = await see(); if (s.broke || (s.here && s.text > 4 && !s.wait)) break; await page.waitForTimeout(100); }
      await page.waitForTimeout(120); s = await see();
      const why = [!s.here && '沒有切過去', s.broke && '整頁壞了', s.text < 5 && '沒有內容', s.wait && '一直在載入', s.wide > 1 && `左右超出 ${s.wide}px`, ...page.errors.filter((e) => !TOOL.test(e)).map((e) => String(e).slice(0, 160))].filter(Boolean); if (why.length) bad.push(`${size} ${id}：${why.join('；')}`);
    }
    return { bad, n: ids.length };
  };
  const all = await Promise.all(['phone', 'desktop'].flatMap((size) => Array.from({ length: HALF }, (_, i) => walk(size, i))));
  assert.ok(all.reduce((s, x) => s + x.n, 0) >= 190, '功能清單沒有讀到'); assert.deepEqual(all.flatMap((x) => x.bad), []);
}));
