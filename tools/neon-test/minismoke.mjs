// 新霓市・小遊戲通用煙霧測試——給所有用 os/neon/mini/kit.js 寫的小遊戲（NeonMini.<名>）
//
// 用法（在 repo 根目錄）：
//   node tools/neon-test/minismoke.mjs <遊戲名> [模式 …] [--level N] [--allow-locked] [--no-reward] [--file 草稿.js]
//   例：node tools/neon-test/minismoke.mjs work
//       node tools/neon-test/minismoke.mjs work cashier mail --level 3
//       node tools/neon-test/minismoke.mjs demo --file /某個資料夾/demo.js     還沒放進 os/neon/mini/ 的草稿也可以先測
//   截圖放在 $NEON_SHOTS（沒設就是 $TMPDIR/neon-minismoke/）：<遊戲>-<模式>.png（玩到一半的畫面），另外第一個模式多拍說明卡和結算卡。
//
// 每個模式都開一個全新的市民（第 1 天 08:00、行動力 10、30,000 NC），真的在瀏覽器（390×844）裡跑：
//   1. 說明卡：有玩法、有「會花掉」（時間／行動力／霓幣／材料），「開始」「快速完成」都按得到、夠大（≥44px）、沒有橫向捲動
//   2. 開始之後按暫停／繼續；按離開 →「繼續玩」回到遊戲；再按離開 →「離開」：什麼都沒變、沒有結算、onDone 收到 { ok: false }
//   3. ctl.auto(0.9)：剛好結算一次；時間照說明卡寫的分鐘數前進；霓幣、背包、技能的變化跟結算卡列的一模一樣；按「完成」後 onDone 剛好一次
//   4. ctl.auto(0.3)：同上，而且分數比 0.9 那次低
//   5. 快速完成：同上，標示「快速完成」，分數不超過 75
//   6. 整個過程沒有網頁錯誤
// 模式需要材料或錢時，測試會先用本體的 H.apply 發給測試市民（只有測試會這樣做，會印出來）。
// 被鎖住、開不了的模式算失敗；加 --allow-locked 才改成「略過」（一樣會印出來）。
//
// 靜態伺服器、等進城、關掉別的模組的隨機事件、重新整理：用共用的 tools/neon-test/lib.mjs；那個檔案不在時，改用這裡內建的簡易版。
//
// 也可以當函式庫用（tools/neon-test/*.e2e.mjs）：
//   import { serve, launch, openCity, openGame, gameState, snapOf, diffSnap, k, tally } from './minismoke.mjs';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
// 共用的瀏覽器測試工具 tools/neon-test/lib.mjs（靜態伺服器、等進城、關掉別的模組的隨機事件、重新整理）：有就用它的；沒有才用這裡的簡易版
let LIB = null; try { LIB = await import('./lib.mjs'); } catch (e) { LIB = null; }
export const SHARED = !!LIB;
export const OUT = (process.env.NEON_SHOTS || path.join(process.env.TMPDIR || '/tmp', 'neon-minismoke')).replace(/\/?$/, '/');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };

