// 狼人殺 3D 哥德劇場：遊戲頁整合測試（Playwright）
//   node tools/werewolf-test/theater-ui.js [base]          base 預設 http://127.0.0.1:8773
//   SHOTS=<資料夾> 的話順便截圖
// 測：點座位聚焦、關面板、鏡頭按鈕循環、選單切換 劇場／村莊／關閉、跟隨開關、續玩、沒有 WebGL 與模組載入失敗時退回平面、減少動態的開場
const { chromium } = require('playwright');
const path = require('path');
const BASE = process.argv[2] || 'http://127.0.0.1:8773';
const URL = BASE + '/os/Werewolf.html';
const SHOTS = process.env.SHOTS || '';
const shot = (p, name) => (SHOTS ? p.screenshot({ path: path.join(SHOTS, name) }) : Promise.resolve());
const res = []; const ok = (n, c, info) => { res.push([n, !!c]); console.log((c ? '✓ ' : '✗ ') + n + (info != null ? '　' + info : '')); };
const errsOf = (p) => { const a = []; p.on('pageerror', (e) => a.push('PAGEERR ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/GPU stall|KHR_parallel/.test(m.text())) a.push(m.text().slice(0, 200)); }); return a; };
const dbg = (p) => p.evaluate(() => { const h = document.querySelector('.ww-th'), c = h && h.__wwTheater; return c ? c.debug() : null; });
async function start(p, o) {
  await p.goto(URL);
  await p.waitForFunction(() => window.WWApp);
  await p.evaluate((o) => {
    localStorage.setItem('warmth.3d.quality', o.q || 'low'); WWApp.pace(o.pace || 1);
    if (o.role) WWApp.testRole(o.role);
    WWApp.go('create'); const C = WWApp.state().create; C.boardId = o.board || 'b9'; C.seat = 1; C.anim = o.anim || 'skip'; C.mode = 'play'; C.view = 'public';
  }, o);
  await p.click('[data-a="start"]');
}
const built = (p, ms) => p.waitForFunction(() => { const h = document.querySelector('.ww-th.on'); return !!(h && h.__wwTheater && h.__wwTheater.debug().built); }, null, { timeout: ms || 60000 });
(async () => {
  const b = await chromium.launch();
  // ── 1. 一般遊戲：點座位、鏡頭、選單 ──
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const p = await ctx.newPage(); const errs = errsOf(p);
    await start(p, { role: 'villager', pace: 1 });
    await built(p);
    await p.evaluate(() => { window.__og = setInterval(() => { const r = WWApp.state().run; if (r && r.opGo) r.opGo(); }, 300); });
    await p.waitForTimeout(3000);
    // 座位（透明點擊範圍）
    const seat = await p.$('#seat-p5'); const bb = seat && await seat.boundingBox();
    const op = await p.evaluate(() => getComputedStyle(document.querySelector('#seat-p5 .av') || document.querySelector('#seat-p5')).opacity);
    ok('DOM 座位還在、可以點（透明點擊範圍）', bb && bb.width >= 30, bb ? Math.round(bb.width) + '×' + Math.round(bb.height) + ' 透明度 ' + op : 'none');
    await p.click('#seat-p5');
    await p.waitForTimeout(1600);
    let d = await dbg(p);
    const sheet = await p.evaluate(() => { const w = document.querySelector('.ww-sheetwrap, #wwsheet'); return w ? !w.hidden : null; });
    ok('點座位：劇場鏡頭聚焦那個人＋資料面板打開', d.focus === 'p5' && sheet !== false, 'focus=' + d.focus + ' sheet=' + sheet);
    await shot(p, 'ui-seat-focus.png');
    await p.keyboard.press('Escape');
    await p.waitForTimeout(1400);
    d = await dbg(p);
    ok('關掉面板：鏡頭回到原位', d.focus == null, 'focus=' + d.focus);
    // 鏡頭按鈕
    const modes = [];
    for (let i = 0; i < 3; i++) { await p.click('#wwthcam'); await p.waitForTimeout(1300); d = await dbg(p); modes.push(d.camMode); if (i < 2) await shot(p, 'ui-cam-' + d.camMode + '.png'); }
    ok('鏡頭按鈕：劇場 → 第一人稱 → 俯視 → 劇場', modes.join(',') === 'first,top,theater', modes.join(','));
    // 選單：跟隨
    await p.click('[data-a="menu"]'); await p.waitForTimeout(500);
    const f0 = (await dbg(p)).follow;
    await p.click('[data-k="thfollow"]'); await p.waitForTimeout(300);
    const f1 = (await dbg(p)).follow;
    await p.click('[data-k="thfollow"]'); await p.waitForTimeout(300);
    const f2 = (await dbg(p)).follow;
    ok('選單：跟著發言者開關', f0 === true && f1 === false && f2 === true, [f0, f1, f2].join('→'));
    await shot(p, 'ui-menu.png');
    // 選單：村莊
    await p.click('[data-a="d3mode"][data-v="village"]');
    const vil = await p.waitForFunction(() => document.querySelector('#wwgame.d3 .ww-3d') && !document.querySelector('.ww-th'), null, { timeout: 40000 }).then(() => true, () => false);
    ok('選單：換成黑荊棘村莊（werewolf-3d.js 照樣能用）', vil);
    await p.keyboard.press('Escape'); await p.waitForTimeout(1200);
    await shot(p, 'ui-village.png');
    await p.click('[data-a="menu"]'); await p.waitForTimeout(500);
    await p.click('[data-a="d3mode"][data-v="off"]'); await p.waitForTimeout(800);
    const off = await p.evaluate(() => !document.querySelector('.ww-th, .ww-3d') && !document.querySelector('#wwgame.d3, #wwgame.th') && document.querySelectorAll('.ww-seat').length);
    ok('選單：關閉 3D → 平面座位', off > 0, off + ' 個座位');
    await p.keyboard.press('Escape'); await p.waitForTimeout(600);
    await shot(p, 'ui-off.png');
    await p.click('[data-a="menu"]'); await p.waitForTimeout(500);
    await p.click('[data-a="d3mode"][data-v="theater"]');
    const back = await built(p, 40000).then(() => true, () => false);
    ok('選單：換回劇場', back);
    await p.keyboard.press('Escape'); await p.waitForTimeout(1500);
    d = await dbg(p);
    ok('換回劇場後座位、牌桌狀態接得上', d && d.seats.length === 9 && d.seats.filter((s) => s.alive).length === (await p.evaluate(() => WWApp.state().run.game.state.players.filter((x) => x.alive).length)), d && d.seats.filter((s) => s.alive).length + ' 人活著');
    // 續玩：重新整理頁面，從大廳按「繼續」
    await p.waitForTimeout(3000);
    await p.reload(); await p.waitForFunction(() => window.WWApp);
    const hasResume = await p.$('[data-a="resume"]');
    if (hasResume) {
      await p.click('[data-a="resume"]');
      const rb = await built(p, 40000).then(() => true, () => false);
      await p.waitForTimeout(1500);
      d = await dbg(p);
      ok('續玩：劇場重新掛上、沒有重播開場', rb && !d.dealing, 'phase=' + (d && d.phase) + ' hour=' + (d && d.hour));
      await shot(p, 'ui-resume.png');
    } else ok('續玩：大廳有「繼續」', false);
    ok('整合測試 console 沒有錯誤', errs.length === 0, errs.slice(0, 3).join(' | '));
    await ctx.close();
  }
  // ── 2. 不支援 WebGL：退回平面 ──
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, o) { return /webgl/.test(t) ? null : g.call(this, t, o); }; });
    const p = await ctx.newPage(); const errs = errsOf(p); const warns = []; p.on('console', (m) => { if (m.type() === 'warning') warns.push(m.text().slice(0, 120)); });
    await start(p, { anim: 'full' });
    await p.waitForTimeout(6000);
    const st = await p.evaluate(() => ({ th: !!document.querySelector('.ww-th'), seats: document.querySelectorAll('.ww-seat').length, op: !!document.querySelector('.ww-over'), screen: WWApp.state().screen }));
    ok('沒有 WebGL：退回平面座位與平面發牌', !st.th && st.seats === 9 && st.screen === 'game', JSON.stringify(st) + ' ' + warns.filter((w) => /劇場|3D/.test(w)).join(' '));
    await shot(p, 'ui-nogl.png');
    ok('退回平面時 console 沒有錯誤', errs.length === 0, errs.slice(0, 3).join(' | '));
    await ctx.close();
  }
  // ── 3. 模組載入失敗：退回平面 ──
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    const p = await ctx.newPage(); const errs = errsOf(p);
    await p.route('**/werewolf-theater.js', (r) => r.abort());
    await start(p, { anim: 'fast' });
    await p.waitForTimeout(6000);
    const st = await p.evaluate(() => ({ th: !!document.querySelector('.ww-th'), seats: document.querySelectorAll('.ww-seat').length, screen: WWApp.state().screen }));
    ok('劇場模組載入失敗：退回平面', !st.th && st.seats === 9 && st.screen === 'game', JSON.stringify(st));
    ok('（載入失敗只有網路那一行錯誤）', errs.filter((e) => !/Failed to load|ERR_FAILED|net::/.test(e)).length === 0, errs.slice(0, 2).join(' | '));
    await ctx.close();
  }
  // ── 4. 減少動態：開場直接跳到結尾 ──
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
    // 按鈕出現的時間由頁面裡的 MutationObserver 記下，不受 Playwright 輪詢延遲影響
    await ctx.addInitScript(() => { document.addEventListener('DOMContentLoaded', () => { const mark = () => { if (!window.__opgoAt && document.querySelector('[data-a="opgo"]')) window.__opgoAt = performance.now(); }; new MutationObserver(mark).observe(document.body, { subtree: true, childList: true }); }); });
    const p = await ctx.newPage(); const errs = errsOf(p);
    await start(p, { anim: 'full', role: 'seer' });
    await built(p);
    // 從劇場開始發牌（trace 的 deal）到「進入長夜」按鈕出現：中間不該有任何動畫時間
    const dt = await p.waitForFunction(() => {
      if (!window.__opgoAt) return null;
      const d = document.querySelector('.ww-th').__wwTheater.trace.find((e) => e.k === 'deal');
      return d ? Math.round(window.__opgoAt - d.t) : -1;
    }, null, { timeout: 30000, polling: 50 }).then((h) => h.jsonValue());
    const own = await p.waitForFunction(() => document.querySelector('.ww-th').__wwTheater.debug().own, null, { timeout: 15000 }).then(() => true, () => false);
    ok('減少動態：完整開場直接跳到翻開自己的牌', dt >= 0 && dt < 600 && own, '發牌到亮出身份 ' + dt + 'ms，3D 牌 ' + own);
    await p.waitForTimeout(500);
    await shot(p, 'ui-reduced.png');
    ok('減少動態 console 沒有錯誤', errs.length === 0, errs.slice(0, 3).join(' | '));
    await ctx.close();
  }
  await b.close();
  const bad = res.filter((r) => !r[1]).length;
  console.log('通過 ' + (res.length - bad) + '，失敗 ' + bad);
  process.exitCode = bad ? 1 : 0;
})();
