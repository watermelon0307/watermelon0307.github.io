/* 餘溫介紹影片 · 用「掃碼」登入使用者自己的音樂帳號（只在錄影用的瀏覽器資料夾裡留通行證，不進版控）
   打開正式站（音樂後台只認正式站的來源）→ 音樂頁 → 按「扫码登入」→ 把二維碼存成圖 → 等使用者用 App 掃 → 登入後結束。
   資料夾：$CAP_SCRATCH/ncm/profile（Chromium profile，內含登入通行證：用完請刪）
   輸出：  $CAP_SCRATCH/ncm/qr.png、status.json（state: qr | ok | timeout | error）

   node ncm-login.js [--minutes 12] */
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const SITE = process.env.CAP_LIVE || 'https://watermelon0307.github.io';
const DIR = path.join(process.env.CAP_SCRATCH || '/tmp/claude-0/s/240464124309/scratchpad', 'ncm');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const MIN = +arg('minutes', 12);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const put = (o) => fs.writeFileSync(path.join(DIR, 'status.json'), JSON.stringify(Object.assign({ at: new Date().toISOString() }, o)));

(async () => {
  fs.mkdirSync(DIR, { recursive: true });
  const ctx = await chromium.launchPersistentContext(path.join(DIR, 'profile'), { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'zh-CN', timezoneId: 'Asia/Shanghai', isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.addInitScript(() => {
    try { window.YOWEN_AUTH_CONFIG = { provider: 'demo' }; } catch (e) { /* 略過 */ }
    try {
      const ls = localStorage, ss = sessionStorage;
      ls.setItem('warmth.lang', 'zh-Hans');
      if (!ls.getItem('yowen_session')) ls.setItem('yowen_session', JSON.stringify({ id: 'u_capture_demo', login: 'demo@warmth.local', nick: '小满' }));
      ss.setItem('warmth.intro.session', '1'); ss.setItem('yw_boot', '1'); ls.setItem('warmth.create.done', '1');
    } catch (e) { /* 略過 */ }
  });
  const page = ctx.pages()[0] || await ctx.newPage();
  await page.goto(SITE + '/?skipOnboarding=1', { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => !!(window.WarmthOS && !document.documentElement.classList.contains('wos-boot')), null, { timeout: 90000 });
  await sleep(2500);
  await page.evaluate(() => window.WarmthOS.nav('Music.dc.html', {}));
  await sleep(6000);
  const frames = () => page.frames();
  const inAll = async (fn, a) => { for (const f of frames()) { try { const r = await f.evaluate(fn, a); if (r) return r; } catch (e) { /* 換下一個 */ } } return null; };
  const auth = () => inAll(() => { try { return localStorage.getItem('warmth.ncm.auth') ? 1 : 0; } catch (e) { return 0; } });
  if (await auth()) { put({ state: 'ok', note: '已經登入過' }); await ctx.close(); return; }
  const clickQr = () => inAll(() => { const b = document.querySelector('.wos-ncm button[data-n="qr"]'); if (b) { b.click(); return 1; } return 0; });
  const qrSrc = () => inAll(() => { const i = document.querySelector('.wos-ncm .qr img'); return i ? i.src : null; });
  const msg = () => inAll(() => { const p = document.querySelector('.wos-ncm .qst'); const c = document.querySelector('.wos-ncm'); return (p ? p.textContent : '') || (c ? c.innerText.slice(0, 160) : ''); });
  if (!(await clickQr())) { await page.screenshot({ path: path.join(DIR, 'fail.png') }); put({ state: 'error', note: '找不到扫码登入的按钮', msg: await msg() }); await ctx.close(); return; }
  let last = '', n = 0; const t0 = Date.now();
  for (;;) {
    await sleep(1500);
    if (await auth()) { await sleep(4000); await page.screenshot({ path: path.join(DIR, 'after.png') }); put({ state: 'ok' }); break; }
    const src = await qrSrc(), m = (await msg()) || '';
    if (src && src !== last) { last = src; n++; fs.writeFileSync(path.join(DIR, 'qr.png'), Buffer.from(src.split(',')[1], 'base64')); put({ state: 'qr', n, msg: m }); console.log('QR #' + n, m); }
    else if (!src && n === 0 && Date.now() - t0 > 90000) { await page.screenshot({ path: path.join(DIR, 'fail.png') }); put({ state: 'error', note: '90 秒拿不到二維碼', msg: m }); break; }
    if (/过期|過期|失效|重新/.test(m) && !/扫描|掃描/.test(m)) { await clickQr(); }
    if (Date.now() - t0 > MIN * 60000) { put({ state: 'timeout', msg: m }); break; }
  }
  await ctx.close();
})().catch((e) => { try { put({ state: 'error', note: String(e).slice(0, 300) }); } catch (x) { /* 略過 */ } console.error(e); process.exit(1); });