// 自己的靜態伺服器（127.0.0.1、隨機埠）
export async function serve() {
  if (LIB && typeof LIB.startServer === 'function') return LIB.startServer(ROOT);
  const srv = http.createServer((q, r) => {
    let u = '/'; try { u = decodeURIComponent(q.url.split('?')[0]); } catch (e) { r.writeHead(400); r.end(); return; }
    const f = path.join(ROOT, u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r);
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  return { base: `http://127.0.0.1:${srv.address().port}`, close: () => new Promise((ok) => srv.close(ok)) };
}
export async function launch() { return chromium.launch(); }

// 計數器：ok／eq／section，跟其他 e2e 測試同一種輸出
export function tally() {
  const T = { pass: 0, fail: 0, skip: 0, fails: [], sec: '' };
  T.ok = (cond, msg, extra) => { if (cond) { T.pass++; console.log('  ✓ ' + msg); } else { T.fail++; const m = msg + (extra !== undefined ? '（' + JSON.stringify(extra) + '）' : ''); T.fails.push((T.sec ? '〔' + T.sec + '〕' : '') + m); console.log('  ✗ ' + m); } return !!cond; };
  T.eq = (a, b, msg) => { const A = JSON.stringify(a), B = JSON.stringify(b); return T.ok(A === B, msg + (A === B ? '' : `（實際 ${A}，應該 ${B}）`)); };
  T.section = (t) => { T.sec = t; console.log('\n〔' + t + '〕'); };
  T.skipped = (msg) => { T.skip++; console.log('  － 略過：' + msg); };
  return T;
}

// 開一個全新的市民、進城、等世界引擎載完。回傳 { ctx, page, errors, warns, wait, close }
// o＝{ viewport, reducedMotion, touch（觸控裝置）, citizen }；kit.js 還沒被頁面載入時（世界引擎不在）會自己補一個 <script>。
export async function openCity(browser, base, o = {}) {
  const ctx = await browser.newContext(Object.assign({ viewport: o.viewport || { width: 390, height: 844 }, deviceScaleFactor: 1, reducedMotion: o.reducedMotion ? 'reduce' : 'no-preference' }, o.touch ? { hasTouch: true, isMobile: true } : {}));
  // o.block：['/os/neon/world.js', '/os/neon/lib.js', …]（路徑裡含這些字就擋掉）——測「世界引擎、圖鑑、手機都不在」時小遊戲還玩不玩得起來
  const block = o.block || [];
  await ctx.route('**/*', (rt) => { const u = new URL(rt.request().url()); return u.hostname === '127.0.0.1' && !block.some((b) => u.pathname.indexOf(b) >= 0) ? rt.continue() : rt.abort(); });
  await ctx.addInitScript((cz) => {
    if (!sessionStorage.getItem('nmini-e2e')) { sessionStorage.setItem('nmini-e2e', '1'); localStorage.setItem('warmth.neon.citizen', JSON.stringify(cz)); }
  }, Object.assign({ v: 1, go: 1, name: '測試市民', gk: 'f', age: 22, dist: 'alley', car: 'busker', bg: 'warm', start: 'home' }, o.citizen || {}));
  const page = await ctx.newPage();
  const errors = [], warns = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'warning' && m.text().indexOf('[新霓市小遊戲]') >= 0) warns.push(m.text()); });
  const env = { ctx, page, errors, warns, base, injected: false, file: o.file || '', noWorld: block.some((b) => '/os/neon/world.js'.indexOf(b) >= 0), wait: (ms) => page.waitForTimeout(ms), close: () => ctx.close() };
  await page.goto(base + '/os/NeonCity.dc.html');
  await enterCity(env);
  return env;
}
// 進城之後的準備：等世界引擎、補載 kit、把別的模組的隨機事件關掉、裝上紀錄器（重新整理後也要再呼叫一次）
export async function enterCity(env) {
  const { page } = env;
  if (LIB && typeof LIB.waitCity === 'function' && !env.noWorld) await LIB.waitCity(page, 0);
  else {
    await page.waitForFunction(() => window.NeonHost && window.NeonUI && NeonHost.snap().scr === 'city', null, { timeout: 30000 });
    await page.evaluate(() => (window.NeonWorld && typeof NeonWorld.ready === 'function' ? NeonWorld.ready().then(() => true) : true));
  }
  if (!(await page.evaluate(() => !!(window.NeonMini && NeonMini.kit)))) { await page.addScriptTag({ url: env.base + '/os/neon/mini/kit.js' }); env.injected = true; }
  await page.waitForFunction(() => window.NeonMini && NeonMini.kit && typeof NeonMini.load === 'function', null, { timeout: 10000 });
  // 這裡只測小遊戲：別的模組的隨機事件（門鈴、路上遇到人…）先關掉，免得半路跳出來
  if (LIB && typeof LIB.quiet === 'function') await LIB.quiet(page, { keep: ['mini2'] });
  else await page.evaluate(() => { (window.NeonMods || []).forEach((m) => { if (m.id === 'mini2' || m._q) return; m._q = 1; const o = m.on; m.on = function (t) { if (t === 'tick' || t === 'arrive' || t === 'act') return false; return o ? o.apply(m, arguments) : false; }; }); });
  await page.evaluate(() => {
    const M = window.__mini = { applies: [], events: [], done: [], h: null };
    const H = window.NeonHost, a0 = H.apply;
    H.apply = function (fx, src) { const r = a0.apply(H, arguments); M.applies.push({ fx: JSON.parse(JSON.stringify(fx || {})), src: String(src || ''), ok: !!(r && r.ok) }); return r; };
    if (window.NeonWorld && typeof NeonWorld.on === 'function') NeonWorld.on('mini', (d) => M.events.push(JSON.parse(JSON.stringify(d))));
  });
  await env.wait(600);
  await page.evaluate(() => window.NeonUI && NeonUI.closeAll());
  await env.wait(200);
}
// 重新整理（存檔留著）：回到標題畫面 → 按「繼續」→ 再準備一次
export async function reloadCity(env) {
  const { page } = env;
  if (LIB && typeof LIB.reload === 'function' && !env.noWorld) await LIB.reload(page, { wait: 900 });   // 本體的存檔是延後 0.5 秒寫的，所以先等一下
  else {
    await env.wait(900);
    await page.reload();
    await page.waitForFunction(() => window.NeonHost, null, { timeout: 30000 }); await env.wait(800);
    if (await page.evaluate(() => NeonHost.snap().scr !== 'city')) await page.getByText('繼續', { exact: false }).last().click();
  }
  await enterCity(env);
}

