// 新霓市・地鐵＋城市導航（os/neon/transit.js）瀏覽器端到端測試
// 用法（在 repo 根目錄）：node tools/neon-test/transit.e2e.mjs
// 真的點：城市選單→城市導航（行政區切換、打字搜尋、營業狀態、收藏、最近去過）、地點頁的走路／地鐵比較、確認搭車（扣車資、行動力、時間）、
//         車站的「地鐵站」行動、買一日票與月票（連點只扣一次）、霓幣不夠、行動力用完、末班車、隱藏地點不洩漏名字、車廂小事件、
//         重新整理後月票／收藏／紀錄都在、月票到期、壞掉的舊資料、1280×800 桌機版面。
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = (process.env.NEON_SHOTS || path.join(process.env.TMPDIR || '/tmp', 'neon-transit')).replace(/\/?$/, '/');
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]); const f = path.join(ROOT, u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${srv.address().port}`;

let pass = 0, fail = 0;
const errors = [];
function ok(cond, msg, extra) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg + (extra !== undefined ? '（' + JSON.stringify(extra) + '）' : '')); } }
function eq(a, b, msg) { const A = JSON.stringify(a), B = JSON.stringify(b); ok(A === B, msg + (A === B ? '' : `（實際 ${A}，應該 ${B}）`)); }
const section = (t) => console.log('\n〔' + t + '〕');

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
await ctx.route('**/*', (rt) => { const u = new URL(rt.request().url()); return u.hostname === '127.0.0.1' ? rt.continue() : rt.abort(); });
await ctx.addInitScript(() => {
  if (!sessionStorage.getItem('ntr-e2e')) {
    sessionStorage.setItem('ntr-e2e', '1');
    localStorage.setItem('warmth.neon.citizen', JSON.stringify({ v: 1, go: 1, name: '測試市民', gk: 'f', age: 22, dist: 'alley', car: 'busker', bg: 'warm', start: 'home' }));
  }
  // 測試用：模擬「過了好幾天」或「舊存檔的模組資料是壞的」——在新霓市載入前改存檔（只有測試腳本會這樣做，模組本身不碰存檔）
  const pt = sessionStorage.getItem('ntr-e2e-patch');
  if (pt) {
    sessionStorage.removeItem('ntr-e2e-patch');
    try { const sv = JSON.parse(localStorage.getItem('warmth.neon.save')), p = JSON.parse(pt); if (p.ext) { sv.ext = Object.assign({}, sv.ext, p.ext); delete p.ext; } Object.assign(sv, p); localStorage.setItem('warmth.neon.save', JSON.stringify(sv)); } catch (e) {}
  }
});
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));

const wait = (ms) => page.waitForTimeout(ms);
const snap = () => page.evaluate(() => NeonHost.snap());
const ext = () => page.evaluate(() => NeonTransit.ext());
const shot = async (n) => { await wait(350); await page.screenshot({ path: OUT + n + '.png' }); };
const top = () => page.locator('.nui-ov').last();
const topName = () => page.evaluate(() => { const o = [...document.querySelectorAll('.nui-ov .nui-sh')].pop(); return o ? o.getAttribute('data-ntr') : null; });
const topText = () => top().innerText();
// 這個測試只看地鐵與導航：別的模組的隨機事件（門鈴、日常事件…）先關掉，免得半路跳出來
async function quiet() { await page.evaluate(() => { (window.NeonMods || []).forEach((m) => { if (m.id === 'transit' || m._q) return; m._q = 1; const o = m.on; m.on = function (t) { if (t === 'tick' || t === 'arrive' || t === 'act') return false; return o ? o.apply(m, arguments) : false; }; }); }); }
async function ready() {
  await page.waitForFunction(() => window.NeonHost && window.NeonTransit && window.NeonUI && NeonHost.snap().scr === 'city', null, { timeout: 30000 });
  await quiet(); await wait(1800);
}
async function reload(patch) {
  await wait(900);
  if (patch) await page.evaluate((p) => sessionStorage.setItem('ntr-e2e-patch', JSON.stringify(p)), patch);
  await page.reload();
  await page.waitForFunction(() => window.NeonHost, null, { timeout: 30000 }); await wait(800);
  await page.getByText('繼續', { exact: false }).last().click();
  await ready();
}
async function closeAll() { await page.evaluate(() => window.NeonUI && window.NeonUI.closeAll()); await wait(250); }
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
// 故事面板上的行動按鈕（模組入口）；找不到回傳 false
async function act(name, must = true) {
  const W = page.viewportSize();
  // 行動列可以左右捲：先把要按的那顆捲進畫面
  await page.evaluate((n) => { const L = [...document.querySelectorAll('span')].filter((e) => !e.children.length && e.textContent.trim() === n); L.forEach((e) => e.scrollIntoView({ inline: 'center', block: 'nearest' })); }, name);
  await wait(250);
  const box = await page.evaluate(([n, w, h]) => {
    const L = [...document.querySelectorAll('span')].filter((e) => !e.children.length && e.textContent.trim() === n).map((e) => {
      let a = e, p = false; while (a && a !== document.body) { if (getComputedStyle(a).cursor === 'pointer') { p = true; break; } a = a.parentElement; }
      const r = e.getBoundingClientRect(); return p && r.y > 0 && r.y < h && r.x >= 0 && r.x < w ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
    }).filter(Boolean).sort((a, b) => b.y - a.y);
    return L[0] || null;
  }, [name, W.width, W.height]);
  if (!box) { if (must) throw new Error('找不到行動：' + name); return false; }
  await page.mouse.click(box.x, box.y); await wait(450); return true;
}
async function chip(text) { await top().locator('.nui-chip', { hasText: text }).first().click(); await wait(250); }
async function row(text) { await top().locator('button.nui-row', { hasText: text }).first().click(); await wait(350); }
const mcard = (mode) => top().locator(`[data-mode="${mode}"]`);
async function openNav() { await closeAll(); await act('城市選單'); await row('城市導航'); }
async function openPlace(d, name) { await closeAll(); await page.evaluate(([dd, n]) => { const D = NeonHost.dists().find((x) => x.k === dd); NeonTransit.open.place(dd, D.locs.findIndex((L) => L.n === n)); }, [d, name]); await wait(350); }
async function setMin(target) { for (let i = 0; i < 8; i++) { const s = await snap(); if (target <= s.min) return; await page.evaluate((m) => NeonHost.apply({ min: m }, 'test'), Math.min(240, target - s.min)); await wait(120); } }
async function arrived(d) { await page.waitForFunction((dd) => { const s = NeonHost.snap(); return s.dist === dd; }, d, { timeout: 12000 }); await wait(1500); }
async function layout(label) {
  const r = await page.evaluate(() => {
    const sh = [...document.querySelectorAll('.nui-ov .nui-sh')].pop(); if (!sh) return { none: 1 };
    const W = window.innerWidth, bad = [], small = [], R = sh.getBoundingClientRect();
    sh.querySelectorAll('*').forEach((e) => { const b = e.getBoundingClientRect(); if (b.width && (b.right > R.right + 1 || b.left < R.left - 1)) bad.push((e.className || e.tagName) + ''); });
    sh.querySelectorAll('button, input').forEach((b) => { const q = b.getBoundingClientRect(); if (q.width && q.height && (q.height < 43.5 || q.width < 43.5)) small.push((b.getAttribute('aria-label') || b.innerText || '').slice(0, 16) + ' ' + Math.round(q.width) + 'x' + Math.round(q.height)); });
    return { bad: bad.slice(0, 5), small: small.slice(0, 5), sw: document.documentElement.scrollWidth, W, inside: R.left >= 0 && R.right <= W + 1 };
  });
  ok(!r.none && !r.bad.length && r.sw <= r.W && r.inside, label + '：沒有溢出', r);
  ok(!r.none && !r.small.length, label + '：按鈕與輸入框至少 44px 高', r.small);
}

try {
  section('進入新霓市');
  await page.goto(BASE + '/os/NeonCity.dc.html');
  await ready();
  let s = await snap();
  eq([s.atHome, s.dist, s.min, s.day], [true, 'alley', 480, 1], '新生活：第 1 天早上 8 點在舊巷的家');
  ok(!(await act('地鐵站', false)), '在家裡：行動列沒有「地鐵站」（不在車站）');
  await closeAll();

  section('城市選單 → 城市導航');
  await act('城市選單');
  const menuText = await topText();
  ok(/城市導航/.test(menuText) && /地鐵/.test(menuText), '城市選單裡有「城市導航」和「地鐵」');
  await shot('01-city-menu');
  await row('城市導航');
  eq(await topName(), 'nav', '打開城市導航');
  eq(await page.locator('.nui-ov').count(), 1, '城市選單收起來了，只剩導航一層');
  eq(await top().locator('.nui-chips').nth(1).locator('.nui-chip').count(), 6, '行政區膠囊六個');
  eq(await top().locator('[data-dist]').getAttribute('data-dist'), 'alley', '預設看自己所在的舊巷');
  let t = await topText();
  ok(/舊巷市集區/.test(t) && /繁華度 B/.test(t) && /× 0\.85/.test(t) && /生活、打工、校園/.test(t), '舊巷：繁華度 B、物價 ×0.85、核心玩法');
  eq(await top().locator('[data-loc]').count(), 8, '舊巷 7 個地點＋我的家');
  ok(/以現場為準/.test(t), '寫明營業時間只是參考、以現場為準');
  ok(/舊巷夜市（夜市口站）/.test(t), '車站所在的地點標出站名');
  eq(await top().locator('[data-loc="alley:舊巷夜市"]').getAttribute('data-open'), 'false', '08:00 夜市還沒開');
  ok(/休息中，17:00 開/.test(await top().locator('[data-loc="alley:舊巷夜市"]').innerText()), '休息中會寫幾點開');
  eq(await top().locator('[data-loc="alley:薄荷咖啡館"]').getAttribute('data-open'), 'true', '08:00 咖啡館營業中');
  ok(/你在這裡/.test(await top().locator('[data-loc="alley:我的家"]').innerText()), '目前的位置標「你在這裡」');
  // 今日提示只來自別的模組公開的旗標（例如劇情模組在節慶期間設的 story.fest）；沒有旗標就一則都不顯示
  const wantTips = await page.evaluate(() => NeonTransit.R.tips(NeonHost.snap(), window.NeonStory && NeonStory.FEST));
  eq(await top().locator('.nui-bd > .ntr-tip').count(), wantTips.length, '今日提示的則數＝旗標算出來的則數（' + wantTips.length + ' 則，沒有旗標就不顯示）');
  if (wantTips.length) ok((await topText()).includes(wantTips[0].t), '提示的內容來自旗標：' + wantTips[0].t.slice(0, 18) + '…');
  await layout('導航（手機）');
  await shot('02-nav-alley');
  await chip('霓虹中心');
  t = await topText();
  ok(/霓虹中心區/.test(t) && /繁華度 S/.test(t) && /× 1\.80/.test(t) && /金融、企業、商業/.test(t), '切到霓虹中心：S、×1.80');
  ok(/走路過去約 90 分/.test(t), '行政區卡寫出走路過去要多久');
  ok(/？？？/.test(t) && !/頂樓天台/.test(t), '白天：隱藏地點顯示「？？？」，不洩漏名字');
  await shot('03-nav-core');
  for (const [k, re] of [['星港', /繁華度 S[\s\S]*× 1\.50/], ['瀾核', /繁華度 A[\s\S]*× 1\.35/], ['灰線', /繁華度 C[\s\S]*× 0\.65/], ['海堤', /繁華度 A[\s\S]*× 1\.25/]]) { await chip(k); ok(re.test(await topText()), k + '：繁華度與物價倍率'); }

  section('搜尋（用鍵盤打字）');
  const inp = top().locator('input.ntr-in');
  eq([await inp.getAttribute('type'), await inp.evaluate((e) => getComputedStyle(e).fontSize)], ['search', '16px'], '搜尋框是手機鍵盤能用的輸入框，字 16px（iPhone 不會自動放大）');
  await inp.click(); await page.keyboard.type('咖啡', { delay: 40 });
  await wait(250);
  eq(await top().locator('[data-loc]').count(), 3, '搜「咖啡」：三家');
  ok(await inp.evaluate((e) => document.activeElement === e), '打字時輸入框不會失去焦點');
  ok(/全城搜尋「咖啡」：3 個地點/.test(await topText()), '寫出搜尋結果的數量');
  await shot('04-search');
  await inp.fill('學習'); await wait(200);
  eq(await top().locator('[data-loc]').count(), 3, '搜類型「學習」：三個');
  await inp.fill('天台'); await wait(200);
  eq(await top().locator('[data-loc]').count(), 0, '白天搜「天台」：找不到');
  ok(/找不到/.test(await topText()), '找不到時有說明');
  await inp.fill('舊車站'); await wait(200);
  eq(await top().locator('[data-loc]').count(), 0, '白天搜「舊車站」：找不到');
  await inp.fill('浪花市集站'); await wait(200);
  eq(await top().locator('[data-loc]').count(), 1, '搜站名：找到車站所在的地點');
  await inp.fill(''); await wait(200);
  ok(await top().locator('[data-dist]').count() === 1, '清空搜尋：回到行政區清單');
  const leak = await page.evaluate(() => [...document.querySelectorAll('.nui-ov')].map((o) => o.innerHTML).join(''));
  ok(!/頂樓天台|天穹觀測站|藝人休息室|灰線舊車站|鏡像迷宮/.test(leak), '白天：導航畫面裡（包含看不到的屬性）都沒有隱藏地點的名字');

  section('地點頁：營業時間、收藏、走路與地鐵比較');
  await chip('霓虹中心');
  await row('霓虹國際百貨');
  eq(await topName(), 'place', '打開地點頁');
  t = await topText();
  ok(/10:00–22:00/.test(t) && /休息中，10:00 開/.test(t) && /虹光廣場站（就在這裡）/.test(t), '百貨：營業時間、現在休息中、車站就在這裡');
  ok(/以現場為準/.test(t), '地點頁也寫「以現場為準」');
  eq([await mcard('walk').getAttribute('data-best'), await mcard('metro').getAttribute('data-best')], ['false', 'true'], '跨區：地鐵標「比較快」');
  ok(/約 90 分 · 免費/.test(await mcard('walk').innerText()), '走路 90 分、免費');
  const total1 = Number(await mcard('metro').getAttribute('data-total')), pay1 = Number(await mcard('metro').getAttribute('data-pay'));
  eq([total1, pay1], [29, 8], '地鐵：走到車站 20＋等 4 分（08:24 那班）＋行車 5＝29 分；新市民八折 8 NC');
  t = await mcard('metro').innerText();
  ok(/走到夜市口站（約 20 分）/.test(t) && /搭 1 號虹光線（往劇院前站），坐 1 站/.test(t) && /到虹光廣場站/.test(t), '路線一步一步列出來');
  ok(/新市民首週八折，原價 10/.test(t) && /省 61 分/.test(t), '寫出折扣條件與省多少時間');
  await layout('地點頁（手機）');
  await shot('05-place-compare');
  await top().locator('button.nui-b', { hasText: '加入收藏' }).click(); await wait(250);
  eq((await ext()).fav, ['core:霓虹國際百貨'], '加入收藏');
  ok(/已收藏/.test(await topText()), '按鈕變成「已收藏」');
  await top().locator('button.nui-b', { hasText: '已收藏' }).click(); await wait(250);
  eq((await ext()).fav, [], '再按一次移除');
  await top().locator('button.nui-b', { hasText: '加入收藏' }).click(); await wait(250);

  section('霓幣不夠：不能搭車、不會扣錢');
  s = await snap();
  const coin0 = s.coin;
  await page.evaluate((v) => { let left = v; while (left > 0) { const d = Math.min(20000, left); NeonHost.apply({ coin: -d }, 'test'); left -= d; } }, coin0 - 3);
  await openPlace('core', '霓虹國際百貨');
  eq(await mcard('metro').getAttribute('data-ok'), 'false', '只剩 3 NC：「確認搭車」變灰');
  ok(/霓幣不夠（車資 8 NC）/.test(await mcard('metro').innerText()), '寫出原因：霓幣不夠');
  ok(await mcard('walk').locator('button.nui-row[disabled]').count() === 0, '走路不用錢，還是可以走');
  await shot('06-no-coin');
  const forced = await page.evaluate(() => { const b = document.querySelector('.nui-ov:last-of-type [data-mode="metro"] .nui-acts button'); b.disabled = false; b.click(); return NeonHost.snap(); });
  await wait(400);
  eq([forced.coin, forced.dist, forced.ap], [3, 'alley', s.ap], '就算硬按下去也不會出發、不扣錢、不花行動力');
  ok(/霓幣不夠/.test(await topText()) && /沒有扣錢/.test(await topText()), '硬按：畫面說明霓幣不夠、沒有扣錢');
  await page.evaluate((v) => NeonHost.apply({ coin: v }, 'test'), 2000 - 3);

  section('確認搭車：H.travel 成功才扣車資');
  await openPlace('core', '霓虹國際百貨');
  s = await snap();
  await page.evaluate(() => { const b = document.querySelector('.nui-ov:last-of-type [data-mode="metro"] .nui-acts button'); b.click(); b.click(); b.click(); });
  await wait(200);
  eq(await page.locator('.nui-ov').count(), 0, '出發後導航自動收起來');
  await shot('07-riding');
  await arrived('core'); await dismissEncounters();
  let s2 = await snap();
  eq([s2.dist, s2.locName, s2.min - s.min, s.ap - s2.ap, s.coin - s2.coin], ['core', '霓虹國際百貨', 29, 1, 8], '到了百貨：花 29 分、行動力 1、車資 8 NC（連點三下也只扣一次）');
  let x = await ext();
  eq([x.rides.length, x.rides[0].a, x.rides[0].b, x.rides[0].m, x.rides[0].f, x.rides[0].k, x.n], [1, 'alley', 'core', 29, 8, 'new', 1], '記了一筆乘車紀錄');
  eq(x.recent.slice(0, 2), ['core:霓虹國際百貨', 'alley:我的家'], '最近去過：百貨、我的家');

  section('車站的「地鐵站」行動');
  await closeAll(); await dismissEncounters();
  ok(await act('地鐵站', false), '在百貨（虹光廣場站）：行動列有「地鐵站」');
  eq(await topName(), 'metro', '打開地鐵站');
  eq(await top().locator('.nui-sh').getAttribute('data-station'), 'core', '認得這裡是虹光廣場站');
  t = await topText();
  ok(/虹光廣場站/.test(t) && /尖峰時段，6 分一班/.test(t) && /營運 06:00–24:00/.test(t), '站名、時段與班距、營運時間');
  ok(/虹光線 往劇院前站：08:29（馬上開）/.test(t) && /瀾脈線 往大學城站/.test(t), '列出這一站每個方向的下一班');
  eq(await top().locator('[data-to]').count(), 5, '可以去另外五站');
  ok(/浪花市集站[\s\S]*轉乘 1 次 · 2 站/.test(t), '去海堤要轉乘一次');
  ok(/坐 1 站 10 NC，每多一站加 6 NC，最多 30 NC/.test(t) && /新市民/.test(t), '票價規則與新市民折扣寫清楚');
  ok(/虹光線：夜市口 — 虹光廣場 — 劇院前/.test(t) && /潮聲線：夜市口 — 電台街 — 浪花市集 — 劇院前/.test(t), '三條路線的文字路線圖');
  await layout('地鐵站（手機）');
  await shot('08-station');
  await top().locator('.nui-bd').evaluate((e) => { e.scrollTop = e.scrollHeight; }); await shot('09-station-lines');

  section('買一日票（連點只扣一次）');
  s = await snap();
  await page.evaluate(() => { const b = [...document.querySelectorAll('.nui-ov:last-of-type [data-pass] button.nui-row')].find((e) => /買一日票/.test(e.innerText)); b.click(); b.click(); });
  await wait(350);
  s2 = await snap(); x = await ext();
  eq([s.coin - s2.coin, x.pass], [50, { k: 'day', from: 1, until: 1 }], '一日票 50 NC，只扣一次');
  eq(await top().locator('[data-pass]').getAttribute('data-pass'), 'day', '票卡顯示一日票');
  ok(await top().locator('[data-pass] button.nui-row[disabled]', { hasText: '買一日票' }).count() === 1 && /今天已經有一日票了/.test(await top().locator('[data-pass]').innerText()), '買過之後變灰並寫原因');
  ok(/免付車資/.test(await top().locator('[data-to="sea"]').innerText()), '有票之後目的地顯示免付車資');
  await shot('10-day-pass');

  section('用一日票轉乘到海堤');
  await top().locator('[data-to="sea"]').click(); await wait(350);
  eq(await topName(), 'place', '選一站 → 先看路線');
  t = await mcard('metro').innerText();
  ok(/轉乘 1 次/.test(t) && /轉乘（走 3 分、等 \d+ 分）/.test(t) && /用一日票/.test(t), '顯示轉乘、轉乘時間、用一日票');
  const total2 = Number(await mcard('metro').getAttribute('data-total'));
  await shot('11-transfer');
  s = await snap();
  await mcard('metro').locator('.nui-acts button').click();
  const willEvent = await page.evaluate(() => { const x = NeonTransit.ext(); return NeonTransit.R.eventRoll(x, NeonHost.snap().day) ? NeonTransit.R.eventPick(x, NeonHost.snap().day).id : ''; });
  await arrived('sea'); await dismissEncounters();
  s2 = await snap(); x = await ext();
  // 這一趟（第 1 天第 2 次搭車）照規則會遇到一則車廂小事件：抵達後自己跳出來
  eq([willEvent, await page.locator('[data-ntr="event"]').count()], ['umbrella', 1], '抵達後跳出車廂小事件「忘在車上的傘」');
  t = await topText();
  ok(/摺疊傘/.test(t) && /跳過這則/.test(t) && /直接出站/.test(t), '事件有內文，也可以跳過');
  await shot('12a-event-arrive');
  const rep0 = (s2.rep || {}).sea || 0;
  await row('交給站務員');
  eq([(((await snap()).rep || {}).sea || 0) - rep0, await page.locator('.nui-ov').count(), (await ext()).ev.d], [1, 0, 1], '把傘交給站務員：海堤聲望 +1，選完就關，今天記一則');
  s2 = await snap(); x = await ext();
  eq([s2.locName, s2.min - s.min, s.coin - s2.coin, s.ap - s2.ap, x.rides[0].k, x.rides[0].f, x.rides[0].ln.length], ['浪花文創市集', total2, 0, 1, 'day', 0, 2], '到浪花市集：照算好的時間、沒有再扣車資、紀錄寫一日票');

  section('同一區：走路比較快');
  await openPlace('sea', '海月沙灘');
  t = await topText();
  eq(await mcard('walk').getAttribute('data-best'), 'true', '同一區：走路標「比較快」');
  ok(/約 20 分 · 免費/.test(t) && /地鐵：同一區不用搭車/.test(t), '走路 20 分；地鐵寫同一區不用搭');
  ok(/比較快/.test(await mcard('walk').innerText()) && /休閒景點/.test(t) && !/約會/.test(t), '走路卡寫「比較快」；類型寫「休閒景點」');
  eq(await mcard('metro').count(), 0, '同一區不放地鐵的按鈕');
  await shot('12-same-district');
  s = await snap();
  await mcard('walk').locator('.nui-acts button').click();
  await page.waitForFunction(() => NeonHost.snap().locName === '海月沙灘', null, { timeout: 12000 }); await wait(1500); await dismissEncounters();
  s2 = await snap();
  eq([s2.min - s.min, s.ap - s2.ap, s.coin - s2.coin, (await ext()).rides.length], [20, 1, 0, 2], '走路出發：20 分、行動力 1、不花錢、不記乘車紀錄');
  await openPlace('sea', '海月沙灘');
  ok(/你就在這裡/.test(await topText()) && (await mcard('walk').count()) === 0, '已經在這裡：不放出發的按鈕');

  section('車廂小事件（每天最多一則，可跳過）');
  await closeAll();
  ok(!(await page.evaluate(() => NeonTransit.R.eventRoll(NeonTransit.ext(), NeonHost.snap().day))), '今天已經出過一則：之後的車程不會再出');
  await page.evaluate(() => NeonTransit.fire('busker'));   // 測試用：直接叫出另一則，檢查要花霓幣的選項
  await wait(350);
  t = await topText();
  ok(/街頭藝人/.test(t) && /跳過這則/.test(t), '事件有內文，也有「跳過這則」');
  await shot('13-event');
  s = await snap();
  await row('停下來聽完');
  s2 = await snap();
  eq([s.coin - s2.coin, s2.mood - s.mood >= 0 && s2.mood - s.mood <= 3, await page.locator('.nui-ov').count()], [5, true, 0], '打賞 5 NC、心情最多 +3，選完就關');
  await page.evaluate(() => NeonTransit.fire('window')); await wait(300);
  s = await snap(); await row('跳過這則'); s2 = await snap();
  eq([s2.mood, s2.coin, await page.locator('.nui-ov').count()], [s.mood, s.coin, 0], '跳過：什麼都不變');

  section('收藏、最近去過');
  await openNav();
  await chip('收藏');
  eq(await top().locator('[data-loc]').count(), 1, '收藏分頁有百貨');
  ok(/霓虹中心 · 生活/.test(await top().locator('[data-loc]').first().innerText()), '收藏列寫出在哪一區');
  await chip('最近去過');
  eq(await page.evaluate(() => [...document.querySelectorAll('.nui-ov:last-of-type [data-loc]')].map((e) => e.getAttribute('data-loc')).slice(0, 3)), ['sea:海月沙灘', 'sea:浪花文創市集', 'core:霓虹國際百貨'], '最近去過照順序');
  await shot('14-recent');
  await chip('地點');
  const full = await page.evaluate(() => { const R = NeonTransit.R, x = { fav: NeonTransit.ext().fav.slice() }; let last = null; for (let i = 0; i < 25; i++) last = R.favToggle(x, 'core:測試' + i); return [x.fav.length, last.ok, last.err]; });
  eq([full[0], full[1]], [20, false], '收藏最多 20 個'); ok(/最多 20/.test(full[2]), '滿了會說原因');

  section('買月票、重新整理後都還在');
  await closeAll(); await page.evaluate(() => NeonTransit.open.metro()); await wait(350);
  ok(/你現在不在車站/.test(await topText()) && /浪花市集站/.test(await topText()), '不在車站時：告訴你最近的車站在哪');
  s = await snap();
  await top().locator('[data-pass] button.nui-row', { hasText: '買 30 日月票' }).click(); await wait(350);
  s2 = await snap(); x = await ext();
  eq([s.coin - s2.coin, x.pass], [600, { k: 'month', from: 1, until: 30 }], '月票 600 NC：第 1 天買，用到第 30 天');
  ok(/用到第 30 天（含今天還有 30 天）/.test(await topText()), '票卡寫到期日');
  ok(await top().locator('[data-pass] button.nui-row[disabled]', { hasText: '續買月票' }).count() === 1, '還有很多天：續買變灰');
  await shot('15-month-pass');
  await row('乘車紀錄'); eq(await topName(), 'rides', '打開乘車紀錄');
  t = await topText();
  ok(/夜市口站 → 虹光廣場站/.test(t) && /虹光廣場站 → 浪花市集站/.test(t) && /8 NC/.test(t) && /一日票/.test(t), '兩筆紀錄：起訖站、車資或票種');
  await layout('乘車紀錄（手機）');
  await shot('16-rides');
  await closeAll();
  await reload();
  x = await ext();
  eq([x.pass, x.fav, x.rides.length, x.n, x.recent[0]], [{ k: 'month', from: 1, until: 30 }, ['core:霓虹國際百貨'], 2, 2, 'sea:海月沙灘'], '重新整理後：月票、收藏、乘車紀錄、最近去過都還在');
  await act('城市選單');
  ok(/月票用到第 30 天/.test(await topText()), '城市選單的「地鐵」寫出月票到期日');

  section('夜裡：隱藏地點看得到；末班車');
  await setMin(1150);
  await openNav(); await chip('地點'); await chip('霓虹中心');
  ok(/頂樓天台/.test(await topText()), '19:10：夜裡看得到「頂樓天台」');
  ok(/營業中，到 05:00/.test(await top().locator('[data-loc="core:頂樓天台"]').innerText()), '夜裡的地點寫營業到 05:00');
  await top().locator('input.ntr-in').fill('天台'); await wait(200);
  eq(await top().locator('[data-loc]').count(), 1, '夜裡搜得到「天台」');
  await top().locator('input.ntr-in').fill(''); await wait(150);
  await shot('18-night-hidden');
  await setMin(1418);
  await openPlace('port', '星港劇院');
  t = await topText();
  eq(await mcard('metro').getAttribute('data-ok'), 'false', '23:38：地鐵搭不了');
  ok(/末班車已經開走/.test(t) && /走/.test(t) && /明天 06:00/.test(t), '說明末班車走了，建議走路或明天');
  ok(/太晚了/.test(await mcard('walk').innerText()), '這麼晚走路到星港也來不及：寫「太晚了」');
  await shot('19-last-train');
  await closeAll(); await page.evaluate(() => NeonTransit.open.metro()); await wait(300);
  eq(await top().locator('[data-to][disabled]').count(), 5, '車站的五個目的地都變灰');
  ok(/末班車已經開走/.test(await topText()), '目的地列也寫末班車走了');
  await shot('20-station-closed');

  section('月票到期（第 31 天）');
  await closeAll();
  await reload({ day: 30, min: 600, ap: 6 });
  s = await snap();
  eq([s.day, await page.evaluate(() => NeonTransit.R.passOn(NeonTransit.pass(), NeonHost.snap().day))], [30, true], '第 30 天：月票還能用');
  await openPlace('port', '星港劇院');
  eq(await mcard('metro').getAttribute('data-pay'), '0', '第 30 天搭車免付車資');
  await closeAll(); await page.evaluate(() => NeonTransit.open.metro()); await wait(300);
  ok(await top().locator('[data-pass] button.nui-row:not([disabled])', { hasText: '續買月票' }).count() === 1, '剩 5 天以內：可以續買');
  await closeAll();
  await reload({ day: 31, min: 600, ap: 6 });
  eq(await page.evaluate(() => NeonTransit.R.passOn(NeonTransit.pass(), NeonHost.snap().day)), false, '第 31 天：月票到期');
  await openPlace('port', '星港劇院');
  eq(await mcard('metro').getAttribute('data-pay'), '10', '到期後搭一站付 10 NC（首週折扣也過了）');
  await closeAll(); await page.evaluate(() => NeonTransit.open.metro()); await wait(300);
  eq(await top().locator('[data-pass]').getAttribute('data-pass'), '', '票卡顯示沒有定期票');
  await shot('21-pass-expired');

  section('行動力用完');
  await closeAll();
  s = await snap();
  eq(s.ap, 6, '（測試把行動力設成 6）');
  await page.evaluate((n) => { let left = n; while (left > 0) { const d = Math.min(3, left); NeonHost.apply({ ap: d }, 'test'); left -= d; } }, s.ap);
  await openPlace('port', '星港劇院');
  eq(await mcard('metro').getAttribute('data-ok'), 'false', '行動力 0：「確認搭車」變灰');
  ok(/行動力用完了/.test(await mcard('metro').innerText()) && /行動力用完了/.test(await mcard('walk').innerText()), '走路和地鐵都寫出原因');
  await shot('17-no-ap');
  s = await snap();
  await page.evaluate(() => { document.querySelectorAll('.nui-ov:last-of-type .nui-acts button').forEach((b) => { b.disabled = false; }); document.querySelector('.nui-ov:last-of-type [data-mode="metro"] .nui-acts button').click(); });
  await wait(500);
  s2 = await snap();
  eq([s2.dist, s2.coin, s2.min, (await ext()).rides.length], [s.dist, s.coin, s.min, 2], '硬按也不會出發、不扣錢、不記紀錄');

  section('壞掉或空的舊資料');
  await closeAll();
  await reload({ ext: { transit: { pass: 'x', fav: 5, rides: [{ bad: 1 }], recent: null } } });
  x = await ext();
  eq([x.pass, x.fav, x.rides], [null, [], []], '模組資料壞掉：當作乾淨的重新開始');
  await openNav();
  eq(await topName(), 'nav', '導航照常打開');
  await closeAll();
  await reload({ ext: { transit: null } });
  await page.evaluate(() => NeonTransit.open.metro()); await wait(300);
  eq(await topName(), 'metro', '舊存檔沒有這個模組的資料：地鐵照常打開');

  section('1280×800 桌機');
  await closeAll();
  await page.setViewportSize({ width: 1280, height: 800 }); await wait(600);
  await page.evaluate(() => NeonTransit.open.nav()); await wait(350);
  await layout('導航（桌機）');
  await shot('22-desktop-nav');
  await top().locator('[data-loc]').nth(1).click(); await wait(350);
  await layout('地點頁（桌機）');
  await shot('23-desktop-place');
  await closeAll(); await page.evaluate(() => NeonTransit.open.metro()); await wait(350);
  await layout('地鐵（桌機）');
  await shot('24-desktop-metro');

  section('頁面沒有錯誤');
  eq(errors, [], '沒有 pageerror');
} catch (e) {
  fail++; console.log('  ✗ 測試中斷：' + (e && e.stack || e));
  try { await page.screenshot({ path: OUT + 'zz-error.png' }); } catch (e2) {}
}
await browser.close(); srv.close();
console.log(`\n共 ${pass} 過、${fail} 失敗`);
process.exit(fail ? 1 : 0);
