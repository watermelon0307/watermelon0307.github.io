// 讓健康卡的程式晚到。第一批卡和輸入不能一起被擋住，也不能在補卡時重建。
import assert from 'node:assert/strict';
import { withBrowser, SIZES, overflow } from './browser.mjs';

await withBrowser(async ({ browser, url }) => {
  const size = { ...SIZES.phone };
  if (process.env.CHIZU_BROWSER === 'firefox') delete size.isMobile;
  const ctx = await browser.newContext({ ...size, serviceWorkers: 'block', locale: 'zh-TW', reducedMotion: 'reduce' });
  const p = await ctx.newPage(), errors = [];
  p.setDefaultTimeout(30000);
  p.on('pageerror', e => errors.push(e.message));
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const health = '**/modules/health/widgets.mjs';
  try {
    await p.route(health, async r => { await gate; await r.continue(); });
    await Promise.all([p.waitForRequest(health), p.goto(url + '/chizu/#/today', { waitUntil: 'domcontentloaded' })]);
    const focus = await p.waitForSelector('.td-board[aria-busy=true] .td-w[data-id="today.focus"]');
    const ask = p.locator('.td-ask input');
    await ask.fill('明天午後去走走');
    await ask.evaluate(el => el.setSelectionRange(2, 4));
    assert.equal(await p.locator('.td-w[data-id="health.day"]').count(), 0);
    release();
    await p.locator('.td-board[aria-busy=false] .td-w[data-id="health.day"]').waitFor();
    assert.deepEqual(await p.locator('.td-board > .td-w[data-id]').evaluateAll(list => list.map(x => x.dataset.id)),
      ['health.day', 'today.focus', 'health.mood', 'today.week']);
    assert.ok(await focus.evaluate(el => el.isConnected));
    assert.deepEqual(await ask.evaluate(el => [el.value, el === document.activeElement, el.selectionStart, el.selectionEnd]), ['明天午後去走走', true, 2, 4]);
    await p.evaluate(async () => (await import('./core/registry.mjs')).setOn('health', false));
    await p.locator('.td-w[data-id="health.day"]').waitFor({ state: 'detached' });
    await p.evaluate(async () => (await import('./core/registry.mjs')).setOn('health', true));
    await p.locator('.td-w[data-id="health.mood"]').waitFor();
    assert.equal(await ask.inputValue(), '明天午後去走走');
    assert.deepEqual(await overflow(p), []);
    assert.deepEqual(errors, []);
  } finally { release(); await ctx.close(); }
});
