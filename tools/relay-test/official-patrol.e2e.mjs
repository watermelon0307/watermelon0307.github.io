// 官方服務的背景巡檢（yw-official.js）：登入、不能自接 API 的帳號每 20 秒會檢查一次預設模型。
// 這個檢查不該一直去問服務狀態：確認可用後五分鐘內不重問、剛失敗過先等一分鐘、畫面看不到時不問；回到畫面馬上補一次。
// 用假的時鐘跑，測試端點留在隔離的瀏覽器內。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = 'https://warmth.test', source = await readFile(fileURLToPath(new URL('../../yw-official.js', import.meta.url)));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  async function open(health) {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    const seen = { probes: 0, lists: 0, health };
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body:
        `<!doctype html><meta charset="utf-8"><script>window.YOWEN_AUTH_CONFIG = { supabaseUrl: location.origin, supabasePublishableKey: 'test' };
        localStorage.setItem('yowen_supabase_auth_v1', JSON.stringify({access_token:'test',user:{id:'a'}}));
        window.hiddenNow = false;
        Object.defineProperty(document, 'hidden', { get: () => window.hiddenNow });
        window.WarmthOS = { rev: 1, fetch: (url, init) => fetch(url, init) };</script><script src="/yw-official.js"></script>` });
      if (url.pathname === '/yw-official.js') return route.fulfill({ contentType: 'text/javascript', body: source });
      if (url.pathname === '/functions/v1/llm') { seen.probes++; return route.fulfill({ status: seen.health.status, json: seen.health.body }); }
      if (url.pathname === '/functions/v1/llm/quota') return route.fulfill({ json: { tier: 'free', limits: { chat: 27, ownApi: false }, used: { chat: 0 }, items: [] } });
      if (url.pathname === '/api/providers') { seen.lists++; return route.fulfill({ json: { providers: [{ id: 'p1', baseUrl: origin + '/functions/v1/llm/v1' }], defaultId: 'p1' } }); }
      return route.fulfill({ status: 404, json: {} });
    });
    const page = await context.newPage();
    await page.clock.install({ time: new Date('2026-12-17T08:00:00Z') });
    await page.goto(origin + '/');
    const run = async minutes => { for (let i = 0; i < minutes * 6; i++) { await page.clock.runFor(10000); await page.waitForTimeout(15); } };
    return { page, seen, run, close: () => context.close() };
  }
  const ready = { status: 200, body: { ok: true, ready: true, voice: false } };

  // 服務正常、畫面開著十分鐘。
  {
    const t = await open(ready);
    await t.run(10);
    assert.ok(t.seen.lists >= 20, `預設模型的檢查照常進行（${t.seen.lists} 次）`);
    assert.ok(t.seen.probes >= 2 && t.seen.probes <= 4, `十分鐘內問服務狀態 ${t.seen.probes} 次，應該在 2 到 4 次`);
    console.log(`✓ 服務正常時十分鐘只問 ${t.seen.probes} 次服務狀態，預設模型照常檢查 ${t.seen.lists} 次`);
    // 畫面看不到：十分鐘內一次都不問；回到畫面馬上補一次。
    await t.page.evaluate(() => { window.hiddenNow = true; document.dispatchEvent(new Event('visibilitychange')); });
    const before = { ...t.seen };
    await t.run(10);
    assert.equal(t.seen.probes, before.probes, '畫面看不到時不問服務狀態');
    assert.equal(t.seen.lists, before.lists, '畫面看不到時不檢查預設模型');
    await t.page.evaluate(() => { window.hiddenNow = false; document.dispatchEvent(new Event('visibilitychange')); });
    await t.page.waitForTimeout(200);
    assert.equal(t.seen.probes, before.probes + 1, '回到畫面馬上補問一次');
    assert.ok(t.seen.lists > before.lists);
    console.log('✓ 畫面看不到時完全不問，回到畫面馬上補一次');
    await t.close();
  }
  // 服務掛掉：一分鐘最多問一次；恢復後一分鐘內接回來。
  {
    const t = await open({ status: 503, body: { message: 'busy' } });
    await t.run(10);
    assert.ok(t.seen.probes >= 8 && t.seen.probes <= 12, `服務失敗時十分鐘問 ${t.seen.probes} 次，應該大約一分鐘一次`);
    assert.equal(t.seen.lists, 0);
    const failed = t.seen.probes;
    t.seen.health = ready;
    await t.run(1.5);
    assert.ok(t.seen.lists > 0, '服務恢復後一分半內接回預設模型的檢查');
    console.log(`✓ 服務失敗時十分鐘問 ${failed} 次（大約一分鐘一次），恢復後自動接回`);
    await t.close();
  }
} finally {
  await browser.close();
}
