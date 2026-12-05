/* 餘溫介紹影片 · 音樂系統一鏡到底（390×844，DPR 2，60fps）
   music-demo：音樂首頁左右滑今日推薦 → 搜歌 → 點最佳結果播放 → 播放器（立體）→ 玻璃 → 封套 → CD 墙 → 歌詞 → 收起 → 回主畫面（音樂繼續播）
   每個動作落在哪一格是照影片的小節線排的（第 32–40 小節），點按／滑動的位置存到 src/music-demo.gen.json，影片裡用來畫手指的圈。

   兩種曲庫：
   - 預設：capture/stills/ncm-mock.js 的假曲庫（站上自己的虛構歌曲，主打歌由 CAP_FEATURE_SONG 指定）
   - --live：使用者自己掃碼登入過的音樂帳號（node ncm-login.js），要開正式站錄（音樂後台只認正式站）：
       CAP_BASE=https://watermelon0307.github.io CAP_GOLDEN=<在正式站種好資料的 profile> CAP_NCM_AUTH=<存通行證的檔案> node music-demo.js --live --q 人是猫
     後台的回應第一輪（不存圖）先跑一遍記下來，正式錄的那一輪原樣重放，所以每一格的時間是確定的。通行證只從檔案讀，不進版控。
   --probe：只跑一輪，每 30 格存一張到 scratchpad/mo/ 看流程。 */
'use strict';
const fs = require('fs'), path = require('path');
const live = process.argv.includes('--live'), probe = process.argv.includes('--probe');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const Q = arg('q', '人是猫');
if (!live && !process.env.CAP_FEATURE_SONG) process.env.CAP_FEATURE_SONG = JSON.stringify({ name: Q, artists: ['洛天依'], album: Q, c: ['#7C5488', '#F3B7C8'] });
const A = require('./app'), R = require('./recorder');

// 影片時間（秒）：第 32–40 小節；錄影第 0 格 = b32-0.6
const BAR = { 32: 56.8424, 33: 58.6072, 34: 60.3719, 35: 62.1366, 36: 63.9013, 37: 65.666, 38: 67.4307, 39: 69.1955, 40: 70.9137 };
const T0 = BAR[32] - 0.6, END = BAR[40] + 0.3;
const fr = (t) => Math.round((t - T0) * 60);
const b = BAR[32];
const PLAN = [
  { id: 'swipe1', at: b - 0.25, drag: [300, 250, 120, 250, 14] },
  { id: 'swipe2', at: b + 0.5, drag: [300, 250, 120, 250, 14] },
  { id: 'focus', at: b + 1.2, focus: true },
  { id: 'type1', at: b + 1.4, type: Array.from(Q).slice(0, 1).join('') },
  { id: 'type2', at: b + 1.55, type: Array.from(Q).slice(0, 2).join('') },
  { id: 'type3', at: b + 1.7, type: Q, enter: true },
  { id: 'pick', at: b + 2.75, re: '^最佳结果', sel: 'button' },
  { id: 'open', at: BAR[34] - 0.3, text: '打开播放器', sel: 'button', optional: true },
  { id: 'glass', at: BAR[35], text: '玻璃', sel: '#mfp button', scroll: true },
  { id: 'sleeve', at: BAR[36], text: '封套', sel: '#mfp button', scroll: true },
  { id: 'spine', at: BAR[37], text: 'CD 墙', sel: '#mfp button', scroll: true },
  { id: 'lyrics', at: BAR[38], text: '歌词', sel: '#mfp button' },
  { id: 'collapse', at: BAR[38] + 1.1, text: '缩小播放器', sel: '#mfp button' },
  { id: 'home', at: BAR[38] + 1.6, home: true },
];

