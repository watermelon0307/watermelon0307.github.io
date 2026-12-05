/* 餘溫介紹影片 · 確定性逐格錄製器
   每錄一格，頁面的時間剛好前進 1/60 秒（見 vt-init.js），所以錄出來的動作一定平順，不受這台機器算圖快慢影響。

   用法（在別的腳本裡）：
     const R = require('./recorder');
     const rec = await R.open({ url: 'http://127.0.0.1:8765/', width: 390, height: 844, dpr: 2, mobile: true });
     await rec.pump(2000);                                   // 不存圖，只讓時間往前走 2 秒（等載入）
     await rec.pumpUntil(() => !!document.querySelector('.ready'));
     await rec.record({ name: 'home', seconds: 4, onFrame: async (i) => { if (i === 60) await rec.tap(100, 200); } });
     await rec.close();
   輸出：tools/intro-video/public/cap/seq/<name>/00001.jpg…，並更新 public/cap/seq.json。

   注意：時間被接管之後，Playwright 內建會等 rAF／計時器的動作（locator.click 的穩定檢查、waitForFunction、waitForTimeout 之外的自動等待）會卡住，
   所以點擊一律用 rec.tap / rec.click（直接送輸入事件），等待一律用 rec.pump / rec.pumpUntil。 */
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');

const FPS = 60, DT = 1000 / FPS;
const ROOT = path.resolve(__dirname, '..', '..');
const SEQ = path.join(ROOT, 'public', 'cap', 'seq');
const MANIFEST = path.join(ROOT, 'public', 'cap', 'seq.json');
const ARGS = ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--mute-audio'];
const CAP_CSS = `
*{caret-color:transparent!important}
::-webkit-scrollbar{display:none!important;width:0!important;height:0!important}
#wos-reload,.yid-gate,.wos-toast,.yw-diag,.yw-diag-fab,#yw-diag,.wos-install,.wos-install-tip,.yw-notice,.yw-ads,[data-cap-hide]{display:none!important}
body>button[role="status"]{display:none!important}
`;
function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (/^Singleton|^lockfile$|^DevToolsActivePort$/.test(e.name)) continue;
    const a = path.join(src, e.name), b = path.join(dst, e.name);
    if (e.isDirectory()) { if (/^(Cache|Code Cache|GPUCache|GrShaderCache|ShaderCache|DawnCache|DawnGraphiteCache|DawnWebGPUCache|component_crx_cache|Crashpad)$/.test(e.name)) continue; copyDir(a, b); }
    else if (e.isFile()) fs.copyFileSync(a, b);
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pad = (n) => String(n).padStart(5, '0');

