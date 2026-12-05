/* 餘溫介紹影片 · 通話畫面（有 Live2D 的那個），390×844，DPR 2
   走真的流程：主畫面 → 聊天 → 宋知远 → 按右上角的電話 → 響鈴 → 接通 → 通話畫面（半身 Live2D、字幕、聲波）。
   call-ring：按下電話 → 響鈴卡片 → 接通，錄到 Live2D 載好為止
   call-l2d ：緊接著的通話中畫面——TA 說第一句（字幕一句句出現、嘴跟著動），說完回到聆聽待機。

   錄影用的調整（都只在這個瀏覽器裡，網站檔案沒有動）：
   - 通話畫面掛 Live2D 時把 idleFps 從 30 拉到 60、畫質固定 hi（不然待機那段只有每兩格動一次）
   - 無頭瀏覽器沒有語音可以合成：把 speechSynthesis 拿掉，走網站自己「出不了聲時字幕照正常語速走」那條路（嘴型用的是它自己的合成音量曲線）
   - Math.random 固定種子（眨眼、視線每次錄都一樣）

   node call.js [--probe] [--seconds 12]      （--probe：不寫進 public/cap，每 20 格存一張到 scratchpad/mo/） */
'use strict';
const path = require('path');
const A = require('./app'), R = require('./recorder');
const probe = process.argv.includes('--probe');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const SECONDS = +arg('seconds', 14);
const LINE = '嗯？这么晚打来。是想我了，还是又被方案气到了？';

const INIT = '(' + function () {
  if (window.top !== window) return;
  try { let s = 20261205; Math.random = function () { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; } catch (e) { /* 略過 */ }
  try { Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: function () { return undefined; } }); } catch (e) { /* 略過 */ }
  try {
    let v;
    Object.defineProperty(window, 'YWLive2D', { configurable: true, get: function () { return v; }, set: function (x) {
      v = x;
      try { if (x && x.mount && !x.__seq) { const m = x.mount; x.mount = function (el, o) { return m.call(this, el, Object.assign({}, o, { maxFps: 60, idleFps: 60, quality: 'hi' })); }; x.__seq = 1; } } catch (e) { /* 略過 */ }
    } });
  } catch (e) { /* 略過 */ }
}.toString() + ')();';