(async () => {
  const cache = new Map();
  let apiHost = '';
  const opt = { dpr: 2, css: '.wos-ncm{display:none!important}', verbose: process.argv.includes('--verbose') };
  if (live) {
    const cfg = fs.readFileSync(path.join(A.SITE, 'ncm_web', 'public-config.js'), 'utf8');
    apiHost = new URL((cfg.match(/apiBase:\s*"([^"]+)"/) || [])[1]).host;
    opt.live = true;
    opt.storage = { 'warmth.ncm.auth': fs.readFileSync(process.env.CAP_NCM_AUTH, 'utf8').trim() }; opt.force = ['warmth.ncm.auth'];
    opt.routeExtra = async (ctx) => {
      // 還沒上線的修正（簡體字型）先用工作目錄的檔案
      await ctx.route('**/yw-hans.js*', (route) => route.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body: fs.readFileSync(path.join(A.SITE, 'yw-hans.js'), 'utf8') }));
      // 音樂後台：第一次真的去問，記下來；之後同一個請求原樣重放（正式錄的那一輪因此每格確定）
      await ctx.route('**://' + apiHost + '/**', async (route) => {
        const req = route.request(), key = req.method() + ' ' + req.url() + ' ' + (req.postData() || '');
        if (req.method() === 'OPTIONS') return route.continue();
        let hit = cache.get(key);
        if (!hit) { try { const r = await route.fetch(); hit = { status: r.status(), headers: r.headers(), body: await r.body() }; if (r.status() === 200) cache.set(key, hit); } catch (e) { return route.abort(); } }
        return route.fulfill({ status: hit.status, headers: hit.headers, body: hit.body });
      });
    };
  }
  const app = await A.boot(opt);
  const rec = app.rec;
  const events = [];

  const pass = async (mode) => {   // mode：'dry'（不存圖）｜'probe'（每 30 格存一張）｜'rec'
    const adv = async (n, gap) => { for (let i = 0; i < n; i++) { await app.tick(); await R.sleep(gap == null ? 20 : gap); await rec.step(1); } };
    await rec.page.evaluate(() => window.WarmthOS.nav('Music.dc.html', {}));
    await adv(100);
    const f = await app.waitFrame('Music', 30000);
    if (!f) throw new Error('音樂頁沒有開起來');
    await adv(live ? 360 : 200, live ? 35 : 20);
    const strip = () => f.evaluate(() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { if (/[·・]\s*(网易云|網易雲)/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/\s*[·・]\s*(网易云|網易雲)(音乐|音樂)?/, ''); } }).catch(() => {});
    const find = `(text, sel, re) => { const els = [...document.querySelectorAll(sel || 'button')].filter((x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0; }); const t = (x) => (x.getAttribute('aria-label') || x.innerText || '').replace(/\\s+/g, ' ').trim(); if (re) { const R = new RegExp(re); return els.find((x) => R.test(t(x))) || null; } return els.find((x) => t(x) === text) || els.find((x) => (x.innerText || '').replace(/\\s+/g, '') === text.replace(/\\s+/g, '')) || null; }`;
    const rectOf = (p) => f.evaluate(new Function('a', `const el = (${find})(a[0], a[1], a[2]); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };`), [p.text || '', p.sel, p.re || '']);
    const click = (p) => f.evaluate(new Function('a', `const el = (${find})(a[0], a[1], a[2]); if (el) { el.click(); return true; } return false;`), [p.text || '', p.sel, p.re || '']);
    // 外觀那排選項：只捲那一排自己（scrollIntoView 會把整個播放器一起推走）
    const stripPlan = (p) => f.evaluate(new Function('a', `const el = (${find})(a[0], a[1], ''); if (!el) return null; let q = el.parentElement; while (q && q.scrollWidth <= q.clientWidth + 2) q = q.parentElement; if (!q || q.id === 'mfp') return null; window.__capStrip = q; const pr = q.getBoundingClientRect(), r = el.getBoundingClientRect(); const to = Math.max(0, Math.min(q.scrollWidth - q.clientWidth, q.scrollLeft + (r.left + r.width / 2) - (pr.left + pr.width / 2))); return { from: q.scrollLeft, to };`), [p.text, p.sel]);
    const stripSet = (v) => f.evaluate((v) => { if (window.__capStrip) window.__capStrip.scrollLeft = v; const m = document.querySelector('#mfp'); if (m) m.scrollLeft = 0; }, v);
    const setQ = (v) => f.evaluate((v) => { const el = document.querySelector('#mq'); if (!el) return false; el.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); return true; }, v);
    const enter = () => f.evaluate(() => { const el = document.querySelector('#mq'); if (!el) return; for (const ty of ['keydown', 'keypress', 'keyup']) el.dispatchEvent(new KeyboardEvent(ty, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true })); const fm = el.closest('form'); if (fm) fm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    await strip();

    const total = fr(END), steps = {}, ev = [];
    const add = (k, fn) => { (steps[k] = steps[k] || []).push(fn); };
    for (const p of PLAN) {
      const k = fr(p.at);
      if (p.drag) { add(k, async () => { const [x0, y0, x1, y1, n] = p.drag; app.drag(x0, y0, x1, y1, n); ev.push({ id: p.id, frame: k, t: +(k / 60).toFixed(3), drag: p.drag }); }); continue; }
      if (p.focus) { add(k, async () => { const r = await f.evaluate(() => { const el = document.querySelector('#mq'); if (!el) return null; el.focus(); const r = el.getBoundingClientRect(); return { x: r.left + 120, y: r.top + r.height / 2 }; }); ev.push({ id: p.id, frame: k, t: +(k / 60).toFixed(3), x: r && r.x, y: r && r.y }); }); continue; }
      if (p.type) { add(k, async () => { await setQ(p.type); if (p.enter) await enter(); ev.push({ id: p.id, frame: k, t: +(k / 60).toFixed(3), text: p.type }); }); continue; }
      if (p.home) { add(k, async () => { await rec.page.evaluate(() => window.WarmthOS.home()); ev.push({ id: p.id, frame: k, t: +(k / 60).toFixed(3) }); }); continue; }
      if (p.scroll) {
        let plan = null; const N = 20, S0 = k - 28;
        add(S0, async () => { plan = await stripPlan(p); if (plan) ev.push({ id: p.id + '-strip', frame: S0, t: +(S0 / 60).toFixed(3), from: plan.from, to: plan.to }); });
        for (let j = 1; j <= N; j++) add(S0 + j, async () => { if (!plan) return; const u = j / N, e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; await stripSet(plan.from + (plan.to - plan.from) * e); });
      }
      add(k, async () => {
        const r = await rectOf(p); const ok = r ? await click(p) : false;
        if (!ok && p.optional) return;
        ev.push({ id: p.id, frame: k, t: +(k / 60).toFixed(3), ok, x: r ? +r.x.toFixed(1) : null, y: r ? +r.y.toFixed(1) : null });
        console.log('  ' + mode + ' ' + p.id + ' @' + k, ok, JSON.stringify(r));
      });
    }
    // 外觀會記在這台裝置上：預跑那一輪收尾前切回「立体」，正式錄的那一輪打開播放器才會從立體開始
    if (mode === 'dry') add(fr(BAR[38] + 1.45), async () => { await click({ text: '立体', sel: '#mfp button' }); });
    const gap = mode === 'rec' ? 25 : live ? 60 : 20;   // 第一輪給真的網路多一點時間
    const onFrame = async (i) => { await app.tick(); if (i % 15 === 0) await strip(); for (const fn of steps[i] || []) await fn(); await R.sleep(gap); };
    if (mode === 'rec') {
      const n = await rec.record({ name: 'music-demo', frames: total, quality: 94, onFrame, note: '音樂系統一鏡到底' + (live ? '（使用者自己的音樂帳號，正式站）' : '（示範曲庫）') + '：首頁左右滑 → 搜「' + Q + '」→ 點最佳結果播放 → 立體 → 玻璃 → 封套 → CD 墙 → 歌詞 → 收起 → 回主畫面（音樂繼續播）。動作落點照影片第 32–40 小節排；第 0 格 = 影片 ' + T0.toFixed(3) + ' 秒。不循環。' });
      console.log('錄好 music-demo：' + n + ' 格');
    } else {
      for (let i = 0; i < total; i++) { await onFrame(i); await rec.step(1); if (mode === 'probe' && i % 30 === 29) await app.shot('mdemo-p' + String(i + 1).padStart(4, '0')); }
    }
    return ev;
  };

  if (probe) { console.log(JSON.stringify(await pass('probe'))); await app.close(); return; }
  if (live) {
    await pass('dry');
    console.log('第一輪跑完，後台回應記了 ' + cache.size + ' 筆；重新開機正式錄');
    await rec.goto(A.BASE + '/?skipOnboarding=1');
    await rec.pumpUntil(() => !!(window.WarmthOS && !document.documentElement.classList.contains('wos-boot')), { maxMs: 90000 });
    await app.waitFrame('Home', 60000);
    await rec.pump(2500, 20);
  }
  const ev = await pass('rec');
  fs.writeFileSync(path.join(R.ROOT, 'src', 'music-demo.gen.json'), JSON.stringify({ t0: T0, fps: 60, live, q: Q, events: ev }, null, 1));
  console.log(JSON.stringify(ev));
  await app.close();
})().catch((e) => { console.error(e); process.exit(1); });
