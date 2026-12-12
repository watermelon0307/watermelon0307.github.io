// 新霓市・2.5D 場景（os/neon/scene.js → NeonScene）的瀏覽器端到端測試
//
//   node tools/neon-test/scene.e2e.mjs
//
// 開 tools/neon-test/scene-harness.html（只載 scene.js 的獨立頁面），自己開靜態伺服器（127.0.0.1 隨機埠）、視窗 390×844、裝置像素比 2。
// 檢查：四個範例房間、每一種家具都畫得出來（和空地板不一樣）、點家具會走過去再回報、遮擋（取像素）、裝修模式（搬、轉、擋掉重疊）、
//       update 不重設鏡頭與玩家、姿勢、縮放拖曳、畫一張的時間（390×300 @2x 平均 < 8 毫秒）、靜止時動畫迴圈會停、看不到時暫停、減少動態、destroy。
// 截圖放在 NEON_SHOTS（沒設定就是系統暫存資料夾的 neon-scene-shots/），不會寫進 repo。
import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = process.env.NEON_SHOTS || path.join(os.tmpdir(), 'neon-scene-shots');
const PAGE = '/tools/neon-test/scene-harness.html';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function startServer() {
  const srv = http.createServer((q, r) => {
    let u = '/'; try { u = decodeURIComponent(String(q.url).split('?')[0]); } catch (e) { r.writeHead(400); r.end(); return; }
    const f = path.join(ROOT, u);
    if (f !== ROOT && !f.startsWith(ROOT + path.sep)) { r.writeHead(403); r.end(); return; }
    let st = null; try { st = fs.statSync(f); } catch (e) { st = null; }
    if (!st || !st.isFile()) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(f).pipe(r);
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok({ base: 'http://127.0.0.1:' + srv.address().port, close: () => new Promise((d) => { if (srv.closeAllConnections) srv.closeAllConnections(); srv.close(() => d()); }) })));
}
const T = {
  pass: 0, fail: 0, failures: [],
  section(n) { console.log('\n〔' + n + '〕'); },
  ok(c, msg) { if (c) { T.pass++; console.log('  ✓ ' + msg); } else { T.fail++; T.failures.push(msg); console.log('  ✗ ' + msg); } return !!c; },
  eq(a, b, msg) { const A = JSON.stringify(a), B = JSON.stringify(b); return T.ok(A === B, msg + (A === B ? '' : '（實際 ' + A + '，應該 ' + B + '）')); }
};

fs.mkdirSync(SHOTS, { recursive: true });
const server = await startServer();
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.route('**/*', (r) => { let h = ''; try { h = new URL(r.request().url()).hostname; } catch (e) { h = ''; } return h === '127.0.0.1' ? r.continue() : r.abort(); });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push('console: ' + m.text()); });
page.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push(r.status() + ' ' + r.url()); });
const shot = async (name, sel) => { const f = path.join(SHOTS, name + '.png'); if (sel) await page.locator(sel).screenshot({ path: f }); else await page.screenshot({ path: f, fullPage: true }); return f; };
const ev = (kind) => page.evaluate((k) => window.SH.ev.filter((e) => !k || e[0] === k), kind || '');
const idle = () => page.evaluate(() => window.TT.idle());
const open = (name) => page.evaluate((n) => { window.SH.open(n); }, name);
const drag = async (a, b) => { await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 }); await page.mouse.move(b.x, b.y, { steps: 4 }); await page.mouse.up(); };

