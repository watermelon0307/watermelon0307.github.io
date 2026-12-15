#!/usr/bin/env node
// 衣櫃「更衣間」的自動檢查。
//   node tools/closet-test/closet.e2e.mjs            跑全部
//   node tools/closet-test/closet.e2e.mjs --shots 資料夾   順便把幾個關鍵畫面截圖存下來
// 自己開一個只聽 127.0.0.1 的本機伺服器，其他網址的連線一律擋掉；畫面大小以手機 390×844 為主，另外看一次 1280 寬。
// 最重要的一條：同一套衣服，換了系統配色（主題）之後，人物身上每件衣服在固定取樣點的顏色必須一模一樣。
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const ai = process.argv.indexOf('--shots');
const SHOTS = ai > 0 && process.argv[ai + 1] ? resolve(process.argv[ai + 1]) : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

async function loadPlaywright() {
  for (const p of ['playwright', process.env.PLAYWRIGHT_MODULE, '/opt/node-tools/node_modules/playwright/index.mjs']) {
    if (!p) continue;
    try { const m = await import(p.startsWith('/') ? pathToFileURL(p).href : p); return m.chromium || (m.default && m.default.chromium); } catch (e) {}
  }
  console.error('找不到 Playwright。請先執行：npm i --no-save playwright && npx playwright install chromium');
  process.exit(2);
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
function serve() {
  return new Promise((ok) => {
    const s = http.createServer(async (q, r) => {
      let p = decodeURIComponent((q.url || '/').split('?')[0]); if (p.endsWith('/')) p += 'index.html';
      const f = join(ROOT, p);
      if (!f.startsWith(ROOT)) { r.writeHead(403); r.end(); return; }
      try { const b = await readFile(f); r.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(b); } catch (e) { r.writeHead(404); r.end('not found'); }
    });
    s.listen(0, '127.0.0.1', () => ok({ s, base: 'http://127.0.0.1:' + s.address().port }));
  });
}

// ---------- 小工具 ----------
let pass = 0, fail = 0; const fails = [];
function ok(cond, name, extra) { if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; fails.push(name); console.log('  ✗ ' + name + (extra ? '　→ ' + extra : '')); } }
const profiles = JSON.parse(await readFile(join(ROOT,'design-system/theme-index.json'),'utf8')).themes.filter(t=>t.desktop);
const TONES = ['mist', 'night', 'sakura', 'graphite', 'mint', ...profiles.map(t=>t.id), 'deep'];   // 淺色、深色、強調色都有
const setTone = (p, t) => p.evaluate((t) => { if (t === 'mist') localStorage.removeItem('warmth.ui.tone'); else localStorage.setItem('warmth.ui.tone', t); window.dispatchEvent(new StorageEvent('storage', { key: 'warmth.ui.tone' })); }, t);
const db = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('warmth.closet2') || 'null'));
const wait = (p, ms) => p.waitForTimeout(ms);
const tap = async (p, sel) => { await p.locator(sel).first().click({ timeout: 4000 }); await wait(p, 260); };
const tapItem = async (p, name) => { const done = await p.evaluate((nm) => { const b = [...document.querySelectorAll('#clroom .cl-grid .cl-itb')].find((e) => e.querySelector('.cl-itn') && e.querySelector('.cl-itn').textContent.trim() === nm); if (b) b.click(); return !!b; }, name); await wait(p, 200); return done; };
const pressed = (p, name) => p.evaluate((nm) => { const b = [...document.querySelectorAll('#clroom .cl-grid .cl-itb')].find((e) => e.querySelector('.cl-itn') && e.querySelector('.cl-itn').textContent.trim() === nm); return b ? b.getAttribute('aria-pressed') : null; }, name);
const SEED_TODAY = { top: 'i1', bottom: 'i8', shoes: 'i13', bag: 'i14' };   // 全新安裝、還沒動過任何東西時，存檔還沒寫出來：就是內建的今日穿搭
const slotsNow = async (p) => { await wait(p, 650); const d = await db(p); return !d ? SEED_TODAY : d.draft ? d.draft.slots : d.today; };
const toast = (p) => p.evaluate(() => { const e = document.querySelector('#croot > [role="status"]'); return e && getComputedStyle(e).opacity !== '0' ? e.textContent.trim() : ''; });

