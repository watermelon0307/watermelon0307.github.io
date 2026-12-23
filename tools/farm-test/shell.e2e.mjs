/* 小小田園 · 在餘溫外殼裡打開：node tools/farm-test/shell.e2e.mjs
   示範帳號進 App → 主畫面資料庫有「小小田園」→ 外殼打開 os/Farm.html → 讀得到 App 的角色庫、邀請角色進農場 → 外殼的返回鍵先回標題再離開。 */
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function loadPlaywright() { for (const p of ['playwright', process.env.PLAYWRIGHT_MODULE, '/opt/node-tools/node_modules/playwright/index.mjs']) { if (!p) continue; try { const m = await import(p.startsWith('/') ? pathToFileURL(p).href : p); return m.chromium || (m.default && m.default.chromium); } catch { /* 試下一個 */ } } console.error('找不到 Playwright'); process.exit(2); }
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };
const srv = createServer((req, res) => {
  let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  let f = resolve(ROOT, '.' + p); if (f !== ROOT && !f.startsWith(ROOT + sep)) { res.writeHead(403).end(); return; }
  try { if (statSync(f).isDirectory()) f = join(f, 'index.html'); } catch { /* 404 */ }
  let st; try { st = statSync(f); } catch { res.writeHead(404).end(); return; }
  if (!st.isFile()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[extname(f).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache' }); if (req.method === 'HEAD') { res.end(); return; } createReadStream(f).pipe(res);
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:' + srv.address().port;
let pass = 0, failed = 0; const ok = (c, name, extra) => { if (c) { pass++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); } };
const chromium = await loadPlaywright(), br = await chromium.launch();
const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-TW', serviceWorkers: 'block', hasTouch: true });
const p = await ctx.newPage(), errs = [];
p.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); } catch { /* 略過 */ } }, ls);   // 測試不接雲端：示範帳號、本機後端
await p.goto(BASE + '/index.html?from=intro');
try { await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 25000 }); } catch (e) { console.log('外殼沒有開起來：', JSON.stringify(await p.evaluate(() => ({ local: !!window.__yuwenLocal, os: !!window.WarmthOS, root: document.getElementById('root') && document.getElementById('root').children.length, url: location.href, body: document.body.innerText.slice(0, 200) }))), errs); await br.close(); srv.close(); process.exit(1); }
await sleep(1200);
const frameOf = (name) => p.frames().find((f) => f.url().indexOf('/os/' + name) >= 0) || null;

console.log('外殼');
const made = await p.evaluate(async () => { const r = await fetch('/api/characters', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: '零號', data: { persona: '安靜、可靠，喜歡在水邊發呆', occupation: '倉庫管理員', speech: { catchphrases: ['交給我。'] } } }) }); return { ok: r.ok, body: await r.json().catch(() => null) }; });
const list = await p.evaluate(async () => { const r = await fetch('/api/characters'); const j = await r.json(); return (Array.isArray(j) ? j : j.characters || []).map((c) => c.name); });
ok(made.ok && list.includes('零號'), '在 App 的角色庫建一位角色「零號」', { made: made.ok, list });
let icon = false;   // 主畫面什麼時候畫好跟機器快慢有關：等它，不猜秒數
for (let i = 0; i < 80 && !icon; i++) { icon = !!await frameOf('Home')?.evaluate(() => document.body.innerHTML.includes('小小田園')).catch(() => false); if (!icon) await sleep(250); }
ok(icon, '主畫面有「小小田園」的圖示');
ok(await p.evaluate(() => WarmthOS.pageFile ? WarmthOS.pageFile('Farm') === 'Farm.html' : true), '外殼知道 Farm 是 os/Farm.html');
await p.evaluate(() => WarmthOS.nav('Farm.html', {}));
let fr = null; for (let i = 0; i < 100 && !fr; i++) { fr = frameOf('Farm.html'); if (!fr) await sleep(100); }
ok(!!fr, '外殼打開了 os/Farm.html'); if (!fr) { await br.close(); srv.close(); process.exit(1); }
await fr.waitForSelector('#ftitle h1'); await sleep(600);
ok(await fr.evaluate(() => !!(window.WOS && WOS.live) && FarmAI.live()), '頁面接上了外殼（WOS.live）');
await fr.click('text=建立新的田園'); for (const v of ['殼裡的世界', null, '小田', '殼裡農場']) { if (v) await fr.fill('.ffield input', v); await fr.click('text=下一步'); await sleep(150); }
await fr.waitForSelector('.fcastc');
const cast = await fr.evaluate(() => [...document.querySelectorAll('.fcastc b')].map((b) => b.textContent));
ok(cast.includes('零號') && cast.includes('阿穗'), '邀請居民的清單裡有 App 的角色「零號」，也有內建幫手', cast);
await fr.click('.fcastc:has-text("零號")'); await fr.click('text=下一步'); await fr.click('text=開始第一天');
await fr.waitForFunction(() => window.PixelFarm && PixelFarm.scene && PixelFarm.scene.views && PixelFarm.scene.views.p1, null, { timeout: 20000 });
const ai = await fr.evaluate(() => { const S = PixelFarm.state, id = S.order.find((x) => S.actors[x].kind === 'ai'), a = S.actors[id]; return { name: a.name, kind: a.kind, charId: a.charId, mem: S.ai[id].char.persona, tools: a.inv.filter(Boolean).length }; });
ok(ai.name === '零號' && ai.kind === 'ai' && /可靠/.test(ai.mem) && ai.tools >= 6, '零號搬進農場：是真的角色（有工具、記得他的個性）', ai);
const box = await fr.evaluate(() => { const c = PixelFarm.game.canvas.getBoundingClientRect(); return { w: Math.round(c.width), h: Math.round(c.height), vw: innerWidth, vh: innerHeight, sw: document.documentElement.scrollWidth }; });
ok(box.w >= box.vw && box.h >= box.vh - 1 && box.sw <= box.vw, '在外殼裡畫面填滿、沒有橫向捲動', box);
await p.evaluate(() => WarmthOS.back()); await sleep(900);
ok(frameOf('Farm.html') && await fr.evaluate(() => document.body.dataset.screen === 'title' && /繼續：殼裡農場/.test(document.querySelector('.ft-btns').textContent)), '外殼的返回鍵：在遊戲裡先存檔回標題');
await p.evaluate(() => WarmthOS.back()); await sleep(1300);
const top = await p.evaluate(() => { const w = document.querySelector('.wos-win.top'); return w ? w.getAttribute('data-page') : ''; });
ok(top !== 'Farm', '再按一次返回才離開農場（回到 ' + top + '）');
ok(errs.length === 0, '沒有頁面錯誤', errs.slice(0, 5));
console.log('\n結果：' + pass + ' 項通過，' + failed + ' 項失敗');
await br.close(); srv.close(); process.exit(failed ? 1 : 0);