let code = 1;
try {
  await page.goto(server.base + PAGE + '?room=bedroom');
  await page.waitForFunction(() => window.SH && window.SH.ready, null, { timeout: 15000 });
  // 頁面裡的小工具：讀 canvas 像素、等場景靜止
  await page.evaluate(() => {
    const TT = window.TT = {};
    TT.data = () => { const c = window.SH.handle.canvas; return c.getContext('2d').getImageData(0, 0, c.width, c.height).data; };
    TT.diff = (a, b) => { let n = 0; const cols = new Set(); for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) { n++; cols.add((a[i] << 16) | (a[i + 1] << 8) | a[i + 2]); } return { n, cols: cols.size }; };
    TT.colors = (a) => { const s = new Set(); for (let i = 0; i < a.length; i += 4) s.add((a[i] << 16) | (a[i + 1] << 8) | a[i + 2]); return s.size; };
    TT.lum = (a) => { let t = 0; for (let i = 0; i < a.length; i += 4) t += a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11; return t / (a.length / 4); };
    // 世界座標（邏輯像素）附近 (2r+1)² 的像素
    TT.block = (wx, wy, r) => { const v = window.SH.handle.view(), c = window.SH.handle.canvas; return c.getContext('2d').getImageData(Math.round(wx - v.camX) - r, Math.round(wy - v.camY) - r, 2 * r + 1, 2 * r + 1).data; };
    TT.isMag = (d, i) => d[i] > 190 && d[i + 2] > 190 && d[i + 1] < 100;
    TT.mag = (d) => { let n = 0; for (let i = 0; i < d.length; i += 4) if (TT.isMag(d, i)) n++; return n; };
    TT.ov = () => { const c = document.querySelector('.nsc-ov'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n++; return n; };
    TT.idle = () => new Promise((ok) => { const t0 = performance.now(); (function chk() { const h = window.SH.handle, s = h.stats(), m = h.me(); if ((!s.running && !m.walking) || performance.now() - t0 > 9000) ok(!s.running && !m.walking); else setTimeout(chk, 30); })(); });
    TT.sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
    TT.adj = (me, o) => { const fw = o.rot & 1 ? o.h : o.w, fd = o.rot & 1 ? o.w : o.h, dx = Math.max(o.x - me.x, me.x - (o.x + fw - 1), 0), dy = Math.max(o.y - me.y, me.y - (o.y + fd - 1), 0); return dx + dy === 1; };
  });

  // ------------------------------------------------------------------ 載入
  T.section('載入與畫布');
  T.ok(await page.evaluate(() => !!(window.NeonScene && window.NeonScene.v === 1 && typeof window.NeonScene.mount === 'function' && typeof window.NeonScene.layout === 'function' && typeof window.NeonScene.path === 'function' && typeof window.NeonScene.thumb === 'function')), 'NeonScene 有 mount／layout／path／thumb');
  T.eq(await page.evaluate(() => Object.keys(window).filter((k) => /^Neon/.test(k))), ['NeonScene'], '測試頁只載 scene.js（沒有別的 Neon 模組）');
  const KINDS = await page.evaluate(() => window.NeonScene.KINDS.slice());
  T.eq(KINDS.length, 58, 'sprite 名稱一共 58 種');
  const v0 = await page.evaluate(() => window.SH.handle.view());
  const cs = await page.evaluate(() => { const c = window.SH.handle.canvas, s = getComputedStyle(c), r = c.getBoundingClientRect(), st = document.getElementById('stage').getBoundingClientRect(); return { ir: s.imageRendering, w: c.width, h: c.height, cw: r.width, ch: r.height, sw: st.width, sh: st.height }; });
  T.eq(v0.dpr, 2, '裝置像素比 2');
  T.ok(Number.isInteger(v0.k) && v0.k >= 2, '一個邏輯像素＝整數個裝置像素（k＝' + v0.k + '）');
  T.ok(/pixelated|crisp-edges/.test(cs.ir), 'canvas 用 image-rendering: pixelated（' + cs.ir + '）');
  T.ok(Math.abs(cs.cw - cs.w * v0.k / v0.dpr) < 0.01 && Math.abs(cs.ch - cs.h * v0.k / v0.dpr) < 0.01, 'canvas 的 CSS 大小＝邏輯大小 × k ÷ dpr（' + cs.w + '×' + cs.h + ' → ' + cs.cw + '×' + cs.ch + '）');
  T.ok(cs.cw >= cs.sw && cs.ch >= cs.sh && cs.cw < cs.sw + v0.k && cs.ch < cs.sh + v0.k, '畫面蓋滿場景區塊（' + cs.sw + '×' + cs.sh + '），大小由掛上去的元素決定');
  T.eq([cs.sw, cs.sh], [358, 300], '手機寬 390 時場景是 358×300');
  const zb = await page.evaluate(() => { const b = document.querySelector('.nsc-zoom').getBoundingClientRect(); return [b.width, b.height]; });
  T.ok(zb[0] >= 44 && zb[1] >= 44, '縮放按鈕至少 44×44（' + zb.join('×') + '）');
  const nul = await page.evaluate(() => {
    const p = HTMLCanvasElement.prototype, g = p.getContext, d = document.createElement('div'); let r, n;
    document.body.appendChild(d); p.getContext = function () { return null; };
    try { r = window.NeonScene.mount(d, window.SH.rooms.empty(), {}); n = d.children.length; } finally { p.getContext = g; }
    document.body.removeChild(d);
    return { r: r === null, n, a: window.NeonScene.mount(null, window.SH.rooms.empty(), {}) === null, b: window.NeonScene.mount(document.createElement('div'), null, {}) === null };
  });
  T.ok(nul.r && nul.n === 0, '沒有 canvas 時 mount 回傳 null，也不留下任何元素');
  T.ok(nul.a && nul.b, '沒有元素或沒有 model 時 mount 回傳 null');

  // ------------------------------------------------------------------ 四個房間
  T.section('四個範例房間');
  const roomInfo = {};
  for (const name of ['bedroom', 'cafe', 'park', 'mall']) {
    await open(name); await idle(); await wait(250);
    roomInfo[name] = await page.evaluate(() => { const h = window.SH.handle; h.redraw(); const d = window.TT.data(); return { colors: window.TT.colors(d), lum: window.TT.lum(d), st: h.stats(), n: window.SH.model.objs.length, npcs: window.SH.model.npcs.length, w: window.SH.model.w, hh: window.SH.model.h }; });
    await shot('room-' + name, '#stage'); await shot('page-' + name);
    T.ok(roomInfo[name].colors > 60, name + '：畫得出來（' + roomInfo[name].colors + ' 種顏色、' + roomInfo[name].n + ' 個物件、' + roomInfo[name].npcs + ' 個 NPC、' + roomInfo[name].w + '×' + roomInfo[name].hh + '）');
  }
  // 臥室：夜晚比白天暗；開著的立燈旁邊比遠處亮；關燈就不亮了
  await open('bedroom'); await idle();
  const bed = await page.evaluate(async () => {
    const TT = window.TT, SH = window.SH, h = SH.handle, L = (d) => TT.lum(d);
    h.redraw(); const night = L(TT.data()), near = L(TT.block(32, 40, 3)), far = L(TT.block(16, 96, 3));
    SH.setLight({ night: 0 }); await TT.idle(); h.redraw(); const day = L(TT.data()), nearDay = L(TT.block(32, 40, 3)), farDay = L(TT.block(16, 96, 3));
    SH.setLight({ night: 0.85 }); SH.model.objs[1].on = false; h.update(SH.model); await TT.idle(); h.redraw(); const nearOff = L(TT.block(32, 40, 3)), nightOff = L(TT.data());
    SH.model.objs[1].on = true; h.update(SH.model); await TT.idle(); h.redraw();
    return { night, day, near, far, nearDay, farDay, nearOff, nightOff, back: L(TT.block(32, 40, 3)) };
  });
  T.ok(bed.night < bed.day * 0.8, '臥室夜晚整體比白天暗（平均亮度 ' + bed.night.toFixed(1) + ' < ' + bed.day.toFixed(1) + '）');
  T.ok(bed.near > bed.far * 1.25, '開著的立燈旁邊的地板比遠處亮（' + bed.near.toFixed(1) + ' > ' + bed.far.toFixed(1) + '）');
  T.ok(Math.abs(bed.nearDay - bed.farDay) < bed.farDay * 0.25, '白天沒有那一圈光（' + bed.nearDay.toFixed(1) + ' ≈ ' + bed.farDay.toFixed(1) + '）');
  T.ok(bed.nearOff < bed.near * 0.85 && bed.nightOff < bed.night, '把燈關掉，那一圈光就不見、房間更暗（' + bed.nearOff.toFixed(1) + '）');
  T.ok(Math.abs(bed.back - bed.near) < 0.01, '再打開，光回來（' + bed.back.toFixed(1) + '）');
  // 咖啡店：NPC 坐在指定的椅子上
  await open('cafe'); await idle();
  const cafeN = await page.evaluate(() => ['staff', 'c1', 'c2', 'c3'].map((id) => window.SH.handle.npc(id)));
  T.ok(cafeN[1] && cafeN[1].pose === 'sit' && cafeN[1].seat === 'OL-CF-006', '客人坐在指定的椅子上');
  T.ok(cafeN[2] && cafeN[2].pose === 'sit' && cafeN[2].seat === 'OL-CF-011', '客人坐在沙發上');
  T.ok(cafeN[0] && cafeN[0].pose === 'idle' && cafeN[0].seat === null && cafeN[0].x === 2 && cafeN[0].y === 0, '店員站在櫃檯後面');
  // 公園：下雨有雨滴（有上限）、畫面會動；室內的雨只在窗戶上
  await open('park'); await idle();
  const park = await page.evaluate(async () => { const TT = window.TT, h = window.SH.handle; const a = TT.data(); await TT.sleep(350); const b = TT.data(); return { st: h.stats(), d: TT.diff(b, a).n }; });
  T.ok(park.st.particles > 10 && park.st.particles <= 70, '戶外下雨有雨滴、數量有上限（' + park.st.particles + ' 顆）');
  T.ok(park.d > 20, '雨滴會動（0.35 秒後有 ' + park.d + ' 個像素不同）');
  T.eq([park.st.running, park.st.idleMs], [false, 100], '下雨時不跑 rAF，改用每 0.1 秒一次的低頻重畫');
  const snow = await page.evaluate(async () => { window.SH.setLight({ wx: 'snow' }); await window.TT.idle(); const s = window.SH.handle.stats(); window.SH.handle.redraw(); return s.particles; });
  T.ok(snow > 10 && snow <= 54, '下雪有雪花、數量有上限（' + snow + ' 片）');
  await shot('room-park-snow', '#stage');
  await page.evaluate(async () => { window.SH.setLight({ wx: 'fog', night: 0.85 }); await window.TT.idle(); window.SH.handle.redraw(); });
  await shot('room-park-night-fog', '#stage');
  const season = await page.evaluate(() => {
    const NS = window.NeonScene, px = (s) => Array.from(NS.thumb(64, 'tree', { season: s, out: true }).getContext('2d').getImageData(0, 0, 64, 64).data).join(',');
    const a = px('spring'), b = px('autumn'), c = px('winter'), d = px('summer');
    return [a !== b, b !== c, c !== d, a !== d];
  });
  T.eq(season, [true, true, true, true], '戶外的樹四季顏色不一樣');
  await page.evaluate(async () => { window.SH.open('park'); window.SH.setLight({ wx: 'clear', season: 'autumn' }); await window.TT.idle(); window.SH.handle.redraw(); });
  await shot('room-park-autumn', '#stage');
  await open('bedroom');
  const inRain = await page.evaluate(async () => { const TT = window.TT; window.SH.setLight({ wx: 'rain', night: 0.3 }); await TT.idle(); const a = TT.data(); await TT.sleep(450); const b = TT.data(); return { p: window.SH.handle.stats().particles, d: TT.diff(b, a).n }; });
  T.ok(inRain.p === 0 && inRain.d > 0 && inRain.d < 600, '室內下雨：房間裡沒有雨滴，只有窗戶上有雨痕在動（' + inRain.d + ' 個像素）');
  await shot('room-bedroom-rain', '#stage');
  // 商場：每一種家具都排進去了
  await open('mall'); await idle();
  const mall = await page.evaluate(() => {
    const m = window.SH.model, h = window.SH.handle, seen = {}; let inb = true, all = true, overlap = 0;
    const occ = {};
    m.objs.forEach((o) => {
      seen[o.sprite] = (seen[o.sprite] || 0) + 1; const fw = o.rot & 1 ? o.h : o.w, fd = o.rot & 1 ? o.w : o.h, s = h.obj(o.code);
      if (!s) all = false;
      if (o.x < 0 || o.y < 0 || o.x + fw > m.w || o.y + fd > m.h) inb = false;
      if (s && s.block) for (let y = o.y; y < o.y + fd; y++) for (let x = o.x; x < o.x + fw; x++) { if (occ[x + ',' + y]) overlap++; occ[x + ',' + y] = 1; }
    });
    return { kinds: Object.keys(seen).length, max: Math.max.apply(null, Object.keys(seen).map((k) => seen[k])), inb, all, overlap, w: m.w, h: m.h };
  });
  T.eq([mall.kinds, mall.max], [58, 1], '商場用 layout() 排了 58 種家具各一件');
  T.ok(mall.inb && mall.all && mall.overlap === 0, '全部在房間裡（' + mall.w + '×' + mall.h + '）、場景都收到、佔地不重疊');

  // ------------------------------------------------------------------ 每一種家具
  T.section('每一種家具都畫得出來');
  await page.emulateMedia({ reducedMotion: 'reduce' });          // 關掉待機的小動作，像素才比得準
  const spr = await page.evaluate(async () => {
    const NS = window.NeonScene, SH = window.SH, TT = window.TT, out = {}, mk = (objs) => { const m = SH.rooms.empty(); m.exits = []; m.objs = objs; return m; };
    SH.open('empty', mk([])); const h = SH.handle; await TT.idle();
    const reduce = h.stats().idleMs === 0;
    h.redraw(); const blank = TT.data();
    for (const k of NS.KINDS.concat(['no-such-sprite'])) {
      const sz = NS.DEF_SIZE[k] || [1, 1];
      h.update(mk([{ code: 'T-1', name: k, art: '', sprite: k, x: 2, y: 2, w: sz[0], h: sz[1], rot: 0 }])); h.redraw();
      const d = TT.diff(TT.data(), blank), r = { n: d.n, cols: d.cols, rots: [], on: 0, th: 0, thc: 0 };
      const base = TT.data();
      for (let rot = 1; rot < 4; rot++) { h.update(mk([{ code: 'T-1', name: k, art: '', sprite: k, x: 2, y: 2, w: sz[0], h: sz[1], rot }])); h.redraw(); r.rots.push(TT.diff(TT.data(), blank).n); }
      h.update(mk([{ code: 'T-1', name: k, art: '', sprite: k, x: 2, y: 2, w: sz[0], h: sz[1], rot: 0, on: true }])); h.redraw(); r.on = TT.diff(TT.data(), base).n;
      h.update(mk([{ code: 'T-1', name: k, art: '', sprite: k, x: 2, y: 2, w: sz[0], h: sz[1], rot: 0, tone: '#d9584f', tint: '#3f9460' }])); h.redraw(); r.tone = TT.diff(TT.data(), base).n;
      const c = NS.thumb(64, k, { size: sz }), td = c ? c.getContext('2d').getImageData(0, 0, 64, 64).data : [];
      const tc = new Set(); for (let i = 0; i < td.length; i += 4) if (td[i + 3] > 200) { r.th++; tc.add((td[i] << 16) | (td[i + 1] << 8) | td[i + 2]); }
      r.thc = tc.size; r.tw = c ? c.width : 0;
      out[k] = r;
    }
    // 掛在牆上的版本
    const flat = {};
    for (const k of ['window', 'board', 'mirror', 'sign', 'screen', 'door', 'elevator']) {
      h.update(mk([{ code: 'T-1', name: k, art: '', sprite: k, x: 2, y: 0, w: 1, h: 1, rot: 0 }])); h.redraw(); const a = TT.diff(TT.data(), blank).n, o = h.obj('T-1');
      h.update(mk([{ code: 'T-1', name: k, art: '', sprite: k, x: 0, y: 2, w: 1, h: 1, rot: 1 }])); h.redraw(); const b = TT.diff(TT.data(), blank).n;
      flat[k] = { a, b, flat: o.flat, block: o.block };
    }
    return { out, flat, reduce };
  });
  T.ok(spr.reduce, '減少動態時沒有待機重畫（idleMs＝0）');
  {
    const bad = [], badRot = [], badTh = [], badTone = []; let minN = 1e9, minK = '', minC = 1e9;
    for (const k of KINDS) {
      const r = spr.out[k];
      if (!(r.n >= 60 && r.cols >= 4)) bad.push(k + '(' + r.n + '像素/' + r.cols + '色)');
      if (r.rots.some((n) => n < 60)) badRot.push(k + '(' + r.rots.join('/') + ')');
      if (!(r.th >= 40 && r.thc >= 4 && r.tw === 64)) badTh.push(k + '(' + r.th + '/' + r.thc + ')');
      if (r.n < minN) { minN = r.n; minK = k; } if (r.cols < minC) minC = r.cols;
    }
    T.eq(bad, [], '58 種家具放進空房間，畫面都和空地板不一樣（最少的是 ' + minK + '：' + minN + ' 個像素；每種至少 ' + minC + ' 種顏色）');
    T.eq(badRot, [], '四個方向都畫得出來');
    T.eq(badTh, [], 'thumb(64, 種類) 每一種都有圖（64×64）');
    const onKinds = KINDS.filter((k) => spr.out[k].on > 0), toneKinds = KINDS.filter((k) => spr.out[k].tone > 0);
    T.ok(['lamp', 'streetlamp', 'tv', 'pc', 'screen', 'vending', 'machine', 'terminal', 'sign', 'stage', 'fridge'].every((k) => onKinds.includes(k)), '燈和螢幕這類「開著」時畫面不一樣（共 ' + onKinds.length + ' 種有開關的樣子）');
    T.ok(toneKinds.length >= 40, '給 tone／tint 會換顏色（' + toneKinds.length + ' 種有反應）');
    T.ok(spr.out['no-such-sprite'].n >= 60, '不認得的 sprite 名稱當成 misc 畫，不會出錯');
    const fb = Object.keys(spr.flat).filter((k) => !(spr.flat[k].a >= 40 && spr.flat[k].b >= 40 && spr.flat[k].flat === true && spr.flat[k].block === false));
    T.eq(fb, [], '窗、門、鏡子、公告板這類貼在兩面牆上都畫得出來，而且不擋路');
  }
  const badge = await page.evaluate(async () => {
    const SH = window.SH, TT = window.TT, mk = (objs) => { const m = SH.rooms.empty(); m.exits = []; m.objs = objs; return m; };
    SH.open('empty', mk([{ code: 'S', name: '沙發', art: '🛋️', sprite: 'sofa', x: 2, y: 2, w: 2, h: 1, rot: 0 }])); const h = SH.handle; await TT.idle(); h.redraw();
    const a = TT.ov(); h.select('S'); h.redraw(); const b = TT.ov(); h.select(null); h.redraw(); const c = TT.ov();
    h.update(mk([{ code: 'M', name: '神祕的東西', art: '🎁', sprite: 'misc', x: 2, y: 2, w: 1, h: 1, rot: 0 }])); h.redraw(); const d = TT.ov();
    h.update(mk([{ code: 'M', name: '神祕的東西', art: '', sprite: 'misc', x: 2, y: 2, w: 1, h: 1, rot: 0 }])); h.redraw(); const e = TT.ov();
    return { a, b, c, d, e };
  });
  T.ok(badge.a === 0 && badge.b > 200 && badge.c === 0, '一般家具平常不顯示表情符號，選到的時候才顯示名稱和符號（' + [badge.a, badge.b, badge.c].join('／') + '）');
  T.ok(badge.d > 100 && badge.e === 0, 'misc 一直顯示它的表情符號（沒有符號就不顯示）');

  // ------------------------------------------------------------------ 遮擋
  T.section('遮擋（取像素）');
  const occ = await page.evaluate(async () => {
    const SH = window.SH, TT = window.TT, look = { skin: '#f6d2b8', hair: '#222222', top: '#ff00ff', bottom: '#ff00ff', style: 'short' };
    const mk = (objs, x, y) => { const m = SH.rooms.empty(); m.exits = []; m.objs = objs; m.me = { x, y, look, warp: true }; return m; };
    const at = async (objs, x, y) => { SH.handle.update(mk(objs, x, y)); await TT.idle(); SH.handle.redraw(); };
    const fridge = [{ code: 'F', name: '冰箱', sprite: 'fridge', x: 3, y: 3, w: 1, h: 1, rot: 0 }];
    const sofa = [{ code: 'S', name: '沙發', sprite: 'sofa', x: 2, y: 3, w: 2, h: 1, rot: 0, tone: '#3f9460' }];
    const train = [{ code: 'T', name: '列車', sprite: 'train', x: 0, y: 3, w: 4, h: 1, rot: 0 }];
    const r = {};
    SH.open('empty', mk([], 0, 6)); await TT.idle(); SH.handle.redraw(); r.free = TT.mag(TT.data());
    // 冰箱在 (3,3)：人站在正後方 (2,2) 整個被擋住；站到正前方 (4,4) 整個看得到
    await at(fridge, 0, 6); r.fFar = TT.mag(TT.data()); const refBack = Array.from(TT.block(0, 28, 2)), refFront = TT.mag(TT.block(0, 60, 2));
    await at(fridge, 2, 2); r.fBehind = TT.mag(TT.data()); r.sameBack = JSON.stringify(Array.from(TT.block(0, 28, 2))) === JSON.stringify(refBack); r.me1 = SH.handle.me();
    await at(fridge, 4, 4); r.fFront = TT.mag(TT.data()); r.frontMag = TT.mag(TT.block(0, 60, 2)); r.refFront = refFront;
    // 兩格寬的沙發在 (2..3, 3)：站在後面 (3,2) 下半身被椅背擋住；前面、左右兩邊都完整
    await at(sofa, 3, 2); r.sBehind = TT.mag(TT.data());
    await at(sofa, 2, 4); r.sFront = TT.mag(TT.data());
    await at(sofa, 4, 3); r.sRight = TT.mag(TT.data());
    await at(sofa, 1, 3); r.sLeft = TT.mag(TT.data());
    // 四格長的列車在 (0..3, 3)：只看中心點深度會排錯的兩個位置
    await at(train, 3, 2); r.tBehind = TT.mag(TT.data());      // 中心點比列車「近」，其實在列車後面
    await at(train, 0, 4); r.tFront = TT.mag(TT.data());       // 中心點比列車「遠」，其實在列車前面
    await at(train, 4, 3); r.tSide = TT.mag(TT.data());
    return r;
  });
  T.ok(occ.free > 60 && occ.fFar === occ.free, '沒被擋住時看得到整個人（洋紅色衣服 ' + occ.free + ' 個像素）');
  T.ok(occ.fBehind <= occ.free * 0.1 && occ.sameBack, '人站在冰箱正後方：身體的位置畫的是冰箱（洋紅像素 ' + occ.fBehind + '，取樣點和沒有人時一樣）');
  T.ok(occ.fFront === occ.free && occ.frontMag >= 8 && occ.refFront === 0, '人站在冰箱正前方：整個人蓋在冰箱上面（洋紅像素 ' + occ.fFront + '，取樣點 ' + occ.frontMag + '／25 是衣服）');
  T.ok(occ.sBehind < occ.free * 0.85 && occ.sBehind > 0, '站在沙發後面：下半身被擋住（' + occ.sBehind + ' < ' + occ.free + '）');
  T.eq([occ.sFront, occ.sRight], [occ.free, occ.free], '站在沙發前面、右邊（比沙發靠近鏡頭）：整個人都看得到');
  T.ok(occ.sLeft >= occ.free * 0.85 && occ.sLeft <= occ.free, '站在沙發左邊（比沙發遠一點）：只有腳邊被扶手擋到一點（' + occ.sLeft + '／' + occ.free + '）');
  T.ok(occ.tBehind < occ.free * 0.95, '長列車：站在後面靠右端（中心點比較近）還是被擋住（' + occ.tBehind + ' < ' + occ.free + '）');
  T.eq([occ.tFront, occ.tSide], [occ.free, occ.free], '長列車：站在前面靠左端（中心點比較遠）、站在右端旁邊，都完整');
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  // ------------------------------------------------------------------ 點家具、點地板、點人、點出口
  T.section('點一下：走過去再互動');
  await open('cafe'); await idle();
  {
    const p = await page.evaluate(() => window.SH.handle.objXY('OL-CF-003'));
    const before = await page.evaluate(() => window.SH.handle.me());
    await page.mouse.click(p.x, p.y);
    const mid = await page.evaluate(() => ({ s: window.SH.handle.stats(), me: window.SH.handle.me(), n: window.SH.ev.length, live: document.querySelector('.nsc-live').textContent, ov: window.TT.ov() }));
    T.ok(mid.me.walking && mid.s.running && mid.n === 0, '點了甜點櫃：開始走、動畫迴圈在跑、還沒回報');
    T.ok(/甜點櫃/.test(mid.live), '朗讀區說出正在走向哪裡（' + mid.live + '）');
    await page.waitForFunction(() => window.SH.ev.some((e) => e[0] === 'obj'), null, { timeout: 9000 });
    await idle();
    const aft = await page.evaluate(() => ({ me: window.SH.handle.me(), o: window.SH.handle.obj('OL-CF-003'), ev: window.SH.ev.slice() }));
    T.eq(aft.ev, [['obj', 'OL-CF-003']], '走到了才呼叫 onObj，而且只有一次');
    T.ok(await page.evaluate(([m, o]) => window.TT.adj(m, o), [aft.me, aft.o]) && !aft.me.walking, '玩家停在甜點櫃旁邊（' + aft.me.x + ',' + aft.me.y + '；甜點櫃在 ' + aft.o.x + ',' + aft.o.y + '）');
    T.ok(before.x !== aft.me.x || before.y !== aft.me.y, '真的走了一段（從 ' + before.x + ',' + before.y + '）');
    await shot('tap-object', '#stage');
  }
  {
    const r = await page.evaluate(async () => { const h = window.SH.handle, n0 = window.SH.ev.length, ok = await h.walkTo('OL-CF-012'); return { ok, me: h.me(), o: h.obj('OL-CF-012'), n: window.SH.ev.length - n0, again: await h.walkTo('OL-CF-012'), none: await h.walkTo('NO-SUCH') }; });
    T.ok(r.ok === true && r.n === 0 && await page.evaluate(([m, o]) => window.TT.adj(m, o), [r.me, r.o]), 'walkTo(盆栽) → Promise 回 true，人到旁邊，不會自己呼叫 onObj');
    T.eq([r.again, r.none], [true, false], '已經在旁邊再叫一次 → true；沒有這個代號 → false');
    const un = await page.evaluate(async () => {
      const SH = window.SH, m = SH.rooms.empty(), C = (c, x, y) => ({ code: c, name: '木箱', sprite: 'crate', x, y, w: 1, h: 1, rot: 0 });
      m.objs = [C('IN', 0, 0), C('B1', 1, 0), C('B2', 0, 1), C('B3', 1, 1)]; SH.open('empty', m); await window.TT.idle();
      const a = await SH.handle.walkTo('IN'), me = SH.handle.me(), b = await SH.handle.walkTo('B3'); return { a, me, b };
    });
    T.eq([un.a, un.me.x, un.me.y, un.b], [false, 3, 5, true], '被別的箱子圍住、走不到的東西 → walkTo 回 false、人留在原地；外圈的箱子走得到');
  }
  await open('cafe'); await idle();
  {
    const p = await page.evaluate(() => window.SH.handle.tileXY(5, 3));
    await page.mouse.click(p.x, p.y); await idle();
    const me = await page.evaluate(() => window.SH.handle.me());
    T.eq([me.x, me.y, (await ev()).length], [5, 3, 0], '點地板 (5,3) → 走到那一格，不回報任何東西');
    const q = await page.evaluate(() => { const r = window.SH.handle.canvas.getBoundingClientRect(); return { x: r.left + 6, y: r.top + r.height - 6 }; });
    await page.mouse.click(q.x, q.y); await wait(120);
    const me2 = await page.evaluate(() => window.SH.handle.me());
    T.eq([me2.x, me2.y, me2.walking], [5, 3, false], '點房間外面：不動');
    // 點 NPC
    const np = await page.evaluate(() => { const h = window.SH.handle, n = h.npc('c1'), t = h.tileXY(n.fx - 0.5, n.fy - 0.5); return { x: t.x, y: t.y - 30 }; });
    await page.mouse.click(np.x, np.y);
    await page.waitForFunction(() => window.SH.ev.some((e) => e[0] === 'npc'), null, { timeout: 9000 }); await idle();
    const me3 = await page.evaluate(() => ({ me: window.SH.handle.me(), n: window.SH.handle.npc('c1'), ov: window.TT.ov() }));
    T.eq(await ev(), [['npc', 'c1']], '點坐著的客人 → onNpc(c1)');
    T.ok(Math.max(Math.abs(me3.me.x - Math.floor(me3.n.fx)), Math.abs(me3.me.y - Math.floor(me3.n.fy))) <= 1, '玩家走到客人旁邊（' + me3.me.x + ',' + me3.me.y + '）');
    await shot('tap-npc', '#stage');
    // 點出口
    const ex = await page.evaluate(() => window.SH.handle.tileXY(5, 7));
    await page.mouse.click(ex.x, ex.y);
    await page.waitForFunction(() => window.SH.ev.some((e) => e[0] === 'exit'), null, { timeout: 9000 }); await idle();
    const me4 = await page.evaluate(() => window.SH.handle.me());
    T.eq([(await ev('exit')), me4.x, me4.y], [[['exit', 'out']], 5, 7], '點出口那一格 → 走到出口才呼叫 onExit(out)');
    // 走到一半改點別的地方：前一個目的地不回報
    await page.evaluate(() => { window.SH.ev.length = 0; });
    const far = await page.evaluate(() => window.SH.handle.objXY('OL-CF-002'));
    await page.mouse.click(far.x, far.y); await wait(250);
    const fl = await page.evaluate(() => window.SH.handle.tileXY(9, 5));
    await page.mouse.click(fl.x, fl.y); await idle();
    const me5 = await page.evaluate(() => window.SH.handle.me());
    T.eq([me5.x, me5.y, (await ev()).length], [9, 5, 0], '走到一半改點地板：改走新的地方，原本那個家具不會回報');
    // 鍵盤
    await page.evaluate(() => document.querySelector('.nsc').focus());
    await page.keyboard.press('ArrowUp'); await idle();
    const me6 = await page.evaluate(() => window.SH.handle.me());
    T.eq([me6.x, me6.y], [9, 4], '方向鍵也可以走（上＝往裡面一格）');
  }
  {
    const w = await page.evaluate(async () => { const h = window.SH.handle, a = h.npc('c3'), t0 = performance.now(); let b = a, far = 0; while (performance.now() - t0 < 12000) { b = h.npc('c3'); far = Math.max(far, Math.abs(b.fx - 6.5), Math.abs(b.fy - 6.5)); if (b.x !== a.x || b.y !== a.y) break; await window.TT.sleep(100); } await window.TT.idle(); b = h.npc('c3'); return { a, b, far, sit: h.npc('c1').x }; });
    T.ok((w.b.x !== w.a.x || w.b.y !== w.a.y) && w.far <= 2.01 && Math.abs(w.b.x - 6) <= 2 && Math.abs(w.b.y - 6) <= 2, '站著的 NPC 會自己在附近走動，不超過兩格（' + w.a.x + ',' + w.a.y + ' → ' + w.b.x + ',' + w.b.y + '）');
  }

  // ------------------------------------------------------------------ 姿勢
  T.section('坐下、躺下、站起來');
  {
    const r = await page.evaluate(async () => {
      const SH = window.SH, TT = window.TT; SH.open('cafe'); await TT.idle(); const h = SH.handle, out = {};
      await h.walkTo('OL-CF-007'); out.sit = h.pose('sit', 'OL-CF-007'); out.a = h.me(); h.redraw();
      return out;
    });
    await shot('pose-sit', '#stage');
    T.ok(r.sit === true && r.a.pose === 'sit' && r.a.seat === 'OL-CF-007', "pose('sit', 椅子) → 坐在椅子上");
    const s = await page.evaluate(async () => { const h = window.SH.handle; h.pose('stand'); const a = h.me(); const bad = h.pose('sit', 'NO-SUCH'); return { a, bad }; });
    T.ok(s.a.pose === 'idle' && s.a.seat === null && s.bad === false, "pose('stand') → 站起來；沒有這個物件 → false");
    const l = await page.evaluate(async () => { const SH = window.SH; SH.open('bedroom'); await window.TT.idle(); const h = SH.handle; await h.walkTo('HM-101-001'); h.pose('lie', 'HM-101-001'); h.redraw(); return h.me(); });
    await shot('pose-lie', '#stage');
    T.ok(l.pose === 'lie' && l.seat === 'HM-101-001', "pose('lie', 床) → 躺在床上");
    // 坐著的時候點別的地方會先站起來再走
    const p = await page.evaluate(() => window.SH.handle.tileXY(4, 5));
    await page.mouse.click(p.x, p.y); await idle();
    const m = await page.evaluate(() => window.SH.handle.me());
    T.eq([m.pose, m.seat, m.x, m.y], ['idle', null, 4, 5], '躺著時點地板：站起來走過去');
  }

  // ------------------------------------------------------------------ 裝修模式
  T.section('裝修模式');
  {
    await page.evaluate(async () => {
      const SH = window.SH, m = SH.rooms.empty();
      m.objs = [{ code: 'A', name: '書桌', sprite: 'desk', x: 1, y: 2, w: 2, h: 1, rot: 0 }, { code: 'B', name: '沙發', sprite: 'sofa', x: 4, y: 2, w: 2, h: 1, rot: 0 }, { code: 'C', name: '木箱', sprite: 'crate', x: 5, y: 5, w: 1, h: 1, rot: 0 }];
      SH.open('empty', m); await window.TT.idle();
    });
    const hidden = await page.evaluate(() => getComputedStyle(document.querySelector('.nsc-bar')).display);
    await page.click('#b-decor'); await idle();
    const bar = await page.evaluate(() => { const b = document.querySelector('.nsc-bar'); return { mode: window.SH.handle.mode(), disp: getComputedStyle(b).display, hs: Array.from(b.querySelectorAll('button')).map((x) => Math.round(x.getBoundingClientRect().height)), dis: Array.from(b.querySelectorAll('button')).map((x) => x.disabled), txt: Array.from(b.querySelectorAll('button')).map((x) => x.textContent), hint: b.querySelector('.h').textContent }; });
    T.eq([hidden, bar.mode, bar.disp], ['none', 'decor', 'flex'], "setMode('decor')：出現裝修工具列");
    T.eq(bar.txt, ['旋轉', '取消', '確定'], '工具列有 旋轉／取消／確定');
    T.ok(bar.hs.every((h) => h >= 44), '三個按鈕都至少 44px 高（' + bar.hs.join('、') + '）');
    T.eq(bar.dis, [true, true, true], '還沒選家具時三個按鈕都不能按');
    const me0 = await page.evaluate(() => window.SH.handle.me());
    const a0 = await page.evaluate(() => window.SH.handle.tileXY(1, 2)), a1 = await page.evaluate(() => window.SH.handle.tileXY(1, 4));
    await drag(a0, a1);
    const d1 = await page.evaluate(() => ({ o: window.SH.handle.obj('A'), ev: window.SH.ev.length, dis: Array.from(document.querySelectorAll('.nsc-bar button')).map((x) => x.disabled), me: window.SH.handle.me(), hint: document.querySelector('.nsc-bar .h').textContent }));
    T.eq([d1.o.x, d1.o.y, d1.o.rot], [1, 4, 0], '把書桌從 (1,2) 拖到 (1,4)');
    T.eq([d1.ev, d1.dis], [0, [false, false, false]], '還沒按確定：不呼叫 onMove；放得下，所以確定可以按');
    T.eq([d1.me.x, d1.me.y], [me0.x, me0.y], '裝修模式裡點和拖都不會讓玩家走路');
    await shot('decor-valid', '#stage');
    await page.click('.nsc-bar [data-k="rot"]');
    const d2 = await page.evaluate(() => ({ o: window.SH.handle.obj('A'), ev: window.SH.ev.length, ok: !document.querySelector('.nsc-bar [data-k="ok"]').disabled }));
    T.eq([d2.o.rot, d2.ev, d2.ok], [1, 0, true], '按旋轉：轉 90 度，一樣還沒呼叫 onMove');
    await page.click('.nsc-bar [data-k="ok"]');
    const d3 = await page.evaluate(() => ({ ev: window.SH.ev.slice(), o: window.SH.handle.obj('A'), m: window.SH.model.objs[0], dis: Array.from(document.querySelectorAll('.nsc-bar button')).map((x) => x.disabled) }));
    T.eq(d3.ev, [['move', 'A', 1, 4, 1]], '按確定：呼叫 onMove(A, 1, 4, 1) 一次');
    T.eq([d3.o.x, d3.o.y, d3.o.rot, d3.dis], [1, 4, 1, [true, true, true]], '家具留在新位置，選取解除');
    // 拖到沙發上：紅色、確定不能按
    const b0 = await page.evaluate(() => window.SH.handle.tileXY(1, 4)), b1 = await page.evaluate(() => window.SH.handle.tileXY(4, 2));
    await drag(b0, b1);
    const d4 = await page.evaluate(() => ({ o: window.SH.handle.obj('A'), okDis: document.querySelector('.nsc-bar [data-k="ok"]').disabled, hint: document.querySelector('.nsc-bar .h').textContent, can: window.SH.handle.canPlace('A', 4, 2, 1) }));
    T.eq([d4.o.x, d4.o.y, d4.okDis], [4, 2, true], '拖到沙發上：確定變成不能按');
    T.ok(/已經有東西/.test(d4.hint) && d4.can.ok === false, '工具列寫出原因（' + d4.hint + '）');
    await shot('decor-reject', '#stage');
    await page.evaluate(() => document.querySelector('.nsc-bar [data-k="ok"]').click());
    T.eq((await ev()).length, 1, '重疊時按確定沒有作用，不會呼叫 onMove');
    await page.click('.nsc-bar [data-k="no"]');
    const d5 = await page.evaluate(() => ({ o: window.SH.handle.obj('A'), ev: window.SH.ev.length }));
    T.eq([d5.o.x, d5.o.y, d5.o.rot, d5.ev], [1, 4, 1, 1], '按取消：回到原本的位置，不呼叫 onMove');
    // 綠色／紅色真的畫出來（家具外面一圈同色的邊＋腳下的格子）
    const cnt = () => page.evaluate(() => { const h = window.SH.handle; h.redraw(); const d = window.TT.data(); let g = 0, r = 0; for (let i = 0; i < d.length; i += 4) { if (Math.abs(d[i] - 110) < 26 && Math.abs(d[i + 1] - 227) < 26 && Math.abs(d[i + 2] - 154) < 30) g++; if (d[i] > 229 && Math.abs(d[i + 1] - 106) < 30 && Math.abs(d[i + 2] - 122) < 30) r++; } return { g, r, o: h.obj('C'), hint: document.querySelector('.nsc-bar .h').textContent }; });
    const base = await cnt();
    const c0 = await page.evaluate(() => window.SH.handle.tileXY(5, 5)), c1 = await page.evaluate(() => window.SH.handle.tileXY(3, 3)), c2 = await page.evaluate(() => window.SH.handle.tileXY(3, 6));
    await page.mouse.move(c0.x, c0.y); await page.mouse.down(); await page.mouse.move(c1.x, c1.y, { steps: 5 });
    const g1 = await cnt();
    await page.mouse.move(c2.x, c2.y, { steps: 5 });
    const g2 = await cnt();
    await page.mouse.up();
    T.ok(g1.g >= base.g + 40 && g1.r <= base.r && g1.o.x === 3 && g1.o.y === 3, '拖到空地：家具亮綠色的邊（綠色像素 ' + base.g + ' → ' + g1.g + '）');
    T.ok(g2.r >= base.r + 40 && g2.g <= base.g && /出口/.test(g2.hint), '拖到出口那一格：變成紅色（紅色像素 ' + base.r + ' → ' + g2.r + '），原因是「' + g2.hint + '」');
    // 拖出房間外面：留在房間裡
    const out = await page.evaluate(() => { const r = window.SH.handle.canvas.getBoundingClientRect(); return { x: r.left + r.width - 4, y: r.top + 4 }; });
    const c3 = await page.evaluate(() => window.SH.handle.tileXY(3, 6));
    await drag(c3, out);
    const d6 = await page.evaluate(() => window.SH.handle.obj('C'));
    T.ok(d6.x >= 0 && d6.y >= 0 && d6.x <= 6 && d6.y <= 6, '拖到房間外面：家具留在房間裡（' + d6.x + ',' + d6.y + '）');
    // 離開裝修模式：沒確定的搬動取消
    await page.click('#b-decor');
    const d7 = await page.evaluate(() => ({ mode: window.SH.handle.mode(), o: window.SH.handle.obj('C'), ev: window.SH.ev.length, disp: getComputedStyle(document.querySelector('.nsc-bar')).display }));
    T.eq([d7.mode, d7.o.x, d7.o.y, d7.ev, d7.disp], ['play', 5, 5, 1, 'none'], "setMode('play')：沒按確定的搬動取消，工具列收起來");
    const mv = await page.evaluate(() => { const h = window.SH.handle; return { a: h.move('C', 4, 2, 0), b: h.canPlace('C', 3, 6, 0), n1: window.SH.ev.length, c: h.move('C', 5, 4, 0), n2: window.SH.ev.length, o: h.obj('C'), d: h.move('C', 9, 9, 0), e: h.canPlace('C', 3, 5, 0) }; });
    T.ok(mv.a.ok === false && /已經有東西/.test(mv.a.err) && mv.b.ok === false && /出口/.test(mv.b.err) && mv.n1 === 1, 'handle.move 放到重疊的位置被擋下來，不呼叫 onMove');
    T.ok(mv.c.ok === true && mv.n2 === 2 && mv.o.x === 5 && mv.o.y === 4, 'handle.move 放到空位：成功，呼叫 onMove');
    T.ok(mv.d.ok === false && /超出/.test(mv.d.err) && mv.e.ok === false && /有人/.test(mv.e.err), '超出房間、玩家站著的那一格都不能放');
    const wallOnly = await page.evaluate(async () => {
      const SH = window.SH, m = SH.rooms.empty(), C = (c, x, y) => ({ code: c, name: '木箱', sprite: 'crate', x, y, w: 1, h: 1, rot: 0 });
      m.objs = [{ code: 'W', name: '窗戶', sprite: 'window', x: 2, y: 0, w: 1, h: 1, rot: 0 }, C('K', 0, 0), C('P', 1, 0), C('Q', 4, 4)];
      SH.open('empty', m); await window.TT.idle(); const h = SH.handle;
      return { mid: h.canPlace('W', 3, 3, 0), wall: h.canPlace('W', 4, 0, 0), side: h.canPlace('W', 0, 3, 1), trap: h.canPlace('Q', 0, 1, 0), free: h.canPlace('Q', 0, 2, 0) };
    });
    T.ok(wallOnly.mid.ok === false && /靠著牆/.test(wallOnly.mid.err) && wallOnly.wall.ok && wallOnly.side.ok, '窗戶只能貼在牆上（房間中間不行，兩面牆都可以）');
    T.ok(wallOnly.trap.ok === false && /擋住|走不到/.test(wallOnly.trap.err) && wallOnly.free.ok, '會把角落的箱子整個圍住的位置不能放（' + wallOnly.trap.err + '），旁邊一格就可以');
  }

  // ------------------------------------------------------------------ update
  T.section('update(model)：只改有變的，不重設鏡頭和玩家');
  {
    await open('cafe'); await idle();
    const p = await page.evaluate(() => window.SH.handle.tileXY(8, 6));
    await page.mouse.click(p.x, p.y); await idle();
    const r = await page.evaluate(async () => {
      const SH = window.SH, h = SH.handle, TT = window.TT, m = SH.model, out = {};
      out.me0 = h.me(); out.v0 = h.view(); out.s0 = h.stats();
      h.update(m); h.update(m); out.s1 = h.stats(); out.me1 = h.me(); out.v1 = h.view();
      m.objs[1].on = false; m.objs.push({ code: 'NEW-1', name: '新的盆栽', sprite: 'plant', x: 9, y: 6, w: 1, h: 1, rot: 0 }); m.light.night = 0.85; m.me.x = 1; m.me.y = 1;
      h.update(m); await TT.idle(); out.me2 = h.me(); out.v2 = h.view(); out.on = h.obj('OL-CF-002').on; out.neu = h.obj('NEW-1'); out.lum2 = TT.lum(TT.data());
      m.objs.pop(); m.light.night = 0; h.update(m); await TT.idle(); out.gone = h.obj('NEW-1'); out.lum3 = TT.lum(TT.data());
      m.npcs[3].x = 8; m.npcs[3].y = 3; h.update(m); out.walking = h.npc('c3').walking; await TT.sleep(150);
      const t0 = performance.now(); while (h.npc('c3').walking && performance.now() - t0 < 8000) await TT.sleep(60);
      out.npc = h.npc('c3'); m.npcs.pop(); h.update(m); out.npcGone = h.npc('c3'); out.others = !!h.npc('c1');
      m.me.warp = true; m.me.x = 2; m.me.y = 6; h.update(m); out.warp = h.me(); delete m.me.warp;
      return out;
    });
    T.eq([r.me1.x, r.me1.y, r.v1.camX, r.v1.camY], [r.me0.x, r.me0.y, r.v0.camX, r.v0.camY], '同一份 model 再 update：玩家和鏡頭都沒動');
    T.eq([r.s1.sprites, r.s1.chars], [r.s0.sprites, r.s0.chars], '沒有變的東西不重畫圖（快取數量不變）');
    T.eq([r.me2.x, r.me2.y], [8, 6], 'model.me 的座標變了也不會把走到一半的玩家拉回去');
    T.ok(r.on === false && r.neu && r.neu.x === 9 && r.gone === null, '物件的開關、新增、移除都照 model 更新');
    T.ok(r.lum2 < r.lum3 * 0.85, 'light.night 改了，畫面跟著變暗／變亮');
    T.ok(r.walking === true && r.npc.x === 8 && r.npc.y === 3, 'NPC 的座標變了：自己走過去（不是瞬間移動）');
    T.ok(r.npcGone === null && r.others, '不在名單上的 NPC 離開，其他人不受影響');
    T.eq([r.warp.x, r.warp.y], [2, 6], 'me.warp＝true 才會直接把玩家放到指定位置');
  }

  // ------------------------------------------------------------------ 縮放與拖曳
  T.section('縮放（兩段）與拖曳');
  {
    await open('cafe'); await idle();
    const a = await page.evaluate(() => window.SH.handle.view());
    await page.click('.nsc-zoom'); await idle();
    const b = await page.evaluate(() => window.SH.handle.view());
    T.ok(b.zoom === 1 && b.k > a.k && b.vw < a.vw, '按縮放鈕：放大（k ' + a.k + ' → ' + b.k + '，看得到的範圍 ' + a.vw + ' → ' + b.vw + ' 邏輯像素）');
    await shot('zoom-in', '#stage');
    const me0 = await page.evaluate(() => window.SH.handle.me());
    const c = await page.evaluate(() => { const r = window.SH.handle.canvas.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await drag(c, { x: c.x - 70, y: c.y - 30 }); await idle();
    const d = await page.evaluate(() => ({ v: window.SH.handle.view(), me: window.SH.handle.me(), ev: window.SH.ev.length }));
    T.ok(d.v.free && (d.v.camX !== b.camX || d.v.camY !== b.camY) && d.me.x === me0.x && d.me.y === me0.y && d.ev === 0, '拖曳：鏡頭移動（' + b.camX + ',' + b.camY + ' → ' + d.v.camX + ',' + d.v.camY + '），玩家不會走');
    const far = await page.evaluate(() => { const r = window.SH.handle.canvas.getBoundingClientRect(); return { x: r.left + 30, y: r.top + 30, x2: r.left + r.width - 20, y2: r.top + r.height - 20 }; });
    for (let i = 0; i < 4; i++) await drag({ x: far.x2, y: far.y2 }, { x: far.x, y: far.y });
    const e = await page.evaluate(() => { const h = window.SH.handle, v = h.view(), m = window.SH.model; return { v, maxX: m.w * 16 + 6 - v.vw, maxY: (m.w + m.h) * 8 + 6 + 22 - v.vh }; });
    T.ok(e.v.camX <= e.maxX && e.v.camY <= e.maxY, '拖到底有邊界，不會把房間拖出畫面（' + e.v.camX + ' ≤ ' + e.maxX + '、' + e.v.camY + ' ≤ ' + e.maxY + '）');
    await page.click('.nsc-zoom'); await idle();
    const f = await page.evaluate(() => window.SH.handle.view());
    T.eq([f.zoom, f.k], [0, a.k], '再按一次：回到原本的大小');
    // 雙指：兩根手指拉開就放大，捏合就縮小
    const pin = await page.evaluate(async () => {
      const el = document.querySelector('.nsc'), r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, h = window.SH.handle;
      const fire = (t, id, x, y) => el.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: id === 21 }));
      fire('pointerdown', 21, cx - 30, cy); fire('pointerdown', 22, cx + 30, cy);
      for (let i = 1; i <= 6; i++) { fire('pointermove', 21, cx - 30 - i * 8, cy); fire('pointermove', 22, cx + 30 + i * 8, cy); }
      const z1 = h.view().zoom; fire('pointerup', 21, cx - 78, cy); fire('pointerup', 22, cx + 78, cy);
      fire('pointerdown', 21, cx - 80, cy); fire('pointerdown', 22, cx + 80, cy);
      for (let i = 1; i <= 6; i++) { fire('pointermove', 21, cx - 80 + i * 9, cy); fire('pointermove', 22, cx + 80 - i * 9, cy); }
      const z2 = h.view().zoom; fire('pointerup', 21, cx - 26, cy); fire('pointerup', 22, cx + 26, cy);
      return { z1, z2, me: h.me(), ev: window.SH.ev.length };
    });
    T.eq([pin.z1, pin.z2, pin.ev], [1, 0, 0], '雙指拉開 → 放大；捏合 → 縮小；不會誤觸成點擊');
  }

  // ------------------------------------------------------------------ 效能
  T.section('效能');
  {
    const bench = {};
    for (const name of ['bedroom', 'cafe', 'park', 'mall']) {
      bench[name] = await page.evaluate((n) => window.SH.benchRoom(n, 150, 390, 300), name);
      T.ok(bench[name] && bench[name].ms < 8, name + '：390×300 @2x 畫一張平均 ' + (bench[name] ? bench[name].ms.toFixed(2) : '?') + ' 毫秒（< 8）');
    }
    T.eq([bench.cafe.cssW, bench.cafe.cssH, bench.cafe.dpr], [390, 300, 2], '量的時候場景是 390×300、裝置像素比 2（邏輯畫面 ' + bench.cafe.vw + '×' + bench.cafe.vh + '、k＝' + bench.cafe.k + '）');
    console.log('    畫一張的平均時間（毫秒）：' + Object.keys(bench).map((k) => k + ' ' + bench[k].ms.toFixed(2)).join('、'));
    await open('bedroom'); await idle();
    const st = await page.evaluate(async () => { const h = window.SH.handle, a = h.stats(); await window.TT.sleep(1600); const b = h.stats(); return { a, b }; });
    T.eq([st.b.running, st.b.raf - st.a.raf], [false, 0], '沒有東西在動時 rAF 迴圈停著（1.6 秒內 0 次）');
    T.ok(st.b.draws - st.a.draws >= 2 && st.b.draws - st.a.draws <= 4 && st.b.idleMs === 500, '靜止時只有每 0.5 秒一次的待機重畫（1.6 秒畫了 ' + (st.b.draws - st.a.draws) + ' 張）');
    const p = await page.evaluate(() => window.SH.handle.tileXY(6, 5));
    await page.mouse.click(p.x, p.y); await wait(200);
    const run = await page.evaluate(async () => { const h = window.SH.handle, a = h.stats(); await window.TT.sleep(300); const b = h.stats(); await window.TT.idle(); await window.TT.sleep(300); const c = h.stats(); await window.TT.sleep(700); const d = h.stats(); return { a, b, c, d }; });
    T.ok(run.a.running && run.b.raf - run.a.raf >= 8, '走路時 rAF 迴圈在跑（0.3 秒 ' + (run.b.raf - run.a.raf) + ' 次）');
    T.eq([run.c.running, run.d.raf - run.c.raf], [false, 0], '走到了就停');
    // 分頁藏起來、捲到看不到：完全不畫
    const hid = await page.evaluate(async () => {
      const h = window.SH.handle, TT = window.TT, out = {};
      Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange'));
      const a = h.stats(); await TT.sleep(1200); const b = h.stats(); out.hidden = [b.visible, b.draws - a.draws, b.raf - a.raf];
      delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); await TT.sleep(700); const c = h.stats(); out.back = [c.visible, c.draws > b.draws];
      document.getElementById('stage').style.marginTop = '4000px'; await TT.sleep(500); const d = h.stats(); await TT.sleep(1200); const e = h.stats(); out.off = [e.visible, e.draws - d.draws];
      document.getElementById('stage').style.marginTop = ''; await TT.sleep(700); const f = h.stats(); out.on = [f.visible, f.draws > e.draws];
      return out;
    });
    T.eq(hid.hidden, [false, 0, 0], '分頁藏起來（visibilitychange）：1.2 秒內完全不畫');
    T.eq(hid.back, [true, true], '分頁回來：繼續畫');
    T.eq(hid.off, [false, 0], '場景捲到畫面外：不畫');
    T.eq(hid.on, [true, true], '捲回來：繼續畫');
    // 減少動態
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open('park'); await idle();
    const red = await page.evaluate(async () => { const h = window.SH.handle, a = h.stats(); await window.TT.sleep(900); const b = h.stats(); return { a, b }; });
    T.eq([red.b.idleMs, red.b.draws - red.a.draws, red.b.raf - red.a.raf], [0, 0, 0], '減少動態：下雨的公園靜止時完全不重畫（沒有待機動畫）');
    const rp = await page.evaluate(() => window.SH.handle.objXY('ST-PK-012'));
    await page.mouse.click(rp.x, rp.y);
    await page.waitForFunction(() => window.SH.ev.some((e) => e[0] === 'obj'), null, { timeout: 9000 });
    T.eq(await ev('obj'), [['obj', 'ST-PK-012']], '減少動態時一樣可以點家具、走過去');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  }

  // ------------------------------------------------------------------ 審查補強（每一條都是審查時抓到、修掉的毛病）
  await page.evaluate(() => {
    const TT = window.TT, NS = window.NeonScene;
    TT.race = (p, ms) => Promise.race([Promise.resolve(p), new Promise((ok) => setTimeout(() => ok('HUNG'), ms))]);
    TT.O = (code, sprite, x, y, w, h, rot, more) => Object.assign({ code, name: code, art: '', sprite, x, y, w: w || 1, h: h || 1, rot: rot || 0, seats: 0 }, more || {});
    // 空房間（7×7，玩家在 (0,3)）加上自己放的東西
    TT.room = (objs, more) => Object.assign(window.SH.rooms.empty(), { objs: objs || [], me: { x: 0, y: 3, look: { skin: '#f6d2b8', hair: '#4a3a5c', top: '#5fb7d9' }, gear: [] }, exits: [{ x: 0, y: 6, n: '出口', to: 'out' }] }, more || {});
    TT.blocked = (m, x, y) => m.objs.some((o) => { const fw = o.rot & 1 ? o.h : o.w, fd = o.rot & 1 ? o.w : o.h; return o.sprite !== 'rug' && x >= o.x && y >= o.y && x < o.x + fw && y < o.y + fd; });
    TT.until = async (fn, ms) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { if (fn()) return true; await TT.sleep(25); } return !!fn(); };
    TT.stageOff = async (off) => { document.getElementById('stage').style.display = off ? 'none' : ''; await TT.sleep(160); };
  });

  T.section('審查補強：看不到的場景');
  {
    const r = await page.evaluate(async () => {
      const TT = window.TT, out = {};
      const h = window.SH.open('empty', TT.room([TT.O('T', 'crate', 6, 3)])); await TT.idle();
      await TT.stageOff(true);
      out.vis = h.stats().visible; const d0 = h.stats().draws;
      out.walk = await TT.race(h.walkTo('T'), 2500); out.me = h.me(); out.raf = h.stats().running; out.draws = h.stats().draws - d0;
      await TT.stageOff(false);
      // 同一頁的第二個場景，掛在畫面外面很遠的地方
      const far = document.createElement('div'); far.style.cssText = 'position:absolute;left:0;top:4000px;width:300px;height:240px'; document.body.appendChild(far);
      const h2 = window.NeonScene.mount(far, TT.room([TT.O('T', 'crate', 6, 3)]), {}); await TT.sleep(200);
      out.vis2 = h2.stats().visible; out.walk2 = await TT.race(h2.walkTo('T'), 2500); out.me2 = h2.me(); out.css = document.querySelectorAll('#nsc-css').length;
      h2.destroy(); far.remove();
      return out;
    });
    T.eq([r.vis, r.walk, r.me.x, r.me.y, r.me.walking, r.raf], [false, true, 5, 3, false, false], '場景被藏起來（display:none）時 walkTo 不會永遠等下去：直接到位、回報 true，動畫迴圈不跑');
    T.ok(r.draws <= 1, '藏起來的時候走路不會一直重畫（' + r.draws + ' 張）');
    T.eq([r.vis2, r.walk2, r.me2.x, r.me2.y, r.css], [false, true, 5, 3, 1], '同一頁掛第二個場景、而且在畫面外面：walkTo 一樣會結束；樣式只放一份');
  }

  T.section('審查補強：走到一半 update');
  {
    const r = await page.evaluate(async () => {
      const TT = window.TT, out = {}, wall = (gap) => { const a = []; for (let y = 0; y < 7; y++) if (y !== gap) a.push(TT.O('W' + y, 'crate', 3, y)); return a; };
      const start = async (objs) => { const m = TT.room(objs), h = window.SH.open('empty', m); await TT.idle(); return { m, h }; };
      const watch = (h, m) => { const st = { inside: 0, maxX: 0, stop: false }; (async () => { while (!st.stop) { const me = h.me(); st.maxX = Math.max(st.maxX, me.fx); if (TT.blocked(m, Math.floor(me.fx), Math.floor(me.fy))) st.inside++; await TT.sleep(16); } })(); return st; };
      // 1. 路上突然多了一整面牆（完全過不去）
      let s = await start([TT.O('T', 'crate', 6, 3)]), p = s.h.walkTo('T'); await TT.sleep(140);
      s.m.objs = s.m.objs.concat(wall(-1)); let w = watch(s.h, s.m); s.h.update(s.m);
      out.wall = await TT.race(p, 4000); await TT.idle(); w.stop = true; out.wallMe = s.h.me(); out.wallIn = w.inside; out.wallMax = w.maxX;
      // 2. 多了一面牆、只留最上面一格可以繞
      s = await start([TT.O('T', 'crate', 6, 3)]); p = s.h.walkTo('T'); await TT.sleep(140);
      s.m.objs = s.m.objs.concat(wall(0)); w = watch(s.h, s.m); s.h.update(s.m);
      out.detour = await TT.race(p, 9000); await TT.idle(); w.stop = true; out.detourMe = s.h.me(); out.detourIn = w.inside; out.detourAdj = TT.adj(out.detourMe, s.m.objs[0]);
      // 3. 要去的那件家具被收走
      s = await start([TT.O('T', 'crate', 6, 3)]); let tapped = false; p = s.h.walkTo('T'); await TT.sleep(140);
      s.m.objs = []; s.h.update(s.m);
      out.gone = await TT.race(p, 4000); await TT.idle(); out.goneMe = s.h.me();
      // 3b. 點家具（onObj）走到一半、家具被收走：不會回報一件不存在的東西
      s = await start([TT.O('T', 'crate', 6, 3)]); const xy = s.h.objXY('T'); out.tapXY = xy;
      return out;
    });
    T.eq([r.wall, r.wallIn, r.wallMe.walking, r.wallMe.pose], [false, 0, false, 'idle'], '走到一半、路被一整面新家具擋死：walkTo 回報 false，人停在牆前面，不會穿過去');
    T.ok(r.wallMax < 3, '沒有走進牆裡（最遠到 x＝' + r.wallMax.toFixed(2) + '）');
    T.eq([r.detour, r.detourIn, r.detourAdj, r.detourMe.x > 3, r.detourMe.walking], [true, 0, true, true, false], '路被擋住但有別條路：自動改道繞過去，照樣走到');
    T.eq([r.gone, r.goneMe.walking, r.goneMe.pose], [false, false, 'idle'], '要去的家具在路上被收走：walkTo 回報 false，人停下來');
    // 3b：真的用點的
    await page.mouse.click(r.tapXY.x, r.tapXY.y); await wait(140);
    const g2 = await page.evaluate(async () => { const TT = window.TT, h = window.SH.handle, m = window.SH.model; m.objs = []; h.update(m); await TT.idle(); await TT.sleep(200); return { ev: window.SH.ev.slice(), me: h.me() }; });
    T.eq([g2.ev.filter((e) => e[0] === 'obj').length, g2.me.walking], [0, false], '點了家具、走到一半家具被收走：不會對一件已經不在的東西回報 onObj');

    const r2 = await page.evaluate(async () => {
      const TT = window.TT, out = {};
      const start = async (objs) => { const m = TT.room(objs), h = window.SH.open('empty', m); await TT.idle(); return { m, h }; };
      // 4. 走到一半被瞬移（me.warp）
      let s = await start([TT.O('T', 'crate', 6, 3)]), p = s.h.walkTo('T'); await TT.sleep(140);
      s.m.me = Object.assign({}, s.m.me, { x: 1, y: 1, warp: true }); s.h.update(s.m);
      out.warp = await TT.race(p, 2500); out.warpMe = s.h.me();
      // 5. 走到一半叫他站好
      s = await start([TT.O('T', 'crate', 6, 3)]); p = s.h.walkTo('T'); await TT.sleep(140);
      s.h.pose('stand'); out.stand = await TT.race(p, 2500); await TT.idle(); out.standMe = s.h.me();
      // 6. 要去的家具在路上被搬到別的地方
      s = await start([TT.O('T', 'crate', 6, 3)]); p = s.h.walkTo('T'); await TT.sleep(140);
      s.m.objs = [TT.O('T', 'crate', 5, 6)]; s.h.update(s.m);
      out.moved = await TT.race(p, 9000); await TT.idle(); out.movedMe = s.h.me(); out.movedAdj = TT.adj(out.movedMe, s.m.objs[0]);
      // 7. 走不到的新目標、沒有這個代號的目標：不影響正在走的那一趟
      s = await start([TT.O('T', 'crate', 6, 3), TT.O('U', 'crate', 6, 6), TT.O('U1', 'crate', 5, 6), TT.O('U2', 'crate', 6, 5), TT.O('U3', 'crate', 5, 5)]);
      p = s.h.walkTo('T'); await TT.sleep(140);
      out.none = await TT.race(s.h.walkTo('NOPE'), 1500); out.unreach = await TT.race(s.h.walkTo('U'), 1500);
      out.first = await TT.race(p, 9000); out.firstMe = s.h.me();
      return out;
    });
    T.eq([r2.warp, r2.warpMe.x, r2.warpMe.y, r2.warpMe.pose, r2.warpMe.walking], [false, 1, 1, 'idle', false], '走到一半被 update 瞬移（me.warp）：walkTo 以 false 結束（不會卡住），人站在新位置、不是走路的姿勢');
    T.eq([r2.stand, r2.standMe.pose, r2.standMe.walking, r2.standMe.fx % 1, r2.standMe.fy % 1], [false, 'idle', false, 0.5, 0.5], '走到一半呼叫 pose(\'stand\')：walkTo 以 false 結束，人停在格子正中間');
    T.eq([r2.moved, r2.movedAdj, r2.movedMe.walking], [true, true, false], '要去的家具在路上被搬走：改走到它的新位置旁邊');
    T.eq([r2.none, r2.unreach, r2.first, r2.firstMe.x, r2.firstMe.y], [false, false, true, 5, 3], '中途再呼叫走不到（或不存在）的 walkTo：新的回報 false，原本那一趟照樣走到、回報 true');
  }

  T.section('審查補強：點擊');
  {
    await page.evaluate(async () => { const TT = window.TT; window.SH.open('empty', TT.room([TT.O('T', 'crate', 6, 3)])); await TT.idle(); });
    const pt = await page.evaluate(() => { const h = window.SH.handle, r = document.getElementById('stage').getBoundingClientRect(); return { o: h.objXY('T'), out: { x: r.left + 5, y: r.bottom - 5 } }; });
    await page.mouse.click(pt.o.x, pt.o.y); await wait(160);
    await page.mouse.click(pt.out.x, pt.out.y);
    const okTap = await page.evaluate(() => window.TT.until(() => window.SH.ev.some((e) => e[0] === 'obj'), 5000));
    T.ok(okTap, '點家具之後又點到房間外面（畫面角落）：原本那一趟不會被悄悄取消，走到了照樣回報 onObj');
    T.eq(await ev('obj'), [['obj', 'T']], '回報的是那件家具');
    // 走到一半改點一件走不到的家具：直接回報那一件，人停下來（不會繼續走去上一件）
    await page.evaluate(async () => { const TT = window.TT; window.SH.open('empty', TT.room([TT.O('T', 'crate', 6, 3), TT.O('U', 'fridge', 6, 6), TT.O('U1', 'crate', 5, 6), TT.O('U2', 'crate', 6, 5), TT.O('U3', 'crate', 5, 5)])); await TT.idle(); });
    const p2 = await page.evaluate(() => { const h = window.SH.handle; return { t: h.objXY('T'), u: h.objXY('U') }; });
    await page.mouse.click(p2.t.x, p2.t.y); await wait(160);
    await page.mouse.click(p2.u.x, p2.u.y); await wait(900);
    const un = await page.evaluate(async () => { const h = window.SH.handle, a = h.me(); await window.TT.sleep(1500); return { a, b: h.me(), ev: window.SH.ev.filter((e) => e[0] === 'obj') }; });
    T.eq(un.ev, [['obj', 'U']], '改點走不到的家具：只回報那一件');
    T.ok(!un.a.walking && un.b.x === un.a.x && un.b.y === un.a.y && un.a.x < 5 && un.a.fx % 1 === 0.5, '人停在半路的格子正中間（x＝' + un.a.x + '），沒有繼續走去上一件');
  }

  T.section('審查補強：座位跟著家具');
  {
    const r = await page.evaluate(async () => {
      const TT = window.TT, out = {}, inside = (p, o) => { const fw = o.rot & 1 ? o.h : o.w, fd = o.rot & 1 ? o.w : o.h; return p.fx > o.x && p.fx < o.x + fw && p.fy > o.y && p.fy < o.y + fd; };
      let m = TT.room([TT.O('C', 'chair', 2, 2, 1, 1, 0, { seats: 1 }), TT.O('B', 'bench', 4, 5, 2, 1, 0, { seats: 2 })], { npcs: [{ id: 'n1', n: '坐著的人', x: 4, y: 5, seat: 'B', pose: 'sit' }] });
      let h = window.SH.open('empty', m); await TT.idle();
      out.sit = h.pose('sit', 'C'); out.a = h.me();
      m.objs[0].x = 4; m.objs[0].y = 2; h.update(m); out.b = h.me(); out.bIn = inside(out.b, m.objs[0]);
      const mv = h.move('B', 2, 5, 0); out.mv = mv.ok; out.n = h.npc('n1'); out.nIn = inside(out.n, { x: 2, y: 5, w: 2, h: 1, rot: 0 });
      m.objs[1].x = 2; m.objs.shift(); h.update(m); out.c = h.me(); out.cFree = !TT.blocked(m, out.c.x, out.c.y);
      m.objs = []; h.update(m); out.n2 = h.npc('n1');
      // NPC 的座標被改到一張椅子上（沒寫 seat）：走過去坐下
      m = TT.room([TT.O('S', 'sofa', 4, 1, 2, 1, 0, { seats: 2 })], { npcs: [{ id: 'n2', n: '客人', x: 2, y: 5 }] });
      h = window.SH.open('empty', m); await TT.idle();
      m.npcs[0].x = 4; m.npcs[0].y = 1; h.update(m);
      await TT.until(() => !h.npc('n2').walking, 6000); out.n3 = h.npc('n2');
      return out;
    });
    T.eq([r.sit, r.a.seat, r.b.seat, r.bIn, r.b.pose], [true, 'C', 'C', true, 'sit'], '坐著的時候椅子被 update 搬走：人跟著椅子過去（不會浮在原地）');
    T.eq([r.mv, r.n.seat, r.nIn], [true, 'B', true], '長椅被 move() 搬走：坐在上面的 NPC 跟著過去');
    T.eq([r.c.seat, r.c.pose, r.cFree], [null, 'idle', true], '椅子被收走：人站起來，站的地方是空的');
    T.eq([r.n2.seat, r.n2.pose], [null, 'idle'], '長椅被收走：NPC 站起來');
    T.eq([r.n3.seat, r.n3.pose], ['S', 'sit'], 'NPC 的座標被改到沙發上：走過去坐下（不是站在旁邊）');
  }

  T.section('審查補強：NPC 不會站在家具裡、玩家身上、出口上');
  {
    const r = await page.evaluate(async () => {
      const TT = window.TT, m = TT.room([TT.O('TB', 'table', 3, 2, 2, 2)], { npcs: [{ id: 'a', n: '甲', x: 3, y: 2, pose: 'stand' }, { id: 'b', n: '乙', x: 0, y: 3 }, { id: 'c', n: '丙', x: 0, y: 6 }] });
      const h = window.SH.open('empty', m); await TT.idle();
      const me = h.me(), a = h.npc('a'), b = h.npc('b'), c = h.npc('c');
      m.npcs[0].x = 4; m.npcs[0].y = 3; h.update(m); await TT.until(() => !h.npc('a').walking, 5000); const a2 = h.npc('a');
      return { me, a, b, c, a2, aIn: TT.blocked(m, a.x, a.y), a2In: TT.blocked(m, a2.x, a2.y) };
    });
    T.eq([r.aIn, Math.max(Math.abs(r.a.x - 3), Math.abs(r.a.y - 2)) <= 2], [false, true], '模型把 NPC 放在桌子裡（pose: stand）：挪到旁邊的空格');
    T.ok(!(r.b.x === r.me.x && r.b.y === r.me.y), '模型把 NPC 放在玩家站的那一格：挪到旁邊（玩家 ' + r.me.x + ',' + r.me.y + '、NPC ' + r.b.x + ',' + r.b.y + '）');
    T.ok(!(r.c.x === 0 && r.c.y === 6), '模型把 NPC 放在出口上：挪到旁邊（' + r.c.x + ',' + r.c.y + '）');
    T.eq(r.a2In, false, 'update 把 NPC 改到桌子裡：走到旁邊的空格，不會站進桌子');
  }

  T.section('審查補強：大小由內容區決定');
  {
    const r = await page.evaluate(async () => {
      const TT = window.TT, out = {}, ex = document.getElementById('extra');
      const mk = (css, inner) => { const d = document.createElement('div'); d.style.cssText = css; if (inner) { const i = document.createElement('div'); i.style.cssText = inner; d.appendChild(i); ex.appendChild(d); return i; } ex.appendChild(d); return d; };
      const box = (h, el) => { const w = h.el.getBoundingClientRect(), c = h.canvas.getBoundingClientRect(), e = el.getBoundingClientRect(), v = h.view(); return { ww: w.width, wh: w.height, cw: c.width, ew: e.width, eh: e.height, cssW: v.cssW, cssH: v.cssH, left: w.left - e.left, top: w.top - e.top }; };
      // 1. 有 padding、高度自動：不能越長越高
      let el = mk('width:300px;padding:10px;box-sizing:content-box;background:#223'), h = window.NeonScene.mount(el, TT.room([]), {});
      await TT.sleep(200); const a = box(h, el); await TT.sleep(700); out.pad = box(h, el); out.pad0 = a; h.destroy();
      // 2. border-box＋padding＋固定高度：場景剛好在內容區裡
      el = mk('width:320px;height:260px;padding:12px;box-sizing:border-box;background:#223'); h = window.NeonScene.mount(el, TT.room([]), {});
      await TT.sleep(300); out.bb = box(h, el); h.destroy();
      // 3. 外層有 transform: scale(.5)：用版面大小，不是縮過的大小
      el = mk('transform:scale(.5);transform-origin:0 0;width:360px;height:300px', 'width:360px;height:300px'); h = window.NeonScene.mount(el, TT.room([]), {});
      await TT.sleep(300); out.sc = h.view(); h.destroy();
      ex.innerHTML = '';
      return out;
    });
    T.eq([r.pad0.wh, r.pad.wh, r.pad.eh, r.pad.cssW], [300, 300, 320, 300], '掛上去的元素有 padding、高度自動：場景固定 300 高、寬度是內容區的 300，不會每次量都再長高');
    T.eq([r.bb.ww, r.bb.wh, r.bb.left, r.bb.top, r.bb.cssW, r.bb.cssH], [296, 236, 12, 12, 296, 236], 'border-box＋padding 12＋固定 320×260：場景是內容區的 296×236，不會撐出去');
    T.eq([r.sc.cssW, r.sc.cssH], [360, 300], '外層 transform: scale(.5)：場景大小照版面的 360×300 算');
  }

  T.section('審查補強：奇怪的 sprite 名稱和代號');
  {
    const r = await page.evaluate(async () => {
      const TT = window.TT, out = { err: '' };
      try {
        const m = TT.room([TT.O('P1', 'hasOwnProperty', 2, 1), TT.O('P2', 'valueOf', 3, 1), TT.O('constructor', 'constructor', 4, 1), TT.O('toString', 'toString', 5, 1), TT.O('OK', 'chair', 2, 5)], { npcs: [{ id: 'toString', n: '路人', x: 5, y: 5 }] });
        const h = window.SH.open('empty', m); await TT.idle();
        out.objs = ['P1', 'P2', 'constructor', 'toString', 'OK'].map((c) => { const o = h.obj(c), p = h.objXY(c); return !!o && o.block === true && !!p && isFinite(p.x) && isFinite(p.y); });
        out.npc = !!h.npc('toString'); out.ghost = [h.npc('constructor'), h.npc('hasOwnProperty'), h.obj('valueOf'), h.obj('__proto__')];
        out.walk = await TT.race(h.walkTo('constructor'), 6000); out.adj = TT.adj(h.me(), m.objs[2]);
        out.none = await TT.race(h.walkTo('hasOwnProperty'), 1500);
      } catch (e) { out.err = String(e && e.stack || e); }
      return out;
    });
    T.eq(r.err, '', 'sprite 叫 hasOwnProperty／valueOf／constructor／toString 的物件：掛得起來，不會出錯');
    T.eq([r.objs, r.npc], [[true, true, true, true, true], true], '這些物件都當成雜物畫出來、擋路；id 叫 toString 的 NPC 也在');
    T.eq(r.ghost, [null, null, null, null], '沒有的代號查不到東西（npc(\'constructor\')、obj(\'valueOf\') 都是 null）');
    T.eq([r.walk, r.adj, r.none], [true, true, false], '走得到代號叫 constructor 的物件；walkTo(\'hasOwnProperty\')（沒有這件）回報 false');
  }

  T.section('審查補強：減少動態時名字牌會消失');
  {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(async () => { const TT = window.TT; window.SH.open('empty', TT.room([], { npcs: [{ id: 'n', n: '站在旁邊的人', x: 1, y: 3 }] })); await TT.idle(); });
    const np = await page.evaluate(() => { const h = window.SH.handle, n = h.npc('n'), t = h.tileXY(n.fx - 0.5, n.fy - 0.5); return { x: t.x, y: t.y - 24, ov: window.TT.ov(), idleMs: h.stats().idleMs }; });
    await page.mouse.click(np.x, np.y); await wait(250);
    const tg = await page.evaluate(async () => { const a = window.TT.ov(); await window.TT.sleep(3300); return { a, b: window.TT.ov(), ev: window.SH.ev.filter((e) => e[0] === 'npc').length, timers: window.SH.handle.stats().running }; });
    T.eq([np.idleMs, tg.ev], [0, 1], '減少動態（沒有待機更新）：點旁邊的 NPC → onNpc');
    T.ok(tg.a > np.ov + 300, '點了之後頭上出現名字牌（' + np.ov + ' → ' + tg.a + ' 個像素）');
    T.ok(Math.abs(tg.b - np.ov) < 40, '三秒後名字牌自己消失，不會一直掛著（' + tg.b + '，原本 ' + np.ov + '）');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  }

  T.section('審查補強：圖');
  {
    const r = await page.evaluate(() => {
      const NS = window.NeonScene, out = {};
      const px = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      // 撐傘的人：傘面要完整（19 像素寬＋左右各一格外框），不能被圖的邊緣切掉
      const L = NS.R.mkLook({ skin: '#f6d2b8', hair: '#4a3a5c', top: '#5fb7d9', style: 'short' }, 'u', [{ k: 'umbrella', c: '#ff00ff' }]);
      out.umb = [0, 1, 2, 3, 4].map((d) => [false, true].map((flip) => {
        const s = NS._char(L, d, 'idle', 0, flip), d2 = px(s.c); let best = 0;
        for (let y = 0; y < 14; y++) { let run = 0; for (let x = 0; x < s.c.width; x++) { if (d2[(y * s.c.width + x) * 4 + 3] > 0) { run++; best = Math.max(best, run); } else run = 0; } }
        return best;
      }));
      // 戴眼鏡：看得到鏡框，眼睛還在（深膚色也一樣）
      const G = NS.R.mkLook({ skin: 5, hc: 0, outfit: 1, hb: 0, acc: 1 }, 'g', []), gs = NS._char(G, 0, 'idle', 0, false), gd = px(gs.c);
      let eyes = 0, frame = 0;
      for (let i = 0; i < gd.length; i += 4) { if (gd[i + 3] && gd[i] === 0x3a && gd[i + 1] === 0x2a && gd[i + 2] === 0x3c) eyes++; if (gd[i + 3] && gd[i] === 0x2b && gd[i + 1] === 0x2c && gd[i + 2] === 0x3c) frame++; }
      out.eyes = eyes; out.frame = frame;
      // 佔地比東西大的時候（3×2 的椅子、立燈…）：東西和影子都在佔地正中間，四個方向都一樣
      out.mid = {};
      ['chair', 'toilet', 'lamp', 'streetlamp', 'mailbox', 'bin', 'toy', 'pet', 'book', 'easel', 'bench', 'rack', 'drum', 'door', 'gate', 'sign', 'board', 'mirror', 'crate', 'instrument', 'screen', 'window'].forEach((k) => {
        let worst = 0, sh = 0, b0 = 1e9, b1 = -1e9;
        for (let rot = 0; rot < 4; rot++) {
          const s = NS._sprite(k, 3, 3, rot, {}), cx = s.ax;                                  // 3×3 佔地的中心在圖上的 x
          let sx = 0, n = 0, bot = 0;
          for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.mask[y * s.w + x]) { sx += x + 0.5; n++; bot = Math.max(bot, y); }
          worst = Math.max(worst, Math.abs(sx / n - cx)); b0 = Math.min(b0, bot - s.ay); b1 = Math.max(b1, bot - s.ay);
          if (s.sh) { const d3 = px(s.sh.c); let m = 0, mx = 0, my = 0; for (let y = 0; y < s.sh.c.height; y++) for (let x = 0; x < s.sh.c.width; x++) if (d3[(y * s.sh.c.width + x) * 4 + 3] > 0) { m++; mx += x + 0.5; my += y + 0.5; } sh = Math.max(sh, m, Math.abs(mx / m - s.sh.ax) > 3 || Math.abs(my / m - (s.sh.ay + 24)) > 4 ? 9999 : 0); }
        }
        out.mid[k] = [Math.round(worst * 10) / 10, sh, b1 - b0];
      });
      return out;
    });
    T.ok(r.umb.every((a) => a[0] >= 21 && a[1] >= 21), '撐傘的人五個方向＋鏡像：傘面完整，沒有被圖的邊緣切掉（最寬 ' + JSON.stringify(r.umb) + '）');
    T.ok(r.eyes >= 4 && r.frame >= 4, '戴眼鏡的深膚色角色（正面）：鏡框看得到、兩隻眼睛都還在（眼睛 ' + r.eyes + ' 像素、鏡框 ' + r.frame + ' 像素）');
    const offc = Object.keys(r.mid).filter((k) => r.mid[k][0] > 4.5 || r.mid[k][2] > 5);
    T.eq(offc, [], '只佔一格大小的家具放在 3×3 的佔地上：四個方向都畫在正中間、轉向時不會跳到別的角落（左右偏移／最低點的落差：' + Object.keys(r.mid).map((k) => k + ' ' + r.mid[k][0] + '／' + r.mid[k][2]).join('、') + '）');
    const bigSh = Object.keys(r.mid).filter((k) => r.mid[k][1] > 2300 * 0.62);
    T.eq(bigSh, [], '影子跟著東西的大小走、在佔地正中間，不是鋪滿整塊 3×3 佔地（影子像素 ' + Object.keys(r.mid).map((k) => k + ' ' + r.mid[k][1]).join('、') + '）');
  }

  // ------------------------------------------------------------------ destroy
  T.section('destroy');
  {
    await open('cafe'); await idle();
    const r = await page.evaluate(async () => {
      const h = window.SH.handle, TT = window.TT, out = {}; let res = null;
      const p = h.walkTo('OL-CF-012').then((v) => { res = v; });
      await TT.sleep(100); const a = h.stats(); h.destroy(); await p; out.res = res;
      out.dom = document.querySelectorAll('.nsc').length; await TT.sleep(900); const b = h.stats(); out.draws = b.draws - a.draws; out.raf = b.raf - a.raf;
      try { h.update(window.SH.model); h.destroy(); h.setMode('decor'); out.safe = true; } catch (e) { out.safe = String(e); }
      window.SH.handle = null; return out;
    });
    T.eq([r.dom, r.raf, r.safe], [0, 0, true], 'destroy：元素拿掉、迴圈停掉，之後再呼叫 update／destroy 也不會出錯');
    T.ok(r.draws <= 1 && r.res === false, 'destroy 之後不再重畫；走到一半的 walkTo 以 false 結束');
  }

  // ------------------------------------------------------------------ 圖鑑截圖
  T.section('家具圖鑑與人物（截圖）');
  for (let n = 0; n < 5; n++) {
    await page.evaluate((i) => { window.SH.sheetN = i; window.SH.open('sheet'); }, n);
    const cnt = await page.evaluate(() => Array.from(document.querySelectorAll('.cell')).map((c) => c.getAttribute('data-kind')));
    await shot('sprites-' + (n + 1));
    T.eq(cnt, KINDS.slice(n * 12, n * 12 + 12), '圖鑑第 ' + (n + 1) + ' 頁：' + cnt.length + ' 種');
  }
  await open('chars');
  const nch = await page.evaluate(() => document.querySelectorAll('.chars canvas').length);
  await shot('characters');
  T.ok(nch >= 100, '人物圖：' + nch + ' 格（五個方向＋鏡像、走路六格、坐、躺、配件）');

  T.section('整體');
  T.eq(errors, [], '整個過程沒有錯誤（沒接住的錯誤、console.error、4xx／5xx）');
  code = T.fail ? 1 : 0;
} catch (e) {
  T.fail++; T.failures.push('測試中斷：' + ((e && e.stack) || e)); console.log('  ✗ 測試中斷：' + ((e && e.stack) || e));
  try { await shot('crash'); } catch (e2) { /* 沒關係 */ }
  if (errors.length) console.log('    頁面錯誤：' + errors.join('\n    '));
}
await browser.close();
await server.close();
console.log('\n場景 NeonScene：共 ' + T.pass + ' 過、' + T.fail + ' 失敗');
T.failures.forEach((f) => console.log('    ✗ ' + f));
console.log('截圖：' + SHOTS);
process.exit(code);