(async () => {
  const app = await A.boot({ dpr: 2, storage: { 'warmth.l2d.core': '1:' + Date.parse('2026-12-01T12:00:00+08:00') }, init: INIT, verbose: process.argv.includes('--verbose') });
  const rec = app.rec, home = app.frame('Home');
  const adv = async (n) => { for (let i = 0; i < n; i++) { await app.tick(); await R.sleep(25); await rec.step(1); } };
  const top = () => rec.page.evaluate(() => {
    const c = document.querySelector('.call'), Y = window.YWCall, L = window.YWCallL2D, M = window.__ywCallMonitor;
    let h = null; try { h = L && L.handle; } catch (e) { h = null; }
    return { cur: (function () { try { const c = window.WarmthOS && window.WarmthOS.current; return typeof c === 'function' ? c() : (c == null ? null : String(c)); } catch (e) { return null; } })(), call: !!c, cls: c ? c.className : '', phase: Y && Y.state ? Y.state.phase : null, said: Y && Y.state && Y.state.said ? Y.state.said.length : null,
      l2d: h ? h.state : (L ? 'no-handle' : 'no-YWCallL2D'), level: M ? +(+M.level).toFixed(2) : null, src: M ? M.drawSource : null };
  }).catch((e) => ({ err: String(e).slice(0, 80) }));

  // 主畫面 → 聊天 → 宋知远（不錄）
  const dock = await home.evaluate(() => { const r = document.querySelector('[data-app="chat"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.4 }; });
  app.press(dock.x, dock.y, 5); await adv(8); await rec.page.mouse.move(388, 420); await adv(80);
  const main = await app.waitFrame('Main', 20000);
  const row = await main.evaluate(() => { const els = Array.from(document.querySelectorAll('button,[role=button],li,a,div')).filter((el) => /^宋知远\s*\d\d:\d\d/.test((el.textContent || '').trim())); let best = null; for (const el of els) { const r = el.getBoundingClientRect(); if (r.left < 0 || r.left > 380 || r.width < 200 || r.height < 40 || r.height > 110) continue; if (!best || r.width * r.height < best.a) best = { a: r.width * r.height, x: r.left + r.width / 2, y: r.top + r.height / 2 }; } return best; });
  if (!row) throw new Error('找不到宋知远那一列');
  app.press(row.x, row.y, 5); await adv(8); await rec.page.mouse.move(388, 420); await adv(70);

  // 右上角的電話
  const btns = await main.evaluate(() => Array.from(document.querySelectorAll('button,[role=button]')).map((el) => { const r = el.getBoundingClientRect(); return { l: (el.getAttribute('aria-label') || el.getAttribute('title') || '').slice(0, 20), x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), w: Math.round(r.width) }; }).filter((b) => b.y > 0 && b.y < 110 && b.x > 0 && b.x < 390 && b.w > 0));
  const phone = btns.find((b) => /语音|語音/.test(b.l)) || btns.find((b) => /通话|通話|电话|電話/.test(b.l) && !/视频|視訊|视讯/.test(b.l));
  console.log('header', JSON.stringify(btns)); if (!phone) throw new Error('找不到電話按鈕');
  app.mock().push(LINE);
  if (probe) await app.shot('call-p-chat');
  app.press(phone.x, phone.y, 5); app.at(8, async () => { await rec.page.mouse.move(388, 420); });

  // 響鈴 → 接通 → 通話畫面的 Live2D 載好（call-ring：從按下電話的下一格錄到 Live2D 就緒）
  let live = -1, firstCall = -1; const ringMarks = [];
  const ringFrame = async (f) => {
    await app.tick();
    const s = await top();
    if (probe && f % 20 === 0) { console.log('f' + f, JSON.stringify(s)); await app.shot('call-p' + String(f).padStart(4, '0')); }
    if (s.call && firstCall < 0) { firstCall = f; ringMarks.push('第 ' + (f + 1) + ' 格通話畫面出現'); console.log('通話畫面出現於第', f + 1, '格', JSON.stringify(s)); }
    if (s.call && /ycl-live/.test(s.cls) && live < 0) { live = f; console.log('Live2D 就緒於第', f + 1, '格', JSON.stringify(s)); }
    await R.sleep(firstCall >= 0 ? 140 : 25);          // 接通後每格多等一下：模型的下載與解碼是真實時間，等於「手機夠快」
  };
  if (probe) { for (let f = 0; f < 60 * 40 && live < 0; f++) { await ringFrame(f); await rec.step(1); } }
  else {
    const n = await rec.record({ name: 'call-ring', seconds: 40, quality: 94, onFrame: ringFrame, until: async () => live >= 0,
      note: () => '撥出電話：聊天頁按下右上角電話的下一格起 → 響鈴卡片（正在拨号…）→ 接通、通話畫面淡入 → 半身 Live2D 載入完成為止（下一格接 call-l2d 第 1 格，兩段是連續的）。' + ringMarks.join('；') + '。不循環。' });
    console.log('錄好 call-ring：' + n + ' 格');
  }
  if (live < 0) throw new Error('通話畫面的 Live2D 沒有起來：' + JSON.stringify(await top()));

  const total = Math.round(SECONDS * 60), marks = [];
  let last = '';
  const onFrame = async (i) => {
    await app.tick();
    if (i % 6 === 0) { const s = await top(); const k = s.phase + '/' + s.said; if (k !== last) { last = k; marks.push('第 ' + (i + 1) + ' 格 ' + s.phase + '（已說 ' + s.said + ' 句）'); } if (probe && i % 30 === 0) { console.log('r' + i, JSON.stringify(s)); await app.shot('call-r' + String(i).padStart(4, '0')); } }
    await R.sleep(20);
  };
  if (probe) { for (let i = 0; i < total; i++) { await onFrame(i); await rec.step(1); } console.log('probe', marks.join('；')); }
  else {
    const n = await rec.record({ name: 'call-l2d', frames: total, quality: 94, onFrame,
      note: () => '通話中畫面（宋知远，半身 Live2D、字幕、聲波、通話計時）：第 1 格＝Live2D 剛就緒。' + marks.join('；') + '。speak＝TA 在說話（嘴跟著動、字幕出現），idle＝聆聽待機。計時器與字幕會變，嚴格來說不循環；待機段（最後一個 idle 之後）可當近似循環。待機幀率錄影時由 30 拉到 60。' });
    console.log('錄好 call-l2d：' + n + ' 格；' + marks.join('；'));
  }
  await app.close();
})().catch((e) => { console.error(e); process.exit(1); });
