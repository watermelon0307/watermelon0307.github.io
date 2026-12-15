// 男生髮型 e2e：入境登記（NeonEntry）髮型工作室＋新霓市（NeonCity）捏臉的髮型
// 用法：node tools/neon-test/hair.e2e.mjs [截圖資料夾]
// 自己開一個只服務 repo 根目錄的 http 伺服器（port 0），擋掉所有非 127.0.0.1 的請求；
// 手機尺寸 390×844、deviceScaleFactor 1；每一款都截圖（男、女模特兒＋新霓市縮圖拼貼），請人工看圖確認。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = process.argv[2] || process.env.HAIR_SHOTS || path.join(process.env.TMPDIR || '/tmp', 'neon-hair');
fs.mkdirSync(OUT, { recursive: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/json', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg' };
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((res) => server.listen(0, '127.0.0.1', res));
const BASE = 'http://127.0.0.1:' + server.address().port;

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } };
const savePng = (name, dataUrl) => fs.writeFileSync(path.join(OUT, name), Buffer.from(dataUrl.split(',')[1], 'base64'));

// 從原始檔讀出新霓市的 HAIR 陣列（[代號, 名稱, 後髮 path, 前髮 path]），用來比對畫面上的 path
const HAIR = fs.readFileSync(path.join(ROOT, 'os/NeonCity.dc.html'), 'utf8').split('\n')
  .filter((l) => /^\s*\['[a-z0-9]+', '[^']+', 'M[^']*', 'M[^']*'\],?\s*$/.test(l) && l.indexOf('HAIR') < 0)
  .map((l) => Function('return ' + l.trim().replace(/,$/, ''))());

if (HAIR.length < 22 || HAIR[0][0] !== 'short') { console.log('讀不到新霓市 HAIR 陣列'); process.exit(1); }
const browser = await chromium.launch();
// 任務指定的市民資料（go:1 → 新霓市會自動開新人生）
const CITIZEN_GO = { v: 1, go: 1, name: '測試市民', gk: 'f', age: 22, dist: 'alley', car: 'busker', bg: 'warm', start: 'home' };
// go:0 → 停在標題畫面，才能走「快速建立角色」的捏臉流程
const CITIZEN_TITLE = { v: 1, name: '測試市民', go: 0 };
async function newPage(citizen) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  // 只在第一次載入寫入市民資料；重新整理時保留頁面自己存的狀態
  await ctx.addInitScript((c) => {
    try {
      if (!localStorage.getItem('warmth.neon.citizen')) localStorage.setItem('warmth.neon.citizen', JSON.stringify(c));
    } catch (e) {}
  }, citizen || CITIZEN_TITLE);
  const page = await ctx.newPage();
  await page.route('**/*', (rt) => (rt.request().url().startsWith(BASE) ? rt.continue() : rt.abort()));
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  return { ctx, page, errs };
}

