/* 餘溫介紹影片 · 錄 App 畫面用的共用開機（390×844 手機畫面，虛擬時鐘）
   資料用 capture/stills/seed.js 種好的那份 profile（複製一份來開）；登入走本機示範身分、模型與雲端音樂都用 capture/stills 的假伺服器（不對外連線）。
   轉場保持開著（光幕）。點按一律用滑鼠事件逐格送（按下→隔幾格→放開），拖曳也是逐格移動。

     const A = require('./app');
     const app = await A.boot({ dpr: 2 });          // 進到主畫面
     const home = app.frame('Home');
     await app.press(x, y, 5);                      // 排一個「按下 5 格後放開」的點按（在 record 的 onFrame 裡用 app.tick(i) 推進）
*/
'use strict';
const fs = require('fs'), path = require('path');
const R = require('./recorder');
const BASE = process.env.CAP_BASE || 'http://127.0.0.1:8765';
const SCRATCH = process.env.CAP_SCRATCH || '/tmp/claude-0/s/240464124309/scratchpad';
const GOLDEN = process.env.CAP_GOLDEN || (fs.existsSync(path.join(SCRATCH, 'mo', 'golden-snap')) ? path.join(SCRATCH, 'mo', 'golden-snap') : path.join(SCRATCH, 'cap-profile-golden'));
const SITE = path.resolve(R.ROOT, '..', '..');

