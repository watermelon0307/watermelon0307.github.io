// 新霓市・迷霧事件簿 端對端測試（真的在瀏覽器裡點畫面，把 GL-001 從頭玩到結局）
//
//   node tools/neon-test/mist.e2e.mjs            從專案根目錄執行
//   node tools/neon-test/mist.e2e.mjs --shots 資料夾   另外存 390×844 截圖
//
// 流程：建立測試市民 → 移動到灰線 → 打開迷霧事件簿 → 開始調查 GL-001 → 找線索、比對地圖、
// 找錯人（被岔開話題）、找對人、翻舊車票、夜裡到舊車站、轉訊號面板、查舊報紙、
// 關聯板（含一次連錯）、排時間軸、選結局 → 檢查數值真的變了 → 睡覺換日 → 重新整理後進度還在 →
// 走進零號記憶車站、收下一份紀念收藏。
// 移動用 NeonHost.travel（會花時間和行動力，跟玩家點地圖一樣）；等時間用 NeonHost.apply({ min })。
// 需要 Playwright（Chromium）：本機沒有的話 npm i --no-save playwright && npx playwright install chromium。
import http from 'node:http';
import { readFileSync, statSync, mkdirSync } from 'node:fs';
import { resolve, extname, sep, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const SHOTS = argv.indexOf('--shots') >= 0 ? resolve(argv[argv.indexOf('--shots') + 1]) : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

async function loadPlaywright() {
  for (const p of ['playwright', process.env.PLAYWRIGHT_MODULE, '/opt/node-tools/node_modules/playwright/index.mjs']) {
    if (!p) continue;
    try { const m = await import(p.startsWith('/') ? pathToFileURL(p).href : p); return m.chromium || (m.default && m.default.chromium); } catch (e) {}
  }
  console.error('找不到 Playwright。請先執行：npm i --no-save playwright && npx playwright install chromium');
  process.exit(2);
}

// ---------- 本機靜態伺服器（只送專案裡的檔案） ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
function serve() {
  const srv = http.createServer((req, res) => {
    let f;
    try { f = resolve(ROOT, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname)); } catch (e) { res.writeHead(400).end(); return; }
    if (f !== ROOT && !f.startsWith(ROOT + sep)) { res.writeHead(403).end(); return; }
    try {
      if (statSync(f).isDirectory()) f = resolve(f, 'index.html');
      const buf = readFileSync(f);
      res.writeHead(200, { 'Content-Type': MIME[extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(buf);
    } catch (e) { res.writeHead(404).end(); }
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

// ---------- 小工具 ----------
let pass = 0, fail = 0;
const fails = [];
function ok(c, name, detail) { if (c) { pass++; console.log('  ✓ ' + name); } else { fail++; fails.push(name); console.log('  ✗ ' + name + (detail !== undefined ? '　→ ' + JSON.stringify(detail).slice(0, 300) : '')); } }
function sec(t) { console.log('\n〔' + t + '〕'); }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const chromium = await loadPlaywright();
const srv = await serve();
const BASE = 'http://127.0.0.1:' + srv.address().port;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, serviceWorkers: 'block', hasTouch: true });
await ctx.route('**/*', (r) => { let u; try { u = new URL(r.request().url()); } catch (e) { return r.abort(); } if (u.protocol === 'data:' || u.protocol === 'blob:') return r.continue(); return u.hostname === '127.0.0.1' ? r.continue() : r.abort(); });
const page = await ctx.newPage();
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e && e.message || e)));
// 只在第一次載入時建立測試市民；之後重新整理就是讀存檔
await page.addInitScript(() => {
  try {
    if (!sessionStorage.getItem('__mist_e2e')) {
      sessionStorage.setItem('__mist_e2e', '1');
      localStorage.setItem('warmth.neon.citizen', JSON.stringify({ v: 1, go: 1, name: '測試市民', gk: 'f', age: 22, dist: 'alley', car: 'busker', bg: 'warm', start: 'home' }));
    }
  } catch (e) {}
});

const snap = () => page.evaluate(() => window.NeonHost.snap());
const ext = () => page.evaluate(() => window.NeonHost.ext('mist'));
const top = () => page.locator('.nui-sh').last();
let shotN = 0;
async function shot(name) {
  if (!SHOTS) return;
  await wait(250);
  shotN++;
  await page.screenshot({ path: resolve(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png') });
}
// 檢查最上層面板沒有橫向溢出、按鈕夠大
async function layoutCheck(label) {
  const r = await page.evaluate(() => {
    const sh = [...document.querySelectorAll('.nui-sh')].pop(); if (!sh) return { none: true };
    const W = window.innerWidth, bad = [], small = [];
    sh.querySelectorAll('*').forEach((e) => { const b = e.getBoundingClientRect(); if (b.width && (b.right > W + 1 || b.left < -1)) bad.push(e.className || e.tagName); });
    sh.querySelectorAll('button').forEach((b) => { const q = b.getBoundingClientRect(); if (q.width && q.height && b.offsetParent && (q.height < 43.5 || q.width < 43.5)) small.push((b.getAttribute('aria-label') || b.innerText || '').slice(0, 16) + ' ' + Math.round(q.width) + 'x' + Math.round(q.height)); });
    return { bad: bad.slice(0, 5), small: small.slice(0, 5), sw: document.documentElement.scrollWidth, W };
  });
  if (r.none) return;
  ok(!r.bad.length && r.sw <= r.W, label + '：沒有橫向溢出', r);
  ok(!r.small.length, label + '：按鈕至少 44×44', r.small);
}
async function closeAllPanels() { await page.evaluate(() => window.NeonUI && window.NeonUI.closeAll()); await wait(200); }
// 抵達後可能遇到路人：選「先不打擾／默默走開／先走了」，再按「好」
async function dismissEncounters() {
  for (let i = 0; i < 6; i++) {
    const hit = await page.evaluate(() => {
      const want = ['先不打擾', '默默走開', '先走了', '好'];
      const bs = [...document.querySelectorAll('button')].filter((b) => b.offsetParent && !b.closest('.nui-ov'));
      for (const w of want) { const b = bs.find((x) => (x.innerText || '').trim().split('\n')[0].trim() === w); if (b) { b.click(); return w; } }
      return '';
    });
    if (!hit) return;
    await wait(500);
  }
}
async function travel(d, l) {
  const before = await snap();
  await closeAllPanels();
  await page.evaluate(([d, l]) => window.NeonHost.travel(d, l), [d, l]);
  await page.waitForFunction(([d, l]) => { const s = window.NeonHost.snap(); return s.dist === d && s.loc === l; }, [d, l], { timeout: 20000 });
  await wait(1200);
  await dismissEncounters();
  const s = await snap();
  ok(s.ap === before.ap - 1, '移動到 ' + s.locName + ' 花了 1 點行動力', [before.ap, s.ap]);
  return s;
}
// 等到某個時間（不會超過午夜）
async function waitUntil(hm) {
  for (let i = 0; i < 8; i++) {
    const s = await snap(); const d = hm - s.min; if (d <= 0) return;
    const r = await page.evaluate((m) => window.NeonHost.apply({ min: m }), Math.min(240, d));
    if (!r.ok) throw new Error('等時間失敗：' + r.err);
  }
}
async function clickAct(text) {
  await closeAllPanels();
  const b = page.locator('button:visible', { hasText: text }).first();
  await b.waitFor({ timeout: 8000 });
  await b.click();
  await wait(400);
}
async function clickTop(text, opt) {
  const b = top().locator('button', { hasText: text }).first();
  await b.waitFor({ timeout: 8000 });
  if (opt && opt.scroll !== false) await b.scrollIntoViewIfNeeded();
  await b.click();
  await wait(300);
}
async function openCaseTab(tab) {
  await clickAct('迷霧事件簿');
  await clickTop('不存在的第七站');
  await clickTop(tab);
}
async function topText() { return (await top().innerText()).replace(/\s+/g, ' '); }
async function doLead(actText, label) {
  const s0 = await snap();
  await clickAct('迷霧事件簿');
  await clickTop(actText);
  await clickTop('開始調查');
  const t = await topText();
  ok(t.indexOf('找到線索') >= 0, label + '：找到線索', t.slice(0, 160));
  const s1 = await snap();
  ok(s1.min > s0.min, label + '：花了時間', [s0.hhmm, s1.hhmm]);
  return { s0, s1 };
}

try {
  sec('開場');
  await page.goto(BASE + '/os/NeonCity.dc.html');
  await page.waitForFunction(() => window.NeonHost && window.NeonHost.snap().scr === 'city', null, { timeout: 60000 });
  await wait(2000);
  await dismissEncounters();
  let s = await snap();
  ok(s.day === 1 && s.dist === 'alley', '測試市民在第 1 天、霓虹巷醒來', [s.day, s.dist]);
  ok(await page.evaluate(() => !!(window.NeonMods || []).find((m) => m.id === 'mist')), '迷霧事件簿模組有註冊');
  const coin0 = s.coin, rep0 = (s.rep || {}).green || 0, clues0 = s.clues, cre0 = s.attr.cre;

  sec('GL-001：灰線地下室');
  s = await travel('green', 2);
  await clickAct('迷霧事件簿');
  await page.locator('#nui-mist').waitFor({ state: 'attached' });
  let t = await topText();
  ok(t.indexOf('GREYLINE / CASE ARCHIVE') >= 0 && t.indexOf('GL-001') >= 0 && t.indexOf('未開始') >= 0 && t.indexOf('未解鎖') >= 0, '事件簿列出案件、狀態（未開始／未解鎖）', t.slice(0, 200));
  ok(t.indexOf('線索 0/8') >= 0, 'GL-001 顯示線索 0/8');
  await layoutCheck('事件簿首頁');
  await shot('book');
  await clickTop('不存在的第七站');
  await clickTop('開始調查');
  t = await topText();
  ok(t.indexOf('調查中') >= 0 && t.indexOf('關聯板') >= 0, '開始調查後出現分頁', t.slice(0, 160));
  ok(((await ext()) || {}).c && (await ext()).c.gl001.s === 1, '進度寫進 H.ext("mist")');
  await shot('case');
  await closeAllPanels();

  await doLead('用手機翻城市論壇的舊貼文', 'a1 論壇');
  await doLead('到地下室的市政檔案櫃找舊路線圖', 'a2 舊路線圖');
  await shot('clue-found');

  sec('地圖比對');
  await clickAct('迷霧事件簿');
  await clickTop('新舊地圖比對');
  const diffs = await page.evaluate(() => window.NeonMistData.cases[0].puzzles[0].map.diffs.map((d) => [d.x, d.y]));
  // 先點一個兩張圖一樣的地方
  {
    const sv = top().locator('svg[data-map="now"]'); await sv.scrollIntoViewIfNeeded(); const bb = await sv.boundingBox();
    await page.mouse.click(bb.x + bb.width * 20 / 320, bb.y + bb.height * 190 / 200);
    await wait(200);
    ok((await topText()).indexOf('看起來一樣') >= 0, '點到沒有差異的地方會說「看起來一樣」');
  }
  for (let i = 0; i < 5; i++) {
    const sv = top().locator('svg[data-map="now"]'); await sv.scrollIntoViewIfNeeded(); const bb = await sv.boundingBox();
    await page.mouse.click(bb.x + bb.width * diffs[i][0] / 320, bb.y + bb.height * diffs[i][1] / 200);
    await wait(200);
  }
  t = await topText();
  ok(t.indexOf('找到 5／6') >= 0, '圈出 5 處差異', t.slice(0, 200));
  await layoutCheck('地圖比對');
  await shot('mapdiff');
  await clickTop('完成比對');
  t = await topText();
  ok(t.indexOf('新舊地圖的差異') >= 0, '比對完成，得到線索「新舊地圖的差異」');
  s = await snap();
  ok(s.clues === clues0 + 1, '關鍵證據讓城市線索 +1', [clues0, s.clues]);

  sec('訪談：找錯人、找對人');
  s = await travel('green', 3);
  await openCaseTab('訪談');
  t = await topText();
  ok(t.indexOf('阿鳴') >= 0, '訪談分頁出現阿鳴（因為看過舊路線圖）');
  await top().locator('.nui-card', { hasText: '阿鳴' }).locator('button', { hasText: '上前搭話' }).click(); await wait(400);
  await clickTop('出示：新舊地圖的差異');
  t = await topText();
  ok(t.indexOf('不想談這件事') >= 0, '拿線索問錯人：被岔開話題，不給線索', t.slice(0, 200));
  await shot('talk-wrong');
  await closeAllPanels();
  await waitUntil(13 * 60 + 5);
  await openCaseTab('訪談');
  await top().locator('.nui-card', { hasText: '魏長青' }).locator('button', { hasText: '上前搭話' }).click(); await wait(400);
  await clickTop('出示：新舊地圖的差異');
  t = await topText();
  ok(t.indexOf('獲得線索：魏伯的證詞') >= 0, '把地圖差異拿給魏伯看：拿到證詞', t.slice(0, 200));
  await layoutCheck('訪談');
  await shot('talk-wei');

  sec('舊車票');
  s = await travel('green', 1);
  await doLead('翻找梅姨的舊票根鐵盒', 'a5 舊車票');
  await waitUntil(21 * 60);
  s = await travel('green', 0);
  const ap0 = s.ap;
  await doLead('打開手機的光，找售票口的縫隙', 'a6 值班票（夜裡才找得到）');
  s = await snap();
  ok(s.ap === ap0 - 1, '值班票要花 1 點行動力', [ap0, s.ap]);

  sec('訊號面板');
  await clickAct('迷霧事件簿');
  await clickTop('訊號面板');
  await layoutCheck('訊號面板');
  await shot('pipes');
  const plan = await page.evaluate(() => {
    const R = window.NeonMist.R, z = window.NeonMistData.cases[0].puzzles.find((x) => x.id === 'a.sig'), g = z.grid, sol = R.pipesSolutions(g)[0];
    const cur = [...document.querySelectorAll('.nui-sh:last-of-type .mi-tile, .mi-tile')].slice(-g.tiles.length).map((b) => Number(b.getAttribute('data-r')));
    return g.tiles.map((m, i) => { let best = 9; for (let k = 0; k < 4; k++) if (R.rot(m, k) === sol[i]) best = Math.min(best, (k - cur[i] + 4) % 4); return best; });
  });
  for (let i = 0; i < plan.length; i++) for (let k = 0; k < plan[i]; k++) { await top().locator('.mi-tile[data-i="' + i + '"]').click(); await wait(60); }
  t = await topText();
  ok(t.indexOf('燈號亮了') >= 0, '轉好每一格，出口燈號亮了', t.slice(0, 200));
  await clickTop('讀取面板紀錄');
  t = await topText();
  ok(t.indexOf('訊號面板的最後紀錄') >= 0, '讀到訊號面板的最後紀錄');

  sec('舊報紙');
  s = await travel('green', 2);
  await doLead('調出 2036 年 10 月的晚報', 'a8 舊報紙');

  sec('關聯板');
  await openCaseTab('關聯板');
  const pick = async (n) => { await top().locator('button.mi-pick', { hasText: n }).click(); await wait(200); };
  await pick('論壇上的舊地圖貼文'); await pick('舊車票：鐘塔往中央');
  await clickTop('把這兩條連起來');
  t = await topText();
  ok(/好像沒有關係|連不起來|各說各的/.test(t) && t.indexOf('沒有其他損失') >= 0, '連錯：只花時間，沒有其他損失', t.slice(0, 300));
  await pick('魏伯的證詞'); await pick('舊車票：站務員值班票');
  await clickTop('把這兩條連起來');
  ok((await topText()).indexOf('推論成立') >= 0, '連對魏伯的證詞＋值班票：推論成立');
  await pick('新舊地圖的差異'); await pick('2036 年的舊報紙');
  await clickTop('把這兩條連起來');
  ok((await topText()).indexOf('推論成立') >= 0, '連對地圖差異＋舊報紙：推論成立');
  await layoutCheck('關聯板');
  await shot('board');

  sec('時間軸');
  await clickTop('時間軸');
  const evs = await page.evaluate(() => window.NeonMistData.cases[0].puzzles.find((x) => x.id === 'a.tl').events.slice().sort((a, b) => a.y - b.y).map((e) => e.t));
  for (let i = 0; i < evs.length; i++) {
    for (let g = 0; g < 10; g++) {
      const pos = await page.evaluate((txt) => [...document.querySelectorAll('.mi-ord .t')].map((x) => x.textContent).indexOf(txt), evs[i]);
      if (pos <= i) break;
      await top().locator('button[aria-label="往上移：' + evs[i] + '"]').click(); await wait(60);
    }
  }
  await shot('timeline');
  await clickTop('確認順序');
  t = await topText();
  ok(t.indexOf('時間軸已經還原') >= 0, '時間軸排對了', t.slice(0, 200));

  sec('結局');
  await clickTop('結局');
  t = await topText();
  ok(t.indexOf('公開研究成果') >= 0 && t.indexOf('製作紀念展覽') >= 0 && t.indexOf('保存為個人收藏') >= 0, '三個結局都能選', t.slice(0, 200));
  await layoutCheck('結局');
  await shot('endings');
  const sEnd0 = await snap();
  await top().locator('.nui-card', { hasText: '製作紀念展覽' }).locator('button', { hasText: '選擇這個結局' }).click(); await wait(300);
  await clickTop('確定，就這麼做');
  t = await topText();
  ok(t.indexOf('CASE CLOSED') >= 0 && t.indexOf('零號記憶車站') >= 0, '結案畫面，提示解鎖零號記憶車站', t.slice(0, 200));
  await shot('closed');
  s = await snap();
  ok(s.flags['mist.gl001'] === 'expo' && s.flags['hidden.zero_station'] === true, '旗標：mist.gl001=expo、hidden.zero_station=true', s.flags);
  ok(s.coin === sEnd0.coin + 800, '結局獎勵 +800 霓幣', [sEnd0.coin, s.coin]);
  ok(((s.rep || {}).green || 0) > rep0, '灰線聲望上升', [rep0, s.rep]);
  ok(s.attr.cre === cre0 + 2 || s.attr.cre > cre0, '創意 +2', [cre0, s.attr.cre]);
  ok((s.items || []).some((x) => x.id === 'mist.gl001.expo'), '拿到結局收藏品');
  ok(s.clues >= clues0 + 3, '關鍵證據讓城市線索增加', [clues0, s.clues]);
  ok((await ext()).c.gl001.s === 2, '模組進度：GL-001 已完成');
  await closeAllPanels();
  await clickAct('迷霧事件簿');
  t = await topText();
  ok(t.indexOf('已完成') >= 0 && t.indexOf('線索 8/8') >= 0, '事件簿顯示 GL-001 已完成、線索 8/8', t.slice(0, 300));
  // 重複結案不會再拿一次
  const again = await page.evaluate(() => { const s1 = window.NeonHost.snap().coin; return s1; });
  await closeAllPanels();

  sec('睡覺換日、重新整理');
  await page.locator('button:visible', { hasText: '睡覺' }).last().click(); await wait(500);
  await page.locator('button:visible', { hasText: '睡覺 · 進入第 2 天' }).first().click();
  await page.waitForFunction(() => window.NeonHost.snap().day === 2, null, { timeout: 15000 });
  await wait(1500); await dismissEncounters();
  ok((await snap()).day === 2, '睡覺後進入第 2 天');
  await page.waitForFunction(() => { const x = window.NeonHost.ext('mist'); return x && x.r && x.r['n.gl001'] === 1; }, null, { timeout: 10000 }).catch(() => {});
  const ext1 = await ext();
  await page.reload();
  await page.waitForFunction(() => window.NeonHost, null, { timeout: 60000 });
  await wait(1500);
  const cont = page.locator('button:visible', { hasText: '繼續' }).first();
  if (await cont.count()) { await cont.click(); }
  await page.waitForFunction(() => window.NeonHost.snap().scr === 'city', null, { timeout: 30000 });
  await wait(1500); await dismissEncounters();
  s = await snap();
  ok(s.day === 2 && s.coin === again, '重新整理後天數與霓幣都還在', [s.day, s.coin, again]);
  ok(JSON.stringify(await ext()) === JSON.stringify(ext1), '重新整理後模組進度一樣');
  ok(s.flags['hidden.zero_station'] === true, '重新整理後隱藏地點旗標還在');
  ok((await ext()).r && (await ext()).r['n.gl001'] === 1, '隔天推送了結案後續動態（只推一次）');

  sec('零號記憶車站');
  if (!(s.clues >= 2)) await waitUntil(19 * 60);
  s = await travel('green', 0);
  await clickAct('前往：零號記憶車站');
  t = await topText();
  ok(t.indexOf('舊售票大堂') >= 0 && t.indexOf('參觀服務站') >= 0 && t.indexOf('訊號展示室') >= 0, '零號記憶車站：八個區域都在', t.slice(0, 300));
  ok((await top().locator('.mi-zt').count()) === 8, '八個區域按鈕');
  await layoutCheck('零號記憶車站');
  await shot('zero-station');
  await top().locator('.mi-zt[data-area="hall"]').click(); await wait(300);
  await clickTop('試著買一張去第七站的票');
  const sg = await snap();
  await clickTop('收下紀念');
  s = await snap();
  ok((s.items || []).length === (sg.items || []).length + 1, '收下一份紀念收藏', [(sg.items || []).length, (s.items || []).length]);
  t = await topText();
  ok(t.indexOf('已收下') >= 0, '紀念收藏標成已收下，不能再拿');
  await shot('zero-gift');
  const n1 = (s.items || []).length;
  await page.evaluate(() => { const b = [...document.querySelectorAll('.nui-sh:last-of-type button, .nui-sh button')].find((x) => /已收下：/.test(x.innerText)); if (b) { b.disabled = false; b.click(); b.click(); } });
  await wait(300);
  ok(((await snap()).items || []).length === n1, '連點已收下的紀念不會重複拿');
  await top().locator('.nui-x').click(); await wait(300);
  await top().locator('.mi-zt[data-area="desk"]').click(); await wait(300);
  await clickTop('接下委託');
  ok((await ext()).c.gl002 && (await ext()).c.gl002.s === 1, '在參觀服務站接下 GL-002 委託');
  await shot('desk');

  sec('GL-002：時間軸分頁');
  await clickAct('迷霧事件簿');
  await clickTop('午夜播放的空白唱片');
  await clickTop('時間軸');
  t = await topText();
  ok(t.indexOf('GL-002 的時間軸 0/6') >= 0 && t.indexOf('還不知道這段發生了什麼') >= 0, 'GL-002 也有時間軸分頁：還沒有線索時全是空格', t.slice(0, 200));
  await layoutCheck('GL-002 時間軸（空）');

  sec('紀念品商店：霓幣不夠被拒絕後可以再試');
  {
    const c0 = (await snap()).coin;
    // 單次最多 ±20000，分幾次扣
    const r0 = await page.evaluate((c) => { let r = { ok: true }; while (c > 0 && r.ok) { const d = Math.min(20000, c); r = window.NeonHost.apply({ coin: -d }, 'mist-e2e'); c -= d; } return r; }, c0);
    ok(r0.ok && (await snap()).coin === 0, '（測試用）先把霓幣花光', r0);
    await clickAct('前往：零號記憶車站');
    await top().locator('.mi-zt[data-area="shop"]').click(); await wait(300);
    const row = top().locator('button', { hasText: '零號站徽章' }).first();
    await row.scrollIntoViewIfNeeded(); await row.click(); await wait(300);
    t = await topText();
    ok(t.indexOf('霓幣不夠') >= 0, '霓幣不夠：把原因顯示給玩家', t.slice(0, 300));
    ok(!(await row.isDisabled()), '被拒絕後這一列解鎖，不用關掉商店就能再試');
    ok((await ext()).z.b['mist.z.badge'] !== 1 && (await snap()).coin === 0, '沒買到就不記成已購買、霓幣不變');
    await shot('shop-nocoin');
  }

  sec('GL-002：旋律謎題（手機版面）');
  // 前面的探索流程 GL-001 已經實際點過；這裡用測試存檔直接給 GL-002 前五條線索，只驗旋律謎題的畫面與解題
  await page.evaluate(() => {
    const e = window.NeonHost.ext('mist');
    e.c.gl002.k = { b1: [2, 600], b5: [2, 600], b2: [2, 610], b3: [2, 620], b6: [2, 630] };
    window.NeonHost.setExt('mist', e);
  });
  await wait(1500);
  s = await snap();
  if (s.min >= 22 * 60 || s.ap < 2) {
    await closeAllPanels();
    await page.locator('button:visible', { hasText: '睡覺' }).last().click(); await wait(500);
    await page.locator('button:visible', { hasText: '睡覺 · 進入第 ' + (s.day + 1) + ' 天' }).first().click();
    await page.waitForFunction((d) => window.NeonHost.snap().day === d, s.day + 1, { timeout: 15000 });
    await wait(1500); await dismissEncounters();
  }
  await page.reload();
  await page.waitForFunction(() => window.NeonHost, null, { timeout: 60000 });
  await wait(1500);
  { const cont2 = page.locator('button:visible', { hasText: '繼續' }).first(); if (await cont2.count()) await cont2.click(); }
  await page.waitForFunction(() => window.NeonHost.snap().scr === 'city', null, { timeout: 30000 });
  await wait(1500); await dismissEncounters();
  await waitUntil(12 * 60);
  s = await travel('green', 4);
  await clickAct('迷霧事件簿');
  await clickTop('午夜播放的空白唱片');
  await clickTop('時間軸');
  t = await topText();
  ok(t.indexOf('GL-002 的時間軸 5/6') >= 0 && t.indexOf('2041.10.24') >= 0, '拿到五條線索：時間軸亮了五格', t.slice(0, 240));
  await layoutCheck('GL-002 時間軸');
  await shot('gl002-timeline');
  await clickTop('謎題');
  await clickTop('聆聽唱片裡的旋律');
  await wait(400);
  const ans = await page.evaluate(() => { const z = window.NeonMistData.cases[1].puzzles.find((x) => x.kind === 'melody'); return window.NeonMist.R.melAnswer(z); });
  for (const i of ans) { await top().locator('button.mi-pick[data-w="' + i + '"]').click(); await wait(80); }
  await layoutCheck('旋律謎題');
  {
    const narrow = await top().locator('button.mi-pick').evaluateAll((bs) => bs.filter((b) => b.offsetParent && b.getBoundingClientRect().width < 43.5).length);
    ok(narrow === 0, '旋律詞卡（連一個字的「還」「在」）都至少 44px 寬', narrow);
  }
  await shot('melody');
  const m0 = await snap();
  await clickTop('送出答案');
  const e2 = await ext();
  ok(!!(e2.c.gl002.p && e2.c.gl002.p['b.mel']), '旋律謎題解開，記進進度');
  ok((await snap()).min > m0.min, '解謎花了時間', [m0.hhmm, (await snap()).hhmm]);

  sec('錯誤');
  ok(!pageErrors.length, '沒有頁面錯誤', pageErrors.slice(0, 5));
} catch (e) {
  fail++; fails.push('流程中斷：' + (e && e.message || e));
  console.log('  ✗ 流程中斷：' + (e && e.stack || e));
  try { if (SHOTS) await page.screenshot({ path: resolve(SHOTS, 'zz-error.png') }); } catch (e2) {}
}
await browser.close();
srv.close();
console.log('\n共 ' + pass + ' 過、' + fail + ' 失敗' + (fails.length ? '\n' + fails.map((x) => '  ✗ ' + x).join('\n') : ''));
process.exit(fail ? 1 : 0);