export const snapOf = (env) => env.page.evaluate(() => NeonHost.snap());
export const appliesOf = (env) => env.page.evaluate(() => window.__mini.applies.slice());
export const gameState = (env) => env.page.evaluate(() => { const h = window.__mini.h; return h ? JSON.parse(JSON.stringify(h.state)) : null; });
export const doneOf = (env) => env.page.evaluate(() => JSON.parse(JSON.stringify(window.__mini.done)));
// 最上層面板裡 data-k＝key 的元素
export const k = (env, key) => env.page.locator('.nui-ov [data-k="' + key + '"]').last();
export const hasK = (env, key) => env.page.evaluate((kk) => !!document.querySelector('.nui-ov [data-k="' + kk + '"]'), key);
// env.file（--file 給的路徑）：還沒放進 os/neon/mini/ 的草稿，先用 <script> 補進頁面再載
export async function loadGame(env, name) {
  if (env.file && !(await env.page.evaluate((n) => !!(window.NeonMini && NeonMini[n] && typeof NeonMini[n].open === 'function'), name))) await env.page.addScriptTag({ path: path.resolve(env.file) });
  return env.page.evaluate((n) => NeonMini.load(n).then(() => true, (e) => String(e && e.message)), name);
}
// 開小遊戲：o＝{ mode, arg, seed, order, where, reward（false＝不給；預設給「分數＝霓幣」的測試薪水）, rewardMul }
export async function openGame(env, name, o = {}) {
  return env.page.evaluate(([n, op]) => {
    const M = window.__mini; M.done = [];
    const opts = { H: NeonHost, onDone: (r) => M.done.push(r) };
    ['mode', 'arg', 'seed', 'order', 'where', 'tiers', 'min', 'ap', 'cost'].forEach((key) => { if (op[key] != null) opts[key] = op[key]; });
    if (op.reward !== false) opts.reward = (s) => ({ coin: Math.round(s * (op.rewardMul || 1)) });
    M.h = NeonMini[n].open(opts);
    return !!M.h;
  }, [name, o]);
}
// 跑 ctl.auto(品質)（等它跑完；回傳 false＝這個模式沒有 auto）
export async function runAuto(env, q) {
  return env.page.evaluate((qq) => { const h = window.__mini.h, c = h && h.ctl; if (!c || typeof c.auto !== 'function') return false; return Promise.resolve(c.auto(qq)).then(() => true); }, q);
}
// 兩張快照的差：{ min（總分鐘）, coin, ap（用掉的）, fans, clues, inv: { 代號: 差 }, skill: { 技能: 差 }, items: [新增的收藏代號] }
export function diffSnap(a, b) {
  const d = { min: (b.day - a.day) * 1440 + (b.min - a.min), coin: b.coin - a.coin, ap: a.ap - b.ap, fans: (b.fans || 0) - (a.fans || 0), clues: (b.clues || 0) - (a.clues || 0), inv: {}, skill: {}, items: [] };
  new Set([...Object.keys(a.inv || {}), ...Object.keys(b.inv || {})]).forEach((id) => { const v = ((b.inv || {})[id] || 0) - ((a.inv || {})[id] || 0); if (v) d.inv[id] = v; });
  new Set([...Object.keys(a.skill || {}), ...Object.keys(b.skill || {})]).forEach((id) => { const v = ((b.skill || {})[id] || 0) - ((a.skill || {})[id] || 0); if (v) d.skill[id] = v; });
  const had = new Set((a.items || []).map((x) => x.id)); (b.items || []).forEach((x) => { if (!had.has(x.id)) d.items.push(x.id); });
  return d;
}
// 這些欄位沒變＝「什麼都沒發生」
const SAME = ['day', 'min', 'ap', 'coin', 'en', 'food', 'mood', 'fans', 'clues', 'inv', 'skill', 'items', 'flags', 'rep', 'attr'];
export const core = (s) => { const o = {}; SAME.forEach((key) => { o[key] = s[key]; }); return o; };
// 版面：沒有橫向捲動；面板裡看得到的按鈕都至少 44px 高（回傳 { over, small: [太小的按鈕] }）
export async function layoutOf(env, scope) {
  return env.page.evaluate((sc) => {
    const root = [...document.querySelectorAll('.nui-ov .nui-sh')].pop(); if (!root) return { over: 0, small: ['沒有面板'], nokey: [] };
    const box = sc ? root.querySelector(sc) : root; if (!box) return { over: 0, small: ['找不到 ' + sc], nokey: [] };
    const small = [], nokey = [];
    box.querySelectorAll('button, [role="button"], a[href], input, select, textarea').forEach((b) => {
      const r = b.getBoundingClientRect(), cs = getComputedStyle(b); if (!r.width || !r.height || cs.visibility === 'hidden' || cs.display === 'none') return;
      const name = (b.getAttribute('data-k') || b.textContent || b.getAttribute('aria-label') || b.tagName).trim().slice(0, 16);
      if (r.height < 43.5 || r.width < 43.5) small.push(name + ' ' + Math.round(r.width) + '×' + Math.round(r.height));
      if (!b.getAttribute('data-k')) nokey.push(name);
    });
    const body = root.querySelector('.nui-bd') || root;
    return { over: Math.max(document.documentElement.scrollWidth - innerWidth, body.scrollWidth - body.clientWidth, 0), small, nokey };
  }, scope || '');
}

