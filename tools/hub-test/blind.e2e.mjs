#!/usr/bin/env node
/* 角色中心 · 角色盲盒 · 在真的瀏覽器裡走一遍（Playwright／Chromium）
   用法：node tools/hub-test/blind.e2e.mjs（HUB_SHOTS=資料夾 可以指定截圖位置）
   做的事（手機 390 寬、iPad 橫放 1180 寬各一次）：發牌、五張牌、不分稀有度、點一下先抖再翻、光和粒子、牌面字底半透明、翻開存起來、牌下面的按鈕、
   跟著手指傾斜、隱藏角色沒解鎖不翻、全部翻開、十種卡面風格（每種都不一樣、會存）、離開再回來、名字裡的 HTML 不會變標籤。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(new URL('../..', import.meta.url).pathname);
const SHOTS = process.env.HUB_SHOTS ? resolve(process.env.HUB_SHOTS) : mkdtempSync(join(tmpdir(), 'blind-'));
mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function loadPlaywright() {
  for (const p of ['playwright', process.env.PLAYWRIGHT_MODULE, '/opt/node-tools/node_modules/playwright/index.mjs']) {
    if (!p) continue;
    try { const m = await import(p.startsWith('/') ? pathToFileURL(p).href : p); return m.chromium || (m.default && m.default.chromium); } catch (e) { /* 試下一個 */ }
  }
  console.error('找不到 Playwright。請先執行：npm i --no-save playwright && npx playwright install chromium');
  process.exit(2);
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.bin': 'application/octet-stream' };
function serve() {
  const srv = createServer((req, res) => {
    let p;
    try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400).end(); return; }
    let f = resolve(ROOT, '.' + p);
    if (f !== ROOT && !f.startsWith(ROOT + sep)) { res.writeHead(403).end(); return; }
    try { if (statSync(f).isDirectory()) f = join(f, 'index.html'); } catch (e) { /* 下面會回 404 */ }
    let st; try { st = statSync(f); } catch (e) { res.writeHead(404).end(); return; }
    if (!st.isFile()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[extname(f).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache' });
    if (req.method === 'HEAD') { res.end(); return; }
    createReadStream(f).pipe(res);
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

let pass = 0, fail = 0; const failed = [];
const ok = (cond, label, detail) => { if (cond) { pass++; console.log('  ✓ ' + label); } else { fail++; failed.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 600))); } };
/* ---------- 開 App ---------- */
let BR, BASE;
async function open(w, h) {
  const ctx = await BR.newContext({ viewport: { width: w, height: h }, locale: 'zh-TW', colorScheme: 'light', serviceWorkers: 'block' });
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
  await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); } catch (e) { /* 略過 */ } }, ls);
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 60000 });
  await sleep(1200);
  return { ctx, p, errs };
}
function frameOf(p, name) { return p.frames().find((f) => f.url().indexOf('/os/' + name) >= 0) || null; }
async function waitFrame(p, name) { let fr = null; for (let i = 0; i < 150 && !fr; i++) { fr = frameOf(p, name); if (!fr) await sleep(100); } if (!fr) throw new Error('沒有打開 ' + name); return fr; }
async function page(p, name) { await p.evaluate((n) => WarmthOS.nav(n, {}), name); const fr = await waitFrame(p, name); await sleep(1500); return fr; }
let shotN = 0;
const shot = async (p, name) => { shotN++; await sleep(400); await p.screenshot({ path: join(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png') }); };
async function until(fn, label, ms) { const t0 = Date.now(); let v; while (Date.now() - t0 < (ms || 10000)) { try { v = await fn(); } catch (e) { v = null; } if (v) return v; await sleep(150); } ok(false, label + '（逾時）'); return v; }

/* ================= 角色盲盒 ================= */
const state = (hf) => hf.evaluate(() => [...document.querySelectorAll('.bx-card')].map((c) => ({ k: c.dataset.k, open: c.classList.contains('open'), lock: c.classList.contains('lock'), empty: c.classList.contains('empty'), acts: !!(c.parentNode.querySelector('.bx-acts') && !c.parentNode.querySelector('.bx-acts').hidden) })));
async function blind(w, h, label) {
  console.log('\n角色盲盒（' + label + ' ' + w + '×' + h + '）');
  const { ctx, p, errs } = await open(w, h);
  const hf = await page(p, 'Library.html');
  await until(() => hf.evaluate(() => window.YWHub && YWHub.S.list.length >= 30), '載入角色', 30000);
  await hf.evaluate(() => { try { localStorage.removeItem('warmth.hub.blind'); localStorage.removeItem('warmth.hub.bxstyle'); } catch (e) {} YWHub.openView('blind'); });
  await until(() => hf.$('.bx-stage .bx-card'), '盲盒畫面出來');
  ok(await hf.evaluate(() => !!document.querySelector('.bx-hand.deal')), '一進來：牌從牌堆發出來');
  await sleep(1300);
  let S = await state(hf);
  ok(S.length === 5, '五張牌', S.map((x) => x.k));
  ok(S.every((x) => !x.open), '一開始全部蓋著', S);
  const hid = S.find((x) => x.k === 'hidden');
  ok(await hf.evaluate(() => !document.querySelector('.bx-rar, .bx-card[data-r], .bx-flash')), '不分稀有度：沒有 R／SR／SSR 標籤');
  ok((await hf.evaluate(() => document.querySelectorAll('.bx-sk').length)) === 10, '十種卡面風格可以選');
  ok((await hf.evaluate(() => document.querySelector('.bx-stage').dataset.sk)) === 'star', '預設風格：星夜');
  const over = await hf.evaluate(() => { const r = document.getElementById('lbroot'); return r.scrollWidth > r.clientWidth + 1; });
  ok(!over, '沒有左右溢出');
  await shot(p, label + '-closed');
  // 翻第一張能翻的
  const first = S.find((x) => !x.lock && !x.empty);
  await hf.click('.bx-card[data-k="' + first.k + '"] .bx-back');
  await sleep(250);
  ok(await hf.evaluate((k) => document.querySelector('.bx-card[data-k="' + k + '"]').classList.contains('charge'), first.k), '點一下：牌先浮起來抖一下（還沒翻）');
  await sleep(500);
  ok(await hf.evaluate((k) => document.querySelector('.bx-card[data-k="' + k + '"]').classList.contains('open'), first.k), '接著翻面');
  ok(await hf.evaluate((k) => document.querySelectorAll('.bx-card[data-k="' + k + '"] .bx-fx .pt').length >= 10, first.k), '翻開時有光和粒子');
  await shot(p, label + '-flipping');
  await sleep(900);
  S = await state(hf);
  const f1 = S.find((x) => x.k === first.k);
  ok(f1.open && f1.acts, '翻開後：牌下面有「認識 TA」「看資料」', f1);
  const face = await hf.evaluate((k) => { const c = document.querySelector('.bx-card[data-k="' + k + '"]'); const bg = getComputedStyle(c.querySelector('.bx-info')).backgroundImage, al = (bg.match(/rgba\([^)]*,\s*([\d.]+)\)/g) || []).map((x) => +x.replace(/.*,\s*([\d.]+)\)$/, '$1')); return { name: c.querySelector('.bx-name').textContent, hid: c.querySelector('.bx-face').getAttribute('aria-hidden'), max: Math.max(...al) }; }, first.k);
  ok(face.name && face.hid == null, '牌面有名字，讀螢幕的軟體讀得到', face);
  ok(face.max <= 0.6, '牌面下面的字底是半透明的（看得到圖）', face);
  ok((await hf.evaluate(() => JSON.parse(localStorage.getItem('warmth.hub.blind')).open)) [first.k] === 1, '翻過的存起來');
  ok(/今天翻開 1 \//.test(await hf.evaluate(() => document.querySelector('.bx-count').textContent)), '計數：今天翻開 1 張');
  // 傾斜
  const box = await hf.evaluate((k) => { const r = document.querySelector('.bx-card[data-k="' + k + '"]').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, first.k);
  const fb = await p.evaluate(() => { const f = [...document.querySelectorAll('iframe')].find((x) => /Library\.html/.test(x.src)); const r = f.getBoundingClientRect(); return { x: r.left, y: r.top }; });
  await p.mouse.move(fb.x + box.x + box.w * 0.85, fb.y + box.y + box.h * 0.2);
  await sleep(150);
  const tl = await hf.evaluate((k) => { const c = document.querySelector('.bx-card[data-k="' + k + '"]'); return { on: c.classList.contains('tilt'), ry: c.style.getPropertyValue('--ry') }; }, first.k);
  ok(tl.on && parseFloat(tl.ry) > 3, '翻開的牌跟著滑鼠／手指傾斜', tl);
  await shot(p, label + '-tilt');
  await p.mouse.move(2, 2);
  // 鎖著的隱藏角色
  if (hid && hid.lock) {
    await hf.click('.bx-card[data-k="hidden"] .bx-back', { force: true });
    await sleep(120);
    ok(await hf.evaluate(() => document.querySelector('.bx-card[data-k="hidden"]').classList.contains('nope') && !document.querySelector('.bx-card[data-k="hidden"]').classList.contains('open')), '隱藏角色沒解鎖：搖一搖、不翻開');
  }
  // 全部翻開
  await hf.click('.bx-all');
  await sleep(3000);
  S = await state(hf);
  ok(S.filter((x) => !x.lock && !x.empty).every((x) => x.open && x.acts), '全部翻開：能翻的都翻了', S);
  ok(await hf.evaluate(() => document.querySelector('.bx-all').disabled), '都翻完：「全部翻開」變灰');
  await shot(p, label + '-all-open');
  // 十種風格
  const names = await hf.evaluate(() => [...document.querySelectorAll('.bx-sk')].map((b) => b.dataset.v));
  const looks = [];
  for (const v of names) {
    await hf.click('.bx-sk[data-v="' + v + '"]');
    await sleep(650);
    const L = await hf.evaluate(() => { const s = document.querySelector('.bx-stage'), cs = getComputedStyle(s), b = getComputedStyle(document.querySelector('.bx-card:not(.open) .bx-back') || document.querySelector('.bx-back')); return { sk: s.dataset.sk, bg: cs.backgroundImage + cs.backgroundColor, back: b.backgroundImage + b.backgroundColor, checked: document.querySelector('.bx-sk[aria-checked="true"]').dataset.v }; });
    looks.push(L);
    if (w < 600 || ['star', 'gold', 'holo', 'neon', 'ink', 'paper'].includes(v)) await shot(p, label + '-style-' + v);
  }
  ok(looks.every((L, i) => L.sk === names[i] && L.checked === names[i]), '點風格：整個盲盒換樣子、選中的打勾', looks.map((L) => L.sk));
  ok(new Set(looks.map((L) => L.bg)).size === 10, '十種風格的背景都不一樣', new Set(looks.map((L) => L.bg)).size);
  ok((await hf.evaluate(() => localStorage.getItem('warmth.hub.bxstyle'))) === names[names.length - 1], '風格存起來');
  // 離開再回來：翻過的還是翻開，風格記得
  await hf.evaluate(() => YWHub.openView(''));
  await sleep(300);
  await hf.evaluate(() => YWHub.openView('blind'));
  await sleep(1400);
  S = await state(hf);
  ok(S.filter((x) => !x.lock && !x.empty).every((x) => x.open), '離開再回來：翻過的還是翻開的', S);
  ok((await hf.evaluate(() => document.querySelector('.bx-stage').dataset.sk)) === names[names.length - 1], '離開再回來：風格記得');
  // 名字裡的 HTML 不會被當成標籤
  const xss = await hf.evaluate(() => {
    const L = YWHub.S.list, b = YWHub.E.blind(L, Date.now()), c = b.mystery; if (!c) return null;
    const old = c.name; c.name = '<img src=x onerror="window.__bxx=1">小<b>測</b>';
    YWHub.render();
    const el = document.querySelector('.bx-card[data-k="mystery"] .bx-name');
    const r = { txt: el && el.textContent, tags: el ? el.querySelectorAll('*').length : -1, fired: !!window.__bxx };
    c.name = old; YWHub.render(); return r;
  });
  ok(!xss || (xss.tags === 0 && !xss.fired && /小<b>測/.test(xss.txt)), '角色名字裡的 HTML 照字顯示，不會變成標籤', xss);
  // 「認識 TA」「看資料」接得上
  await hf.click('.bx-slot .bx-acts [data-a="open"]');
  await sleep(900);
  ok(await hf.evaluate(() => !!document.querySelector('.hb-page, #hbpscroll, .hb-detail')), '「看資料」打開角色頁');
  ok(errs.length === 0, '沒有程式錯誤', errs);
  await ctx.close();
}

const chromium = await loadPlaywright();
const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch();
for (const [w, h, n] of [[390, 844, 'phone'], [1180, 820, 'ipad']]) {
  try { await blind(w, h, n); }
  catch (e) { fail++; failed.push('測試中斷：' + (e && e.message)); console.log('  ✗ 測試中斷：' + (e && e.stack || e)); }
}
await BR.close(); srv.close();
console.log('\n截圖：' + SHOTS);
console.log('結果：' + pass + ' 項通過，' + fail + ' 項失敗' + (fail ? '\n沒過的：\n  ' + failed.join('\n  ') : ''));
process.exit(fail ? 1 : 0);
