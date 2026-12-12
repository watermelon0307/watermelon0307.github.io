// 新霓市・瀏覽器端到端測試的共用工具（各個 tools/neon-test/<名稱>.e2e.mjs 都用這裡開頁面）
//
//   import { openCity, checks, act, clickRow, sheetText, closeAll, snap, apply, reload, shot, quiet, dismissEncounters } from './lib.mjs';
//   const T = checks('我的測試');
//   const env = await openCity({ age: 24, coin: 5000, quiet: true });      // 自己開靜態伺服器（127.0.0.1 隨機埠）與瀏覽器（390×844）
//   const { page } = env;
//   T.section('進城'); T.eq((await snap(page)).coin, 5000, '起始霓幣');
//   await act(page, '探索這一帶'); T.ok(/開發中|個地方/.test(await sheetText(page)), '開得起來');
//   await env.finish(T);                                                   // 關瀏覽器與伺服器、印結果、有失敗就以非 0 結束
//
// 規則：
//   - 只連 127.0.0.1（其他網域一律擋掉）；不安裝任何東西（require('playwright') 已經有了）。
//   - env.errors 收集「沒接住的錯誤、console.error、4xx／5xx 的本站檔案」；還沒寫好的檔案（os/neon/sys/、os/neon/w/、os/neon/mini/、
//     os/neon/venue.js、os/neon/lib.js）回 404 不算錯誤，另外記在 env.missing。頁面樣板還沒填資料時的 SVG 屬性訊息（"{{…}}"）也不算。
//     console.warn 記在 env.warns（不算錯誤）。
//   - 截圖與紀錄不要放進 repo：shot() 預設放在 NEON_SHOTS 或系統暫存資料夾。
import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const PAGE = '/os/NeonCity.dc.html';
// 還沒寫好也沒關係的檔案（world.js 會自己略過）
export const OPTIONAL = /^\/os\/neon\/(sys\/|w\/|mini\/|venue\.js$|lib\.js$)/;
// 頁面樣板（{{…}}）還沒填資料時，瀏覽器對 SVG 屬性印的訊息：每次載入都有幾百則，不是模組的錯誤
const TEMPLATE_NOISE = /^Error: <[\w-]+> attribute [\w-]+: Expected [^"]*"[^"]*\{\{/;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8' };

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// 靜態伺服器：把 repo 根目錄開在 127.0.0.1 的隨機埠。回傳 { base, port, close() }
export async function startServer(repoRoot = ROOT) {
  const root = path.resolve(repoRoot);
  const srv = http.createServer((q, r) => {
    let u = '/'; try { u = decodeURIComponent(String(q.url).split('?')[0]); } catch (e) { r.writeHead(400); r.end(); return; }
    const f = path.join(root, u);
    if (f !== root && !f.startsWith(root + path.sep)) { r.writeHead(403); r.end(); return; }
    let st = null; try { st = fs.statSync(f); } catch (e) { st = null; }
    if (!st || !st.isFile()) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(f).pipe(r);
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const port = srv.address().port;
  return { base: 'http://127.0.0.1:' + port, port, close: () => new Promise((ok) => { srv.closeAllConnections && srv.closeAllConnections(); srv.close(() => ok()); }) };
}

// 檢查收集器：T.ok／T.eq／T.section，最後 T.summary() 印結果並回傳結束碼（0 或 1）
export function checks(name) {
  const T = {
    name: name || '', pass: 0, fail: 0, failures: [],
    section(n) { console.log('\n〔' + n + '〕'); },
    ok(cond, msg) { if (cond) { T.pass++; console.log('  ✓ ' + msg); } else { T.fail++; T.failures.push(msg); console.log('  ✗ ' + msg); } return !!cond; },
    eq(a, b, msg) { const A = JSON.stringify(a), B = JSON.stringify(b); return T.ok(A === B, msg + (A === B ? '' : '（實際 ' + A + '，應該 ' + B + '）')); },
    summary() {
      console.log('\n' + (T.name ? T.name + '：' : '') + '共 ' + T.pass + ' 過、' + T.fail + ' 失敗');
      T.failures.forEach((f) => console.log('    ✗ ' + f));
      return T.fail ? 1 : 0;
    }
  };
  return T;
}

// 等到進城、世界引擎就緒（lib／venue／kit／系統都載完或確定沒有）
export async function waitCity(page, settle = 1500) {
  await page.waitForFunction(() => window.NeonHost && window.NeonWorld && window.NeonHost.snap().scr === 'city' && window.NeonWorld.isReady(), null, { timeout: 30000 });
  if (settle) await page.waitForTimeout(settle);
}

// 開一個已經進城的新霓市。
//   age（預設 24；給 null 就是沒有年齡＝未成年）、name、gk（'f'／'m'／'nb'）、dist（戶籍，預設 alley）、car（出身）、bg（成長背景）
//   coin、seed：進城後把存檔改成這樣再重新讀檔（seed 可以放 day、min、ap、coin、dist、loc、inv、flags、skill、ext…；只有測試會這樣做）
//   quiet：true 就先把其他模組的隨機事件關掉（見 quiet()）
//   init：[函式, 參數]，在每次頁面載入、任何腳本執行之前跑（例如塞測試用的設定）
//   server：共用別人開好的 startServer() 結果；不給就自己開一個，close() 時一起關
// 回傳 { browser, ctx, page, base, errors, warns, missing, server, close(), finish(T) }
export async function openCity(o = {}) {
  const { chromium } = require('playwright');
  const server = o.server || (await startServer(o.root || ROOT));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await ctx.route('**/*', (rt) => { let h = ''; try { h = new URL(rt.request().url()).hostname; } catch (e) {} return h === '127.0.0.1' ? rt.continue() : rt.abort(); });
  const cz = { v: 1, go: 1, name: o.name || '測試市民', gk: o.gk || 'f', dist: o.dist || 'alley', car: o.car || 'busker', bg: o.bg || 'warm', start: o.start || 'home' };
  if (!('age' in o)) cz.age = 24; else if (o.age != null) cz.age = o.age;
  // 只有第一次載入時寫入市民資料（重新整理不再覆蓋）；要改存檔時先放在 sessionStorage，下一次載入前套上去
  await ctx.addInitScript((c) => {
    try {
      if (!sessionStorage.getItem('neon-e2e')) { sessionStorage.setItem('neon-e2e', '1'); localStorage.setItem('warmth.neon.citizen', JSON.stringify(c)); }
      const pt = sessionStorage.getItem('neon-e2e-patch');
      if (pt) {
        sessionStorage.removeItem('neon-e2e-patch');
        const sv = JSON.parse(localStorage.getItem('warmth.neon.save')), p = JSON.parse(pt);
        Object.keys(p).forEach((k) => { if (k === 'ext' || k === 'me') sv[k] = Object.assign({}, sv[k], p[k]); else sv[k] = p[k]; });
        if (!(p.ext && p.ext.world) && sv.ext) delete sv.ext.world;   // 帳本的基準值跟著新的霓幣重設，不會多出一筆「其他收支」
        localStorage.setItem('warmth.neon.save', JSON.stringify(sv));
      }
    } catch (e) {}
  }, cz);
  if (o.init) await ctx.addInitScript(o.init[0], o.init[1]);
  const page = await ctx.newPage();
  const env = { browser, ctx, page, server, base: server.base, errors: [], warns: [], missing: [] };
  const rel = (u) => { try { const x = new URL(u); return x.origin === server.base ? x.pathname : null; } catch (e) { return null; } };
  page.on('pageerror', (e) => env.errors.push('沒接住的錯誤：' + ((e && e.message) || e)));
  page.on('console', (m) => {
    const ty = m.type(), tx = m.text();
    if (ty === 'warning') { env.warns.push(tx); return; }
    if (ty !== 'error' || /Failed to load resource/.test(tx)) return;   // 檔案載不到的由下面的 response 來記（看得到路徑）
    if (TEMPLATE_NOISE.test(tx)) return;                                  // 頁面樣板還沒填資料時的 SVG 屬性訊息（本來就有，跟模組無關）
    env.errors.push('console.error：' + tx);
  });
  page.on('response', (r) => {
    const p = rel(r.url()); if (p == null || r.status() < 400) return;
    if (r.status() === 404 && OPTIONAL.test(p)) { if (env.missing.indexOf(p) < 0) env.missing.push(p); return; }
    env.errors.push('HTTP ' + r.status() + ' ' + p);
  });
  env.close = async () => { try { await browser.close(); } catch (e) {} if (!o.server) await server.close(); };
  // 收尾：關掉、印結果、以結束碼離開（有失敗就是 1）
  env.finish = async (T) => { await env.close(); const code = T ? T.summary() : 0; process.exit(code); };
  try {
    await page.goto(server.base + PAGE);
    await waitCity(page);
    const seed = Object.assign({}, o.seed || {}); if (o.coin != null) seed.coin = o.coin;
    if (Object.keys(seed).length) {
      await page.waitForTimeout(700);   // 等自動存檔（延後 500 毫秒）寫完
      await page.evaluate((s) => sessionStorage.setItem('neon-e2e-patch', JSON.stringify(s)), seed);
      await reload(page, { wait: 0 });
    }
    if (o.quiet) await quiet(page);
  } catch (e) { await env.close(); throw e; }
  return env;
}

// 重新整理頁面，從標題畫面按「繼續」回到城裡。opt.quiet：回來之後再關一次其他模組的隨機事件；opt.wait：重新整理前等存檔的毫秒數（預設 700）
export async function reload(page, opt = {}) {
  if (opt.wait !== 0) await page.waitForTimeout(opt.wait || 700);
  await page.reload();
  const btn = page.locator('button', { hasText: '繼續 ·' }).first();
  await btn.waitFor({ state: 'visible', timeout: 30000 });
  await btn.click();
  await waitCity(page);
  if (opt.quiet) await quiet(page);
}

// 把其他模組的隨機事件關掉：tick／arrive／act 不再送給它們（day／life／load／apply 照常）。
// keep：不關的模組 id（預設只留 world，所以 NeonWorld 的系統還是收得到）；重新整理之後要再呼叫一次
export async function quiet(page, opt = {}) {
  await page.evaluate((keep) => {
    (window.NeonMods || []).forEach((m) => {
      if (!m || m.__quiet || keep.indexOf(m.id) >= 0 || typeof m.on !== 'function') return;
      const on = m.on; m.__quiet = 1;
      m.on = function (type, snap, data) { if (type === 'tick' || type === 'arrive' || type === 'act') return false; return on.call(m, type, snap, data); };
    });
  }, opt.keep || ['world']);
}

// 本體自己的偶遇（不是 NeonUI 的畫面）：按「先不打擾／默默走開／先走了／好」把它關掉，最多 6 次。回傳關了幾個
export async function dismissEncounters(page) {
  let n = 0;
  for (let i = 0; i < 6; i++) {
    const hit = await page.evaluate(() => {
      const W = ['先不打擾', '默默走開', '先走了', '好'];
      const b = [...document.querySelectorAll('button')].find((x) => !x.closest('.nui-ov') && !x.disabled && W.some((w) => (x.textContent || '').trim().split(/\s/)[0] === w) && x.getBoundingClientRect().width > 0);
      if (!b) return false; b.click(); return true;
    });
    if (!hit) break;
    n++; await page.waitForTimeout(350);
  }
  return n;
}

const top = (page) => page.locator('.nui-ov').last();
// 最上層 NeonUI 畫面的文字／標題／有幾層
export async function sheetText(page) { return page.evaluate(() => { const a = document.querySelectorAll('.nui-ov .nui-sh'); return a.length ? a[a.length - 1].innerText : ''; }); }
export async function sheetTitle(page) { return page.evaluate(() => { const a = document.querySelectorAll('.nui-ov .nui-sh'); const h = a.length ? a[a.length - 1].querySelector('.nui-h') : null; return h ? h.textContent : ''; }); }
export async function sheetCount(page) { return page.locator('.nui-ov').count(); }
async function clickIn(page, sel, text, what) {
  const b = top(page).locator(sel, { hasText: text }).first();
  if (!(await b.count())) throw new Error('最上層畫面找不到' + what + '：' + text);
  await b.scrollIntoViewIfNeeded();
  await b.click();
  await page.waitForTimeout(300);
}
// 點最上層畫面裡文字含 text 的清單列／按鈕／膠囊（找不到會丟錯；按不下去的 disabled 也會丟錯）
export async function clickRow(page, text) { return clickIn(page, 'button.nui-row', text, '清單列'); }
export async function clickBtn(page, text) { return clickIn(page, 'button.nui-b', text, '按鈕'); }
export async function clickChip(page, text) { return clickIn(page, 'button.nui-chip', text, '膠囊'); }
// 最上層畫面的清單列：[{ title, sub, right, dis, h（高度 px） }]
export async function rows(page) {
  return page.evaluate(() => { const a = document.querySelectorAll('.nui-ov .nui-sh'); if (!a.length) return []; return [...a[a.length - 1].querySelectorAll('button.nui-row')].map((r) => { const b = r.querySelector('.rt b'), s = r.querySelector('.rt span'), rr = r.querySelector('.rr'); return { title: b ? b.textContent : '', sub: s ? s.textContent : '', right: rr ? rr.textContent : '', dis: r.disabled, h: Math.round(r.getBoundingClientRect().height) }; }); });
}
// 把 NeonUI 的畫面一層一層關掉（按右上角的關閉鈕）
export async function closeAll(page) {
  for (let i = 0; i < 12 && (await page.locator('.nui-ov').count()); i++) { await top(page).locator('.nui-x').first().click(); await page.waitForTimeout(260); }
  if (await page.locator('.nui-ov').count()) await page.evaluate(() => window.NeonUI && window.NeonUI.closeAll());
}

// 故事面板上的行動按鈕：[{ n, sub }]（模組的行動與原本的行動都在裡面）
export async function acts(page) {
  return page.evaluate(() => {
    const snap = window.NeonHost.snap(), out = [];
    (window.NeonMods || []).forEach((m) => { if (!m.acts) return; try { (m.acts(snap) || []).slice(0, 2).forEach((a) => { if (a && a.n) out.push({ mod: m.id, n: String(a.n), sub: String(a.sub || '') }); }); } catch (e) {} });
    return out;
  });
}
// 點故事面板上的行動（名稱要完全一樣，例如「探索這一帶」「手機」「城市選單」）
export async function act(page, name) {
  // 同一個名字可能在頁面上出現好幾次（地圖、藏起來的面板…），所以只認「看得到、點得到」的那一顆。
  // 行動列可以左右捲：先用 scrollLeft 把按鈕捲到中間（不用 scrollIntoView，免得捲到別的容器），等它停好再量位置。
  const found = await page.evaluate((n) => {
    const C = [...document.querySelectorAll('span, b, div')].filter((e) => !e.children.length && (e.textContent || '').trim() === n && !e.closest('.nui-ov'));
    C.forEach((e) => {
      const btn = e.closest('button') || e, sc = btn.parentElement; if (!sc) return;
      const ox = getComputedStyle(sc).overflowX;
      if (!((ox === 'auto' || ox === 'scroll') && sc.scrollWidth > sc.clientWidth + 1)) return;
      const rs = sc.getBoundingClientRect(), t = document.elementFromPoint(Math.min(innerWidth - 2, Math.max(2, rs.x + 24)), rs.y + rs.height / 2);
      if (!t || !sc.contains(t)) return;   // 被別的東西蓋住的那一列（藏在底下的面板）不要動
      sc.scrollLeft = Math.max(0, btn.offsetLeft - (sc.clientWidth - btn.offsetWidth) / 2);
    });
    return C.length;
  }, name);
  if (!found) throw new Error('找不到行動：' + name);
  await page.waitForTimeout(160);
  const box = await page.evaluate((n) => {
    const C = [...document.querySelectorAll('span, b, div')].filter((e) => !e.children.length && (e.textContent || '').trim() === n && !e.closest('.nui-ov'));
    const hits = C.map((e) => {
      const btn = e.closest('button') || e, r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
      if (!(r.width > 0 && x > 0 && x < innerWidth && y > 0 && y < innerHeight)) return null;
      const top = document.elementFromPoint(x, y);
      if (!top || !(btn === top || btn.contains(top))) return null;
      const rb = btn.getBoundingClientRect();
      return { x, y, w: rb.width, h: rb.height };
    }).filter(Boolean).sort((p, q) => q.y - p.y);
    return hits[0] || null;
  }, name);
  if (!box) throw new Error('找不到行動：' + name);
  await page.mouse.click(box.x, box.y);
  await page.waitForTimeout(450);
  return box;
}

export async function snap(page) { return page.evaluate(() => window.NeonHost.snap()); }

// 測試用的數值設定：照本體的單次上限把 fx 拆成很多次 NeonHost.apply（霓幣一次 ±20000、精力／飽食／心情 ±40、時間 240 分、
// 能力 ±3、關係／聲望 ±10、技能經驗 60、背包每樣 ±30 且一次 12 樣、收藏一次 5 件）。不是一筆結算（中途失敗前面的不會退），只用來準備測試情境。
// 回傳 { ok, err, calls }
export async function apply(page, fx, src) {
  return page.evaluate(([fx0, src0]) => {
    const H = window.NeonHost, rest = JSON.parse(JSON.stringify(fx0 || {}));
    const LIM = { coin: 20000, en: 40, food: 40, mood: 40, min: 240, ap: 3, clues: 3 }, MAP = { attr: 3, ta: 10, rep: 10, skill: 60, inv: 30 };
    let calls = 0, first = true;
    const take = (v, lim) => Math.max(-lim, Math.min(lim, v));
    for (let guard = 0; guard < 2000; guard++) {
      const part = {};
      Object.keys(LIM).forEach((k) => { if (typeof rest[k] === 'number' && rest[k] !== 0) { const d = take(rest[k], LIM[k]); part[k] = d; rest[k] -= d; } });
      if (typeof rest.fans === 'number' && rest.fans !== 0) { const d = Math.max(-5000, Math.min(50000, rest.fans)); part.fans = d; rest.fans -= d; }
      Object.keys(MAP).forEach((k) => {
        const m = rest[k]; if (!m || typeof m !== 'object') return;
        const ids = Object.keys(m).filter((id) => m[id] !== 0).slice(0, k === 'inv' ? 12 : 99); if (!ids.length) return;
        part[k] = {}; ids.forEach((id) => { const d = take(m[id], MAP[k]); part[k][id] = d; m[id] -= d; });
      });
      if (Array.isArray(rest.items) && rest.items.length) part.items = rest.items.splice(0, 5);
      if (first) { if (rest.flags) part.flags = rest.flags; if (rest.itemsDel) part.itemsDel = rest.itemsDel; }
      first = false;
      if (!Object.keys(part).length) return { ok: true, err: '', calls };
      const r = H.apply(part, src0 || 'test'); calls++;
      if (!r || !r.ok) return { ok: false, err: (r && r.err) || '沒有成功', calls };
    }
    return { ok: false, err: '拆太多次了', calls };
  }, [fx, src]);
}

// 截圖（先等 350 毫秒讓動畫停下來）。dir 不給就放在 NEON_SHOTS 或系統暫存資料夾底下的 neon-e2e/，不會放進 repo。回傳檔案路徑
export async function shot(page, name, dir) {
  const d = dir || process.env.NEON_SHOTS || path.join(os.tmpdir(), 'neon-e2e');
  fs.mkdirSync(d, { recursive: true });
  const f = path.join(d, String(name).replace(/[^\w.-]+/g, '_') + '.png');
  await page.waitForTimeout(350);
  await page.screenshot({ path: f });
  return f;
}