// 結算卡上列的每一行、fx、和快照的差，三邊要一致。回傳結算卡的資料
export async function checkSettle(env, T, tag, before, o = {}) {
  await env.page.waitForSelector('.nui-ov [data-k="result"]', { timeout: o.timeout || 45000 });
  await env.wait(250);
  const card = await env.page.evaluate(() => {
    const c = [...document.querySelectorAll('.nui-ov [data-k="result"]')].pop();
    return { ok: c.getAttribute('data-ok'), score: Number(c.getAttribute('data-score')), quick: c.getAttribute('data-quick'), fx: JSON.parse(c.getAttribute('data-fx') || '{}'), text: c.innerText,
      err: (c.querySelector('[data-k="err"]') || {}).textContent || '',
      rows: [...c.querySelectorAll('[data-got]')].map((r) => ({ k: r.getAttribute('data-got'), id: r.getAttribute('data-id') || '', v: Number(r.getAttribute('data-v')), text: r.innerText.replace(/\s+/g, ' ') })) };
  });
  const st = await gameState(env), after = await snapOf(env), d = diffSnap(before.snap, after), ap = (await appliesOf(env)).slice(before.applies);
  if (!T.ok(card.ok === 'true', tag + '結算成功、出現結算卡', card.err || card.text.slice(0, 80))) return { card, st, after, d };
  T.ok(st.phase === 'result' && st.settled === 1 && st.applies === 1, tag + '外殼只結算一次（settled 1、applies 1）', { phase: st.phase, settled: st.settled, applies: st.applies });
  T.ok(ap.length === 1 && ap[0].ok && ap[0].src === 'mini', tag + '本體剛好收到一筆成功的結算（來源 mini）', ap.map((x) => [x.src, x.ok]));
  T.eq(ap.length ? ap[0].fx : null, card.fx, tag + '送給本體的 fx 就是結算卡記的那一份');
  T.ok(card.score === st.score && card.score >= 0 && card.score <= 100 && Number.isInteger(card.score), tag + '分數是 0–100 的整數（' + card.score + ' 分）', [card.score, st.score]);
  if (o.min != null) T.eq(d.min, o.min, tag + '時間照說明卡寫的前進 ' + o.min + ' 分鐘');
  T.eq(d.min, card.fx.min || 0, tag + '時間的變化跟 fx 一樣');
  T.eq(d.coin, card.fx.coin || 0, tag + '霓幣的變化跟 fx 一樣（' + (d.coin >= 0 ? '+' : '') + d.coin + '）');
  T.eq(d.ap, card.fx.ap || 0, tag + '行動力的變化跟 fx 一樣');
  T.eq(d.inv, card.fx.inv || {}, tag + '背包的變化跟 fx 一樣');
  T.eq(d.skill, card.fx.skill || {}, tag + '技能經驗的變化跟 fx 一樣');
  // 結算卡列的每一行都是真的；真的變了的也都有列出來
  const bad = [], seen = {};
  card.rows.forEach((r) => {
    seen[r.k + '|' + r.id] = 1;
    const real = r.k === 'min' ? d.min : r.k === 'coin' ? d.coin : r.k === 'ap' ? d.ap : r.k === 'inv' ? (d.inv[r.id] || 0) : r.k === 'skill' ? (d.skill[r.id] || 0) : r.k === 'fans' ? d.fans : r.k === 'clues' ? d.clues : r.k === 'items' ? (d.items.indexOf(r.id) >= 0 ? 1 : 0) : null;
    if (real !== null && real !== r.v) bad.push(r.text + '（實際 ' + real + '）');
  });
  if (d.min && !seen['min|']) bad.push('時間有變但沒列'); if (d.coin && !seen['coin|']) bad.push('霓幣有變但沒列'); if (d.ap && !seen['ap|']) bad.push('行動力有變但沒列');
  Object.keys(d.inv).forEach((id) => { if (!seen['inv|' + id]) bad.push('背包 ' + id + ' 有變但沒列'); });
  Object.keys(d.skill).forEach((id) => { if (!seen['skill|' + id]) bad.push('技能 ' + id + ' 有變但沒列'); });
  T.ok(!bad.length && card.rows.length > 0, tag + '結算卡列的 ' + card.rows.length + ' 行跟實際變化一模一樣', bad);
  if (o.quick != null) T.eq(card.quick, String(!!o.quick), tag + (o.quick ? '結算卡標示「快速完成」' : '結算卡沒有標成快速完成'));
  return { card, st, after, d };
}
// 按「完成」關掉結算卡：onDone 剛好一次、沒有再結算
export async function closeResult(env, T, tag, mode, score, before) {
  await k(env, 'done').click(); await env.wait(350);
  const st = await gameState(env), done = await doneOf(env), ap = (await appliesOf(env)).slice(before.applies);
  T.ok(st.closed && done.length === 1 && done[0].ok === true && done[0].score === score && done[0].mode === mode, tag + '按「完成」：面板關掉、onDone 剛好一次（ok、分數、模式都對）', done);
  T.eq(ap.length, 1, tag + '關掉之後沒有再多結算');
  return done[0];
}

