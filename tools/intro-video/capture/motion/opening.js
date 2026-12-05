/* 餘溫介紹影片 · 真實開場動畫（入口頁 /intro/，預設主題 abyss），1920×1080 橫式
   opening-gate：入口頁（月球＋「轻触，进入梦境」）停 1.5 秒
   opening-wide：點下去的那一刻起，整段開場（月、水面、WARMTH 字標），錄到開場結束（約 19.7 秒，登入卡出現之前）
   開著聲音進入（跟真的一樣由音樂時間帶著走；音樂元素的時間是虛擬時鐘，見 vt-init.js），畫質固定（預設 ultra），不讓自動降畫質介入。
   右上角的「聲音／跳過」按鈕用 CSS 藏掉（畫面本身沒有改）。

   node opening.js [--quality ultra|high] [--probe]   （--probe 只每 2 秒存一張到 scratchpad） */
'use strict';
const fs = require('fs'), path = require('path');
const R = require('./recorder');
const BASE = process.env.CAP_BASE || 'http://127.0.0.1:8765';
const SCRATCH = process.env.CAP_SCRATCH || '/tmp/claude-0/s/240464124309/scratchpad';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const has = (k) => process.argv.includes('--' + k);

(async () => {
  const quality = arg('quality', 'ultra');
  const rec = await R.open({ width: 1920, height: 1080, dpr: 1,
    storage: { 'warmth.intro.settings': JSON.stringify({ intro: 'full', quality, reduce: null, sound: true, theme: 'abyss', v: 3 }), 'warmth.intro.v2': '1', 'warmth.intro.v3': '1' },
    css: '#hud{display:none!important}#app:not([data-state="gate"]) #gear{display:none!important}' });
  await rec.goto(BASE + '/intro/?next=%2F');
  const ok = await rec.pumpUntil(() => { const b = document.getElementById('gateSound'); return !!(window.__ready && b && !b.classList.contains('wait')); }, { maxMs: 120000 });
  const info = () => rec.page.evaluate(() => ({ state: document.getElementById('app').dataset.state, q: window.WarmthIntro && window.WarmthIntro.quality, hint: document.getElementById('gateHint').textContent, btn: document.getElementById('gateSound').textContent.trim() }));
  console.log('gate', ok, JSON.stringify(await info()));
  await rec.pump(1500);
  const state = () => rec.page.evaluate(() => document.getElementById('app').dataset.state).catch(() => '?');
  const c = await rec.center('#gateSound');

  if (has('probe')) {
    const dir = path.join(SCRATCH, 'mo'); fs.mkdirSync(dir, { recursive: true });
    await rec.shot(path.join(dir, 'opp-gate.jpg'));
    await rec.click(c.x, c.y);
    let t0 = Date.now();
    for (let i = 1; i <= 24 * 60; i++) {
      await rec.step(1);
      if (i % 120 === 0) { await rec.shot(path.join(dir, 'opp-' + String(i / 60).padStart(2, '0') + '.jpg')); console.log('t=' + i / 60 + 's', Math.round((Date.now() - t0) / 120) + 'ms/格', await state()); t0 = Date.now(); }
      if (i % 30 === 0 && (await state()) !== 'intro') { console.log('開場結束於', (i / 60).toFixed(2), 's'); await rec.shot(path.join(dir, 'opp-end.jpg')); break; }
    }
  } else {
    await rec.record({ name: 'opening-gate', frames: 90, quality: 95, note: '入口頁：月球＋「轻触，进入梦境」，停 1.5 秒（接在 opening-wide 前面，下一格就是點下去）' });
    await rec.click(c.x, c.y);
    const n = await rec.record({ name: 'opening-wide', seconds: 26, quality: 95, until: async () => (await state()) !== 'intro',
      note: '真實開場動畫（abyss 主題，畫質 ' + quality + '）：第 1 格＝點下「轻触，进入梦境」的下一格；月、水面、WARMTH 字標，錄到開場結束（登入卡出現前）。右上角聲音／跳過按鈕已用 CSS 藏掉。不循環。' });
    console.log('錄好 opening-wide：' + n + ' 格', JSON.stringify(await info()));
  }
  await rec.close();
})().catch((e) => { console.error(e); process.exit(1); });
