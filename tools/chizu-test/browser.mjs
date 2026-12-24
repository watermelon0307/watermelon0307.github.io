// 起司測試共用：開瀏覽器（全機最多同時 5 個，多的排隊）、標準螢幕尺寸、收錯誤。
import { createRequire } from 'node:module';
import { mkdirSync, openSync, writeSync, writeFileSync, closeSync, readFileSync, readdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
const SLOTS = +process.env.CHIZU_BROWSERS || 5, LOCKS = join(tmpdir(), 'chizu-browser-slots');
export const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  small: { viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true },
  tablet: { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 } }
};
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

// 位子滿了就排隊，先來的先進去。以前是大家一起搶，忙的時候有的測試會一直搶不到
let asked = 0;
async function slot() {
  mkdirSync(LOCKS, { recursive: true });
  const mine = `wait-${String(Date.now()).padStart(15, '0')}-${process.pid}-${asked++}`, drop = (f) => { try { unlinkSync(join(LOCKS, f)); } catch { /* 已經清掉 */ } };
  writeFileSync(join(LOCKS, mine), '');
  try {
    for (;;) {
      const names = readdirSync(LOCKS), line = names.filter((f) => { if (!f.startsWith('wait-')) return false; if (alive(+f.split('-')[2])) return true; drop(f); return false; }).sort(), free = [];
      for (let i = 0; i < SLOTS; i++) { const f = 'slot-' + i; if (!names.includes(f)) free.push(f); else try { const pid = +readFileSync(join(LOCKS, f), 'utf8'); if (pid && !alive(pid)) { drop(f); free.push(f); } } catch { /* 剛好被釋放 */ } }
      if (line.indexOf(mine) < free.length) for (const f of free) try { const fd = openSync(join(LOCKS, f), 'wx'); writeSync(fd, String(process.pid)); closeSync(fd); return () => drop(f); } catch { /* 被別人先拿走了 */ }
      await new Promise((r) => setTimeout(r, 300));
    }
  } finally { drop(mine); }
}