// 一個模式的完整煙霧測試
export async function smokeMode(browser, base, T, name, mode, o = {}) {
  T.section(name + '・' + mode);
  const env = await openCity(browser, base, o);
  const { page, wait } = env;
  const arg = o.level ? { level: o.level } : undefined, open = (extra) => openGame(env, name, Object.assign({ mode, arg, reward: o.reward }, extra || {}));
  try {
    const loaded = await loadGame(env, name);
    if (!T.ok(loaded === true, '載得到 NeonMini.' + name, loaded)) return;
    const meta = await page.evaluate(([n, m]) => ({ has: NeonMini.has(n, m), lint: NeonMini.kit.lint(n), title: NeonMini[n].title, def: NeonMini[n].modes[m] || null }), [name, mode]);
    if (!T.ok(meta.has && meta.def, 'NeonMini.has("' + name + '", "' + mode + '")')) return;
    T.eq(meta.lint, [], 'kit.lint 沒有挑出設定問題');

    // —— 說明卡 ——
    T.ok(await open(), '開得起來（open 回傳把手）');
    await wait(350);
    let intro = await page.evaluate(() => { const q = (s) => document.querySelector('.nui-ov [data-k="' + s + '"]'); const c = q('cost'), i = q('intro'); return i ? { mode: i.getAttribute('data-mode'), cost: JSON.parse((c && c.getAttribute('data-cost')) || '{}'), costText: c ? c.innerText : '', how: (q('how') ? q('how').querySelectorAll('li').length : 0), why: q('why') ? q('why').innerText : '', start: !!q('start') && !q('start').disabled, quick: !!q('quick') && !q('quick').disabled, gain: q('gain') ? q('gain').innerText : '' } : null; });
    if (!T.ok(intro && intro.mode === mode, '直接帶模式開：出現這個模式的說明卡', intro)) return;
    // 需要材料或錢：先發給測試市民（只有測試會這樣做）
    const need = {}; let needCoin = 0;
    Object.keys(intro.cost.inv || {}).forEach((id) => { need[id] = Math.min(30, Math.abs(intro.cost.inv[id]) * 4); });
    if (intro.cost.coin) needCoin = Math.max(0, Math.abs(intro.cost.coin) * 4 - 30000);
    if (Object.keys(need).length || needCoin) {
      const g = await page.evaluate(([inv, coin]) => { const fx = {}; if (Object.keys(inv).length) fx.inv = inv; if (coin) fx.coin = Math.min(20000, coin); const r = NeonHost.apply(fx, 'test-seed'); window.__mini.applies.length = 0; return r; }, [need, needCoin]);
      console.log('  （測試先發材料：' + JSON.stringify(need) + (needCoin ? '、霓幣 ' + needCoin : '') + ' → ' + (g && g.ok ? '成功' : '失敗：' + (g && g.err)) + '）');
      await page.evaluate(() => window.__mini.h.close()); await wait(250); await open(); await wait(350);
      intro = Object.assign(intro, await page.evaluate(() => { const q = (s) => document.querySelector('.nui-ov [data-k="' + s + '"]'); return { why: q('why') ? q('why').innerText : '', start: !!q('start') && !q('start').disabled, quick: !!q('quick') && !q('quick').disabled }; }));
    }
    T.ok(intro.how >= 1, '說明卡有玩法說明（' + intro.how + ' 條）');
    const c0 = intro.cost, wantsText = [c0.min ? c0.min + ' 分鐘' : '', c0.ap ? '行動力 ' + c0.ap : '', c0.coin ? Math.abs(c0.coin) + ' NC' : ''].filter(Boolean);
    T.ok(wantsText.every((t) => intro.costText.indexOf(t) >= 0) && intro.costText.trim().length > 0, '說明卡寫出會花掉什麼：' + intro.costText.replace(/\s+/g, ' ').trim(), wantsText);
    T.ok(intro.gain.trim().length > 0, '說明卡寫出可能拿到什麼：' + intro.gain.replace(/\s+/g, ' ').trim().slice(0, 60));
    if (!intro.start) {
      if (o.allowLocked) { T.skipped(mode + ' 現在不能開始（' + intro.why + '）'); return; }
      T.ok(false, '「開始」按得下去', intro.why); return;
    }
    T.ok(intro.quick, '「快速完成」按得下去');
    let lay = await layoutOf(env);
    T.ok(lay.over <= 1 && !lay.small.length, '說明卡：沒有橫向捲動、按鈕都 ≥44px', lay);
    if (o.first) await page.screenshot({ path: OUT + name + '-' + mode + '-intro.png' });
    const snap0 = await snapOf(env), ext0 = await page.evaluate(() => JSON.stringify(NeonHost.ext('mini2') || null));

    // —— 玩到一半離開 ——
    await k(env, 'start').click(); await wait(500);
    let st = await gameState(env);
    T.ok(st.phase === 'play' && (await hasK(env, 'play')) && (await page.evaluate(() => !!(window.__mini.h.ctl))), '按「開始」：進到遊戲（phase＝play、有控制器）', st.phase);
    const hud = await page.evaluate(() => { const q = (s) => document.querySelector('.nui-ov [data-k="' + s + '"]'); return { hud: q('hud') ? q('hud').innerText.trim() : '', say: q('say') ? q('say').innerText.trim() : '', auto: typeof window.__mini.h.ctl.auto === 'function' }; });
    T.ok(hud.hud.length > 0, '上方有進度／時間（' + hud.hud + '）');
    T.ok(hud.auto, '控制器有 auto(品質) 給測試用');
    await wait(450);
    await page.screenshot({ path: OUT + name + '-' + mode + '.png' });
    lay = await layoutOf(env, '[data-k="root"]');
    T.ok(lay.over <= 1 && !lay.small.length, '遊戲畫面：沒有橫向捲動、能按的東西都 ≥44px', lay);
    T.ok(!lay.nokey.length, '遊戲畫面裡每個能按的東西都有 data-k', lay.nokey.slice(0, 6));
    await k(env, 'pause').click(); await wait(200);
    st = await gameState(env);
    T.ok(st.paused && (await page.evaluate(() => { const v = document.querySelector('.nui-ov [data-k="veil"]'); return !!v && getComputedStyle(v).display !== 'none'; })), '按暫停：停住、蓋上暫停畫面');
    await k(env, 'resume').click(); await wait(200);
    T.ok(!(await gameState(env)).paused, '按繼續：回到遊戲');
    const closeX = () => page.locator('.nui-ov [data-nk="' + name + '"] .nui-x').last().click();
    await closeX(); await wait(300);
    T.ok(await page.evaluate(() => !!document.querySelector('[data-nk="leave"]')) && (await gameState(env)).paused, '按離開：先問一次、遊戲暫停');
    await k(env, 'leave.no').click(); await wait(300);
    st = await gameState(env);
    T.ok(st.phase === 'play' && !st.paused && !st.closed, '選「繼續玩」：回到剛剛的地方');
    await closeX(); await wait(300);
    await k(env, 'leave.yes').click(); await wait(400);
    st = await gameState(env);
    const snap1 = await snapOf(env), done1 = await doneOf(env);
    T.ok(st.closed && st.settled === 0, '選「離開」：面板關掉、沒有結算');
    T.eq(core(snap1), core(snap0), '中途離開：時間、行動力、霓幣、背包、技能全都沒變');
    T.eq((await appliesOf(env)).length, 0, '中途離開：本體沒有收到任何結算');
    T.eq(await page.evaluate(() => JSON.stringify(NeonHost.ext('mini2') || null)), ext0, '中途離開：小遊戲自己的紀錄也沒變');
    T.eq(done1, [{ ok: false }], '中途離開：onDone 收到 { ok: false }，剛好一次');

    // —— auto(0.9)、auto(0.3)、快速完成 ——
    const scores = {};
    for (const [label, q] of [['auto(0.9)', 0.9], ['auto(0.3)', 0.3], ['快速完成', null]]) {
      const tag = label + '：', before = { snap: await snapOf(env), applies: (await appliesOf(env)).length };
      if (!T.ok(await open(), tag + '開得起來')) break;
      await wait(300);
      if (q === null) { await k(env, 'quick').click(); }
      else {
        await k(env, 'start').click(); await wait(350);
        const ran = await runAuto(env, q);
        if (!T.ok(ran === true, tag + 'ctl.auto 跑得起來')) { await page.evaluate(() => window.__mini.h.close()); break; }
      }
      const r = await checkSettle(env, T, tag, before, { min: c0.min || 0, quick: q === null });
      if (r.card.ok !== 'true') { await page.evaluate(() => window.__mini.h.close()); break; }
      scores[label] = r.card.score;
      if (o.first && q === 0.9) await page.screenshot({ path: OUT + name + '-' + mode + '-result.png' });
      if (q !== null) {
        // 結算之後再叫一次 auto、再多按幾下都不會重複結算
        await page.evaluate((qq) => { const c = window.__mini.h.ctl; try { if (c && c.auto) c.auto(qq); } catch (e) {} }, q); await wait(150);
        T.eq((await appliesOf(env)).length - before.applies, 1, tag + '結算之後再叫一次 auto 也不會重複結算');
      } else T.ok(r.card.score <= 75 && /快速完成/.test(r.card.text), tag + '分數不超過 75（' + r.card.score + '），卡上寫明是快速完成');
      lay = await layoutOf(env);
      T.ok(lay.over <= 1 && !lay.small.length, tag + '結算卡沒有橫向捲動、按鈕都 ≥44px', lay);
      await closeResult(env, T, tag, mode, r.card.score, before);
      const best = await page.evaluate(([n, m]) => NeonMini.kit.rec(n, m), [name, mode]);
      T.ok(best.b >= r.card.score && best.n === Object.keys(scores).length, tag + '紀錄有更新（最佳 ' + best.b + '、玩了 ' + best.n + ' 次）', best);
    }
    if (scores['auto(0.9)'] != null && scores['auto(0.3)'] != null) T.ok(scores['auto(0.9)'] > scores['auto(0.3)'], 'auto(0.9) 的分數（' + scores['auto(0.9)'] + '）比 auto(0.3)（' + scores['auto(0.3)'] + '）高');
    const ev = await page.evaluate(() => (window.NeonWorld ? window.__mini.events.slice() : null));
    if (ev) T.ok(ev.filter((e) => e.ok && e.name === name && e.mode === mode).length === Object.keys(scores).length, "NeonWorld 的 'mini' 事件：每次結算剛好一次", ev);
    T.eq(env.warns, [], '主控台沒有小遊戲的警告');
    T.eq(env.errors, [], '沒有網頁錯誤');
  } catch (e) {
    T.ok(false, '測試流程中斷：' + String((e && e.message) || e).split('\n')[0]);
    try { await page.screenshot({ path: OUT + name + '-' + mode + '-FAIL.png' }); } catch (x) {}
    if (env.errors.length) console.log('    網頁錯誤：' + env.errors.join(' ｜ '));
  } finally { await env.close(); }
}

