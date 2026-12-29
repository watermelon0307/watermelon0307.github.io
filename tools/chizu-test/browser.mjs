// 起司測試共用：開瀏覽器（全機最多同時 5 個，多的排隊）、標準螢幕尺寸、收錯誤。
import { createRequire } from 'node:module';
import { mkdirSync, openSync, writeSync, closeSync, readFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
const SLOTS = +process.env.CHIZU_BROWSERS || 5, LOCKS = join(tmpdir(), 'chizu-browser-slots');
export const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  small: { viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true },
  tablet: { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true },
  land: { viewport: { width: 1180, height: 820 }, isMobile: true, hasTouch: true },            // 平板橫放
  pro: { viewport: { width: 1366, height: 1024 }, isMobile: true, hasTouch: true },            // 大平板橫放
  desktop: { viewport: { width: 1440, height: 900 } }
};
const LATER = /^\/chizu\/(modules\/flow\/float|flow\/(nodes\/index|generate|templates\/index))\.mjs/;   // Flow 還沒做的檔案，做好就刪掉這行
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

async function slot() {
  mkdirSync(LOCKS, { recursive: true });
  for (;;) {
    for (let i = 0; i < SLOTS; i++) {
      const f = join(LOCKS, 'slot-' + i);
      try { const fd = openSync(f, 'wx'); writeSync(fd, String(process.pid)); closeSync(fd); return () => { try { unlinkSync(f); } catch { /* 已經清掉 */ } }; }
      catch { try { const pid = +readFileSync(f, 'utf8'); if (pid && !alive(pid)) unlinkSync(f); } catch { /* 剛好被釋放 */ } }
    }
    await new Promise((r) => setTimeout(r, 400));
  }
}

// fn({ browser, url, open })；open({size, dark, path, reduced, dsf, init}) → page（page.errors 收集錯誤）
export async function withBrowser(fn, { args = [], manifest, respond } = {}) {
  const free = await slot(), site = await serve(0,{manifest, respond});
  const done = () => free();
  process.once('exit', done);
  for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => { done(); process.exit(1); });
  const engine=process.env.CHIZU_BROWSER||'chromium';
  if(!['chromium','webkit','firefox'].includes(engine))throw Error('CHIZU_BROWSER 必須是 chromium、webkit 或 firefox');
  const browser = await require('playwright')[engine].launch({ args, env: { ...process.env, LANG: 'C.UTF-8' } });   // 沒有設語系時，下載的中文檔名會變成 download
  try {
    const open = async ({ size = 'phone', dark = false, path = '/chizu/', reduced = false, dsf = 1, init, permissions = [], clock, fixedTime, language } = {}) => {
      // Firefox 不提供 isMobile。仍保留指定的視窗尺寸與觸控能力。
      const viewport={...(SIZES[size]||size)};
      if(engine==='firefox')delete viewport.isMobile;
      const ctx = await browser.newContext({ ...viewport, deviceScaleFactor: dsf, colorScheme: dark ? 'dark' : 'light', reducedMotion: reduced ? 'reduce' : 'no-preference', locale: 'zh-TW', timezoneId: 'Asia/Taipei', permissions, serviceWorkers: 'block' });
      const page = await ctx.newPage();
      page.setDefaultTimeout(15000);
      page.errors = [];
      page.on('pageerror', (e) => /Service worker is disabled because the context is sandboxed/.test(e.message) || page.errors.push('例外 ' + (e.stack || e.message).slice(0, 600)));
      // 本站的檔案載不到，瀏覽器的訊息沒有寫是哪一個，由下面的 response 記
      page.on('console', (m) => { if (m.type() === 'error' && !(m.text().startsWith('Failed to load resource') && m.location().url?.startsWith(site.url))) page.errors.push('console ' + m.text().slice(0, 400)); });
      page.on('response', (r) => { const u = r.url().slice(site.url.length); if (r.status() >= 400 && r.url().startsWith(site.url) && !LATER.test(u)) page.errors.push(r.status() + ' ' + u); });
      // clock：'09:00' 表示頁面以為現在是今天早上九點，之後照常走（結果會隨時刻變的測試用）
      // 換月、跨年與不同語言都在載入應用之前設定，避免中途重載打斷背景模組。
      if (language) await page.addInitScript(l=>localStorage.setItem('warmth.lang',l),language);
      if (fixedTime) await page.clock.setFixedTime(new Date(fixedTime));
      else if (clock) await page.clock.install({ time: new Date(`${new Date().toLocaleDateString('sv', { timeZone: 'Asia/Taipei' })}T${clock}:00+08:00`) });
      // 無畫面的 Chromium 一問「能不能離線辨識語音」整頁就當掉，測試裡拿掉這個問法
      await page.addInitScript(() => { for (const k of ['SpeechRecognition', 'webkitSpeechRecognition']) if (window[k]?.available) Object.defineProperty(window[k], 'available', { value: undefined }); });
      if (init) await page.addInitScript(init);
      await page.goto(site.url + path, { waitUntil: 'load' });
      return page;
    };
    // WebKit 的離線模擬會在請求到達 service worker 前中止導覽。
    // 改為直接關閉本次測試專用的伺服器，確保離線重開只能用快取。
    const goOffline = ctx => engine==='webkit' ? site.close() : ctx.setOffline(true);
    return await fn({ browser, url: site.url, open, goOffline });
  } finally { await browser.close().catch(() => {}); if(site.server.listening)await site.close(); done(); process.removeListener('exit', done); }
}

// waitForFunction 會把 Promise 當成已符合的結果，即使它最後回傳 false。
// 先取得同一頁面的模組，再以同步條件等到實際資料出現。
export async function waitForModuleState(page, path, condition, arg) {
  const mod = await page.evaluateHandle(url => import(url), path);
  let result;
  try {
    result = await page.waitForFunction(condition, {mod, arg});
    if (await result.jsonValue() !== true) throw Error('請用同步條件確認模組狀態');
  } finally {
    await result?.dispose();
    await mod.dispose();
  }
}

// 頁面有沒有左右捲動（含是哪個元素撐出去的）
export const overflow = (page) => page.evaluate(() => {
  const w = document.documentElement.clientWidth, bad = [];
  if (document.documentElement.scrollWidth <= w + 1) return [];
  for (const el of document.body.querySelectorAll('*')) { const r = el.getBoundingClientRect(); if (r.width && r.right > w + 1 && getComputedStyle(el).position !== 'fixed') { bad.push(`${el.tagName.toLowerCase()}.${String(el.className?.baseVal ?? el.className).split(' ').slice(0, 2).join('.')} 右緣 ${Math.round(r.right)}`); if (bad.length > 5) break; } }
  return bad.length ? bad : ['捲動寬度 ' + document.documentElement.scrollWidth];
});

// 給單檔內依序跑的 node:test。每例使用獨立的 context，結束後釋放分頁，
// 避免前一次的背景計時、畫布和提醒影響下一例。多分頁測試可在同一例內共用。
export async function withTestCases(fn,options) {
  const {afterEach}=await import('node:test');
  return withBrowser(runner=>{
    afterEach(()=>Promise.all(runner.browser.contexts().map(ctx=>ctx.close())));
    return fn(runner);
  },options);
}
