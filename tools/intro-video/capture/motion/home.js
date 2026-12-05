/* 餘溫介紹影片 · 主畫面的兩段（390×844，DPR 2）
   node home.js chat    → home-to-chat：主畫面 → 點「聊天」→ 光幕轉場 → 聊天列表 → 點宋知远 → 進到對話
   node home.js swipe   → home-swipe：主畫面左右滑頁（第一頁 → 第二頁 → 第三頁），逐格拖曳帶緩動
   加 --probe 不寫進 public/cap，只每 3 格存一張到 scratchpad/mo/ 看流程。 */
'use strict';
const path = require('path');
const A = require('./app'), R = require('./recorder');
const mode = process.argv[2] || 'chat', probe = process.argv.includes('--probe');
const DPR = +(process.argv.find((a) => /^--dpr=/.test(a)) || '--dpr=2').split('=')[1];

async function run(app, name, frames, plan, note) {
  // plan：{ 格數: async () => {…} }；每格先執行排到這一格的動作，再推進時間、存圖
  const rec = app.rec, log = [];
  const onFrame = async (i) => { if (plan[i]) { const r = await plan[i](i); if (r) log.push('第 ' + (i + 1) + ' 格 ' + r); } await app.tick(); await R.sleep(45); };
  if (probe) {
    for (let i = 0; i < frames; i++) { await onFrame(i); await rec.step(1); if (i % 3 === 2) await rec.shot(path.join(A.SCRATCH, 'mo', name + '-p' + String(i + 1).padStart(4, '0') + '.jpg')); }
    console.log('probe', name, log.join('；'));
  } else {
    const n = await rec.record({ name, frames, quality: 94, onFrame, note: () => note(log) });
    console.log('錄好 ' + name + '：' + n + ' 格；' + log.join('；'));
  }
}

(async () => {
  const app = await A.boot({ dpr: DPR });
  const rec = app.rec, home = app.frame('Home');
  if (mode === 'chat') {
    const dock = await home.evaluate(() => { const el = document.querySelector('[data-app="chat"]'); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.4 }; });
    let main = null, row = null;
    const plan = {
      36: async () => { app.press(dock.x, dock.y, 5); return '按下「聊天」'; },
      44: async () => { await rec.page.mouse.move(388, 420); },                 // 手指離開
      122: async () => {
        main = app.frame('Main');
        row = await main.evaluate(() => { const els = Array.from(document.querySelectorAll('button,[role=button],li,a,div')).filter((el) => /^宋知远\s*\d\d:\d\d/.test((el.textContent || '').trim())); let best = null; for (const el of els) { const r = el.getBoundingClientRect(); if (r.left < 0 || r.left > 380 || r.width < 200 || r.height < 40 || r.height > 110) continue; if (!best || r.width * r.height < best.a) best = { a: r.width * r.height, x: r.left + r.width / 2, y: r.top + r.height / 2 }; } return best; });
        if (!row) throw new Error('找不到宋知远那一列');
        app.press(row.x, row.y, 5); return '按下「宋知远」';
      },
      130: async () => { await rec.page.mouse.move(388, 420); },
    };
    await run(app, 'home-to-chat', 270, plan, (log) => '主畫面 → 點「聊天」→ 光幕轉場 → 聊天列表 → 點宋知远 → 進到對話，停約 1.5 秒。' + log.join('；') + '。不循環。');
    console.log('frames', rec.page.frames().map((f) => f.url().replace(A.BASE, '')).join(' | '));
  } else if (mode === 'swipe') {
    const y = 655;
    const plan = {
      24: async () => { app.drag(318, y, 62, y - 4, 22); return '開始往左滑（第一頁→第二頁）'; },
      96: async () => { app.drag(318, y, 62, y - 4, 22); return '開始往左滑（第二頁→第三頁）'; },
    };
    await run(app, 'home-swipe', 200, plan, (log) => '主畫面滑頁：第一頁 → 第二頁 → 第三頁（逐格拖曳，放手後頁面自己吸附）。' + log.join('；') + '。不循環。');
    console.log('page', await home.evaluate(() => { const d = document.querySelector('.pgd[aria-current="true"]'); return d ? d.getAttribute('aria-label') : null; }));
  }
  await app.close();
})().catch((e) => { console.error(e); process.exit(1); });