// 模式清單（不指定就全部）、選模式的清單也看一眼
export async function smoke(name, modes, o = {}) {
  fs.mkdirSync(OUT, { recursive: true });
  const T = o.T || tally(), srv = await serve(), browser = await launch();
  try {
    T.section(name + '・選模式的清單');
    const env = await openCity(browser, srv.base, o);
    let all = [];
    try {
      const loaded = await loadGame(env, name);
      if (T.ok(loaded === true, '載得到 NeonMini.' + name + (env.injected ? '（kit.js 是測試補載的：世界引擎沒有載它）' : ''), loaded)) {
        all = await env.page.evaluate((n) => Object.keys(NeonMini[n].modes), name);
        const bad = (modes || []).filter((m) => all.indexOf(m) < 0);
        T.ok(!bad.length, '指定的模式都存在', bad);
        if (all.length > 1) {
          const s0 = await snapOf(env);
          await openGame(env, name, {}); await env.wait(350);
          const rows = await env.page.evaluate(() => [...document.querySelectorAll('.nui-ov [data-k^="mode."]')].map((r) => r.getAttribute('data-k').slice(5)));
          T.eq(rows, all, '不帶模式開：列出全部 ' + all.length + ' 個模式');
          const lay = await layoutOf(env); T.ok(lay.over <= 1 && !lay.small.length, '清單：沒有橫向捲動、每一列都 ≥44px', lay);
          await env.page.screenshot({ path: OUT + name + '-pick.png' });
          await k(env, 'mode.' + all[0]).click(); await env.wait(300);
          T.ok(await hasK(env, 'intro'), '點一個模式：進到說明卡');
          await k(env, 'back').click(); await env.wait(300);
          T.ok(await hasK(env, 'modes'), '按「換一個」：回到清單');
          await env.page.locator('.nui-ov [data-nk="' + name + '"] .nui-x').last().click(); await env.wait(300);
          T.eq(await doneOf(env), [{ ok: false }], '直接關掉：onDone 收到 { ok: false }');
          T.eq(core(await snapOf(env)), core(s0), '只看清單和說明卡：什麼都沒變');
        }
        T.eq(env.errors, [], '沒有網頁錯誤');
      }
    } finally { await env.close(); }
    const list = (modes && modes.length ? modes : all).filter((m) => all.indexOf(m) >= 0);
    for (let i = 0; i < list.length; i++) await smokeMode(browser, srv.base, T, name, list[i], Object.assign({}, o, { first: i === 0 }));
  } finally { await browser.close(); await srv.close(); }
  return T;
}

// —— 直接執行 ——
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), flags = {}, names = [];
  for (let i = 0; i < args.length; i++) { const a = args[i]; if (a === '--level') flags.level = Math.max(1, Math.min(9, parseInt(args[++i], 10) || 1)); else if (a === '--allow-locked') flags.allowLocked = true; else if (a === '--no-reward') flags.reward = false; else if (a === '--file') flags.file = args[++i] || ''; else if (a[0] === '-') { console.log('不認得的選項：' + a); process.exit(2); } else names.push(a); }
  if (!names.length) { console.log('用法：node tools/neon-test/minismoke.mjs <遊戲名> [模式 …] [--level N] [--allow-locked] [--no-reward] [--file 草稿.js]'); process.exit(2); }
  const T = await smoke(names[0], names.slice(1), flags);
  console.log('\n' + names[0] + '：' + T.pass + ' 項通過、' + T.fail + ' 項失敗' + (T.skip ? '、' + T.skip + ' 個模式略過' : '') + '。截圖在 ' + OUT);
  if (T.fail) { console.log('失敗的項目：'); T.fails.forEach((f) => console.log('  ✗ ' + f)); }
  process.exit(T.fail ? 1 : 0);
}