async function open(o) {
  o = Object.assign({ width: 390, height: 844, dpr: 2, mobile: false, lang: 'zh-Hans', epoch: '2026-12-05T21:30:00+08:00', storage: {}, session: {}, quiet: false }, o || {});
  const ctxOpt = { viewport: { width: o.width, height: o.height }, deviceScaleFactor: o.dpr, locale: 'zh-CN', timezoneId: 'Asia/Shanghai', isMobile: !!o.mobile, hasTouch: !!o.mobile, serviceWorkers: 'block',
    colorScheme: o.colorScheme || 'light', reducedMotion: 'no-preference', permissions: ['geolocation'], geolocation: { latitude: 31.23, longitude: 121.47 } };
  let browser = null, context = null, tmpProfile = null;
  if (o.profile) {
    // 從「種好資料的 profile」複製一份來開（另一支 capture/stills/seed.js 做的），每次狀態相同、互不干擾
    tmpProfile = fs.mkdtempSync(path.join(require('os').tmpdir(), 'warmth-seq-'));
    copyDir(o.profile, tmpProfile);
    context = await chromium.launchPersistentContext(tmpProfile, Object.assign({ args: ARGS.concat(o.args || []) }, ctxOpt));
  } else {
    browser = await chromium.launch({ args: ARGS.concat(o.args || []) });
    context = await browser.newContext(ctxOpt);
  }
  const vt = fs.readFileSync(path.join(__dirname, 'vt-init.js'), 'utf8').replace('__EPOCH__', String(new Date(o.epoch).getTime()));
  await context.addInitScript({ content: vt });
  const ls = Object.assign({ 'warmth.lang': o.lang }, o.storage), ss = o.session;
  await context.addInitScript(({ ls, ss, force }) => {
    try { Object.keys(ls).forEach((k) => { if (localStorage.getItem(k) == null || k === 'warmth.lang' || force.indexOf(k) >= 0) localStorage.setItem(k, ls[k]); }); } catch (e) { /* 略過 */ }
    try { Object.keys(ss).forEach((k) => { if (sessionStorage.getItem(k) == null) sessionStorage.setItem(k, ss[k]); }); } catch (e) { /* 略過 */ }
  }, { ls, ss, force: o.force || [] });
  // 錄影用 CSS：每個頁面、每個 iframe 都打進去（藏掉游標、捲軸、示範提示與「有新版」提示條）
  await context.addInitScript((css) => {
    const put = () => { try { if (!document.documentElement || document.getElementById('seq-css')) return; const st = document.createElement('style'); st.id = 'seq-css'; st.textContent = css; (document.head || document.documentElement).appendChild(st); } catch (e) { /* 略過 */ } };
    put(); document.addEventListener('readystatechange', put); document.addEventListener('DOMContentLoaded', put);
    try { setInterval(put, 150); } catch (e) { /* 略過 */ }   // 有些頁面會 document.open() 重寫整份文件，樣式會跟著不見：定時補回去（虛擬時鐘的計時器）
  }, CAP_CSS + (o.css || ''));
  if (o.init) await context.addInitScript(o.init);
  if (o.route) await o.route(context);
  const page = context.pages()[0] || await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => { errors.push(e.message); if (!o.quiet) console.log('  PAGEERR', String(e.message).slice(0, 200)); });
  const cdp = await context.newCDPSession(page);
  const rec = { browser, context, page, cdp, errors, abs: 0, o };

  rec.goto = async (url) => { await page.goto(url, { waitUntil: 'commit' }); };

  // 讓時間前進 n 格（不存圖）
  rec.step = async (n) => {
    n = n || 1;
    for (let i = 0; i < n; i++) {
      rec.abs += DT;
      for (let tries = 0; ; tries++) {
        try { await page.evaluate(([dt, abs]) => (window.__vt && window.__vt.master.step ? window.__vt.master.step(dt, abs) : null), [DT, rec.abs]); break; }
        catch (e) { if (tries > 40) throw e; await sleep(100); }   // 換頁當下：等新頁面起來再推
      }
    }
  };
  rec.pump = async (ms, realGap) => { const n = Math.max(1, Math.round(ms / DT)); for (let i = 0; i < n; i++) { await rec.step(1); if (realGap) await sleep(realGap); } };
  // 一直推進到頁面裡的條件成立（fn 在頁面裡執行；也可傳 frameSel 找某個 iframe）
  rec.pumpUntil = async (fn, opt) => {
    opt = Object.assign({ maxMs: 60000, realGap: 15, arg: undefined, frame: null }, opt || {});
    const t0 = Date.now();
    for (;;) {
      let ok = false;
      try { const target = opt.frame ? opt.frame() : page; ok = target ? await target.evaluate(fn, opt.arg) : false; } catch (e) { ok = false; }
      if (ok) return true;
      if (Date.now() - t0 > opt.maxMs) return false;
      await rec.step(1); await sleep(opt.realGap);
    }
  };
  rec.frameByUrl = (re) => page.frames().find((f) => re.test(f.url()));

  // 直接送輸入事件（不經過 Playwright 的穩定檢查）
  rec.click = async (x, y) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); };
  rec.tap = async (x, y) => { if (o.mobile) await page.touchscreen.tap(x, y); else await rec.click(x, y); };
  rec.touch = async (type, x, y) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] }); };
  // 找元素中心點（sel 在 frame 裡找；回傳相對整個頁面的座標）
  rec.center = async (sel, frame) => {
    const f = frame || page;
    const box = await f.evaluate((s) => { const el = typeof s === 'string' ? document.querySelector(s) : null; if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; }, sel);
    if (!box) return null;
    if (frame && frame !== page.mainFrame()) {
      const fe = await frame.frameElement(); const off = await fe.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, sx: r.width / (el.clientWidth || r.width), sy: r.height / (el.clientHeight || r.height) }; });
      return { x: off.x + box.x * off.sx, y: off.y + box.y * off.sy, w: box.w, h: box.h };
    }
    return box;
  };

  rec.shot = async (file, opt) => {
    opt = opt || {};
    const type = opt.type || (/\.png$/.test(file) ? 'png' : 'jpeg');
    const p = { format: type, fromSurface: true, captureBeyondViewport: false };
    if (type === 'jpeg') p.quality = opt.quality || 93;
    if (opt.clip) p.clip = Object.assign({ scale: 1 }, opt.clip);
    const r = await cdp.send('Page.captureScreenshot', p);
    fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
  };

  /* 錄一段：{ name, frames | seconds, type: 'jpeg'|'png', alpha, quality, clip, onFrame(i), note, append }
     每格：onFrame(i) → 前進 1/60 秒 → 存圖 */
  rec.record = async (q) => {   // until(i)：每格存完圖後問一次，回 true 就停
    const frames = q.frames || Math.round((q.seconds || (q.until ? 600 : 1)) * FPS);   // 有 until 時 frames／seconds 是上限
    const type = q.type || (q.alpha ? 'png' : 'jpeg'), ext = type === 'png' ? 'png' : 'jpg';
    const dir = path.join(SEQ, q.name);
    let start = 0;
    if (q.append && fs.existsSync(dir)) start = fs.readdirSync(dir).filter((f) => f.endsWith('.' + ext)).length;
    else { fs.rmSync(dir, { recursive: true, force: true }); }
    fs.mkdirSync(dir, { recursive: true });
    if (q.alpha) await cdp.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    const t0 = Date.now(); let done = 0;
    for (let i = 0; i < frames; i++) {
      if (q.onFrame) await q.onFrame(i, start + i);
      await rec.step(1);
      if (q.grab) fs.writeFileSync(path.join(dir, pad(start + i + 1) + '.' + ext), await q.grab(i));
      else await rec.shot(path.join(dir, pad(start + i + 1) + '.' + ext), { type, quality: q.quality, clip: q.clip });
      done = i + 1;
      if (!o.quiet && (i + 1) % 60 === 0) console.log('  ' + q.name + ' ' + (start + i + 1) + (q.until ? '' : '/' + (start + frames)) + '  ' + Math.round((Date.now() - t0) / (i + 1)) + 'ms/格');
      if (q.until && await q.until(i)) break;
    }
    if (q.alpha) await cdp.send('Emulation.setDefaultBackgroundColorOverride', {});
    const total = start + done;
    const w = Math.round((q.clip ? q.clip.width : o.width) * o.dpr), h = Math.round((q.clip ? q.clip.height : o.height) * o.dpr);
    manifest({ name: q.name, dir: 'cap/seq/' + q.name, pattern: '%05d.' + ext, frames: total, fps: FPS, w: q.w || w, h: q.h || h, alpha: !!q.alpha, note: (typeof q.note === 'function' ? q.note() : q.note) || '' });
    return total;
  };

  rec.stats = () => page.evaluate(() => (window.__vt && window.__vt.master.stats ? window.__vt.master.stats() : null)).catch(() => null);
  rec.close = async () => { await context.close().catch(() => {}); if (browser) await browser.close().catch(() => {}); if (tmpProfile) fs.rmSync(tmpProfile, { recursive: true, force: true }); };
  if (o.url) await rec.goto(o.url);
  return rec;
}