// 測試的人不會半夜用芝芝：台灣時間 0～8 點跑的時候，把畫面裡的時鐘往回撥十小時（變成前一天 14～22 點）。
// 不然凌晨說「明天」會多問一句是哪一天，Node 這邊（UTC）和畫面的日期也會差一天。要用真的時間就傳 realClock: true
export const hourIn = (d, tz) => +new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: tz }).format(d);
export function shiftClock(off) {
  const D = Date, now = D.now.bind(D); if (D.__shifted) return;
  globalThis.Date = new Proxy(D, { construct: (T, a, N) => (a.length ? Reflect.construct(T, a, N === globalThis.Date ? T : N) : new T(now() + off)), apply: () => new D(now() + off).toString(), get: (T, k) => (k === 'now' ? () => now() + off : k === '__shifted' ? true : Reflect.get(T, k)) });
}
// Playwright 的 waitForFunction 碰到回傳 Promise 的條件，會當場算成立（Promise 這個東西本身就不是空的），等於沒有等、也沒有檢查。
// 補成真的等到答案是「是」；一直不是就逾時
let mended = false;
function mendWait(page) {
  if (mended) return; mended = true;
  const F = Object.getPrototypeOf(page.mainFrame()), was = F.waitForFunction;
  F.waitForFunction = async function (fn, arg, o = {}) {
    // 沒寫 timeout 時用這一頁的預設（setDefaultTimeout）。新版 Playwright 的 _timeoutSettings.timeout() 回的是 { timeout } 不是數字：
    // 直接拿來加會變成算不出來的期限，條件一直不成立時就永遠等下去，整個檔案卡到被外面停掉
    // 問頁面預設時不把呼叫的人寫的 timeout 帶進去：寫壞的（NaN 也算數字）Playwright 會原樣還回來，結果跳過頁面預設、退到 30 秒
    const ms = (v) => (typeof v === 'number' && v >= 0 ? v : undefined), own = this._page?._timeoutSettings?.timeout?.({});
    const limit = ms(o?.timeout) ?? ms(own) ?? ms(own?.timeout) ?? 30000, end = limit ? Date.now() + limit : Infinity;
    for (;;) {
      const h = await was.call(this, fn, arg, { ...o, timeout: limit ? Math.max(1, end - Date.now()) : 0 });
      if (await h.evaluate((v) => !!v)) return h;
      await h.dispose();
      if (Date.now() >= end) throw Object.assign(new Error(`waitForFunction: Timeout ${limit}ms exceeded.\n條件一直沒有成立：${String(fn).slice(0, 300)}`), { name: 'TimeoutError' });
      await new Promise((r) => setTimeout(r, 50));
    }
  };
}
// CHIZU_BUSY='clipper|reader'：別人正在寫的模組先不算錯。只在邊寫邊測時用，上線前的檢查不設。
const BUSY = process.env.CHIZU_BUSY ? new RegExp(process.env.CHIZU_BUSY) : null;
// fn({ browser, url, open })；open({size, dark, path, reduced, dsf, init, realClock}) → page（page.errors 收集錯誤）
export async function withBrowser(fn, { args = [] } = {}) {
  const free = await slot(), site = await serve();
  const done = () => free(), stop = () => { done(); process.exit(1); };
  process.once('exit', done);
  for (const s of ['SIGINT', 'SIGTERM']) process.once(s, stop);
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args, env: { ...process.env, LC_ALL: 'C.UTF-8' } });          // 系統語系不是 UTF-8 時，Chromium 會把中文檔名換成 download
  const make = browser.newContext.bind(browser), plain = async (o) => { const c = await make(o), n = c.newPage.bind(c); c.on('page', mendWait); c.newPage = async () => { const p = await n(); mendWait(p); return p; }; return c; }, night = hourIn(new Date(), 'Asia/Taipei') < 8;       // 同一個測試裡開的每一頁、每一台都要一樣
  browser.newContext = async (o) => { const c = await plain(o); if (night) await c.addInitScript(shiftClock, -36e6); return c; };
  try {
    const open = async ({ size = 'phone', dark = false, path = '/chizu/', reduced = false, dsf = 1, init, permissions = [], realClock = false } = {}) => {
      const ctx = await (realClock ? plain : browser.newContext)({ ...(SIZES[size] || size), deviceScaleFactor: dsf, colorScheme: dark ? 'dark' : 'light', reducedMotion: reduced ? 'reduce' : 'no-preference', locale: 'zh-TW', timezoneId: 'Asia/Taipei', permissions, serviceWorkers: 'block' });
      const page = await ctx.newPage();
      page.setDefaultTimeout(15000);
      page.errors = [];
      const note = (text, from = '') => { if (!BUSY?.test(text + from)) page.errors.push(text); };
      page.on('pageerror', (e) => note('例外 ' + (e.stack || e.message).slice(0, 600)));
      page.on('console', (m) => { if (m.type() === 'error') note('console ' + m.text().slice(0, 400), m.location()?.url); });
      page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(site.url)) note(r.status() + ' ' + r.url().slice(site.url.length)); });
      if (init) await page.addInitScript(init);
      await page.goto(site.url + path, { waitUntil: 'load' });
      return page;
    };
    return await fn({ browser, url: site.url, open });
  } finally { await browser.close().catch(() => {}); await site.close(); done(); process.removeListener('exit', done); for (const s of ['SIGINT', 'SIGTERM']) process.removeListener(s, stop); }   // 一個檔案開很多次瀏覽器時，聽訊號的不能越積越多
}

// 頁面有沒有左右捲動（含是哪個元素撐出去的）
export const overflow = (page) => page.evaluate(() => {
  const w = document.documentElement.clientWidth, bad = [];
  if (document.documentElement.scrollWidth <= w + 1) return [];
  for (const el of document.body.querySelectorAll('*')) { const r = el.getBoundingClientRect(); if (r.width && r.right > w + 1 && getComputedStyle(el).position !== 'fixed') { bad.push(`${el.tagName.toLowerCase()}.${String(el.className?.baseVal ?? el.className).split(' ').slice(0, 2).join('.')} 右緣 ${Math.round(r.right)}`); if (bad.length > 5) break; } }
  return bad.length ? bad : ['捲動寬度 ' + document.documentElement.scrollWidth];
});