/* ---------------- 入境登記：髮型工作室 ---------------- */
console.log('入境登記 NeonEntry');
{
  const { ctx, page, errs } = await newPage();
  await page.goto(BASE + '/os/NeonEntry.html#debug');
  await page.waitForFunction(() => typeof ATLAS !== 'undefined' && typeof D !== 'undefined' && typeof DATA !== 'undefined' && window.__go, null, { timeout: 30000 });
  await page.waitForTimeout(800);

  const info = await page.evaluate(() => {
    const men = ATLAS.HAIRSTYLES.filter((p) => p.cat === '男生髮型');
    const parts = (p) => ['hairFront', 'hairBack', 'hairSide', 'hairTail'].every((k) => !p.a[k] || p.a[k] === 'none' || p.a[k] === '' ||
      (k === 'hairFront' ? D.HAIR_FRONT : k === 'hairBack' ? D.HAIR_BACK : k === 'hairSide' ? D.HAIR_SIDE : D.HAIR_TAIL)[p.a[k]]);
    return {
      n: men.length,
      ids: new Set(ATLAS.HAIRSTYLES.map((p) => p.id)).size === ATLAS.HAIRSTYLES.length,
      text: men.every((p) => p.name && p.ja && p.en && p.desc && /[一-鿿]/.test(p.desc)),
      parts: men.filter((p) => !parts(p)).map((p) => p.id),
      done: men.every((p) => p.status === 'done'),
      reg: !!(ATLAS.REG || []).find((r) => /男生髮型/.test(r.title))
    };
  });
  ok(info.n >= 16, '男生髮型分類有 ' + info.n + ' 款完整預設（至少 16）');
  ok(info.ids, '髮型預設編號沒有重複');
  ok(info.text, '每一款都有日文名、英文名與一句說明');
  ok(info.parts.length === 0, '每一款用到的前髮／後髮／側髮／馬尾零件都存在' + (info.parts.length ? '：' + info.parts.join('、') : ''));
  ok(info.done && info.reg, '預設都標成 done，圖鑑有登記');

  // 每一款分別套在男、女模特兒上，臉部特寫拼成一張圖
  for (const who of ['m', 'f']) {
    const res = await page.evaluate((who) => {
      const men = ATLAS.HAIRSTYLES.filter((p) => p.cat === '男生髮型');
      const base = () => {
        const a = DATA.clean(Object.assign({}, DATA.DEF, who === 'm'
          ? { frame: 'c', faceShape: 'square', jaw: 1, browType: 'flat', blush: 'none', mouth: 'flat', hair: '#2E2A2E', eyeL: '#5E7FB8' }
          : { frame: 'a', faceShape: 'oval', hair: '#6B4A3A', eyeL: '#4C8FE8' }));
        DATA.applyWear(a, who === 'm' ? { top: 'tee', topC: '#39425E', topC2: '#7FA3E0', bottom: 'slacks', shoes: 'sneaker' } : { top: 'tee', bottom: 'shorts', shoes: 'sneaker' });
        return DATA.clean(a);
      };
      const V = D.VIEWS.face, cols = 4, cw = 192, ch = 192, rows = Math.ceil(men.length / cols);
      const cv = document.createElement('canvas'); cv.width = cols * cw; cv.height = rows * (ch + 18);
      const g = cv.getContext('2d'); g.fillStyle = '#1A1830'; g.fillRect(0, 0, cv.width, cv.height); g.font = '12px sans-serif';
      const bad = [];
      men.forEach((p, i) => {
        const a = base(); for (const k of Object.keys(p.a)) a[k] = JSON.parse(JSON.stringify(p.a[k]));
        let r; try { r = D.render(DATA.clean(a), { view: V, expr: 'calm' }); } catch (e) { bad.push(p.id + ' ' + e.message); return; }
        const tmp = document.createElement('canvas'); tmp.width = r.w; tmp.height = r.h;
        const tg = tmp.getContext('2d'), img = tg.createImageData(r.w, r.h); new Uint32Array(img.data.buffer).set(r.rgba); tg.putImageData(img, 0, 0);
        const x = (i % cols) * cw, y = Math.floor(i / cols) * (ch + 18);
        g.drawImage(tmp, 0, 0, r.w, r.h, x, y + 18, cw, ch);
        g.fillStyle = '#fff'; g.fillText(p.id.slice(4) + ' ' + p.name, x + 4, y + 13);
      });
      return { png: cv.toDataURL('image/png'), bad };
    }, who);
    savePng('entry-' + (who === 'm' ? 'male' : 'female') + '.png', res.png);
    ok(res.bad.length === 0, (who === 'm' ? '男' : '女') + '模特兒 20 款都畫得出來' + (res.bad.length ? '：' + res.bad.join('；') : ''));
  }

  // 介面：髮型工作室的預設清單要有「男生髮型」分類，點一款會套到角色上，重新整理後還在
  // 真實流程要先按「入境」才會存檔（12/14 起沒入境的編輯不寫存檔），這裡用 debug 直接跳到髮型頁，所以先標記已入境
  await page.evaluate(() => { __S.started = true; __S.hairCat = 'preset'; __go('hair'); });
  await page.waitForTimeout(600);
  const heads = await page.evaluate(() => [...document.querySelectorAll('h3.lib-h')].map((e) => e.textContent));
  ok(heads.some((t) => /^男生髮型（\d+ 款）/.test(t)), '髮型工作室預設頁有「男生髮型」分類');
  const clicked = await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => x.offsetParent && x.textContent.trim() === '韓系兩塊式');
    if (!b) return false; b.scrollIntoView({ block: 'center' }); b.click(); return true;
  });
  await page.waitForTimeout(500);
  ok(clicked && (await page.evaluate(() => __S.a.hairFront === 'frMenTwoBlock' && __S.a.hairBack === 'bkMenTwoBlock')), '點「韓系兩塊式」會換上對應的前髮與後髮');
  await page.screenshot({ path: path.join(OUT, 'entry-studio.png') });
  await page.waitForTimeout(1200);
  await page.reload();
  await page.waitForFunction(() => window.__S && window.__S.a, null, { timeout: 30000 });
  await page.waitForTimeout(800);
  ok(await page.evaluate(() => __S.a.hairFront === 'frMenTwoBlock'), '重新整理後髮型還在');
  ok(errs.length === 0, '入境登記沒有頁面錯誤' + (errs.length ? '：' + errs.slice(0, 3).join('；') : ''));
  await ctx.close();
}