function manifest(entry) {
  let list = [];
  try { list = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')); } catch (e) { list = []; }
  list = list.filter((x) => x.name !== entry.name); list.push(entry);
  list.sort((a, b) => a.name.localeCompare(b.name));
  fs.mkdirSync(path.dirname(MANIFEST), { recursive: true });
  fs.writeFileSync(MANIFEST, JSON.stringify(list, null, 2) + '\n');
}

// 抽格拼總覽圖：every＝每幾格取一張；cols＝一列幾張；width＝每張縮到多寬
function sheet(name, out, opt) {
  opt = Object.assign({ every: 30, cols: 8, width: 240, start: 1, count: 0 }, opt || {});
  const dir = path.join(SEQ, name), ext = fs.readdirSync(dir).some((f) => f.endsWith('.png')) ? 'png' : 'jpg';
  const total = fs.readdirSync(dir).filter((f) => f.endsWith('.' + ext)).length;
  const picks = []; for (let i = opt.start; i <= total && (!opt.count || picks.length < opt.count); i += opt.every) picks.push(i);
  const rows = Math.ceil(picks.length / opt.cols);
  const args = ['-v', 'error', '-y'];
  picks.forEach((i) => { args.push('-i', path.join(dir, pad(i) + '.' + ext)); });
  const scaled = picks.map((_, k) => '[' + k + ':v]scale=' + opt.width + ':-2,format=rgba[s' + k + ']').join(';');
  const lay = picks.map((_, k) => (k % opt.cols ? Array.from({ length: k % opt.cols }, (_, j) => 'w' + j).join('+') : '0') + '_' + (k >= opt.cols ? Array.from({ length: Math.floor(k / opt.cols) }, (_, j) => 'h' + (j * opt.cols)).join('+') : '0')).join('|');
  const filter = scaled + ';' + picks.map((_, k) => '[s' + k + ']').join('') + 'xstack=inputs=' + picks.length + ':layout=' + lay + ':fill=0x202830[o]';
  if (picks.length === 1) args.push('-vf', 'scale=' + opt.width + ':-2'); else args.push('-filter_complex', filter, '-map', '[o]');
  args.push('-frames:v', '1', '-q:v', '3', out);
  require('child_process').execFileSync('ffmpeg', args, { stdio: ['ignore', 'inherit', 'inherit'] });
  return { total, picks: picks.length, rows };
}

module.exports = { open, sheet, manifest, FPS, DT, SEQ, ROOT, sleep, pad };

if (require.main === module) {
  // node recorder.js sheet <name> <out.jpg> [every] [cols] [width] [start] [count]
  const a = process.argv.slice(2);
  if (a[0] === 'sheet') console.log(sheet(a[1], a[2], { every: +a[3] || 30, cols: +a[4] || 8, width: +a[5] || 240, start: +a[6] || 1, count: +a[7] || 0 }));
  else console.log('用法：node recorder.js sheet <name> <out.jpg> [every] [cols] [width] [start] [count]');
}