async function boot(o) {
  o = Object.assign({ dpr: 2, width: 390, height: 844, query: '?skipOnboarding=1', seedRandom: true }, o || {});
  const stills = require('../stills/boot');
  const seed = JSON.parse(fs.readFileSync(path.join(GOLDEN, 'cap-seed.json'), 'utf8'));
  let mock = null, ncm = null;
  const rec = await R.open({ width: o.width, height: o.height, dpr: o.dpr, mobile: true, profile: GOLDEN, css: o.css || '', storage: o.storage, force: o.force,
    route: async (ctx) => { mock = await stills.mockLLM(ctx, o.mock); if (o.routeExtra) await o.routeExtra(ctx);
      if (o.live) return;   // live：用真的音樂後台（使用者掃碼登入過的 profile），不掛假曲庫
      try { ncm = await require('../stills/ncm-mock').mockNCM(ctx, SITE, BASE); } catch (e) { console.log('ncm-mock 沒掛上：' + e.message); } },
    init: { content: '(' + function (seedRandom, live) {
      try { window.YOWEN_AUTH_CONFIG = { provider: 'demo' }; } catch (e) { /* 略過 */ }
      try {
        const ls = localStorage, ss = sessionStorage;
        if (!ls.getItem('yowen_session')) ls.setItem('yowen_session', JSON.stringify({ id: 'u_capture_demo', login: 'demo@warmth.local', nick: '小满' }));
        ss.setItem('warmth.intro.session', '1'); ss.setItem('yw_boot', '1');
        ls.setItem('warmth.create.done', '1'); if (!live) ls.setItem('warmth.ncm.auth', 'capture-demo'); ls.setItem('warmth.mem.hint', '1');
        ls.removeItem('warmth.fx.trans');                    // 轉場用預設的光幕（種資料時為了截圖關掉過）
      } catch (e) { /* 略過 */ }
      if (seedRandom && window.top === window) { let s = 20261205; const f = function () { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; window.__seqRand = f; }
    }.toString() + ')(' + JSON.stringify(!!o.seedRandom) + ',' + JSON.stringify(!!o.live) + ');' + (o.init || '') } });
  const app = { rec, page: rec.page, seed, mock: () => mock, ncm: () => ncm, BASE, SITE, GOLDEN, SCRATCH };
  rec.page.on('console', (m) => { if (o.verbose && m.type() === 'error') console.log('  [console]', m.text().slice(0, 200)); });

  app.frame = (name) => {
    const fr = rec.page.frames().filter((f) => f !== rec.page.mainFrame() && /\/os\//.test(f.url()));
    if (name) return fr.find((f) => new RegExp('/os/' + name + '(\\.dc)?\\.html').test(f.url())) || null;
    return fr[fr.length - 1] || null;
  };
  app.waitFrame = async (name, maxMs) => { const t0 = Date.now(); for (;;) { const f = app.frame(name); if (f) { const ok = await f.evaluate(() => document.readyState === 'complete').catch(() => false); if (ok) return f; } if (Date.now() - t0 > (maxMs || 30000)) return f; await rec.step(1); await R.sleep(30); } };
  app.api = (p, body, method) => rec.page.evaluate(async ([p, body, method]) => {
    const r = await fetch(p, body === undefined && !method ? undefined : { method: method || 'POST', headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) { j = t; }
    if (!r.ok) throw new Error(p + ' → ' + r.status + ' ' + String(t).slice(0, 200));
    return j;
  }, [p, body, method]);
  app.current = () => rec.page.evaluate(() => { const c = window.WarmthOS && window.WarmthOS.current; return typeof c === 'function' ? c() : (c == null ? null : String(c)); }).catch(() => null);

  // ---- 逐格的輸入：排進佇列，record 的 onFrame 裡叫 app.tick() 執行到期的動作 ----
  let frameNo = 0; const queue = [];
  app.at = (inFrames, fn) => { queue.push({ at: frameNo + Math.max(0, inFrames), fn }); };
  app.tick = async () => { const due = queue.filter((q) => q.at <= frameNo); for (const q of due) { queue.splice(queue.indexOf(q), 1); await q.fn(); } frameNo++; };
  app.press = (x, y, hold) => { app.at(0, async () => { await rec.page.mouse.move(x, y); await rec.page.mouse.down(); }); app.at(hold == null ? 5 : hold, async () => { await rec.page.mouse.up(); }); };
  // 拖曳：frames 格內從 (x0,y0) 到 (x1,y1)，緩動；放開前最後幾格維持速度（讓頁面判斷成「滑」）
  app.drag = (x0, y0, x1, y1, frames, ease) => {
    ease = ease || ((t) => 1 - Math.pow(1 - t, 2.2));
    app.at(0, async () => { await rec.page.mouse.move(x0, y0); await rec.page.mouse.down(); });
    for (let k = 1; k <= frames; k++) { const t = ease(k / frames); app.at(k, async () => { await rec.page.mouse.move(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t); }); }
    app.at(frames + 1, async () => { await rec.page.mouse.up(); });
  };
  app.center = (sel, frame) => rec.center(sel, frame);
  // 用文字找元素中心（在某個 iframe 裡）；回傳整頁座標
  app.centerOfText = async (frame, text, sel) => {
    const box = await frame.evaluate(([text, sel]) => {
      const els = Array.from(document.querySelectorAll(sel || 'button,a,[role=button],[data-app],li,div,span'));
      let best = null;
      for (const el of els) { const t = (el.textContent || '').trim(); if (t !== text && !(el.getAttribute('aria-label') || '').includes(text)) continue; const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue; if (!best || r.width * r.height < best.a) best = { a: r.width * r.height, x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; }
      return best;
    }, [text, sel]);
    if (!box) return null;
    const fe = await frame.frameElement(); const off = await fe.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, sx: r.width / (el.clientWidth || r.width), sy: r.height / (el.clientHeight || r.height) }; });
    return { x: off.x + box.x * off.sx, y: off.y + box.y * off.sy, w: box.w * off.sx, h: box.h * off.sy };
  };
  app.shot = (name) => rec.shot(path.join(SCRATCH, 'mo', name + '.jpg'));
  app.close = () => rec.close();

  await rec.goto(BASE + '/' + o.query);
  const ok = await rec.pumpUntil(() => !!(window.WarmthOS && !document.documentElement.classList.contains('wos-boot')), { maxMs: 90000 });
  const home = await app.waitFrame('Home', 60000);
  if (!ok || !home) console.log('主畫面沒起來', ok, !!home, JSON.stringify(await rec.stats()));
  for (const f of rec.page.frames()) await f.evaluate(() => (document.fonts && document.fonts.ready) ? document.fonts.ready.then(() => 1) : 1).catch(() => {});
  await rec.pump(o.settle == null ? 2500 : o.settle, 20);
  return app;
}

module.exports = { boot, BASE, SITE, GOLDEN, SCRATCH };

if (require.main === module) {
  // node app.js：開到主畫面存一張圖，確認資料與版面
  (async () => {
    const app = await boot({ dpr: 2, verbose: true });
    await app.shot('app-home');
    console.log('current', await app.current(), 'frames', app.page.frames().map((f) => f.url().replace(BASE, '')).join(' | '));
    console.log('stats', JSON.stringify(await app.rec.stats()));
    await app.close();
  })().catch((e) => { console.error(e); process.exit(1); });
}
