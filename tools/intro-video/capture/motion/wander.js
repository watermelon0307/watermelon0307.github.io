/* 餘溫介紹影片 · 平行漫遊 WANDER（3D 城市），390×844，DPR 2
   wander-fly：進到城市後，點一個地標的「看這裡」讓鏡頭飛過去（V.flyTo，網站自己的運鏡），錄約 7 秒。
   直接進城市（localStorage warmth.wander.go=off，網站本來就有的開關：跳過出發前整理行李／登機那段）。
   畫質用網站自己的設定（--q high|mid|low → Wander3D.W3D.quality），一格超過 5 秒就該降一級。

   node wander.js [--probe] [--q high] [--seconds 7] [--poi <地標 id>] */
'use strict';
const A = require('./app'), R = require('./recorder');
const probe = process.argv.includes('--probe');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const SECONDS = +arg('seconds', 9), Q = arg('q', 'high');

(async () => {
  const app = await A.boot({ dpr: +arg('dpr', 2), storage: { 'warmth.wander.go': 'off', 'warmth.3d.quality': Q }, force: ['warmth.3d.quality'], verbose: process.argv.includes('--verbose') });
  const rec = app.rec;
  let ms = 0, nn = 0;
  const adv = async (n, gap) => { for (let i = 0; i < n; i++) { await app.tick(); await R.sleep(gap == null ? 20 : gap); const t = Date.now(); await rec.step(1); ms += Date.now() - t; nn++; } };
  await rec.page.evaluate(() => window.WarmthOS.nav('Wander.html', {}));
  await adv(100);
  const f = await app.waitFrame('Wander', 30000);
  if (!f) throw new Error('漫遊頁沒有開起來');
  const info = () => f.evaluate(() => { const W = window.Wander3D, ld = document.getElementById('wd-load'); let q = null; try { q = { tier: W.W3D.Q.tier, quality: W.W3D.quality }; } catch (e) { q = null; }
    const cv = document.querySelector('#wd-stage canvas'); return { w3d: !!W, q, load: ld ? getComputedStyle(ld).display + '/' + getComputedStyle(ld).opacity : null, canvas: cv ? [cv.width, cv.height] : null, phase: document.getElementById('wd').dataset.phase, btns: Array.from(document.querySelectorAll('button')).filter((b) => b.getBoundingClientRect().width > 0).map((b) => (b.getAttribute('aria-label') || b.title || b.textContent || '').trim().slice(0, 8)).slice(0, 40) }; }).catch((e) => ({ err: String(e).slice(0, 120) }));
  // 先選旅伴（預設已勾四位）→ 按「出发」
  await adv(60);
  const go = await app.centerOfText(f, '出发', 'button');
  console.log('出发', JSON.stringify(go));
  if (probe) await app.shot('wander-p-crew');
  if (go) { app.press(go.x, go.y, 5); await adv(10); await rec.page.mouse.move(388, 500); }
  // 等城市搭好（載入字幕消失、畫布出現）
  for (let i = 0; i < 80; i++) {
    await adv(15, 60);
    const s = await info();
    if (i % 4 === 0) console.log('boot', i * 15, Math.round(ms / Math.max(1, nn)) + 'ms/step', JSON.stringify(s).slice(0, 300));
    if (s.canvas && s.load && /none|\/0$/.test(s.load)) break;
  }
  ms = 0; nn = 0; await adv(180, 30);
  console.log('ready', Math.round(ms / Math.max(1, nn)) + 'ms/step', JSON.stringify(await info()));
  if (probe) await app.shot('wander-p-ready');

  // 運鏡都是按畫面右側真的那幾顆鈕：先「全城」（鏡頭拉高飛到整座城），再點右上角宋知远的頭像（鏡頭飛回去跟拍）
  const ctl = await f.evaluate(() => { const c = (sel) => { const b = document.querySelector(sel); if (!b) return null; const r = b.getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]; }; return { city: c('#wd-cams button[data-m="city"]'), follow: c('#wd-cams button[data-m="follow"]'), crew: c('#wd-crew button') }; });
  console.log('ctl', JSON.stringify(ctl));
  if (!ctl.city || !ctl.crew) throw new Error('找不到鏡頭按鈕');
  const total = Math.round(SECONDS * 60), T1 = 60, T2 = Math.round(total * 0.52), log = [];
  let worst = 0;
  const onFrame = async (i) => {
    if (i === T1) { app.press(ctl.city[0], ctl.city[1], 5); app.at(8, async () => { await rec.page.mouse.move(388, 600); }); log.push('第 ' + (i + 1) + ' 格按「全城」'); }
    if (i === T2) { app.press(ctl.crew[0], ctl.crew[1], 5); app.at(8, async () => { await rec.page.mouse.move(388, 600); }); log.push('第 ' + (i + 1) + ' 格點宋知远頭像（飛回跟拍）'); }
    await app.tick(); await R.sleep(15);
  };
  if (probe) {
    for (let i = 0; i < total; i++) { await onFrame(i); const t = Date.now(); await rec.step(1); worst = Math.max(worst, Date.now() - t); if (i % 30 === 29) await app.shot('wander-p' + String(i + 1).padStart(4, '0')); }
    console.log('probe 最慢一格', worst + 'ms', log.join('；'), JSON.stringify(await info()).slice(0, 200));
  } else {
    const q = await info();
    const n = await rec.record({ name: 'wander-fly', frames: total, quality: 94, onFrame,
      note: () => '平行漫遊 WANDER 的 3D 城市（上海，夜晚 21:30；直式 390×844，畫質 ' + (q.q ? q.q.quality + '／' + q.q.tier : Q) + '）：跟拍宋知远一行人 → ' + log.join(' → ') + '。運鏡是按畫面上真的鏡頭鈕，由網站自己飛。不循環。' });
    console.log('錄好 wander-fly：' + n + ' 格；' + log.join('；'));
  }
  await app.close();
})().catch((e) => { console.error(e); process.exit(1); });
