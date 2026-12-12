// 新霓市・主機（os/NeonCity.dc.html）這一輪修正的瀏覽器端到端測試
// 用法（在 repo 根目錄）：node tools/neon-test/host.e2e.mjs
// 真的點、真的走：
//   一、快速建立角色的年齡（必填、18–60、存進這段人生）；成年的人生照舊有感情線
//   二、結算通知 'apply'（成功才發、被拒絕不發、模組在處理時又結算不會繞圈）
//   三、面板底下不跳事件（模組畫面開著不跳內建遭遇；主機面板、城市系統開著 busy() 為真、不發 tick）
//   四、睡在原地 H.sleep({ stay: true })；預設還是回家
//   五、店面不再每天早上憑空進帳；「經營管理」接經營系統，沒接上就是按不下去的「開發中」
//   六、未成年的人生：關係只有友情的稱呼，看不到任何感情線的字和行動（就算關係值很高）
//   七、沒有年齡的舊存檔：當成未成年，在「能力」面板補一次年齡
//   八、城市系統（底下的「城市」）的進度跟著存檔、重新整理還在；獎勵走主機的規則檢查
//   九、日期與季節跟著遊戲日（NeonWorld.cal）；世界模組載不到時退回裝置日期
//   十、標題畫面的「存檔與設定」：掛點在才出現
//   十一、標題 → 入境登記（NeonEntry）→ 走出車站 → 新霓市，整條路真的走一遍
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = (process.env.NEON_SHOTS || path.join(process.env.TMPDIR || '/tmp', 'neon-host')).replace(/\/?$/, '/');
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]); const f = path.join(ROOT, u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${srv.address().port}`;
const CITY = BASE + '/os/NeonCity.dc.html';

let pass = 0, fail = 0;
function ok(cond, msg, extra) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg + (extra !== undefined ? '（' + JSON.stringify(extra) + '）' : '')); } }
function eq(a, b, msg) { const A = JSON.stringify(a), B = JSON.stringify(b); ok(A === B, msg + (A === B ? '' : `（實際 ${A}，應該 ${B}）`)); }
const section = (t) => console.log('\n〔' + t + '〕');
// 感情線的字：未成年的人生畫面上一個都不能出現
const ROMANCE = /曖昧|戀人|結婚|親密|約會|心動密室|戀愛|介紹對象|交往|約 TA 過來|看極光/;

const browser = await chromium.launch();

// ---------- 每一段測試一個獨立的瀏覽器分頁（各自的存檔） ----------
// o.citizen：第一次載入前寫進去的市民證；o.block：要擋掉的檔案（模擬世界模組載不到）
async function open(o) {
  o = o || {};
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await ctx.route('**/*', (rt) => { const u = new URL(rt.request().url()); if (u.hostname !== '127.0.0.1') return rt.abort(); if (o.block && o.block.test(u.pathname)) return rt.fulfill({ status: 404, body: '' }); return rt.continue(); });
  await ctx.addInitScript((cz) => {
    if (!sessionStorage.getItem('nhost-e2e')) { sessionStorage.setItem('nhost-e2e', '1'); if (cz) localStorage.setItem('warmth.neon.citizen', JSON.stringify(cz)); }
    // 測試用：在新霓市載入前改存檔／市民證（模擬舊存檔、開過店的存檔）
    const pt = sessionStorage.getItem('nhost-e2e-patch');
    if (pt) {
      sessionStorage.removeItem('nhost-e2e-patch');
      try {
        const p = JSON.parse(pt), sv = JSON.parse(localStorage.getItem('warmth.neon.save'));
        if (p.meDel) { p.meDel.forEach((k) => { delete sv.me[k]; }); delete p.meDel; }
        if (p.citizen !== undefined) { if (p.citizen === null) localStorage.removeItem('warmth.neon.citizen'); else localStorage.setItem('warmth.neon.citizen', JSON.stringify(p.citizen)); delete p.citizen; }
        if (p.nst) { Object.keys(p.nst).forEach((k) => { sv.nst[k] = Object.assign({}, sv.nst[k], p.nst[k]); }); delete p.nst; }
        Object.assign(sv, p); localStorage.setItem('warmth.neon.save', JSON.stringify(sv));
      } catch (e) {}
    }
  }, o.citizen || null);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const T = { ctx, page, errors };
  T.wait = (ms) => page.waitForTimeout(ms);
  T.snap = () => page.evaluate(() => NeonHost.snap());
  T.save = () => page.evaluate(() => JSON.parse(localStorage.getItem('warmth.neon.save') || 'null'));
  T.text = () => page.evaluate(() => document.body.innerText);
  T.shot = async (n) => { await T.wait(350); await page.screenshot({ path: OUT + n + '.png' }); };
  // 別的模組的隨機事件（門鈴、日常事件、每日結算…）先關掉，這裡只看主機；另外掛一個只記錄事件的測試模組
  T.hook = () => page.evaluate(() => {
    (window.NeonMods || []).forEach((m) => { if (m.id === 'hosttest' || m._q) return; m._q = 1; const o = m.on; m.on = function (t) { if (t === 'tick' || t === 'arrive' || t === 'act' || t === 'day') return false; return o ? o.apply(m, arguments) : false; }; });
    if (!window.__ev) {
      window.__ev = []; window.__nest = 0;
      const M = { id: 'hosttest', _q: 1, on: function (t, s, d) { window.__ev.push([t, JSON.parse(JSON.stringify(d || {}))]); if (t === 'apply' && window.__nest > 0) { window.__nest--; NeonHost.apply({ mood: 1 }, 'nested'); } return false; } };
      (window.NeonMods = window.NeonMods || []).push(M); NeonHost.register(M);
    }
  });
  T.events = (type) => page.evaluate((t) => (window.__ev || []).filter((e) => !t || e[0] === t), type || '');
  T.ready = async () => {
    await page.waitForFunction(() => window.NeonHost && NeonHost.snap().scr === 'city', null, { timeout: 30000 });
    await T.wait(600); await T.hook(); await T.wait(1500);
    await page.evaluate(() => window.NeonUI && NeonUI.closeAll()); await T.wait(250);
  };
  T.reload = async (patch) => {
    await T.wait(900);
    if (patch) await page.evaluate((p) => sessionStorage.setItem('nhost-e2e-patch', JSON.stringify(p)), patch);
    await page.reload();
    await page.waitForFunction(() => window.NeonHost, null, { timeout: 30000 }); await T.wait(900);
    await page.getByText('繼續', { exact: false }).last().click();
    await T.ready();
  };
  T.closeUI = async () => { await page.evaluate(() => window.NeonUI && NeonUI.closeAll()); await T.wait(250); };
  // 主機自己的遭遇面板：有就按掉
  T.dismiss = async () => {
    for (let i = 0; i < 6; i++) {
      const hit = await page.evaluate(() => {
        const want = ['先不打擾', '默默走開', '先走了', '好'];
        const bs = [...document.querySelectorAll('button')].filter((b) => b.offsetParent && !b.closest('.nui-ov'));
        for (const w of want) { const b = bs.find((x) => (x.innerText || '').trim().split('\n')[0].trim() === w); if (b) { b.click(); return w; } }
        return '';
      });
      if (!hit) return;
      await T.wait(500);
    }
  };
  // 畫面上看得到、而且真的點得到的按鈕（不含模組的畫面），用第一行文字找；回傳中心點
  T.btn = (label, part) => page.evaluate(([n, pt]) => {
    const W = innerWidth, H = innerHeight;
    const bs = [...document.querySelectorAll('button, a')].filter((b) => {
      if (b.closest('.nui-ov') || b.disabled) return false;
      const t = (b.innerText || '').trim(); if (!(pt ? t.indexOf(n) >= 0 : t.split('\n').map((x) => x.trim()).indexOf(n) >= 0)) return false;
      const r = b.getBoundingClientRect(); if (!(r.width > 4 && r.height > 4 && r.bottom > 0 && r.top < H && r.right > 0 && r.left < W)) return false;
      const x = Math.min(W - 2, Math.max(2, r.x + r.width / 2)), y = Math.min(H - 2, Math.max(2, r.y + r.height / 2)), e = document.elementFromPoint(x, y);
      return !!e && (b === e || b.contains(e));
    });
    if (!bs.length) return null;
    const r = bs[0].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
  }, [label, !!part]);
  T.tap = async (label, part, must = true) => {
    const b = await T.btn(label, part);
    if (!b) { if (must) throw new Error('找不到按鈕：' + label); return false; }
    await page.mouse.click(b.x, b.y); await T.wait(500); return true;
  };
  T.dock = (name) => T.tap(name);
  T.sheetOff = async () => { const s = await T.snap(); if (s.sheet) { await page.evaluate(() => { const b = [...document.querySelectorAll('button[aria-label="關閉"]')].find((x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.top < innerHeight && !x.closest('.nui-ov'); }); if (b) b.click(); }); await T.wait(700); } };
  T.abTab = async (name) => { await page.locator('#abtabs button', { hasText: name }).first().click(); await T.wait(500); };
  // 走到同一區的另一個地點，等到站
  T.go = async (dk, l) => {
    const went = await page.evaluate(([d, i]) => NeonHost.travel(d, i), [dk, l]);
    if (!went) return false;
    await page.waitForFunction(([d, i]) => { const s = NeonHost.snap(); return s.dist === d && s.loc === i && !s.virt; }, [dk, l], { timeout: 12000 });
    await T.wait(1700); return true;
  };
  // 故事面板行動列上的名字
  T.acts = () => page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => !b.closest('.nui-ov') && b.offsetParent && Math.round(b.getBoundingClientRect().height) === 80 && Math.round(b.getBoundingClientRect().width) === 136).map((b) => (b.innerText || '').trim().split('\n')[0].trim()));
  T.raise = (k, to) => page.evaluate(([kk, t]) => { for (let i = 0; i < 120; i++) { const v = (NeonHost.snap().tas.find((x) => x.k === kk) || {}).aff; if (v >= t) return v; NeonHost.apply({ ta: { [kk]: Math.min(10, t - v) } }, 'test'); } return (NeonHost.snap().tas.find((x) => x.k === kk) || {}).aff; }, [k, to]);
  // 睡一覺：回傳「醒來那一刻」主機寫進存檔的樣子（這時還沒通知模組新的一天，別的系統還沒動到錢）
  T.sleep = async (opt) => {
    const d0 = (await T.snap()).day;
    const went = await page.evaluate((o) => { if (window.NeonUI) NeonUI.closeAll(); return NeonHost.sleep(o || undefined); }, opt || null);
    if (!went) return null;
    await page.waitForFunction((d) => { try { return JSON.parse(localStorage.getItem('warmth.neon.save')).day === d + 1; } catch (e) { return false; } }, d0, { timeout: 15000 });
    const woke = await T.save();
    await page.waitForFunction((d) => { const s = NeonHost.snap(); return s.day === d + 1 && !NeonHost.busy(); }, d0, { timeout: 15000 });
    await T.wait(700);
    return woke;
  };
  T.close = async () => { await ctx.close(); };
  return T;
}
// 等世界引擎把各系統載完（標題畫面就會開始載）；沒有世界引擎就不等
const worldReady = (page) => page.evaluate(() => (window.NeonWorld && typeof NeonWorld.ready === 'function' ? Promise.race([NeonWorld.ready().then(() => true), new Promise((r) => setTimeout(() => r(false), 12000))]) : false));
const tall = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }), sel);

/* ================= 一～五：快速建立角色（成年） ================= */
{
  const T = await open(), page = T.page;
  section('標題畫面');
  await page.goto(CITY);
  await page.waitForFunction(() => window.NeonHost, null, { timeout: 30000 }); await T.wait(1200);
  ok(await worldReady(page), '世界引擎在標題畫面就載完各系統');
  await T.wait(500);
  await T.shot('host-title');
  eq(await page.evaluate(() => { const a = [...document.querySelectorAll('a')].find((x) => /新的人生/.test(x.innerText)); return a ? a.getAttribute('href') : null; }), 'NeonEntry.html?to=city', '「新的人生 · 入境登記」帶著 ?to=city 去入境登記');
  const hookAtTitle = await page.evaluate(() => !!(window.NeonWorld && NeonWorld.ui && NeonWorld.ui.has('start.saves')));
  eq(await page.locator('#tisaves').count(), hookAtTitle ? 1 : 0, '「存檔與設定」：掛點' + (hookAtTitle ? '在，按鈕出現' : '不在，按鈕不出現'));
  eq((await T.snap()).scr, 'title', '沒有市民證也沒有存檔：停在標題畫面');

  section('快速建立角色：年齡');
  await T.tap('快速建立角色（舊版）');
  await T.tap('下一步'); await T.tap('下一步');
  await page.waitForSelector('#mkagev', { timeout: 5000 });
  await page.locator('#mkage').scrollIntoViewIfNeeded(); await T.wait(300);
  eq((await page.locator('#mkagev').innerText()).trim(), '20 歲', '年齡預設 20 歲');
  const sz = await tall(page, '#mkage button');
  ok(sz.length === 2 && sz.every((x) => x[0] >= 44 && x[1] >= 44), '年齡的加減按鈕至少 44×44', sz);
  const inc = page.locator('#mkage button[aria-label="年齡加一歲"]'), dec = page.locator('#mkage button[aria-label="年齡減一歲"]');
  await inc.click(); await inc.click(); await T.wait(200);
  eq((await page.locator('#mkagev').innerText()).trim(), '22 歲', '按兩次加號：22 歲');
  for (let i = 0; i < 4; i++) await dec.click();
  await T.wait(200);
  eq((await page.locator('#mkagev').innerText()).trim(), '18 歲', '減到 18 歲');
  ok(await dec.isDisabled(), '18 歲時減號按不下去（不能小於 18）');
  await inc.click(); await T.wait(200);
  eq((await page.locator('#mkagev').innerText()).trim(), '19 歲', '再加一歲：19 歲');
  await T.shot('host-make-age');
  ok(/19 歲/.test(await T.text()), '摘要裡看得到年齡');
  await T.tap('開始新的人生');
  await T.ready();
  let s = await T.snap();
  eq([s.me.age, s.me.gk, s.me.bday], [19, '', null], '開始的人生：snap.me.age 是 19（快速建立沒有性別代號和生日）');
  await T.wait(700);
  eq((await T.save()).me.age, 19, '年齡存在存檔的 me 裡');
  eq([s.hubOn, s.sheet], [false, ''], 'snap 多了 hubOn（false）和 sheet（空字串）');
  await T.shot('host-city');

  section('日期與季節跟著遊戲日');
  const cal = await page.evaluate(() => (window.NeonWorld && typeof NeonWorld.cal === 'function' ? NeonWorld.cal(NeonHost.snap().day) : null));
  if (cal) { eq([s.date, s.season], [{ y: 2048 + cal.y, m: cal.m, d: cal.d }, cal.season], '第 1 天：snap.date／season 來自 NeonWorld.cal（市民元年記成 2049 年）'); eq([s.date.y, s.date.m, s.date.d, s.season], [2049, 4, 7, 'spring'], '第 1 天是 2049 年 4 月 7 日、春天'); }
  else ok(false, '世界模組沒有載入，沒辦法檢查遊戲日曆');

  section("結算通知 'apply'");
  await page.evaluate(() => { window.__ev.length = 0; });
  let r = await page.evaluate(() => NeonHost.apply({ mood: 1, coin: -10 }, 'host-test'));
  eq(r.ok, true, '一筆結算成功');
  eq(await T.events('apply'), [['apply', { src: 'host-test', fx: { mood: 1, coin: -10 } }]], "模組收到一次 'apply'，資料是 { src, fx }");
  r = await page.evaluate(() => NeonHost.apply({ coin: -9999999 }, 'host-test'));
  eq([r.ok, (await T.events('apply')).length], [false, 1], "被拒絕的結算不發 'apply'");
  await page.evaluate(() => { window.__ev.length = 0; window.__nest = 3; });
  const mood0 = (await T.snap()).mood;
  await page.evaluate(() => NeonHost.apply({ coin: -1 }, 'outer'));
  const evs = await T.events('apply');
  eq([evs.length, evs[0] && evs[0][1].src], [1, 'outer'], "模組在處理 'apply' 時又結算：那一筆不再通知（不會繞圈）");
  ok((await T.snap()).mood >= mood0 + 1 - 0.01 && await page.evaluate(() => window.__nest) === 2, '處理中的那筆結算本身有生效（只有一筆）');
  await page.evaluate(() => { window.__nest = 0; });

  section('模組畫面開著：到站不跳內建遭遇');
  // 第 1 天早上九點前，江逾白一定在轉角冰室、沈硯一定在你家：走過去本來必定遇到
  await page.evaluate(() => { NeonUI.open({ title: '測試面板' }); });
  ok(await T.go('alley', 3), '面板開著也能出發，走到轉角冰室');
  s = await T.snap();
  ok(s.min < 540, '到的時候還沒九點（江逾白還在冰室）', s.hhmm);
  ok(!(await page.evaluate(() => NeonHost.busy())) && !(await T.btn('打招呼')), '模組的畫面開著：沒有在它底下跳出遭遇');
  await T.closeUI();

  section('成年的人生：感情線照舊');
  ok(await T.go('alley', 7), '走回家');
  s = await T.snap();
  ok(s.min < 540 && !!(await T.btn('打招呼')), '九點前回到家：遇到沈硯（內建遭遇照常）', s.hhmm);
  let tx = await T.text();
  ok(/親密度/.test(tx) && /親密 \+6/.test(tx) && !!(await T.btn('約下次見面')), '遭遇面板：親密度、親密 +6、約下次見面');
  ok(await page.evaluate(() => NeonHost.busy()), '遭遇中 busy() 為真');
  await T.shot('host-enc-adult');
  await T.tap('約下次見面'); await T.wait(600);
  ok(/你們約好了下次見面的時間/.test(await T.text()), '選「約下次見面」：照原本的文字');
  await T.dismiss();
  await T.go('alley', 3); await T.dismiss();
  const actsA = await T.acts();
  ok(actsA.indexOf('約 TA 過來') >= 0, '約會類的地點有「約 TA 過來」', actsA);
  ok(/約會/.test(await T.text()), '地點類型顯示「約會」');
  eq((await T.snap()).locType, '約會', 'snap.locType 是「約會」');
  eq(await T.raise('yan', 460), 460, '把沈硯的關係加到 460');

  section('主機面板開著：busy() 為真、不發 tick');
  await T.dismiss(); await T.closeUI();
  await page.evaluate(() => { window.__ev.length = 0; });
  await T.dock('能力');
  const tOpen = Date.now();
  s = await T.snap();
  eq([s.sheet, await page.evaluate(() => NeonHost.busy())], ['abil', true], '「能力」面板開著：snap.sheet 是 abil、busy() 為真');
  await T.abTab('社交');
  tx = await T.text();
  ok(/沈硯 · 曖昧/.test(tx), '社交頁：沈硯 · 曖昧（450 以上）');
  await T.raise('yan', 700); await T.abTab('能力'); await T.abTab('社交');
  ok(/沈硯 · 戀人/.test(await T.text()), '700 以上：戀人');
  await T.raise('yan', 900); await T.abTab('能力'); await T.abTab('社交');
  ok(/沈硯 · 結婚/.test(await T.text()), '900 以上：結婚');
  await T.shot('host-social-adult');
  await T.abTab('人生');
  ok(/陪 TA 看極光/.test(await T.text()), '人生目標有「陪 TA 看極光」');
  ok(!(await page.locator('#ageask').count()), '有年齡的人生：沒有「補上年齡」');
  await T.abTab('創業');
  ok(!(await page.locator('#bizmg').count()), '還沒開店：沒有「經營管理」按鈕');
  const left = 9300 - (Date.now() - tOpen); if (left > 0) await T.wait(left);
  eq((await T.events('tick')).length, 0, '面板開著的 9 秒多裡，一次 tick 都沒有發');
  await T.sheetOff();
  eq([(await T.snap()).sheet, await page.evaluate(() => NeonHost.busy())], ['', false], '關掉面板：sheet 回到空字串、busy() 為假');
  await page.waitForFunction(() => (window.__ev || []).some((e) => e[0] === 'tick'), null, { timeout: 10000 }).catch(() => {});
  ok((await T.events('tick')).length >= 1, '面板關掉之後 tick 恢復');
  await T.dock('靈網');
  ok(/心動密室/.test(await T.text()), '靈網清單有「心動密室」');
  await T.sheetOff();

  section('睡在原地 H.sleep({ stay: true })');
  await T.dismiss(); await T.closeUI();
  s = await T.snap();
  eq([s.dist, s.loc, s.atHome], ['alley', 3, false], '現在在轉角冰室（不是家）');
  let woke = await T.sleep({ stay: true });
  s = await T.snap();
  eq([s.day, s.dist, s.loc, s.locName, s.atHome], [2, 'alley', 3, '轉角冰室', false], 'stay：醒來是第 2 天，人還在轉角冰室');
  ok(woke && woke.log.some((l) => /你在轉角冰室醒來/.test(l.txt)), '紀錄寫「你在轉角冰室醒來」');
  if (cal) eq([s.date.m, s.date.d], [4, 8], '第 2 天是 4 月 8 日');
  woke = await T.sleep();
  s = await T.snap();
  eq([s.day, s.dist, s.loc, s.atHome], [3, 'alley', 7, true], '不給參數：跟以前一樣在家裡醒來');
  ok(woke && woke.log.some((l) => /你在家裡醒來/.test(l.txt)), '紀錄寫「你在家裡醒來」');

  section('店面不再每天早上憑空進帳');
  await T.reload({ biz: 'tea', coin: 12345 });
  s = await T.snap();
  eq([s.biz, s.coin], ['tea', 12345], '存檔裡有一家奶茶店、12,345 霓幣');
  for (let n = 0; n < 3; n++) {
    woke = await T.sleep();
    eq([woke.coin, woke.today.cin, woke.biz], [12345, 0, 'tea'], '第 ' + woke.day + ' 天醒來：錢沒有變、今天收入 0、店還在');
    ok(!woke.log.some((l) => /進帳|營收/.test(l.txt)), '紀錄裡沒有「店裡進帳」');
  }
  await T.dismiss(); await T.closeUI();
  await T.dock('能力'); await T.abTab('創業');
  tx = await T.text();
  ok(!/每天早上結算|每天結算營收|示範經營/.test(tx), '創業頁不再寫「每天早上結算營收」');
  const hasBiz = await page.evaluate(() => !!(window.NeonWorld && NeonWorld.ui && NeonWorld.ui.has('biz.manage')));
  const bm = page.locator('#bizmg');
  eq(await bm.count(), 1, '有店：出現「經營管理」按鈕');
  const bsz = await tall(page, '#bizmg');
  ok(bsz[0] && bsz[0][1] >= 44, '「經營管理」按鈕高度至少 44', bsz);
  if (!hasBiz) { ok(await bm.isDisabled() && /開發中/.test(await bm.innerText()), '經營系統還沒接上：按不下去，寫著「開發中」'); }
  else ok(!(await bm.isDisabled()) && !/開發中/.test(await bm.innerText()), '經營系統已接上：按鈕可以按');
  await T.shot('host-biz-tab');
  // 換成測試用的掛點，確認按鈕真的呼叫 NeonWorld.ui.open('biz.manage', {})
  const stubbed = await page.evaluate(() => { const U = window.NeonWorld && NeonWorld.ui; if (!U || !U.reg) return false; U.unreg('biz.manage'); window.__biz = []; U.reg('biz.manage', (ctx) => { window.__biz.push(Object.keys(ctx || {}).sort().join(',')); }); NeonHost.refresh(); return true; });
  if (stubbed) {
    await T.wait(400);
    ok(!(await bm.isDisabled()) && (await bm.innerText()).trim() === '經營管理', '掛點登記之後：按鈕變成可以按的「經營管理」');
    await bm.click(); await T.wait(500);
    eq(await page.evaluate(() => window.__biz.length), 1, "按下去：呼叫了一次 NeonWorld.ui.open('biz.manage', {})");
    eq((await T.snap()).sheet, '', '按下去之後主機的面板收起來');
  } else ok(false, '世界模組沒有載入，沒辦法檢查「經營管理」的掛點');
  eq(T.errors, [], '這一段沒有頁面錯誤');
  await T.close();
}

/* ================= 六：未成年的人生 ================= */
{
  const T = await open({ citizen: { v: 1, go: 1, name: '小測試', gk: 'f', age: 16, bday: [5, 20], dist: 'alley', car: 'fresh', bg: 'warm', start: 'home' } }), page = T.page;
  section('未成年的人生（市民證 16 歲）');
  await page.goto(CITY);
  await T.ready();
  let s = await T.snap();
  eq([s.me.age, s.me.gk, s.me.bday], [16, 'f', [5, 20]], 'snap.me：年齡 16、性別代號、生日都跟著這段人生');
  await T.wait(700);
  const sv0 = await T.save();
  eq([sv0.me.age, sv0.me.gk, sv0.me.bday], [16, 'f', [5, 20]], '存檔的 me 裡有 age、gk、bday');
  eq([await T.raise('yan', 950), await T.raise('bai', 950), await T.raise('zhou', 720)], [950, 950, 720], '把三個人的關係值都加得很高');
  const seen = [];
  const scan = async (where) => { const tx = await T.text(); seen.push(tx); const m = tx.match(ROMANCE); ok(!m, where + '：畫面上沒有感情線的字', m ? m[0] + ' … ' + tx.slice(Math.max(0, m.index - 20), m.index + 20).replace(/\s+/g, ' ') : undefined); return tx; };
  await T.dismiss(); await T.closeUI();
  await scan('城市畫面');

  await T.go('alley', 3);
  s = await T.snap();
  ok(s.min < 540 && !!(await T.btn('打招呼')), '九點前到轉角冰室：遇到江逾白', s.hhmm);
  let tx = await scan('遭遇面板');
  ok(/交情度/.test(tx) && /交情 \+6/.test(tx) && /一輩子的朋友 · 950/.test(tx), '遭遇面板：交情度、交情 +6、一輩子的朋友 · 950');
  ok(!!(await T.btn('說好下次再聚')) && !(await T.btn('約下次見面')), '選項是「說好下次再聚」');
  await T.shot('host-enc-minor');
  await T.tap('一起走一段'); await T.wait(600);
  tx = await scan('遭遇結果');
  ok(/你們一起走了一段路，邊走邊聊最近的事。/.test(tx), '「一起走一段」是朋友之間的文字');
  await T.dismiss();
  const acts = await T.acts();
  ok(acts.length >= 2 && acts.indexOf('約 TA 過來') < 0, '行動列沒有「約 TA 過來」', acts);
  tx = await scan('約會類的地點');
  ok(/休閒/.test(tx), '地點類型顯示「休閒」');
  eq((await T.snap()).locType, '約會', 'snap.locType 不變（模組照舊認得）');
  // 自由輸入「約他見面」不會變成邀約
  await page.locator('input[aria-label="自由輸入想做的事"]').fill('約他見面');
  await page.keyboard.press('Enter'); await T.wait(2200);
  tx = await scan('自由輸入之後');
  ok(!/你傳了訊息，問 TA 要不要過來/.test(tx) && !(await T.btn('打招呼')), '自由輸入「約他見面」：沒有邀約、沒有人被叫來');
  await T.dismiss(); await T.closeUI();

  await T.dock('能力'); await T.abTab('社交');
  tx = await scan('能力 › 社交');
  ok(/沈硯 · 一輩子的朋友/.test(tx) && /江逾白 · 一輩子的朋友/.test(tx) && /顧聞舟 · 知心好友/.test(tx), '社交頁用友情的稱呼（一輩子的朋友、知心好友）');
  await T.shot('host-social-minor');
  await T.abTab('人生');
  tx = await scan('能力 › 人生');
  ok(/人生目標/.test(tx) && /認識 10 位 NPC/.test(tx), '人生目標其他幾項都在');
  for (const t of ['能力', '職業', '學業', '興趣', '經濟', '居住', '創業', '演藝']) { await T.abTab(t); await scan('能力 › ' + t); }
  await T.sheetOff();
  await T.dock('人物');
  tx = await scan('人物');
  ok(/一輩子的朋友 950/.test(tx), '人物面板的 TA 列也是友情的稱呼');
  await T.sheetOff();
  await T.dock('靈網');
  tx = await scan('靈網');
  ok(/霓圈/.test(tx) && /匿名樹洞/.test(tx), '靈網其他空間都在');
  await T.sheetOff();
  await T.dock('動態'); await scan('城市動態'); await T.sheetOff();
  await T.dock('地圖'); await T.wait(900); await scan('地圖');
  await page.locator('button[aria-label="回到城市"]').first().click(); await T.wait(700);
  eq(await page.evaluate(() => NeonHost.busy()), false, '關掉地圖：busy() 為假');

  // 路人的背景故事：原本談感情的幾句換成別的（把鄰居阿姨設成已經很熟，打開她的檔案）
  await T.reload({ nst: { 1: { met: true, aff: 90 }, 18: { met: true, aff: 90 } } });
  await T.dismiss(); await T.closeUI();
  await T.dock('人物');
  await page.locator('input[aria-label="搜尋人物"]').first().waitFor({ timeout: 3000 }).catch(() => {});
  const opened = await T.tap('許星遙', true, false);
  if (opened) {
    await page.locator('#nptabs button', { hasText: '事件目標' }).first().click(); await T.wait(500);
    tx = await scan('路人檔案 › 事件目標');
    ok(/想教會兒子煮一桌家常菜/.test(tx), '鄰居阿姨的目標換成「想教會兒子煮一桌家常菜」');
  } else ok(false, '打不開鄰居阿姨（許星遙）的檔案');
  await T.sheetOff();
  eq((await T.snap()).me.age, 16, '重新整理之後年齡還是 16（讀存檔，不是讀市民證）');
  eq(T.errors, [], '這一段沒有頁面錯誤');
  await T.close();
}

/* ================= 七：沒有年齡的舊存檔 ================= */
{
  const T = await open({ citizen: { v: 1, go: 1, name: '舊市民', gk: 'm', age: 30, bday: [1, 2], dist: 'alley', car: 'intern', bg: 'owl', start: 'home' } }), page = T.page;
  section('舊存檔：市民證上有年齡 → 讀檔時補進這段人生');
  await page.goto(CITY);
  await T.ready();
  eq((await T.snap()).me.age, 30, '新的人生：年齡 30');
  await T.reload({ meDel: ['age', 'gk', 'bday'] });
  let s = await T.snap();
  eq([s.me.age, s.me.gk, s.me.bday], [30, 'm', [1, 2]], '存檔沒有年齡、市民證是同一個人：讀檔時補回 30 歲、性別代號、生日');
  await page.evaluate(() => NeonHost.apply({ mood: 1 }, 'host-test')); await T.wait(900);
  const svm = (await T.save()).me;
  eq([svm.age, svm.gk, svm.bday], [30, 'm', [1, 2]], '下一次存檔：補進來的年齡、性別代號、生日都寫進存檔');

  section('舊存檔：哪裡都查不到年齡 → 當成未成年，可以補一次');
  await T.reload({ meDel: ['age', 'gk', 'bday'], citizen: null });
  s = await T.snap();
  eq(s.me.age, null, 'snap.me.age 是 null');
  await T.raise('yan', 950);
  await T.dismiss(); await T.closeUI();
  await T.dock('能力');
  eq(await page.locator('#ageask').count(), 1, '「能力」面板出現「補上年齡」');
  const sz = await tall(page, '#ageask button');
  ok(sz.length === 3 && sz.every((x) => x[0] >= 44 && x[1] >= 44), '補年齡的三顆按鈕至少 44×44', sz);
  await T.abTab('社交');
  let tx = await T.text();
  ok(/沈硯 · 一輩子的朋友/.test(tx) && !ROMANCE.test(tx), '還沒補年齡：關係是友情的稱呼，沒有感情線的字');
  await T.abTab('能力');
  eq((await page.locator('#ageaskv').innerText()).trim(), '20 歲', '預設 20 歲');
  await page.locator('#ageask button[aria-label="年齡加一歲"]').click(); await page.locator('#ageask button[aria-label="年齡加一歲"]').click(); await T.wait(250);
  eq((await page.locator('#ageaskv').innerText()).trim(), '22 歲', '加兩歲：22 歲');
  await T.shot('host-age-ask');
  await page.locator('#ageaskok').click(); await T.wait(800);
  eq((await T.snap()).me.age, 22, '按確定：snap.me.age 變成 22');
  eq(await page.locator('#ageask').count(), 0, '設定完就不再出現');
  await T.abTab('社交');
  ok(/沈硯 · 結婚/.test(await T.text()), '補上成年的年齡之後：感情線的稱呼回來了');
  await T.sheetOff();
  await T.wait(800);
  eq((await T.save()).me.age, 22, '年齡寫進存檔');
  await T.reload();
  eq((await T.snap()).me.age, 22, '重新整理之後還是 22');
  await T.dismiss(); await T.closeUI();
  await T.dock('能力');
  eq(await page.locator('#ageask').count(), 0, '重新整理之後也不會再問');
  await T.sheetOff();

  /* ================= 八：城市系統的進度 ================= */
  section('城市系統：開著的時候 busy()、不發 tick');
  await T.dismiss(); await T.closeUI();
  await page.evaluate(() => { window.__ev.length = 0; });
  s = await T.snap();
  const coin0 = s.coin, min0 = s.min, attr0 = s.attr;
  await T.dock('城市'); await T.wait(700);
  const tHub = Date.now();
  s = await T.snap();
  eq([s.hubOn, await page.evaluate(() => NeonHost.busy())], [true, true], '打開城市系統：snap.hubOn 為真、busy() 為真');
  await T.tap('查看區域'); await T.wait(500);
  await T.tap('薄荷咖啡館', true); await T.wait(900);
  s = await T.snap();
  eq([s.dist, s.loc, s.locName], ['alley', 2, '薄荷咖啡館'], '在城市系統裡走到薄荷咖啡館');
  await T.tap('拍攝照片'); await T.wait(700);
  await T.tap('點一杯冰拿鐵', true); await T.wait(900);
  s = await T.snap();
  eq(s.coin, coin0 - 63, '冰拿鐵 90 信用點 × 舊巷物價 0.7 = 63，從霓幣扣掉');
  eq(s.min, min0 + 5 + 3 + 5, '時間照規則走（步行 5 分、拍照 3 分、點咖啡 5 分）');
  const ap = (await T.events('apply')).map((e) => e[1]);
  ok(ap.length === 3 && ap.every((d) => /^hub:/.test(d.src)), "三筆都經過主機的規則檢查、各發一次 'apply'（src 以 hub: 開頭）", ap.map((d) => d.src));
  eq(ap[2] && ap[2].fx, { coin: -63, en: 6, min: 5 }, '點咖啡那一筆的 fx');
  eq((await T.snap()).attr, attr0, '這三件事都不加能力值');
  await T.wait(900);
  let sv = await T.save();
  ok(sv.hub && Array.isArray(sv.hub.bag) && sv.hub.bag[0] && sv.hub.bag[0].n === '咖啡收據', '存檔裡有城市系統的背包：咖啡收據', sv.hub && sv.hub.bag);
  ok(sv.hub && sv.hub.jr && sv.hub.jr.some((x) => x.k === 'photo') && sv.hub.jr.some((x) => x.k === 'item'), '手帳裡有照片和收據');
  ok(sv.hub && sv.hub.pd && sv.hub.pd.d && sv.hub.pd.d.alley === 1 && sv.hub.st && sv.hub.st.photo_dist === 1, '拍照的當日紀錄和累計次數也存了');
  eq(Object.keys(sv.hub).filter((k) => ['on', 'v', 'd', 'sel', 'p', 'tm', 'ts', 'ch', 'npc', 'wxOn', 'bagOn', 'q', 'fly', 'gk'].indexOf(k) >= 0), [], '存檔裡沒有畫面狀態（開在哪一頁之類）');
  ok(sv.today.cout >= 63, '今天的支出也記到了', sv.today);
  const left = 9300 - (Date.now() - tHub); if (left > 0) await T.wait(left);
  eq((await T.events('tick')).length, 0, '城市系統開著的 9 秒多裡，一次 tick 都沒有發');
  await T.shot('host-hub-place');
  await page.locator('button[aria-label="背包與旅行手帳"]').click(); await T.wait(600);
  ok(/咖啡收據/.test(await T.text()), '背包面板看得到咖啡收據');
  await page.locator('button[aria-label="背包與旅行手帳"]').click({ force: true }).catch(() => {}); await T.wait(400);
  for (let i = 0; i < 4 && (await T.snap()).hubOn; i++) { await page.evaluate(() => { const b = [...document.querySelectorAll('button.hbic')].find((x) => /返回|關閉城市系統/.test(x.getAttribute('aria-label') || '')); if (b) b.click(); }); await T.wait(500); }
  eq([(await T.snap()).hubOn, await page.evaluate(() => NeonHost.busy())], [false, false], '關掉城市系統：hubOn 為假、busy() 為假');

  section('城市系統：重新整理之後進度還在');
  await T.reload();
  s = await T.snap();
  eq([s.hubOn, s.coin, s.loc], [false, coin0 - 63, 2], '重新整理：城市系統是關著的，錢和位置都對');
  sv = await T.save();
  ok(sv.hub && sv.hub.bag && sv.hub.bag[0].n === '咖啡收據' && sv.hub.jr.length >= 2, '存檔裡的背包和手帳還在');
  await T.dismiss(); await T.closeUI();
  await T.dock('城市'); await T.wait(700);
  await page.locator('button[aria-label="背包與旅行手帳"]').click(); await T.wait(600);
  ok(/咖啡收據/.test(await T.text()), '打開背包：咖啡收據還在');
  await T.shot('host-hub-bag-after-reload');
  await T.tap('手帳'); await T.wait(500);
  const tx2 = await T.text();
  ok(/城市照片/.test(tx2) && /咖啡收據/.test(tx2), '切到手帳：城市照片和收據的紀錄都在');
  eq(T.errors, [], '這一段沒有頁面錯誤');
  await T.close();
}

/* ================= 九：世界模組載不到時 ================= */
{
  const T = await open({ citizen: { v: 1, go: 1, name: '測試市民', gk: 'f', age: 22, dist: 'alley', car: 'busker', bg: 'warm', start: 'home' }, block: /\/os\/neon\/world\.js$/ }), page = T.page;
  section('世界模組載不到：照舊能玩，日期退回裝置日期');
  await page.goto(CITY);
  await T.ready();
  const r = await page.evaluate(() => { const s = NeonHost.snap(), n = new Date(), m = n.getMonth() + 1; return { w: typeof window.NeonWorld, date: s.date, dev: { y: n.getFullYear(), m, d: n.getDate() }, season: s.season, want: m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter', age: s.me.age }; });
  eq(r.w, 'undefined', '這一頁沒有 NeonWorld');
  eq([r.date, r.season], [r.dev, r.want], 'snap.date／season 退回裝置的日期（跟以前一樣）');
  eq(r.age, 22, '市民證的年齡照樣存進這段人生');
  await T.reload({ biz: 'tea' });
  await T.dismiss(); await T.closeUI();
  await T.dock('能力'); await T.abTab('創業');
  const bm = page.locator('#bizmg');
  ok((await bm.count()) === 1 && await bm.isDisabled() && /開發中/.test(await bm.innerText()), '沒有經營系統：「經營管理 · 開發中」按不下去');
  await T.sheetOff();
  eq(T.errors, [], '這一段沒有頁面錯誤');
  await T.close();
}

/* ================= 十：標題畫面的「存檔與設定」 ================= */
{
  const T = await open(), page = T.page;
  section('標題畫面：「存檔與設定」');
  await page.goto(CITY);
  await page.waitForFunction(() => window.NeonHost, null, { timeout: 30000 }); await T.wait(1200);
  await worldReady(page); await T.wait(300);
  const made = await page.evaluate(() => {
    window.__sv = [];
    const fn = (ctx) => { window.__sv.push(ctx && typeof ctx === 'object' ? 1 : 0); };
    const U = window.NeonWorld && NeonWorld.ui;
    if (U && U.reg) { if (U.has('start.saves')) U.unreg('start.saves'); return U.reg('start.saves', fn) ? 'world' : ''; }
    return '';
  });
  ok(made === 'world', '在世界模組登記一個測試用的 start.saves 掛點');
  await page.waitForSelector('#tisaves', { timeout: 9000 }).catch(() => {});
  eq(await page.locator('#tisaves').count(), 1, '掛點登記之後，標題畫面自己出現「存檔與設定」（不用重新整理）');
  const sz = await tall(page, '#tisaves');
  ok(sz[0] && sz[0][1] >= 44 && sz[0][0] >= 200, '按鈕高度至少 44', sz);
  eq((await page.locator('#tisaves').innerText()).trim(), '存檔與設定', '按鈕文字');
  await T.shot('host-title-saves');
  await page.locator('#tisaves').click(); await T.wait(400);
  eq(await page.evaluate(() => window.__sv), [1], "按下去：呼叫了一次 NeonWorld.ui.open('start.saves', {})");
  await page.evaluate(() => { NeonWorld.ui.unreg('start.saves'); NeonHost.refresh(); }); await T.wait(400);
  eq(await page.locator('#tisaves').count(), 0, '掛點拿掉：按鈕跟著消失');
  eq(T.errors, [], '這一段沒有頁面錯誤');
  await T.close();
}

/* ================= 十一：標題 → 入境登記 → 新霓市 ================= */
{
  const T = await open(), page = T.page;
  section('標題 → 入境登記（NeonEntry）→ 新霓市');
  await page.goto(CITY);
  await page.waitForFunction(() => window.NeonHost, null, { timeout: 30000 }); await T.wait(1500);
  await page.getByText('新的人生 · 入境登記').click();
  await page.waitForURL(/NeonEntry\.html\?to=city/, { timeout: 15000 });
  ok(true, '按「新的人生 · 入境登記」：來到 NeonEntry.html?to=city');
  // 入境登記的畫面在 shadow DOM 裡，Playwright 的 locator 會自己穿進去
  const A = async (a, v, ms) => { await page.locator('[data-a="' + a + '"]' + (v != null ? '[data-v="' + v + '"]' : '')).first().click({ timeout: 20000 }); await T.wait(ms || 700); };
  await A('enter'); await A('adult'); await A('new', null, 2500);
  await A('skip', null, 1500);
  await A('rname'); await A('g', 'f'); await A('age', '1'); await A('age', '1'); await A('age', '1'); await A('car', 'busker'); await A('bg', 'warm');
  const reg = await page.evaluate(() => { const R = document.getElementById('ncHost').shadowRoot; const up = R.querySelector('[data-a="age"][data-v="1"]'); return { ins: [...R.querySelectorAll('input')].map((i) => i.value), age: parseInt(((up && up.previousElementSibling) || {}).textContent, 10) }; });
  const name = String(reg.ins[0] || '') + String(reg.ins[1] || '');
  ok(name.length >= 2, '登記表：隨機取了一個名字', reg);
  eq(reg.age, 25, '登記表：年齡從 22 加三次變成 25');
  await A('regNext', null, 1800);
  await A('tdef', null, 900); await A('talNext', null, 2500);
  await page.getByText('女性模型').first().click(); await T.wait(500);
  await page.locator('#btnModelOk').click(); await T.wait(2500);
  await page.getByText('城市新鮮人').first().click(); await T.wait(600);
  await page.locator('#btnPresetOk').click(); await T.wait(2500);
  for (let i = 0; i < 8; i++) { const nb = page.locator('#btnEdNext'); if (!(await nb.count()) || !(await nb.isVisible())) break; await nb.click(); await T.wait(1800); }
  if (!(await page.locator('#btnPhotoOk').isEnabled())) { await page.locator('#btnShoot').click(); await T.wait(1800); }
  await page.locator('#btnPhotoOk').click(); await T.wait(3000);
  await A('agree'); await A('mkCard', null, 4000);
  await A('toDist', null, 2500);
  await A('dist', 'port', 900);
  await A('distGo', null, 5000);
  await A('toSt', null, 2500);
  const homeBtn = (await page.locator('[data-a="home"]').first().innerText()).trim().replace(/\s+/g, ' ');
  ok(/走進新霓市 · 星港娛樂區/.test(homeBtn), '車站的主要按鈕寫著「走進新霓市 · 星港娛樂區」', homeBtn);
  await T.shot('host-entry-station');
  await A('home', null, 1500);
  await page.waitForURL(/NeonCity\.dc\.html$/, { timeout: 15000 });
  await page.waitForFunction(() => window.NeonHost && NeonHost.snap().scr === 'city', null, { timeout: 30000 });
  ok(true, '按下去：回到 NeonCity.dc.html，直接進城（沒有停在標題）');
  await T.wait(2500);
  const s = await T.snap();
  eq([s.me.name, s.me.age, s.me.gk, s.me.pron, s.me.origin, s.me.talent], [name.slice(0, 12), 25, 'f', '她', 'busker', 'warm'], '這段人生：名字、25 歲、女性、逐夢者（街頭歌手）、熱心鄰里（好人緣）都帶進來了');
  ok(Array.isArray(s.me.bday) && s.me.bday.length === 2 && s.me.bday[0] >= 1 && s.me.bday[0] <= 12, '生日也帶進來了', s.me.bday);
  eq([s.dist, s.day], ['port', 1], '戶籍星港：第 1 天在星港醒來');
  eq([s.attr.cha, s.attr.eq], [13, 14], '能力：魅力 10+3（逐夢者）、情商 10+2（熱心鄰里）+2（天賦 腳踏實地）');
  const cz = await page.evaluate(() => JSON.parse(localStorage.getItem('warmth.neon.citizen') || 'null'));
  eq([cz.v, cz.go, cz.name, cz.age, cz.gk, cz.car, cz.bg, cz.dist, cz.tal && cz.tal.attr], [1, 0, name, 25, 'f', 'busker', 'warm', 'port', 'eq'], '市民證（warmth.neon.citizen）的樣子對；進城之後 go 變成 0');
  await T.wait(700);
  eq((await T.save()).me.age, 25, '年齡存進存檔');
  const tx = await T.text();
  ok(/市民身份證 NNC-/.test(tx) || /戶籍登記於/.test(tx), '城市的紀錄寫著市民身份證已啟用');
  await T.shot('host-city-after-entry');
  // 再回標題：已經有存檔，市民證用過了 → 「繼續」
  await page.reload();
  await page.waitForFunction(() => window.NeonHost, null, { timeout: 30000 }); await T.wait(1200);
  ok(!!(await T.btn('繼續', true)), '重新整理：標題畫面有「繼續」');
  eq(T.errors, [], '這一段沒有頁面錯誤');
  await T.close();
}

/* ================= 在入境登記辦過手續、但沒有市民證 ================= */
{
  const T = await open(), page = T.page;
  section('只有入境登記的資料（nnc.citizen.v1）、沒有市民證');
  await T.ctx.addInitScript(() => { try { if (!localStorage.getItem('nnc.citizen.v1')) localStorage.setItem('nnc.citizen.v1', JSON.stringify({ done: true, a: { name: '林曉', pron: '他', age: 27, bMonth: 9, bDay: 3, cid: 'NNC-2049-000001' }, life: { origin: 'rider', upbring: 'owl', district: 'academy', entered: true } })); } catch (e) {} });
  await page.goto(CITY);
  await page.waitForFunction(() => window.NeonHost, null, { timeout: 30000 }); await T.wait(1500);
  eq((await T.snap()).scr, 'title', '不會自動開始，停在標題畫面');
  ok(!!(await T.btn('以市民「林曉」的身份開始')), '標題畫面出現「以市民「林曉」的身份開始」');
  await T.tap('以市民「林曉」的身份開始');
  await T.ready();
  const s = await T.snap();
  eq([s.me.name, s.me.age, s.me.gk, s.me.pron, s.me.origin, s.me.talent, s.dist, s.me.bday], ['林曉', 27, 'm', '他', 'rider', 'owl', 'academy', [9, 3]], '用入境登記的資料開始人生：名字、年齡、性別、出身、背景、戶籍都對');
  eq(T.errors, [], '這一段沒有頁面錯誤');
  await T.close();
}

await browser.close();
srv.close();
console.log('\n截圖：' + OUT);
console.log('結果：通過 ' + pass + '，失敗 ' + fail);
process.exit(fail ? 1 : 0);