/* ---------------- 新霓市：捏臉的髮型 ---------------- */
console.log('新霓市 NeonCity');
{
  const { ctx, page, errs } = await newPage();
  await page.goto(BASE + '/os/NeonCity.dc.html');
  const btn = (txt) => page.evaluate((txt) => {
    const b = [...document.querySelectorAll('button')].find((x) => x.offsetParent && x.textContent.trim() === txt);
    if (!b) return false; b.scrollIntoView({ block: 'center' }); b.click(); return true;
  }, txt);
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some((x) => x.offsetParent && /快速建立角色/.test(x.textContent)), null, { timeout: 30000 });
  ok(await btn('快速建立角色（舊版）'), '標題畫面可以進入捏臉');
  await page.waitForTimeout(500);
  ok(await btn('髮型'), '捏臉有「髮型」分頁');
  await page.waitForTimeout(400);

  const MEN = ['韓系兩塊式', '逗號瀏海', '中分', '七三側分', '寸頭', '刺蝟短髮', '油頭背頭', '鯔魚頭', '男生狼尾', '紋理燙', '半扎小揪揪', '日系碎蓋', '王子中長髮', '視覺系長髮', '低馬尾長髮', '運動短髮'];
  const tiles = async () => page.evaluate(() => [...document.querySelectorAll('button')].filter((x) => x.offsetParent && x.querySelector('svg')).map((x) => x.textContent.trim()));
  const back = await tiles();
  ok(MEN.every((n) => back.includes(n)), '後髮縮圖列出全部 ' + MEN.length + ' 款男生髮型');
  // 拼貼：把多張元素截圖拼成一張圖
  const mosaic = (shots, cw, ch, cols) => page.evaluate(async ({ shots, cw, ch, cols }) => {
    const imgs = await Promise.all(shots.map((s) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.src = 'data:image/png;base64,' + s.b64; })));
    const cv = document.createElement('canvas'); cv.width = cols * cw; cv.height = Math.ceil(imgs.length / cols) * (ch + 16);
    const g = cv.getContext('2d'); g.fillStyle = '#0E1020'; g.fillRect(0, 0, cv.width, cv.height); g.font = '12px sans-serif';
    imgs.forEach((im, i) => {
      const x = (i % cols) * cw, y = Math.floor(i / cols) * (ch + 16), k = Math.min(cw / im.width, ch / im.height);
      g.drawImage(im, x + (cw - im.width * k) / 2, y + 16, im.width * k, im.height * k);
      g.fillStyle = '#fff'; g.fillText(shots[i].n, x + 4, y + 12);
    });
    return cv.toDataURL('image/png');
  }, { shots, cw, ch, cols });
  // 縮圖拼貼：後髮、前髮各一張（每一個縮圖按鈕各截一次）
  const tileShots = async () => {
    const out = [], hs = await page.$$('button');
    for (const b of hs) {
      const t = await b.evaluate((x) => (x.offsetParent && x.querySelector('svg') && x.textContent.trim()) || '');
      if (!t || t.length > 8) continue;
      const bb = await b.boundingBox(); if (!bb || bb.width < 8 || bb.height < 8) continue;
      try { out.push({ n: t, b64: (await b.screenshot({ timeout: 4000 })).toString('base64') }); } catch (e) { console.log('    （略過看不到的縮圖：' + t + '）'); }
    }
    return out;
  };
  const tb = await tileShots();
  ok(tb.length >= 22, '後髮縮圖截到 ' + tb.length + ' 張');
  savePng('city-tiles-back.png', await mosaic(tb, 96, 112, 6));
  ok(await btn('前髮'), '可以切到前髮');
  await page.waitForTimeout(300);
  const front = await tiles();
  ok(MEN.every((n) => front.includes(n)), '前髮縮圖列出全部男生髮型');
  const tf = await tileShots();
  savePng('city-tiles-front.png', await mosaic(tf, 96, 112, 6));

  // 大頭像：每一款前後髮配成一套，各截一張，再拼成一張圖
  const portrait = async () => {
    let best = null, bw = 0;
    for (const sv of await page.$$('svg')) {
      const bb = await sv.boundingBox();
      if (bb && bb.width > bw && (await sv.evaluate((x) => (x.getAttribute('viewBox') || '') === '0 0 200 240'))) { bw = bb.width; best = sv; }
    }
    return best;
  };
  const shots = [];
  for (const n of MEN) {
    await btn('後髮'); await page.waitForTimeout(80); await btn(n);
    await btn('前髮'); await page.waitForTimeout(80); await btn(n);
    await page.waitForTimeout(250);
    const el = await portrait();
    if (!el) { ok(false, '找不到大頭像'); break; }
    await el.scrollIntoViewIfNeeded();
    shots.push({ n, b64: (await el.screenshot()).toString('base64') });
  }
  ok(shots.length === MEN.length, '大頭像 ' + shots.length + ' 款都截到');
  savePng('city-portraits.png', await mosaic(shots, 150, 180, 4));

  // 選一款男生髮型 → 下一步 ×2 → 開始新的人生：存檔要記住索引，畫面上的頭像要用那一款的 path；重新整理後還在
  const PICK = '半扎小揪揪', idx = HAIR.findIndex((h) => h[1] === PICK);
  await btn('後髮'); await page.waitForTimeout(80); await btn(PICK);
  await btn('前髮'); await page.waitForTimeout(80); await btn(PICK);
  for (let i = 0; i < 2; i++) { await page.waitForTimeout(400); ok(await btn('下一步'), '捏臉「下一步」第 ' + (i + 1) + ' 次'); }
  await page.waitForTimeout(400);
  ok(await btn('開始新的人生'), '可以按「開始新的人生」');
  await page.waitForTimeout(3000);
  const av = () => page.evaluate(() => { try { return (JSON.parse(localStorage.getItem('warmth.neon.save') || 'null') || {}).av || null; } catch (e) { return null; } });
  const drawn = () => page.evaluate(([b, f]) => { const ds = [...document.querySelectorAll('svg path')].map((x) => x.getAttribute('d')); return { b: ds.includes(b), f: ds.includes(f) }; }, [HAIR[idx][2], HAIR[idx][3]]);
  let a1 = await av();
  ok(a1 && a1.hb === idx && a1.hf === idx, '開新人生後存檔記住「' + PICK + '」（hb=' + (a1 && a1.hb) + '、hf=' + (a1 && a1.hf) + '，應為 ' + idx + '）');
  let d1 = await drawn();
  ok(d1.b && d1.f, '遊戲畫面的頭像用的是「' + PICK + '」的後髮與前髮');
  await page.screenshot({ path: path.join(OUT, 'city-game.png') });
  await page.reload();
  await page.waitForTimeout(3000);
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.offsetParent && /^繼續/.test(x.textContent.trim())); if (b) b.click(); });
  await page.waitForTimeout(2500);
  a1 = await av(); d1 = await drawn();
  ok(a1 && a1.hb === idx && a1.hf === idx && d1.b && d1.f, '重新整理後髮型還在（存檔與頭像都是「' + PICK + '」）');
  await page.screenshot({ path: path.join(OUT, 'city-game-reload.png') });
  ok(errs.length === 0, '新霓市沒有頁面錯誤' + (errs.length ? '：' + errs.slice(0, 3).join('；') : ''));
  await ctx.close();
}

