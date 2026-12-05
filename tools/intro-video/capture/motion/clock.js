/* 餘溫介紹影片 · 立體主題時鐘，390×844，DPR 2
   clock3d：六款立體鐘（液态时序 → 古董机芯 → 昨日时间 → 霓虹时域 → 深海时钟 → 蔷薇夜宴），每款停約 2.5 秒，共約 15 秒。
   換主題走時鐘頁自己的「时钟设计工坊」面板（長按鐘盤打開），按的是面板裡真的那六顆按鈕；
   預設把面板用 CSS 藏起來（只看得到鐘在換），加 --shop 則保留面板、錄成 clock3d-shop（看得到手指在面板上點主題）。

   node clock.js [--shop] [--probe] [--hold 150]     （--hold：每款停幾格） */
'use strict';
const A = require('./app'), R = require('./recorder');
const probe = process.argv.includes('--probe'), shop = process.argv.includes('--shop');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const HOLD = +arg('hold', 150);
const ORDER = ['liquid', 'clockwork', 'yesterday', 'neon', 'ocean', 'rose'];

(async () => {
  const app = await A.boot({ dpr: 2, storage: { 'warmth.clock.look.v1': JSON.stringify({ theme: 'liquid', scene: true, d3: true }) }, force: ['warmth.clock.look.v1'],
    css: shop ? '' : '#wos-ck-shop{opacity:0!important;pointer-events:none!important}', verbose: process.argv.includes('--verbose') });
  const rec = app.rec;
  const adv = async (n) => { for (let i = 0; i < n; i++) { await app.tick(); await R.sleep(20); await rec.step(1); } };
  await rec.page.evaluate(() => window.WarmthOS.nav('Clock.dc.html', {}));
  await adv(100);
  const f = await app.waitFrame('Clock', 30000);
  if (!f) throw new Error('時鐘頁沒有開起來');
  await adv(150);
  const info = () => f.evaluate(() => { const c3 = document.querySelector('.c3'); const s = document.getElementById('wos-ck-shop'); const svg = document.querySelector('svg.c3on') || document.querySelector('svg[class*="th-"]'); const r = c3 ? c3.getBoundingClientRect() : null;
    return { c3: r ? [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] : null, cls: svg ? String(svg.getAttribute('class')).slice(0, 80) : null, shop: !!s, th: s ? Array.from(s.querySelectorAll('[data-th]')).map((b) => { const q = b.getBoundingClientRect(); return [b.getAttribute('data-th'), Math.round(q.left + q.width / 2), Math.round(q.top + q.height / 2), (b.textContent || '').trim().slice(0, 12)]; }) : null, look: localStorage.getItem('warmth.clock.look.v1') }; });
  console.log('clock', JSON.stringify(await info()));
  if (probe) await app.shot('clock-p-0');
  // 長按鐘盤（620 毫秒）打開工坊
  const c = (await info()).c3 || [0, 100, 390, 300];
  const cx = c[0] + c[2] / 2, cy = c[1] + c[3] / 2;
  app.press(cx, cy, 44); await adv(60); await rec.page.mouse.move(388, 500); await adv(60);
  let st = await info();
  console.log('shop', JSON.stringify(st));
  if (probe) await app.shot('clock-p-shop');
  if (!st.shop) throw new Error('工坊面板沒有打開');
  const pos = {}; st.th.forEach((t) => { pos[t[0]] = t; });
  const tap = (id) => (shop ? (app.press(pos[id][1], pos[id][2], 5), app.at(8, async () => { await rec.page.mouse.move(388, 500); })) : app.at(0, async () => { await f.evaluate((id) => { const b = document.querySelector('#wos-ck-shop [data-th="' + id + '"]'); if (b) b.click(); }, id); }));

  const marks = [];
  const total = HOLD * ORDER.length;
  const onFrame = async (i) => {
    if (i > 0 && i % HOLD === 0) { const id = ORDER[i / HOLD]; tap(id); marks.push('第 ' + (i + 1) + ' 格換成 ' + pos[id][3].replace(/[A-Za-z ].*$/, '') + '（' + id + '）'); }
    await app.tick(); await R.sleep(20);
  };
  if (probe) {
    for (let i = 0; i < total; i++) { await onFrame(i); await rec.step(1); if (i % HOLD === HOLD - 30 || i % HOLD === 12) await app.shot('clock-p' + String(i + 1).padStart(4, '0')); }
    console.log('probe', marks.join('；'), JSON.stringify(await info()));
  } else {
    const name = shop ? 'clock3d-shop' : 'clock3d';
    const n = await rec.record({ name, frames: total, quality: 94, onFrame,
      note: () => '時鐘頁的六款立體主題鐘，每款 ' + HOLD + ' 格（' + (HOLD / 60).toFixed(1) + ' 秒）：第 1 格起 液态时序（liquid）；' + marks.join('；') + '。' + (shop ? '「时钟设计工坊」面板開著，看得到在面板上點主題。' : '換主題按的是「时钟设计工坊」面板裡真的按鈕，面板本身用 CSS 藏起來了（真實 App 裡換主題時面板會蓋住下半部）。') + '每款的鐘自己會緩緩擺動；頭尾不同款，不循環（單款的片段可當近似循環）。' });
    console.log('錄好 ' + name + '：' + n + ' 格；' + marks.join('；'));
  }
  await app.close();
})().catch((e) => { console.error(e); process.exit(1); });
