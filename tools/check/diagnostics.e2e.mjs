import assert from 'node:assert/strict';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url()), path = resolve(root, '.' + url.pathname);
    if (url.origin !== 'https://warmth.test' || !path.startsWith(resolve(root) + sep)) return route.abort();
    try { await route.fulfill({ path }); } catch { await route.abort(); }
  });
  await page.addInitScript(() => {
    Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get: () => ({}), set() {} });
    if (top !== window) return;
    for (const key of ['warmth.intro.v2', 'warmth.intro.seen', 'warmth.guide.offer.v1', 'warmth.beta.welcome.v1']) localStorage.setItem(key, '1');
    localStorage.setItem('warmth.create.auto', 'off');
    localStorage.setItem('yowen_session', JSON.stringify({ id: 'test', login: 'tester', nick: '測試' }));
    sessionStorage.setItem('warmth.intro.session', '1');
  });
  await page.goto('https://warmth.test/index.html?from=intro');
  // 開機會重設舊介面的路由，且可能已自動關掉開場教學。等桌面就緒後才進入診斷。
  await page.waitForFunction(() => window.__yuwenLocal && window.WarmthOS?.visible && window.YWCharGone);
  await page.evaluate(() => {
    const original = window.fetch.bind(window);
    let loads = 0, tests = 0;
    const schedule = window.setTimeout.bind(window);
    window.setTimeout = (callback, delay, ...args) => {
      if ((delay === 15000 || delay === 45000) && String(callback).includes('controller.abort()')) {
        window.expireProbe = callback;
      }
      return schedule(callback, delay, ...args);
    };
    window.fetch = async (input, init) => {
      const path = new URL(input.url || input, location.href).pathname;
      if (path === '/api/diagnostics') {
        if (++loads === 1) throw new Error('fixture');
        if (loads === 2) return Response.json({});
        if (loads === 3) return new Promise(resolve => {
          window.lateLoad = () => resolve(Response.json({}));
          window.loadSignal = init.signal;
        });
        const data = await (await original(input, init)).json();
        data.providers = [{ id: 'fixture', name: '測試服務', model: 'fixture' }];
        return Response.json(data);
      }
      if (path === '/api/providers/test') {
        if (++tests === 1) throw new Error('fixture');
        if (tests === 2) return Response.json({ ok: true });
        if (tests === 3) return new Promise(resolve => {
          window.lateTest = () => resolve(Response.json({ ok: false }));
          window.testSignal = init.signal;
        });
        return Response.json({ ok: true, latencyMs: 100, models: [] });
      }
      return original(input, init);
    };
    if (!WarmthOS.openApp('#/me/diagnostics')) throw new Error('無法開啟連線診斷');
  });
  const skip = page.getByRole('button', { name: /跳過教學/ });
  const retry = page.getByRole('button', { name: '重新讀取', exact: true });
  await retry.or(skip).first().waitFor();
  if (await skip.isVisible()) await skip.click();
  await retry.waitFor();
  assert.equal(new URL(page.url()).hash, '#/me/diagnostics');
  await retry.click();
  await retry.click();
  await page.waitForFunction(() => window.lateLoad);
  assert.equal(await page.evaluate(() => { expireProbe(); return loadSignal.aborted; }), true);
  await retry.click();
  const test = page.getByRole('button', { name: '測試', exact: true }).first();
  await test.waitFor();
  await page.evaluate(() => lateLoad());
  await test.click();
  await page.getByText(/未取得模型測試結果/).waitFor();
  await test.click();
  await page.getByText(/模型測試回應格式不完整/).waitFor();
  await test.click();
  await page.waitForFunction(() => window.lateTest);
  assert.equal(await test.isDisabled(), true);
  assert.equal(await page.evaluate(() => { expireProbe(); return testSignal.aborted; }), true);
  await page.getByText(/模型測試逾時/).waitFor();
  await test.click();
  await page.getByText(/連線成功（0.1 秒）/).waitFor();
  await page.evaluate(async () => {
    lateTest();
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  assert.equal(await page.getByText(/連線成功（0.1 秒）/).isVisible(), true);
  await page.evaluate(() => {
    window.YWOfficial.base = "https://warmth.test";
    window.YWOfficial.status = async () => {
      Object.defineProperty(window.YWOfficial, 'health', { configurable: true, value: { at: Date.now(), ready: false, status: 503, problem: 'unavailable' } });
    };
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async text => {
        if (!window.allowCopy) throw new Error('fixture');
        window.copiedReport = JSON.parse(text);
      }
    } });
  });
  await page.getByRole('button', { name: '重新檢查服務' }).click();
  await page.getByText(/暫時無法使用 · HTTP 503/).waitFor();
  const copy = page.getByRole('button', { name: '複製診斷報告' });
  await copy.click();
  await page.getByText(/無法複製報告/).waitFor();
  await page.evaluate(() => { window.allowCopy = true; });
  await copy.click();
  await page.getByText('已複製診斷報告').waitFor();
  assert.ok(await page.evaluate(() => copiedReport.build && copiedReport.services.cache));
  assert.deepEqual(errors, []);
  console.log('連線診斷載入失敗、無效回應、本機資料重讀、模型測試失敗與重試通過');

  // 主程式一載入就出錯（例如快取到壞掉的檔案）：錯誤記錄器排在它前面，照樣記得到。
  const broken = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await broken.route('**/*', async route => {
    const url = new URL(route.request().url()), path = resolve(root, '.' + url.pathname);
    if (url.origin !== 'https://warmth.test' || !path.startsWith(resolve(root) + sep)) return route.abort();
    if (url.pathname === '/index.app.js') return route.fulfill({ contentType: 'text/javascript', body: 'const missing = null;\nmissing.boot();' });
    try { await route.fulfill({ path }); } catch { await route.abort(); }
  });
  await broken.goto('https://warmth.test/index.html?from=intro');
  await broken.waitForFunction(() => window.YWDiag?.errors.length);
  assert.deepEqual(await broken.evaluate(() => YWDiag.errors.filter(e => e.s === 'index.app.js').map(e => e.m + ' ' + e.s + ':' + e.l)), ['TypeError index.app.js:2']);
  console.log('主程式載入時的錯誤也記得到');
} finally {
  await browser.close();
}
