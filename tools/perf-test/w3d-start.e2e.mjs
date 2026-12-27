// 用曾經告警的組合併行打開三頁。巡檢進入頁面時，GPU 可能還在忙，
// 所以額外等到每個場景真的送出三角形、結束暖機且畫布可見才量測。
import assert from 'node:assert/strict';
import { localBrowser } from '../check/browser-fixture.mjs';

const { browser, page: probe, base, srv } = await localBrowser({ width: 390, height: 844 },
  ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required']);
const scenes = [
  ['Mystery', '#myhall3d', 'zh-Hans', 'mint', 820, 1180],
  ['RoundTable', '.rt-idle3d.in', 'zh-Hant', 'graphite', 1280, 800],
  ['Wander', '#wg .wg-stage', 'zh-Hant', 'mint', 390, 844]
];

async function visible([name, selector, lang, tone, width, height]) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: width < 1000,
    isMobile: width < 600, deviceScaleFactor: 1, serviceWorkers: 'block' });
  try {
    await ctx.route('**/*', r => new URL(r.request().url()).origin === base ? r.continue() : r.abort());
    const page = await ctx.newPage();
    const errors = [];
    let workers = 0;
    page.on('pageerror', e => errors.push(e.message));
    page.on('worker', w => { if (w.url().endsWith('/w3d-gpu.js')) workers++; });
    await page.addInitScript(({ lang, tone }) => {
      localStorage.setItem('warmth.lang', lang);
      localStorage.setItem('warmth.ui.tone', tone);
      window.peak = 0;
      new PerformanceObserver(l => {
        for (const task of l.getEntries()) window.peak = Math.max(window.peak, task.duration);
      }).observe({ type: 'longtask', buffered: true });
    }, { lang, tone });
    await page.goto(base + '/os/' + name + '.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(q => {
      const s = document.querySelector(q)?.__w3dStage;
      if (!s?.stats.calls || !s.stats.triangles || !s.frame || s.disposed) return false;
      return s.canvas.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
        s.canvas.getBoundingClientRect().width > 0 && !s.renderer.getContext().isContextLost();
    }, selector, { timeout: 90000 });
    const stats = await page.evaluate(q => {
      const s = document.querySelector(q).__w3dStage;
      return { ready: Math.round(performance.now()), peak: window.peak, calls: s.stats.calls,
        triangles: s.stats.triangles, stages: window.W3D.stages.size, soft: window.W3D.gpu.soft,
        baked: !!s.scene.environment?.userData.w3dBaked };
    }, selector);
    console.log(name, JSON.stringify({ ...stats, workers }));
    assert.deepEqual(errors, []);
    assert.equal(workers, 1, name + ' 使用一次背景偵測');
    assert.equal(stats.stages, 1, name + ' 不重複掛載');
    if (name !== 'RoundTable' && stats.soft) assert.ok(stats.baked, name + ' 使用預先烘焙的暖光');
    if (stats.peak > 4000) console.warn('::warning::' + name + ' 首幀前長任務 ' + stats.peak + ' ms');

    // 從入口切到不顯示此場景的頁面。慢回呼不能重新掛上已離開的場景。
    const old = await page.evaluateHandle(q => document.querySelector(q).__w3dStage, selector);
    const leave = { Mystery: '#mytabs [data-v="shelf"]', RoundTable: '.rt-tabs [data-v="records"]', Wander: '.wg-skip.all' };
    await page.locator(leave[name]).click({ timeout: 20000 });
    await page.waitForFunction(s => s.disposed && !s.canvas.isConnected && !W3D.stages.has(s), old);
    await old.dispose();
    assert.deepEqual(errors, []);
    console.log('✓', name, '已卸載');
  } finally { await ctx.close(); }
}

// 故意扣住模組，不把這次故障注入當成效能樣本。到達原本的降級條件後，
// 先用大廳入口翻頁再返回，確認只接手還存在的容器。暖機中離開也要能釋放。
async function lateHall() {
  let resume;
  const pending = new Promise(resolve => { resume = resolve; });
  await probe.route('**/os/mystery-3d.js', async route => {
    await pending;
    await route.continue();
  });
  try {
    await probe.goto(base + '/os/Mystery.html', { waitUntil: 'domcontentloaded' });
    await probe.waitForFunction(() => window.MYS?.D3.st === 'fail');
    await probe.locator('#myhall25 [data-z="shelf"]').click();
    await probe.locator('#my[data-screen="shelf"]').waitFor();
    await probe.locator('#mytabs [data-v="hall"]').click();
    resume();
    await probe.waitForFunction(() => window.W3D?.stages.size === 1, null, { timeout: 30000 });
    assert.equal(await probe.locator('#myhall3d canvas').count(), 1);
    await probe.locator('#mytabs [data-v="shelf"]').click();
    await probe.waitForFunction(() => W3D.stages.size === 0);
    console.log('✓ 大廳延遲載入、切換與卸載');
  } finally { resume(); }
}

// 暫扣光照資料，行李介面仍可直接跳過。回應送達後不應再打開舊舞台。
async function lateLight() {
  const url = '**/os/w3d-warm-room.bin';
  let resume, requested = false;
  const pending = new Promise(resolve => { resume = resolve; });
  await probe.route(url, async route => {
    requested = true;
    await pending;
    await route.continue();
  });
  try {
    await probe.goto(base + '/os/Wander.html', { waitUntil: 'domcontentloaded' });
    await probe.locator('#wg .wg-loading').waitFor({ timeout: 20000 });
    await probe.locator('#wg .wg-skip.all').click();
    assert.ok(requested);
    await probe.locator('#wg').waitFor({ state: 'detached' });
    resume();
    await probe.evaluate(() => W3D.env.prepareRoom());
    assert.equal(await probe.locator('#wg').count(), 0);
    assert.equal(await probe.evaluate(() => [...W3D.stages].some(s => s.el.matches('.wg-stage'))), false);
    console.log('✓ 暖光下載中可直接跳過行李，完成後不重建舞台');
  } finally {
    resume();
    await probe.unroute(url);
  }
}

async function compatibility() {
  await probe.route(base + '/probe', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await probe.goto(base + '/probe');
  const result = await probe.evaluate(async () => {
    const { detectGPU } = await import('/os/w3d-gpu.js');
    const key = 'warmth.3d.gpu';
    sessionStorage.removeItem(key);
    window.Worker = undefined;
    const fallback = await detectGPU();
    HTMLCanvasElement.prototype.getContext = () => null;
    const cached = await detectGPU();
    sessionStorage.removeItem(key);
    const unavailable = await detectGPU();
    return { fallback, cached, unavailable, failedCache: sessionStorage.getItem(key) };
  });
  assert.ok(result.fallback.ok && result.fallback.maxTex > 0);
  assert.deepEqual(result.cached, result.fallback);
  assert.equal(result.unavailable.ok, false);
  assert.equal(result.failedCache, null);
  console.log('✓ 無 Worker、分頁快取、無 WebGL2');
}

try {
  await Promise.all(scenes.map(visible));
  await lateHall();
  await lateLight();
  await compatibility();
} finally {
  await browser.close();
  srv.close();
}

// Also check the on-demand React scene and the shared GL renderer.
await import('./scene-loading.e2e.mjs');
