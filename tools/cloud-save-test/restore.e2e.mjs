// 在獨立 Chromium 設定檔驗證真正的 IndexedDB 提交與回滾。
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { resolve, sep } from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
try {
  const page = await browser.newPage({serviceWorkers: 'block'});
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://restore.test') return route.abort();
    const path = resolve(root, '.' + decodeURIComponent(url.pathname));
    if (!path.startsWith(resolve(root) + sep)) return route.abort();
    try { await route.fulfill({path}); }
    catch { await route.fulfill({status: 404, body: ''}); }
  });
  await page.addInitScript(() => {
    localStorage.setItem('warmth.intro.seen', '1');
    localStorage.setItem('warmth.intro.v2', '1');
    localStorage.setItem('yowen_session', JSON.stringify({id:'restore-test', login:'test', nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session', '1');
    Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get: () => ({}), set() {} });
  });
  page.on('pageerror', error => console.error(error.message));
  await page.goto('http://restore.test/index.html?from=intro');
  const ready = () => page.waitForFunction(() => window.__yuwenLocal?.ok);
  await ready();
  await page.evaluate(async () => {
    const local = window.__yuwenLocal;
    await local.put('/uploads/original', Uint8Array.of(17));
    await local.flush();
  });
  await page.goto('http://restore.test/index.html?from=intro');
  await ready();

  async function restore(mode) {
    return page.evaluate(async mode => {
      const local = window.__yuwenLocal;
      await local.flush();
      const files = new Map(local.files);
      files.delete('/uploads/original');
      files.set('/uploads/restored', Uint8Array.of(42));
      const put = IDBObjectStore.prototype.put;
      if (mode === 'corrupt') files.set([...files.keys()].find(k => k.startsWith('sqlite:')), Uint8Array.of(0,1));
      if (mode === 'abort') IDBObjectStore.prototype.put = function(value, key) {
        const request = put.call(this, value, key);
        if (key === '/uploads/restored') request.onsuccess = () => this.transaction.abort();
        return request;
      };
      try { await local.restoreFiles(files); return 'committed'; }
      catch { return 'rejected'; }
      finally { IDBObjectStore.prototype.put = put; }
    }, mode);
  }
  for (const mode of ['corrupt', 'abort', 'valid']) {
    const success = mode === 'valid';
    assert.equal(await restore(mode), success ? 'committed' : 'rejected', mode);
    if (mode === 'abort') {
      await page.evaluate(() => window.__yuwenLocal.put('/uploads/after-abort', Uint8Array.of(63)));
    }
    await page.goto('http://restore.test/index.html?from=intro');
    await ready();
    const stored = await page.evaluate(() => {
      const files = window.__yuwenLocal.files;
      return [files.get('/uploads/original')?.[0], files.get('/uploads/restored')?.[0]];
    });
    assert.deepEqual(stored, success ? [undefined, 42] : [17, undefined], mode);
    console.log(mode + ' OK');
    if (mode === 'abort') {
      assert.equal(await page.evaluate(() => window.__yuwenLocal.files.get('/uploads/after-abort')?.[0]), 63);
    }
  }
} finally { await browser.close(); }