/* ---------------- 新霓市：任務指定的市民資料（go:1）自動開局 ---------------- */
console.log('新霓市 NeonCity（入境市民自動開局）');
{
  const { ctx, page, errs } = await newPage(CITIZEN_GO);
  await page.goto(BASE + '/os/NeonCity.dc.html');
  // 這個分支還沒有 window.NeonHost，改等存檔出現（新霓市自動開新人生後會寫入 av）
  await page.waitForFunction(() => window.NeonHost || (() => { try { return !!JSON.parse(localStorage.getItem('warmth.neon.save') || 'null').av; } catch (e) { return false; } })(), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  const hb = await page.evaluate(() => { try { return (JSON.parse(localStorage.getItem('warmth.neon.save') || 'null') || {}).av.hb; } catch (e) { return null; } });
  ok(typeof hb === 'number' && hb >= 0 && hb < HAIR.length, '自動開局的角色髮型索引在 HAIR 範圍內（' + hb + '）');
  await page.reload();
  await page.waitForTimeout(2500);
  ok(errs.length === 0, '自動開局與重新整理都沒有頁面錯誤' + (errs.length ? '：' + errs.slice(0, 3).join('；') : ''));
  await ctx.close();
}

/* ---------------- 新霓市：入境登記選的髮型帶進城（nnc.citizen.v1 → av） ---------------- */
console.log('新霓市 NeonCity（入境登記的髮型帶進城）');
for (const [label, a, want] of [
  ['MEN-017 短馬尾', { hairFront: 'frMenSweepBack', hairBack: 'bkMenSleek', hair: '#2A2630' }, { hb: 20, hf: 8, hc: 0 }],
  ['MEN-005 日系碎蓋＋淺金髮', { hairFront: 'frMenJpChop', hairBack: 'bkMenMushroom', hair: '#C8996A' }, { hb: 17, hf: 17, hc: 2 }],
  ['MEN-011 鯔魚頭', { hairFront: 'frMenJpChop', hairBack: 'bkMenMullet', hair: '#2A2630' }, { hb: 13, hf: 13, hc: 0 }]
]) {
  const { ctx, page, errs } = await newPage(CITIZEN_GO);
  await ctx.addInitScript((x) => { try { if (!localStorage.getItem('nnc.citizen.v1')) localStorage.setItem('nnc.citizen.v1', JSON.stringify({ a: x })); } catch (e) {} }, a);
  await page.goto(BASE + '/os/NeonCity.dc.html');
  await page.waitForFunction(() => { try { return !!JSON.parse(localStorage.getItem('warmth.neon.save') || 'null').av; } catch (e) { return false; } }, null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  const av = await page.evaluate(() => (JSON.parse(localStorage.getItem('warmth.neon.save') || 'null') || {}).av || {});
  ok(av.hb === want.hb && av.hf === want.hf && av.hc === want.hc, label + ' 帶進城：後髮 ' + av.hb + '、前髮 ' + av.hf + '、髮色 ' + av.hc + '（應為 ' + want.hb + '/' + want.hf + '/' + want.hc + '）');
  ok(errs.length === 0, label + ' 沒有頁面錯誤' + (errs.length ? '：' + errs.slice(0, 3).join('；') : ''));
  await ctx.close();
}

await browser.close();
server.close();
console.log('截圖：' + OUT);
console.log('結果：通過 ' + pass + '，失敗 ' + fail);
process.exit(fail ? 1 : 0);
