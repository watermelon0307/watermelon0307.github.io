#!/usr/bin/env node
/* 餘溫 WARMTH · 用模型自己算出一張預設姿勢的靜態圖（poster.webp）
   載入中、載入失敗、使用者還沒同意載入 Live2D 核心時，畫面上顯示的就是這張。它是「全身取景框」（profile.json 的 framing.full）
   那一塊畫出來的，所以引擎可以把它擺在跟模型一模一樣的位置，模型淡進來時不會跳。

   用法（開發用；需要 Node＋Playwright，網站要先在本機跑起來）：
     python3 -m http.server 8000            # 在倉庫根目錄
     node tools/live2d/poster.js --site http://127.0.0.1:8000 --model assets/live2d/dafeiyu [--height 1600] [--quality 0.86] [--core <本機的 live2dcubismcore.min.js>]
   之後重跑 pack.py（加 --skip-textures）把它記進檔案清單。

   Live2D Cubism Core 不在倉庫裡：預設從 Live2D 官方網址載入（執行這支腳本等於同意它的條款）；
   沒有對外網路的環境可以用 --core 指到自己從官方下載的那一份（不要把它放進倉庫）。 */
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');

function arg(name, def) { const i = process.argv.indexOf('--' + name); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : def; }
const SITE = arg('site', 'http://127.0.0.1:8000').replace(/\/$/, '');
const MODEL = arg('model', 'assets/live2d/dafeiyu').replace(/\/$/, '');
const HEIGHT = +arg('height', 1600), QUALITY = +arg('quality', 0.86), CORE = arg('core', '');
const ROOT = path.resolve(__dirname, '../..');
const OUT = arg('out', path.join(ROOT, MODEL, 'poster.webp'));

(async () => {
  const profile = JSON.parse(fs.readFileSync(path.join(ROOT, MODEL, 'profile.json'), 'utf8'));
  const box = profile.posterBox || profile.framing.full;
  const W = Math.round(HEIGHT * (box[2] - box[0]) / (box[3] - box[1]));
  const b = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const ctx = await b.newContext({ viewport: { width: W, height: HEIGHT }, deviceScaleFactor: 1 });
    if (CORE) await ctx.route('https://cubism.live2d.com/**', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(CORE) }));
    const html = '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/os/l2d.css"><style>html,body{margin:0;background:transparent}#st{position:absolute;left:0;top:0;width:' + W + 'px;height:' + HEIGHT + 'px}</style><div id="st"></div><script src="/os/l2d.js"></script>';
    await ctx.route('**/__poster.html', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html }));
    const p = await ctx.newPage();
    p.on('pageerror', e => console.error('PAGEERR', e.message));
    await p.goto(SITE + '/__poster.html');
    // 配件（眼鏡）照預設的樣子戴著畫：不受這台電腦的時段、存過的偏好影響
    const props = {}; Object.keys(profile.props || {}).forEach((k) => { props[k] = 'on'; });
    await p.evaluate(({ dir, file, box, props }) => {
      YWLive2D.consent.grant();
      window.H = YWLive2D.mount(document.getElementById('st'), {
        stage: { type: 'live2d', model: dir + '/' + file, profile: dir + '/profile.json', poster: dir + '/poster.webp' },
        framing: box, props: props, quality: 'hi', idle: false, interactive: false, bubbles: false, ui: false, preserveDrawingBuffer: true, maxDpr: 1, releaseAfterMs: 0
      });
    }, { dir: MODEL, file: profile.model, box, props });
    await p.waitForFunction(() => window.H && (window.H.state === 'ready' || window.H.state === 'error'), null, { timeout: 120000 });
    const st = await p.evaluate(() => ({ state: H.state, reason: H.reason, message: H.message }));
    if (st.state !== 'ready') throw new Error('模型沒有載入成功：' + st.reason + ' ' + st.message);
    await p.waitForTimeout(3500);      // 等物理靜下來
    const dataUrl = await p.evaluate((q) => {
      const src = document.querySelector('.l2d-canvas'), c = document.createElement('canvas');
      c.width = src.width; c.height = src.height;
      c.getContext('2d').drawImage(src, 0, 0);
      return c.toDataURL('image/webp', q);
    }, QUALITY);
    if (!/^data:image\/webp;base64,/.test(dataUrl)) throw new Error('這個瀏覽器不會輸出 WebP');
    const buf = Buffer.from(dataUrl.split(',')[1], 'base64');
    fs.writeFileSync(OUT, buf);
    console.log('寫好 ' + path.relative(ROOT, OUT) + '：' + W + '×' + HEIGHT + '，' + buf.length + ' 位元組');
  } finally { await b.close(); }
})().catch(e => { console.error('poster.js：' + (e && e.message || e)); process.exit(1); });
