// 打開芝芝的任何一頁，都不會自己連到外面的網站：先把範例放進去，再把每個模組的首頁、每一種東西的詳細頁走一遍，記下所有不是自己網站的連線。
// 要連外（查天氣、查書名、抓網頁……）一定是使用者按了、或自己開了才會。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

test('走遍每一頁都沒有自己連到外面', { timeout: 280_000 }, () => withBrowser(async ({ open, url }) => {
  const walk = async (size, pick) => {
    const p = await open({ size, path: '/chizu/#/today' }), out = []; let at = '一打開';
    await p.context().route((u) => !u.href.startsWith(url) && /^(https?|wss?):$/.test(u.protocol), (r) => { out.push(`${at}　${r.request().url().slice(0, 140)}`); return r.abort(); });
    await p.evaluate(() => fetch('https://example.com/').catch(() => 0)); assert.equal(out.splice(0).length, 1, '抓得到連外的要求');   // 先確認這支測試真的看得到
    await p.reload(); await p.waitForSelector('html[data-ready]', { state: 'attached' }); await p.evaluate(() => import('/chizu/core/samples.mjs').then((m) => m.addSamples())); await p.waitForTimeout(500);
    const list = await p.evaluate(async () => {
      const { modules, kinds, routeOf } = await import('/chizu/core/registry.mjs'), { store } = await import('/chizu/core/store.mjs'), of = (k) => { try { return store.all(k).slice(0, 3).map(routeOf).filter(Boolean); } catch { return []; } };
      return { homes: [...modules.values()].map((m) => '#/' + m.id), ones: [...new Set([...kinds.keys()].flatMap(of))] };
    });
    for (const hash of pick(list)) { at = hash; await p.evaluate((x) => import('/chizu/core/router.mjs').then((r) => r.go(x)), hash); await p.waitForTimeout(320); }
    await p.waitForTimeout(800); return { out, n: pick(list).length };
  };
  const [a, b] = await Promise.all([walk('desktop', (l) => l.homes), walk('phone', (l) => l.ones)]);
  assert.ok(a.n > 90 && b.n > 60, `走過 ${a.n} 個首頁、${b.n} 個詳細頁`); assert.deepEqual([...a.out, ...b.out], []);
}));