// 找出主人物身上每件衣服輪廓裡、沒被別的東西蓋住的點（第一個配色找一次，之後每個配色都量同一批點）
function FIG_POINTS() {
  const tmp = document.createElement('style'); tmp.textContent = '.cl-stagebox .gmf{pointer-events:auto!important}.cl-dot,.cl-dot *{pointer-events:none!important}'; document.head.appendChild(tmp);
  const out = [];
  try {
    document.querySelectorAll('#clroom .cl-fig:not(.cl-fig2) .gm').forEach((gm, gi) => {
      const f = gm.querySelector(':scope > .gmf'); if (!f) return;
      const r = f.getBoundingClientRect(), cs = getComputedStyle(f), m = /path\(["']?([^"')]+)["']?\)/.exec(cs.clipPath || cs.webkitClipPath || ''); if (!m || r.width < 6) return;
      const ow = f.offsetWidth, oh = f.offsetHeight, sx = r.width / ow, sy = r.height / oh, P = new Path2D(m[1]), c = document.createElement('canvas').getContext('2d'), pts = [];
      for (const q of [[.5, .5], [.3, .3], [.7, .3], [.3, .7], [.7, .7], [.5, .25], [.5, .75], [.25, .5], [.75, .5], [.4, .4], [.6, .6], [.2, .2], [.8, .8], [.15, .5], [.85, .5]]) {
        if (pts.length >= 3) break;
        const lx = ow * q[0], ly = oh * q[1];
        if (![[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].every((d) => c.isPointInPath(P, lx + d[0] / sx, ly + d[1] / sy))) continue;
        const x = Math.round(r.left + lx * sx), y = Math.round(r.top + ly * sy), top = document.elementFromPoint(x, y);
        if (top === f) pts.push([x, y]);
      }
      if (pts.length) out.push({ gi, bg: f.style.background.slice(0, 40), pts });
    });
  } finally { tmp.remove(); }
  return out;
}
// 清單裡前幾張縮圖的取樣點（縮圖的衣服也不能跟著配色變）
function THUMB_POINTS() {
  const out = [];
  [...document.querySelectorAll('#clroom .cl-grid .cl-itg .gm')].slice(0, 6).forEach((gm, gi) => {
    const f = gm.querySelector(':scope > .gmf'); if (!f) return;
    const r = f.getBoundingClientRect(), cs = getComputedStyle(f), m = /path\(["']?([^"')]+)["']?\)/.exec(cs.clipPath || ''); if (!m) return;
    if (r.bottom > innerHeight - 2 || r.top < 0) return;
    const ow = f.offsetWidth, oh = f.offsetHeight, P = new Path2D(m[1]), c = document.createElement('canvas').getContext('2d');
    for (const q of [[.5, .5], [.4, .4], [.6, .6], [.3, .6], [.7, .4]]) { const lx = ow * q[0], ly = oh * q[1]; if ([[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].every((d) => c.isPointInPath(P, lx + d[0], ly + d[1]))) { const x = Math.round(r.left + lx * r.width / ow), y = Math.round(r.top + ly * r.height / oh), t = document.elementFromPoint(x, y); if (t && (t === f || gm.contains(t) || t.contains(gm)) && !t.closest('.cl-chk,.cl-fav,.cl-inf,.cl-badge')) { out.push({ gi, pts: [[x, y]] }); break; } } }
  });
  return out;
}
// 截圖後讀出指定點的顏色（在另一個空白分頁用 canvas 解圖）
// 量顏色之前先讓整頁重畫一次（跟配色無關的動作）。剛點完衣服時瀏覽器會留著動畫用的暫存畫面，直接量會有 1/255 的進位差，
// 每次都重畫再量，才是在比同一種狀態；這樣就能要求「完全一樣」，不必放寬誤差。
async function colorsAt(page, tool, pts, shotName) {
  await page.evaluate(() => { document.body.style.display = 'none'; void document.body.offsetHeight; document.body.style.display = ''; }); await page.waitForTimeout(450);
  const buf = await page.screenshot(shotName && SHOTS ? { path: join(SHOTS, shotName) } : {});
  return tool.evaluate(async ({ b64, pts }) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    return pts.map((p) => { const d = g.getImageData(p[0], p[1], 1, 1).data; return d[0] + ',' + d[1] + ',' + d[2]; });
  }, { b64: buf.toString('base64'), pts });
}

const chromium = await loadPlaywright();
const { s: server, base } = await serve();
const browser = await chromium.launch();
async function open(o = {}) {
  const ctx = await browser.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  await ctx.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  if (o.ls) await ctx.addInitScript((ls) => { try { if (!sessionStorage.getItem('__seed')) { Object.keys(ls).forEach((k) => localStorage.setItem(k, ls[k])); sessionStorage.setItem('__seed', '1'); } } catch (e) {} }, o.ls);
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(base + '/os/Closet.dc.html'); await p.waitForSelector('#clroom .cl-itb', { timeout: 20000 }); await wait(p, 900);
  return { ctx, p, errs };
}
const toolCtx = await browser.newContext(); const tool = await toolCtx.newPage(); await tool.goto('about:blank');

try {
  // ================= 1. 換主題，衣服顏色不能變 =================
  console.log('\n［1］換主題，衣服顏色不變');
  {
    const { ctx, p, errs } = await open();
    for (const n of ['莓果愛心 T', '酒紅格紋裙', '黑色短靴', '櫻花蝴蝶結']) ok(await tapItem(p, n), '穿上「' + n + '」');
    await wait(p, 500);
    const figs = await p.evaluate(FIG_POINTS), fpts = figs.flatMap((g) => g.pts);
    ok(figs.length >= 4 && fpts.length >= 8, '人物身上找到 ' + figs.length + ' 件衣服、' + fpts.length + ' 個取樣點', JSON.stringify(figs.map((g) => g.pts.length)));
    const thumbs = await p.evaluate(THUMB_POINTS), tpts = thumbs.flatMap((g) => g.pts);
    ok(tpts.length >= 2, '清單縮圖找到 ' + tpts.length + ' 個取樣點');
    const all = fpts.concat(tpts), seen = {};
    for (const t of TONES) {
      await setTone(p, t);
      const profile=profiles.find(x=>x.id===t);
      if(profile) await p.waitForFunction(({id,accent}) =>
        document.documentElement.dataset.wosTone===id &&
        getComputedStyle(document.documentElement).getPropertyValue('--wk-acc').trim().toLowerCase()===accent.toLowerCase(),
        {id:t,accent:profile.accent},{timeout:6000});
      await wait(p, 650);
      seen[t] = await colorsAt(p, tool, all, 'theme-' + t + '.png');
    }
    for (const t of TONES.slice(1)) {
      const bad = all.map((pt, i) => (seen[t][i] !== seen.mist[i] ? '(' + pt + ') ' + seen.mist[i] + ' → ' + seen[t][i] : '')).filter(Boolean);
      ok(!bad.length, '配色「' + t + '」和預設配色：人物衣服＋縮圖 ' + all.length + ' 個點顏色一模一樣', bad.slice(0, 4).join('；'));
    }
    const uiA = await p.evaluate(() => getComputedStyle(document.querySelector('#clroom .cl-sh-t')).color); await setTone(p, 'mist'); await wait(p, 500);
    const uiB = await p.evaluate(() => getComputedStyle(document.querySelector('#clroom .cl-sh-t')).color);
    ok(uiA !== uiB, '介面文字有跟著配色走（深色 ' + uiA + '／淺色 ' + uiB + '）');
    // 房間背景自己選白天／夜晚：衣服一樣不變
    await tap(p, '#clroom .cl-tbb[aria-label^="更多"]');
    for (const [n, v] of [['夜晚', 'night'], ['白天', 'day']]) {
      await tap(p, '#clroom .cl-popr button:has-text("' + n + '")'); await wait(p, 500);
      ok((await p.evaluate(() => document.documentElement.getAttribute('data-cl-bg'))) === v, '房間背景可以改成「' + n + '」');
      await tap(p, '#clroom .cl-tbb[aria-label^="更多"]'); await wait(p, 300);
      const c = await colorsAt(p, tool, fpts, 'bg-' + v + '.png'); ok(c.every((x, i) => x === seen.mist[i]), '房間背景「' + n + '」：人物衣服顏色不變', c.filter((x, i) => x !== seen.mist[i]).slice(0, 3).join(' '));
      await tap(p, '#clroom .cl-tbb[aria-label^="更多"]');
    }
    ok(((await (async () => { await wait(p, 600); return db(p); })()).room || {}).bg === 'day', '房間背景的選擇有存起來');
    await tap(p, '#clroom .cl-popr button:has-text("跟主題")');
    ok((await p.evaluate(() => document.documentElement.hasAttribute('data-cl-bg'))) === false, '房間背景可以改回「跟主題」');
    await tap(p, '#clroom .cl-tbb[aria-label^="更多"]');
    // 換了配色後整頁重新載入（系統會在背景把 App 收掉）：身上還是同一套、顏色一樣
    for (const t of ['night', 'sakura', 'mist']) {
      await setTone(p, t); await wait(p, 700); await p.reload(); await p.waitForSelector('#clroom .cl-itb'); await wait(p, 1100);
      const c = await colorsAt(p, tool, fpts, 'reload-' + t + '.png');
      ok(c.every((x, i) => x === seen.mist[i]), '配色「' + t + '」下重新打開：還是同一套、顏色一樣', c.map((x, i) => (x !== seen.mist[i] ? fpts[i] + ' ' + seen.mist[i] + '→' + x : '')).filter(Boolean).slice(0, 3).join('；'));
    }
    ok(/試穿中/.test(await p.locator('#clroom .cl-who').textContent()), '重新打開後，還沒保存的那一套有接著穿（名牌寫「試穿中」）');
    ok(!errs.length, '過程沒有程式錯誤', errs.slice(0, 2).join(' | '));
    await ctx.close();
  }
  // 房間裡那排掛著的衣服：白天版和夜晚版的衣服顏色要一樣；本週穿搭「沒紀錄」的那天不能看起來像一件衣服
  {
    const grads = async (f) => { const t = await readFile(join(ROOT, 'os/closet', f), 'utf8'); return (t.match(/<linearGradient[\s\S]*?<\/linearGradient>/g) || []).join(''); };
    const a = await grads('rack-day.svg'), b = await grads('rack-night.svg');
    ok(a.length > 100 && a === b, '房間衣架上的衣服：白天、夜晚兩張圖用同一組顏色');
    const { ctx, p } = await open();
    await tap(p, '#clroom .cl-rail .cl-ri:has-text("造型")'); await tap(p, '#clroom .cl-grab');
    const wk = async () => p.evaluate(() => [...document.querySelectorAll('#clroom .cl-wd i')].map((e) => e.getAttribute('data-none') + '|' + getComputedStyle(e).backgroundColor + '|' + getComputedStyle(e).borderTopStyle));
    const w1 = await wk(); await setTone(p, 'night'); await wait(p, 500); const w2 = await wk();
    const none = w1.filter((x) => x.startsWith('1|'));
    ok(w1.length === 7 && none.length > 0 && none.every((x) => /rgba\(0, 0, 0, 0\)\|dashed/.test(x)), '本週穿搭：沒紀錄的日子是虛線空圈，不是一個有顏色的圓');
    ok(w1.join() === w2.join(), '本週穿搭的顏色圓點：淺色、深色配色下一樣');
    await ctx.close();
  }

  // ================= 2. 換裝手感：點一下穿、再點脫、同部位互換、撤銷重做 =================
  console.log('\n［2］換裝手感');
  {
    const { ctx, p, errs } = await open();
    const s0 = await slotsNow(p);
    await tapItem(p, '莓果愛心 T'); ok((await pressed(p, '莓果愛心 T')) === 'true', '點一下就穿上');
    let s1 = await slotsNow(p); ok(s1.top && s1.top !== s0.top && s1.bottom === s0.bottom, '同部位直接換掉原本那件，其他部位不動');
    await tapItem(p, '莓果愛心 T'); ok((await pressed(p, '莓果愛心 T')) === 'false' && !(await slotsNow(p)).top, '再點一次就脫下');
    await tap(p, '#clroom .cl-tbb[aria-label="撤銷上一步"]'); ok((await slotsNow(p)).top === s1.top, '撤銷：穿回剛剛那件');
    await tap(p, '#clroom .cl-tbb[aria-label="撤銷上一步"]'); ok((await slotsNow(p)).top === s0.top, '再撤銷：回到一開始的上衣');
    await tap(p, '#clroom .cl-tbb[aria-label="重做"]'); ok((await slotsNow(p)).top === s1.top, '重做：又換成那件');
    await tap(p, '#clroom .cl-tbb[aria-label^="更多"]'); await tap(p, '#clroom .cl-pop button:has-text("全部脫下")');
    ok(Object.keys(await slotsNow(p)).length === 0, '更多 → 全部脫下');
    await tap(p, '#clroom .cl-tbb[aria-label="撤銷上一步"]'); ok((await slotsNow(p)).top === s1.top, '全部脫下也能撤銷');
    // 看全身／上身／下身
    const lbl = () => p.locator('#clroom .cl-tb .cl-tbb').nth(2).textContent();
    const seq = [await lbl()]; for (let i = 0; i < 3; i++) { await tap(p, '#clroom .cl-tb .cl-tbb >> nth=2'); seq.push(await lbl()); }
    ok(seq.join('>') === '全身>上身>下身>全身', '視角可以輪流看 全身 → 上身 → 下身 → 全身', seq.join('>'));
    // 商城：選別的顏色再試穿，身上就是那個顏色，而且可以撤銷
    await tap(p, '.cl-tab:has-text("商城")'); await tap(p, '#vmall button:has-text("星夜開襟衫")');
    await p.evaluate(() => { const e = document.getElementById('pgsc'); if (e) e.scrollTop = 260; }); await wait(p, 200);
    const vn = await p.evaluate(() => { const b = [...document.querySelectorAll('.pgl button')].filter((e) => e.getAttribute('aria-pressed') !== null && /^(?!收藏)/.test(e.getAttribute('aria-label') || '') && e.querySelector('span,i') && e.offsetWidth < 90 && e.offsetWidth > 20); return b.length; });
    await p.evaluate(() => { const row = [...document.querySelectorAll('.pgl div')].find((d) => d.previousElementSibling && d.previousElementSibling.textContent.trim() === '顏色'); if (row) row.querySelectorAll('button')[1].click(); }); await wait(p, 300);
    await tap(p, '.pgl button:text-is("試穿")'); await wait(p, 400);
    const s2 = await slotsNow(p); ok(/@1$/.test(s2.outer || ''), '商城選了第二個顏色再試穿：身上是第二個顏色', JSON.stringify(s2) + ' vars:' + vn);
    ok(/試穿/.test(await toast(p)), '試穿後有一句話回報，並提醒可以撤銷', await toast(p));
    ok(await p.locator('#clroom .cl-try .cl-var').count() >= 2, '更衣間裡直接有「顏色」可以換');
    await tap(p, '#clroom .cl-try .cl-var >> nth=2'); ok(/@2$/.test((await slotsNow(p)).outer || ''), '在更衣間換成第三個顏色');
    await tap(p, '#clroom .cl-try .cl-var >> nth=0'); ok((await slotsNow(p)).outer === s2.outer.split('@')[0], '換回原本的顏色');
    await tap(p, '#clroom .cl-tbb[aria-label="撤銷上一步"]'); await tap(p, '#clroom .cl-tbb[aria-label="撤銷上一步"]'); await tap(p, '#clroom .cl-tbb[aria-label="撤銷上一步"]');
    ok(!(await slotsNow(p)).outer, '撤銷三次：商城那件脫掉了');
    ok(!errs.length, '過程沒有程式錯誤', errs.slice(0, 2).join(' | '));
    await ctx.close();
  }

  // ================= 3. 找衣服 =================
  console.log('\n［3］找衣服：搜尋、篩選、空的時候');
  {
    const { ctx, p } = await open();
    const count = async () => parseInt(await p.locator('#clroom .cl-sh-n').textContent(), 10);
    const n0 = await count();
    await tap(p, '#clroom .cl-ib[aria-label="搜尋和篩選"]');
    await tap(p, '#clroom .cl-fc:has-text("冬天")'); const n1 = await count(); ok(n1 > 0 && n1 < n0, '季節篩選「冬天」：' + n0 + ' 件 → ' + n1 + ' 件');
    await tap(p, '#clroom .cl-fc:has-text("冬天")'); ok((await count()) === n0, '再點一次取消篩選');
    await tap(p, '#clroom .cl-fc:has-text("甜美")'); const n2 = await count(); ok(n2 > 0 && n2 < n0, '風格篩選「甜美」：剩 ' + n2 + ' 件');
    await p.locator('#clroom .cl-q input').fill('不存在的衣服'); await wait(p, 300);
    const emp = p.locator('#clroom .cl-empty'); ok(/找不到/.test(await emp.textContent()), '找不到時有清楚的說明：' + (await emp.textContent()).trim().slice(0, 30));
    const eb = await emp.locator('.cl-mini').boundingBox(); ok(eb && eb.y + eb.height <= 844 && eb.height >= 44, '「清除搜尋和篩選」按鈕看得到、夠大');
    await tap(p, '#clroom .cl-empty .cl-mini'); ok((await count()) === n0, '按下去就回到全部衣服');
    await p.locator('#clroom .cl-q input').fill('藍'); await wait(p, 300); const n3 = await count(); ok(n3 > 0 && n3 < n0, '搜尋「藍」：' + n3 + ' 件');
    await ctx.close();
  }

  // ================= 4. 穿搭存檔：取名字、蓋掉前先問、改名、刪除前先問；舊資料讀得到 =================
  console.log('\n［4］穿搭存檔');
  {
    const now = Date.now();
    const old = { v: 2, items: [{ id: 'a1', name: '舊資料上衣', kind: 'tee', c1: '#3366CC', c2: '#FFFFFF', pat: 'solid', mat: 'cotton', prt: 'none', prtC: '#FFFFFF', sty: ['簡約'], warm: 1, cat: 'top', cc: [], fav: false, wear: 1, last: now, made: now - 9e8, src: 'seed', photo: '' }, { id: 'a2', name: '舊資料長褲', kind: 'pants', c1: '#222222', c2: '#222222', pat: 'solid', mat: 'cotton', prt: 'none', prtC: '#FFFFFF', sty: [], warm: 2, cat: 'bottom', cc: [], fav: true, wear: 3, last: now, made: now - 9e8, src: 'seed', photo: '' }], cats: [], looks: [{ id: 'lo1', name: '舊的一套', slots: { top: 'a1', bottom: 'a2' }, at: now - 86400000 }], today: { top: 'a1' }, log: {}, wish: {}, bought: {}, me: { skin: 1, hair: 'bob', hc: 1 }, designs: [], brand: null, market: {} };
    const { ctx, p, errs } = await open({ ls: { 'warmth.closet2': JSON.stringify(old) } });
    ok((await p.locator('#clroom .cl-grid .cl-itb').count()) === 2 && (await pressed(p, '舊資料上衣')) === 'true', '舊的存檔（沒有新欄位）照樣打得開，今日穿搭還在');
    await tapItem(p, '舊資料長褲');
    await tap(p, '#clroom .cl-save'); await tap(p, '#clroom .cl-pop button:has-text("取名字")');
    ok(await p.locator('#clsvn').isVisible(), '保存 → 可以幫這套取名字');
    ok(/一模一樣/.test(await p.locator('[role="dialog"]').textContent()), '這套已經收藏過時會提醒');
    await p.locator('#clsvn').fill('舊的一套'); await tap(p, '[role="dialog"] button:text-is("收藏")');
    ok(/已經有一套叫「舊的一套」/.test(await p.locator('[role="dialog"]').textContent()) && (await db(p)).looks.length === 1, '同名：先問要不要蓋掉，還沒有動到資料');
    await tap(p, '[role="dialog"] button:has-text("換個名字")'); await p.locator('#clsvn').fill('新的一套'); await tap(p, '[role="dialog"] button:text-is("收藏")'); await wait(p, 600);
    let d = await db(p); ok(d.looks.length === 2 && d.looks[0].name === '新的一套' && d.looks[1].name === '舊的一套' && d.looks[1].slots.top === 'a1', '換個名字就另外存一套，舊的那套原封不動');
    await tapItem(p, '舊資料上衣');   // 脫掉上衣
    await tap(p, '#clroom .cl-save'); await tap(p, '#clroom .cl-pop button:has-text("取名字")'); await p.locator('#clsvn').fill('舊的一套'); await tap(p, '[role="dialog"] button:text-is("收藏")'); await tap(p, '[role="dialog"] button:has-text("蓋掉舊的")'); await wait(p, 600);
    d = await db(p); const ov = d.looks.find((l) => l.name === '舊的一套'); ok(d.looks.length === 2 && ov && !ov.slots.top && ov.slots.bottom === 'a2' && ov.id === 'lo1', '確認後才蓋掉舊的那套');
    await tap(p, '#croot > [role="status"] button:has-text("復原")'); await wait(p, 600); d = await db(p); ok(d.looks.find((l) => l.id === 'lo1').slots.top === 'a1', '蓋掉後按「復原」可以救回來');
    // 改名、刪除
    await tap(p, '#clroom .cl-rail .cl-ri:has-text("造型")'); await tap(p, '#clroom .cl-grab'); await tap(p, '#clroom .cl-inf-t');
    await p.locator('[role="dialog"] input[aria-label^="搭配的名字"]').fill('改過的名字'); await tap(p, '[role="dialog"] button:has-text("改成這個名字")'); await wait(p, 600);
    d = await db(p); ok(d.looks[0].name === '改過的名字', '搭配可以改名');
    await tap(p, '[role="dialog"] button:has-text("刪除這套搭配")'); await wait(p, 300);
    ok((await db(p)).looks.length === 2 && /確定要刪除/.test(await p.locator('[role="dialog"]').textContent()), '刪除前先問一次，還沒真的刪');
    await tap(p, '[role="dialog"] button:has-text("先不要")'); ok((await db(p)).looks.length === 2, '按「先不要」就不刪');
    await tap(p, '[role="dialog"] button:has-text("刪除這套搭配")'); await tap(p, '[role="dialog"] button:has-text("確定刪除")'); await wait(p, 600);
    d = await db(p); ok(d.looks.length === 1 && d.looks[0].id === 'lo1', '按「確定刪除」才刪掉');
    ok(d.v === 2 && d.items.length === 2 && d.items[1].fav === true && d.today.top === 'a1', '舊資料的衣服、收藏、今日穿搭都沒被動到');
    ok(!errs.length, '過程沒有程式錯誤', errs.slice(0, 2).join(' | '));
    await ctx.close();
  }

  // ================= 5. 比一比＋版面（390 和 1280） =================
  for (const [w, h] of [[390, 844], [1280, 800]]) {
    console.log('\n［5］比一比與版面 ' + w + '×' + h);
    const { ctx, p, errs } = await open({ w, h });
    const phone = w < 680;
    const boxes = (sels) => p.evaluate((sels) => { const root = document.getElementById('croot').getBoundingClientRect(); return { root: [root.left, root.top, root.right, root.bottom], els: sels.map((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return cs.visibility === 'hidden' || cs.opacity === '0' ? null : [r.left, r.top, r.right, r.bottom, s]; }).filter(Boolean) }; }, sels);
    // （手機的清單抽屜本來就有一截收在畫面下面，所以抽屜的下緣不算超出）
    const noClash = (B, name) => { const bad = []; B.els.forEach((a, i) => { if (a[0] < B.root[0] - 1 || a[2] > B.root[2] + 1 || a[1] < B.root[1] - 1 || (a[3] > B.root[3] + 1 && !/cl-sheet$/.test(a[4]))) bad.push(a[4] + ' 超出畫面'); B.els.slice(i + 1).forEach((b) => { if (a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1) bad.push(a[4] + ' 壓到 ' + b[4]); }); }); ok(!bad.length, name, bad.slice(0, 4).join('；')); };
    const PANELS = ['#clroom .cl-card', '#clroom .cl-coin', '#clroom .cl-rail', '#clroom .cl-ppl', '#clroom .cl-tb', '#clroom .cl-save', '#clroom .cl-sheet', '.cl-top .cl-tabs', '.cl-top .cl-back'];
    noClash(await boxes(PANELS), '更衣間的面板互相不重疊、不超出畫面');
    ok(await p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth + 1), '整頁沒有左右溢出');
    const small = await p.evaluate(() => { const k = document.getElementById('croot').getBoundingClientRect().width / document.getElementById('croot').offsetWidth; return [...document.querySelectorAll('#clroom .cl-tbb, #clroom .cl-save, #clroom .cl-ri, #clroom .cl-pp, #clroom .cl-dot')].filter((e) => e.offsetWidth && (e.offsetWidth < 44 || e.offsetHeight < 44)).map((e) => (e.getAttribute('aria-label') || e.textContent).trim().slice(0, 8) + ' ' + e.offsetWidth + '×' + e.offsetHeight); });
    ok(!small.length, '工具列、功能欄、人物列、人物圓點的可點範圍都有 44 以上', small.slice(0, 5).join('；'));
    await tap(p, '#clroom .cl-tbb[aria-label^="更多"]');
    noClash(await boxes(['#clroom .cl-pop-l']), '「更多」選單沒有超出畫面');
    const seg = await p.evaluate(() => [...document.querySelectorAll('#clroom .cl-popr .cl-seg > button')].map((b) => { const r = b.getBoundingClientRect(), cx = r.left + r.width / 2, k = r.height / b.offsetHeight; return [document.elementFromPoint(cx, r.top - 5 * k), document.elementFromPoint(cx, r.bottom + 5 * k)].every((t) => t === b || b.contains(t)); }));
    ok(seg.length === 3 && seg.every(Boolean), '房間背景三個選項：上下各多 6 的可點範圍（合計 44）');
    await tap(p, '#clroom .cl-tbb[aria-label^="更多"]');
    // 比一比
    await tapItem(p, '莓果愛心 T'); await tapItem(p, '酒紅格紋裙');
    await tap(p, '#clroom .cl-tbb[aria-label^="比一比"]'); await wait(p, 700);
    const B = await boxes(['#clroom .cl-fig:not(.cl-fig2) .stg', '#clroom .cl-fig2 .stg']);
    ok(B.els.length === 2, '比一比：兩個人物並排');
    noClash(B, '兩個人物不重疊、不超出畫面');
    noClash(await boxes(['#clroom .cl-cmpl > span', '#clroom .cl-tb', '#clroom .cl-save', '#clroom .cl-card']), '比一比的標籤、工具列、名牌不重疊');
    const lab = await p.evaluate(() => { const L = [...document.querySelectorAll('#clroom .cl-cmpl > span')].map((e) => e.getBoundingClientRect()), F = [...document.querySelectorAll('#clroom .cl-fig .stg')].map((e) => e.getBoundingClientRect()); return L.length === 2 && F.length === 2 && L.every((l, i) => l.bottom <= F[i].top + 12 && Math.abs((l.left + l.right) / 2 - (F[i].left + F[i].right) / 2) < 14); });
    ok(lab, '標籤各自在自己那個人物的正上方，沒有蓋到臉');
    ok(/今日穿搭/.test(await p.locator('#clroom .cl-cmpl span').nth(1).textContent()) && /有 2 個地方不一樣/.test(await p.locator('#clroom .cl-cmpa').textContent()), '預設拿「今日穿搭」來比，並說出有幾個地方不一樣');
    if (SHOTS) await p.screenshot({ path: join(SHOTS, 'compare-' + w + '.png') });
    await p.evaluate(() => { const b = [...document.querySelectorAll('#clroom .cl-grid[data-strip="1"] .cl-itb')].find((e) => /放學後/.test(e.textContent)); if (b) b.click(); }); await wait(p, 400);
    ok(/放學後/.test(await p.locator('#clroom .cl-cmpl span').nth(1).textContent()), '可以換一套收藏的搭配來比');
    const before = await slotsNow(p);
    await tap(p, '#clroom .cl-cmpa .cl-pri'); const after = await slotsNow(p);
    ok(after.top === 'i2' && after.hat === 'i16' && (await p.locator('#clroom').getAttribute('data-cmp')) === '0', '「換上右邊這套」：換好並結束比較');
    await tap(p, '#clroom .cl-tbb[aria-label="撤銷上一步"]'); ok(JSON.stringify(await slotsNow(p)) === JSON.stringify(before), '換上後按撤銷可以換回來');
    noClash(await boxes(PANELS), '結束比較後面板回到原位');
    // 存檔視窗的版面
    await tap(p, '#clroom .cl-save'); noClash(await boxes(['#clroom .cl-savew .cl-pop']), '保存選單沒有超出畫面');
    await tap(p, '#clroom .cl-pop button:has-text("取名字")'); await wait(p, 600);
    const dlg = await p.evaluate(() => { const d = document.querySelector('#croot > [role="dialog"]'), r = d.getBoundingClientRect(), root = document.getElementById('croot').getBoundingClientRect(); return [...d.querySelectorAll('button, input')].filter((e) => e.offsetWidth).every((e) => { const b = e.getBoundingClientRect(); return b.left >= r.left - 1 && b.right <= r.right + 1 && b.bottom <= root.bottom + 1; }); });
    ok(dlg, '取名字的視窗：輸入框和按鈕都在畫面裡');
    if (SHOTS) await p.screenshot({ path: join(SHOTS, 'save-' + w + '.png') });
    ok(!errs.length, '過程沒有程式錯誤', errs.slice(0, 2).join(' | '));
    void phone;
    await ctx.close();
  }
} catch (e) {
  fail++; fails.push('檢查中斷：' + (e && e.message ? e.message.split('\n')[0] : e)); console.log('  ✗ 檢查中斷：' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n    ') : e));
} finally {
  await browser.close(); server.close();
}
console.log('\n通過 ' + pass + ' 項，失敗 ' + fail + ' 項');
if (fail) { console.log('沒過的：\n  - ' + fails.join('\n  - ')); console.log('結果：✗ 還有問題'); process.exit(1); }
console.log('結果：✓ 衣櫃更衣間檢查全部通過');
