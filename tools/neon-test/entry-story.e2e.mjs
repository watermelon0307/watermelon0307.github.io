// 新霓市（os/NeonEntry.html）・劇情系統：瀏覽器端到端測試
// 用法（在 repo 根目錄）：node tools/neon-test/entry-story.e2e.mjs      （NEON_QUICK=1：全城模擬只跑 1 輪）
// 截圖放在 $NEON_SHOTS（預設 /tmp/neon-story/）
// 測的事：
//   一、新遊戲：列車到中央車站，開場自動演出；用滑鼠一句一句按完、選一個選項
//   二、物件與人物身上的故事按鈕、頭上的「！」、選擇之後拿到物品與旗標
//   三、手機「故事」手帳與行事曆
//   四、全城模擬：照真實條件（前置、時間、季節、熟悉度）把所有故事從頭玩到結局，每一段都真的上舞台演一次
//   五、每一段在「什麼旗標都沒有／全部都有」兩種狀態下各種選擇都試演，不能丟錯
//   六、季節曆與節慶
//   七、每日委託、邀約、心願
//   八、存檔與舊存檔
//   九、手機尺寸：對話框與選項不超出畫面
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = (process.env.NEON_SHOTS || path.join(process.env.TMPDIR || '/tmp', 'neon-story')).replace(/\/?$/, '/');
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]); const f = path.join(ROOT, u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${srv.address().port}`;

let pass = 0, fail = 0;
function ok(cond, msg, extra) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg + (extra !== undefined ? '（' + JSON.stringify(extra).slice(0, 900) + '）' : '')); } }
const section = (t) => console.log('\n〔' + t + '〕');
const QUICK = process.env.NEON_QUICK === '1';

const browser = await chromium.launch();
async function newPage(vp) {
  const ctx = await browser.newContext({ viewport: vp || { width: 1180, height: 820 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await ctx.route('**/*', (rt) => { const u = new URL(rt.request().url()); if (u.hostname !== '127.0.0.1') return rt.abort(); return rt.continue(); });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  await page.goto(BASE + '/os/NeonEntry.html#debug');
  await page.waitForFunction(() => window.__go && window.NNC && window.NEON_VENUES && window.NEON_STORY && window.NEON_MINI, null, { timeout: 30000 });
  return { ctx, page, errs };
}
/* 模擬「搬進公寓」之後的狀態（等同 settle()）：第一天、人在中央區、劇情從車站開始 */
const settle = (page, did) => page.evaluate((did) => {
  const l = window.NNC.life(); Object.assign(l, { entered: true, district: did, residence: '測試公寓 501 室', day: 1, min: 560, loc: 'district:center', money: 8000, weather: 'clear' });
  l.st = { energy: 90, hunger: 80, mood: 70, hygiene: 80 }; window.NEON_STORY.begin(); window.NNC.save(); window.__go('city');
}, did || 'green');
const dlg = (page) => page.evaluate(() => { const d = window.NEON_STORY._dlg, el = d.el; return { busy: window.NEON_STORY.busy(), open: !!el, text: el ? el.querySelector('.ns-text').textContent : '', name: el && !el.querySelector('.ns-name').hidden ? el.querySelector('.ns-name b').textContent : '', ch: el ? [...el.querySelectorAll('.ns-ch button')].map((x) => x.querySelector('span').textContent) : [], wait: !!(el && el.classList.contains('wait')), title: (document.querySelector('.ns-title b') || {}).textContent || '' }; });
/* 用滑鼠把一段演完：有選項就照 pick(選項陣列) 回傳的序號按，其他時候點對話框 */
async function playThrough(page, pick, max) {
  const seen = { lines: 0, choices: [], titles: [] };
  for (let i = 0; i < (max || 400); i++) {
    const s = await dlg(page); if (!s.busy) return seen;
    if (s.title) { if (!seen.titles.includes(s.title)) seen.titles.push(s.title); await page.locator('.ns-title').click({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(80); continue; }
    if (s.ch.length) { const k = pick ? pick(s.ch) : 0; seen.choices.push(s.ch[k]); await page.locator('.ns-ch button').nth(k).click(); await page.waitForTimeout(120); continue; }
    if (s.open && s.text) seen.lines++;
    await page.locator('.ns-dlg').click({ position: { x: 30, y: 30 }, timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(s.wait ? 60 : 110);
  }
  return seen;
}

/* ---------- 一、新遊戲開場 ---------- */
section('一、新遊戲：列車到站，開場自動演出');
const A = await newPage(); let page = A.page;
await settle(page, 'green');
await page.waitForSelector('.nv', { timeout: 8000 });
ok(await page.evaluate(() => { const h = window.NEON_VENUES.stage.here(); return h && h.did === 'center' && h.vid === 'station'; }), '搬進公寓之後，畫面自動來到中央車站');
await page.waitForFunction(() => window.NEON_STORY.busy(), null, { timeout: 6000 });
ok(true, '走進車站大廳，開場劇情自己開始');
ok(await page.evaluate(() => document.querySelector('.nv').classList.contains('nv-cut') && !!document.querySelector('.ns-dlg')), '演出時場所進入過場狀態、對話框出現');
await page.waitForTimeout(700); await page.screenshot({ path: OUT + '01-prologue.png' });
ok(await page.evaluate(() => { const l = window.NNC.life(), before = localStorage.length; window.NNC.save(); return window.__nncHold === true; }), '演出中不存檔（避免演到一半關掉只記一半）');
let shotChoice = false;
const seen1 = await playThrough(page, (ch) => { return 1; });
ok(seen1.titles.includes('抵達'), '出現章節卡「抵達」', seen1.titles);
ok(seen1.lines >= 10, '一句一句按完了 ' + seen1.lines + ' 句');
ok(seen1.choices.length === 1 && seen1.choices[0] === '看起來這麼明顯嗎？', '中間有一個選擇，按了第二個', seen1.choices);
const st1 = await page.evaluate(() => { const s = window.NEON_STORY.state(); return { b: s.b, f: s.f, n: s.n, cut: document.querySelector('.nv').classList.contains('nv-cut'), dlg: !!document.querySelector('.ns-dlg'), fr: window.NEON_VENUES.frOf('黃站務員'), hold: window.__nncHold }; });
ok(st1.b['arrival/arrive'] === 1 && st1.f.tag_seen === 1, '開場演完：記下這一段、留下「椅子底下有東西」的伏筆', st1);
ok(st1.n.arrival && st1.n.citizen, '手帳多了「抵達」與「新市民報到」兩條故事');
ok(!st1.cut && !st1.dlg && !st1.hold, '演完回到可以自由走動的狀態');
ok(st1.fr >= 1, '和黃站務員的熟悉度增加了');
ok(await page.evaluate(() => { const v = window.NEON_VENUES.list('center').find((x) => x.id === 'station'); const m = window.NEON_STORY.marks(v, v.rooms[0]); return !!m.objs.bench; }), '月台長椅頭上有故事標記');
await page.waitForTimeout(500); await page.screenshot({ path: OUT + '02-after-prologue.png' });

/* ---------- 二、物件與人物身上的故事 ---------- */
section('二、物件／人物的故事按鈕與選擇的後果');
await page.locator('button.nv-h[aria-label="月台長椅"]').click();
await page.waitForSelector('.nv-sact', { timeout: 8000 });
const sact = await page.evaluate(() => [...document.querySelectorAll('.nv-sact')].map((b) => b.textContent));
ok(sact.length === 1 && /看看椅子底下的東西/.test(sact[0]), '走到長椅，卡片最上面多了一顆故事按鈕', sact);
await page.screenshot({ path: OUT + '03-story-button.png' });
await page.locator('.nv-sact').first().click();
await page.waitForFunction(() => window.NEON_STORY.busy(), null, { timeout: 4000 });
const seen2 = await playThrough(page, (ch) => ch.findIndex((t) => /先收著/.test(t)));
ok(seen2.titles.includes('行李牌上的名字'), '第一次遇到這條故事，出現故事名稱卡', seen2.titles);
ok(seen2.choices.length === 1 && /先收著/.test(seen2.choices[0]), '四個選項裡選了「先收著，再想想」', seen2.choices);
const st2 = await page.evaluate(() => { const s = window.NEON_STORY.state(), l = window.NNC.life(); return { tag: l.inv['ce.lost_tag'], f: s.f, vf: window.NEON_VENUES.flag('ce_tag_found') }; });
ok(st2.tag === 1 && st2.f.tag_have === 1 && st2.f.tag_taken === 1 && !st2.f.tag_hand, '拿到行李吊牌，只留下「自己保管」這條路的旗標', st2);
ok(await page.evaluate(() => { const v = window.NEON_VENUES.list('center').find((x) => x.id === 'station'); return !window.NEON_STORY.marks(v, v.rooms[0]).objs.bench; }), '長椅上的標記消失（這一段不會重複發生）');
/* 找劉阿姨報到：人物卡上的故事按鈕 */
await page.evaluate(() => { window.NEON_VENUES.close(true); const l = window.NNC.life(); l.min = 600; window.NEON_VENUES.open('center', 'cityhall'); });
await page.waitForSelector('button.nv-h.npc', { timeout: 6000 });
ok(await page.evaluate(() => { const v = window.NEON_VENUES.list('center').find((x) => x.id === 'cityhall'); return !!window.NEON_STORY.marks(v, v.rooms[0]).npcs['劉阿姨・服務志工']; }), '市政府的劉阿姨頭上有故事標記');
await page.locator('button.nv-h.npc[aria-label^="劉阿姨"]').click();
await page.waitForSelector('.nv-sact', { timeout: 8000 });
await page.locator('.nv-sact').first().click();
await page.waitForFunction(() => window.NEON_STORY.busy(), null, { timeout: 4000 });
const seen3 = await playThrough(page, (ch) => ch.findIndex((t) => /介紹這座城市/.test(t)));
ok(/介紹這座城市/.test(seen3.choices[0] || ''), '報到時選了「可以先介紹這座城市嗎？」', seen3.choices);
const st3 = await page.evaluate(() => { const s = window.NEON_STORY.state(), l = window.NNC.life(); return { f: s.f, book: l.inv['st.welcome_book'], read: (l.skill || {}).read || 0, name: window.NEON_VENUES.itemName('st.welcome_book') }; });
ok(st3.f.city_tour && st3.f.seven_slots && st3.book === 1 && st3.name === '新市民手冊', '聽完城市導覽：拿到新市民手冊、注意到模型底座有第七格', st3);
/* 還沒辦市民卡 → 下一段的按鈕是灰的，而且說明原因 */
await page.locator('button.nv-h.npc[aria-label^="劉阿姨"]').click(); await page.waitForSelector('.nv-sact', { timeout: 8000 });
const gray = await page.evaluate(() => { const b = document.querySelector('.nv-sact'); return { dis: b.getAttribute('aria-disabled'), t: b.textContent }; });
ok(gray.dis === 'true' && /市民服務終端/.test(gray.t), '還沒辦市民卡：「市民卡辦好了」是灰的，並寫出要先做什麼', gray);
await page.evaluate(() => { window.NEON_VENUES.flag('ce_citizen', 1); window.NEON_VENUES.stage.refresh(); });
await page.locator('button.nv-h.npc[aria-label^="劉阿姨"]').click(); await page.waitForSelector('.nv-sact:not([aria-disabled="true"])', { timeout: 8000 });
const m0 = await page.evaluate(() => window.NNC.life().money);
await page.locator('.nv-sact').first().click(); await page.waitForFunction(() => window.NEON_STORY.busy(), null, { timeout: 4000 });
await playThrough(page);
const st4 = await page.evaluate(() => { const s = window.NEON_STORY.state(), l = window.NNC.life(); return { e: s.e.citizen, money: l.money, mem: s.mem.length }; });
ok(st4.e && st4.e.id === 'stamped' && st4.money === m0 + 500 && st4.mem === 1, '辦好市民卡再回來：蓋歡迎章、領 500 補助、多一段共同回憶，故事告一段落', st4);

/* ---------- 三、手機：故事手帳、行事曆 ---------- */
section('三、手機「故事」與行事曆');
await page.evaluate(() => window.NEON_VENUES.close(true)); await page.waitForTimeout(300);
await page.locator('#dock [data-dock="story"]').click(); await page.waitForSelector('.nsj', { timeout: 6000 });
const j1 = await page.evaluate(() => { const el = document.querySelector('.nsj'); return { cards: [...el.querySelectorAll('.nsj-card:not(.done):not(.rumor) > b')].map((b) => b.textContent), done: [...el.querySelectorAll('.nsj-card.done > b')].map((b) => b.textContent), next: [...el.querySelectorAll('.nsj-next span')].map((b) => b.textContent), tabs: [...el.querySelectorAll('.nsj-tabs button')].map((b) => b.textContent) }; });
ok(j1.cards.includes('抵達') && j1.cards.includes('行李牌上的名字'), '手帳列出進行中的故事', j1.cards);
ok(j1.done.includes('新市民報到'), '「新市民報到」在已經告一段落那一區', j1.done);
ok(j1.next.some((t) => /郵局|阿嬤|公寓/.test(t)), '每條故事都有「下一步」提示', j1.next);
await page.screenshot({ path: OUT + '04-journal.png' });
for (const [i, name] of [[1, '委託'], [2, '回憶'], [3, '紀事']]) { await page.locator('.nsj-tabs button').nth(i).click(); await page.waitForTimeout(120); ok(await page.evaluate(() => document.querySelector('.nsj').textContent.length > 20), '手帳分頁「' + name + '」開得起來'); if (i === 2) ok(await page.evaluate(() => /歡迎章/.test(document.querySelector('.nsj').textContent)), '回憶分頁記著劉阿姨的歡迎章'); if (i === 3) ok(await page.evaluate(() => /走進過的場所/.test(document.querySelector('.nsj').textContent)), '紀事分頁有「到今天為止」的回顧'); }
await page.screenshot({ path: OUT + '05-journal-city.png' });
const cal = await page.evaluate(() => { const el = window.NEON_STORY.calendarEl(); return { days: el.querySelectorAll('.nsc-d').length, fest: [...el.querySelectorAll('.nsc-d.fest small')].map((x) => x.textContent), today: el.querySelector('.nsc-d.today b').textContent, up: [...el.querySelectorAll('.nsj-card > b')].map((b) => b.textContent) }; });
ok(cal.days === 14 && cal.today === '1' && cal.fest.includes('野餐'), '行事曆：一季 14 格、今天是 1 日、第 7 天標著節慶', cal);
ok(cal.up.includes('櫻花野餐日'), '行事曆「接下來」列出最近的節慶', cal.up);
ok(A.errs.length === 0, '到這裡沒有任何錯誤', A.errs.slice(0, 5));
await A.ctx.close();

/* ---------- 四、全城模擬 ---------- */
section('四、全城模擬：照真實條件把所有故事玩到結局（每一段都上舞台演）');
const SIM = async (seed, days) => {
  const B = await newPage(); const p = B.page;
  await settle(p, ['green', 'alley', 'harbor'][seed % 3]);
  const res = await p.evaluate(async ([seed, days]) => {
    window.__storyNoAuto = true; const NS = window.NEON_STORY, NV = window.NEON_VENUES, l = window.NNC.life(), vs = l.vs; l.money = 30000;
    let x = (seed * 2654435761) >>> 0; const rnd = () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) >>> 8;
    const pick = (opts) => { const okk = opts.map((o, i) => (o.why ? -1 : i)).filter((i) => i >= 0); return okk[rnd() % okk.length]; };
    const played = [], helped = {}, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const help = (b) => {                                    // 玩家自己辦得到的條件：替他辦好（交朋友、帶錢、辦市民卡……）；時間、季節、前置不幫
      const w = b.when || {}; let did = false;
      for (const k of Object.keys(w.fr || {})) if ((vs.fr[k] || 0) < w.fr[k]) { vs.fr[k] = w.fr[k]; vs.met[k] = vs.met[k] || l.day; did = true; }
      for (const k of Object.keys(w.item || {})) if (!k.startsWith('st.') && (l.inv[k] || 0) < w.item[k]) { l.inv[k] = w.item[k]; did = true; }
      if (w.money != null && l.money < w.money) { l.money = w.money + 500; did = true; }
      for (const k of [].concat(w.vflag || [])) if (!vs.f[k]) { vs.f[k] = 1; did = true; }
      for (const k of Object.keys(w.skill || {})) { l.skill = l.skill || {}; if ((l.skill[k] || 0) < w.skill[k]) { l.skill[k] = w.skill[k]; did = true; } }
      for (const k of Object.keys(w.st || {})) if (l.st[k] < w.st[k]) { l.st[k] = 100; did = true; }
      if (w.wx && ![].concat(w.wx).includes(l.weather)) { l.weather = [].concat(w.wx)[0]; did = true; }
      if (w.nwx && [].concat(w.nwx).includes(l.weather)) { l.weather = 'clear'; did = true; }
      if (did) helped[b.key] = 1; return did;
    };
    const goto = async (b) => {                              // 把玩家放到這一段發生的地方
      let did = b.at.did, vid = b.at.vid, rid = b.at.room || 'main';
      if (b.trig === 'talk') { const e = NV.npc(b.at.npc); did = e.did; vid = e.vid; rid = e.room; }
      if (b.trig === 'home' || !vid) { if (NV.active()) NV.close(true); l.loc = 'home'; return true; }
      const here = NV.stage.here(); const v = NV.list(did).find((q) => q.id === vid), ri = v.rooms.findIndex((r) => r.id === rid);
      if (!here || here.did !== did || here.vid !== vid) { if (NV.active()) NV.close(true); const mm = l.min; if (!NV.isOpen(v)) l.min = Math.round((v.open[0] % 24) * 60) + 30; l.loc = 'district:' + did; vs.fee[did + '/' + vid] = l.day; NV.open(did, vid); l.min = mm; if (!NV.active()) return false; }
      if (NV._ui().ri !== ri) { for (let i = 1; i <= ri; i++) { const nd = v.rooms[i].need; if (nd) { if (nd.flag) vs.f[nd.flag] = 1; if (nd.item) for (const k of Object.keys(nd.item)) l.inv[k] = Math.max(l.inv[k] || 0, nd.item[k]); if (nd.skill) { l.skill = l.skill || {}; for (const k of Object.keys(nd.skill)) l.skill[k] = Math.max(l.skill[k] || 0, nd.skill[k]); } } } NV._goRoom(ri); }
      return NV._ui().ri === ri;
    };
    const beats = NS._beats(), SLOTS = [90, 570, 810, 990, 1170, 1350, 1410];    // 凌晨 1:30 到晚上 23:30
    for (let d = 0; d < days; d++) {
      for (const slot of SLOTS) {
        l.min = slot; NS.tick();
        for (let guard = 0; guard < 40; guard++) {
          let cand = beats.filter((b) => b.trig !== 'msg' && NS._ready(b)); for (const b of cand) if (NS._why(b)) help(b);
          cand = cand.filter((b) => NS._avail(b)); if (!cand.length) break;
          const b = cand[rnd() % cand.length]; if (!(await goto(b))) { played.push('!goto ' + b.key); break; }
          const t0 = l.min; await NS._play(b, { fast: true, pick, gameScore: rnd() % 2 ? 100 : 0 }); l.min = Math.max(t0, Math.min(l.min, t0 + 20)); played.push(b.key);
          if (played.length % 12 === 0) await sleep(0);
        }
      }
      if (NV.active()) NV.close(true); l.loc = 'home'; l.day += 1; l.min = 470; NS.tick();
    }
    const s = NS.state(), sts = NS._stories();
    return { played, ends: Object.fromEntries(Object.entries(s.e).map(([k, v]) => [k, v.id])), open: sts.filter((st) => !s.e[st.id]).map((st) => ({ id: st.id, n: st.n, kind: st.kind, known: !!s.n[st.id], step: st.beats.filter((b) => s.b[b.key]).map((b) => b.id), wait: st.beats.filter((b) => NS._ready(b)).map((b) => b.id + ':' + (NS._why(b) || 'ok')) })),
      total: sts.length, mem: s.mem.length, hist: s.hist.map((h) => h.t), msgs: l.msgs.length, req: s.c.reqDone || 0, helped: Object.keys(helped).length, day: l.day, beatsAll: beats.length };
  }, [seed, days]);
  await p.screenshot({ path: OUT + 'sim-' + seed + '.png' });
  const errs = B.errs.slice(); await B.ctx.close(); return { res, errs };
};
const seeds = QUICK ? [1] : [1, 2, 3, 4], endSeen = {}, beatSeen = new Set(); let beatsAll = 0;
for (const seed of seeds) {
  const { res, errs } = await SIM(seed, 64); beatsAll = res.beatsAll;
  for (const [k, v] of Object.entries(res.ends)) (endSeen[k] || (endSeen[k] = new Set())).add(v); for (const k of res.played) beatSeen.add(k);
  const stuck = res.open.filter((o) => o.kind !== 'festival');
  ok(stuck.length === 0, '第 ' + seed + ' 輪：64 天內 ' + res.total + ' 個故事全部走到結局（演了 ' + res.played.length + ' 段、' + res.mem + ' 段回憶、' + res.hist.length + ' 則紀事、收到 ' + res.msgs + ' 則訊息）', stuck);
  ok(!res.played.some((k) => k.startsWith('!goto')), '第 ' + seed + ' 輪：每一段發生的地方都走得到', res.played.filter((k) => k.startsWith('!goto')));
  ok(['fest_spring', 'fest_summer', 'fest_autumn', 'fest_winter'].every((k) => res.ends[k] || res.played.includes(k + '/open')), '第 ' + seed + ' 輪：一年四個節慶都參加到了', Object.keys(res.ends).filter((k) => k.startsWith('fest')));
  ok(errs.length === 0, '第 ' + seed + ' 輪：過程沒有任何錯誤', errs.slice(0, 6));
}
const multi = Object.entries(endSeen).filter(([, v]) => v.size > 1).length;
console.log('    結局分布：' + Object.entries(endSeen).map(([k, v]) => k + '＝' + [...v].join('／')).join('　'));
ok(QUICK || multi >= 3, '不同的選擇真的走到不同的結局（' + multi + ' 個故事出現過兩種以上結局）');

/* ---------- 五、每一段、各種選擇 ---------- */
section('五、每一段都在不同狀態下試演（不開畫面，只跑劇本與結果）');
const C = await newPage(); page = C.page; await settle(page, 'green');
const gate = await page.evaluate(() => {                     // 有時間條件的段落：那段時間真的去得了嗎
  const NV = window.NEON_VENUES, NS = window.NEON_STORY, l = window.NNC.life(), m0 = l.min, bad = [];
  const inH = (r, hr) => { const a = r[0], z = r[1]; if (z > 24) return hr >= a || hr < z - 24; return a <= z ? hr >= a && hr < z : hr >= a || hr < z; };
  for (const b of NS._beats()) { const w = b.when || {}; if (!w.hour) continue; let did = b.at && b.at.did, vid = b.at && b.at.vid; const npc = b.at && b.at.npc;
    if (npc && !vid) { const e = NV.npc(npc); if (e) { did = e.did; vid = e.vid; } } if (!vid) continue;
    const v = NV.list(did).find((q) => q.id === vid); let n = 0;
    for (let m = 0; m < 1440; m += 30) { if (!inH(w.hour, m / 60)) continue; l.min = m; let fine = NV.isOpen(v); if (fine && npc) { const wh = NV.npcWhere(npc); fine = !!(wh && wh.did === did && wh.vid === vid); } if (fine) n++; }
    if (!n) bad.push(b.key); }
  l.min = m0; return bad;
});
ok(!gate.length, '有時間條件的段落：那段時間場所有開、要找的人也在', gate);
const dry = await page.evaluate(async () => {
  window.__storyNoAuto = true; const NS = window.NEON_STORY, NV = window.NEON_VENUES, beats = NS._beats(), l = window.NNC.life(); if (NV.active()) NV.close(true);
  const flags = new Set(), items = new Set(); const walk = (sc) => { for (const op of sc || []) { if (!op) continue; for (const f of [].concat(op.flag || [])) flags.add(f); for (const k of Object.keys(op.take || {})) items.add(k); for (const k of ['then', 'else', 'win', 'lose']) if (op[k]) walk(op[k]); for (const c of op.ch || []) { for (const f of [].concat(c.flag || [])) flags.add(f); for (const k of Object.keys(c.take || {})) items.add(k); for (const k of Object.keys((c.need || {}).item || {})) items.add(k); walk(c.then); } } };
  for (const b of beats) walk(b.scene);
  let runs = 0, picks = 0; const bad = [], noEnd = [];
  for (const b of beats) { if (b.trig === 'msg') continue;
    for (let v = 0; v < 6; v++) {
      const s = NS.state(); for (const k of Object.keys(s.f)) delete s.f[k]; s.b = {}; s.e = {}; s.mem = []; s.hist = []; s.q = []; l.inv = {}; l.money = v % 2 ? 0 : 9000;
      if (v >= 3) { for (const f of flags) s.f[f] = 1; for (const k of items) l.inv[k] = 3; l.inv.snack = 2; }
      let x = (v + 1) * 7919; const before = JSON.stringify(s.b);
      const okk = await NS._play(b, { dry: true, gameScore: v % 2 ? 100 : 0, pick: (opts) => { picks++; const a = opts.map((o, i) => (o.why ? -1 : i)).filter((i) => i >= 0); x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return a[(x >>> 8) % a.length]; } });
      runs++; if (!okk || !NS.state().b[b.key]) bad.push(b.key + '#' + v);
      if (l.money < 0 || Object.values(l.inv).some((n) => n < 0)) bad.push(b.key + ' 數值變負的');
    } }
  return { runs, picks, bad, beats: beats.length };
});
ok(dry.bad.length === 0, dry.beats + ' 段 × 6 種狀態＝試演 ' + dry.runs + ' 次、做了 ' + dry.picks + ' 次選擇，全部演得完', dry.bad.slice(0, 12));
ok(C.errs.length === 0, '試演過程沒有任何錯誤', C.errs.slice(0, 6));
console.log('    全城模擬實際上過舞台的段落：' + beatSeen.size + '／' + beatsAll);

/* ---------- 六、季節曆與節慶 ---------- */
section('六、季節曆與節慶');
const calr = await page.evaluate(() => { const NS = window.NEON_STORY, l = window.NNC.life(), out = {}; for (const d of [1, 7, 14, 15, 28, 29, 43, 56, 57]) { l.day = d; out[d] = NS.dayLabel() + '|' + NS.seasonKey() + '|' + NS.treeC(); } l.day = 21; const f = NS.festToday(); out.f = f ? f.n : ''; l.day = 22; out.nf = !NS.festToday(); return out; });
ok(/^春 1 日・週一\|spring/.test(calr[1]) && /^春 14 日/.test(calr[14]) && /^夏 1 日・週一\|summer/.test(calr[15]) && /^秋 1 日/.test(calr[29]) && /^冬 1 日/.test(calr[43]) && /^冬 14 日/.test(calr[56]) && /^春 1 日/.test(calr[57]), '一季 14 天、一年 56 天，第 57 天回到春 1 日', calr);
ok(/F\|/.test(calr[7]) && calr.f === '盛夏煙火夜' && calr.nf, '春 7 日是節慶（街景會換成節慶版）；夏 7 日是煙火夜；隔天就不是', calr);
ok(new Set([calr[1], calr[15], calr[29], calr[43]].map((s) => s.split('|')[2])).size === 4, '四季的行道樹顏色都不一樣');
const fest = await page.evaluate(async () => {
  const NS = window.NEON_STORY, NV = window.NEON_VENUES, l = window.NNC.life(), s = NS.state(); s.b = {}; s.e = {}; l.day = 6; l.min = 480; NS.tick(); l.day = 7; l.min = 480; const m0 = l.msgs.length; NS.tick(); const told = l.msgs.slice(0, l.msgs.length - m0).concat(l.msgs.slice(-3)).some((m) => /櫻花野餐日/.test(m.t));
  l.min = 660; NV.open('green', 'park'); const v = NV.list('green').find((q) => q.id === 'park'); const hint = NS.hereHint(v, v.rooms[0]);
  const mark = NS.venueMark('green', 'park'); l.min = 21 * 60; const late = NS._beats().filter((b) => b.s.id === 'fest_spring').some((b) => NS._avail(b)); NV.close(true); return { told, hint, mark, late };
});
ok(fest.told && /櫻花野餐日/.test(fest.hint) && fest.mark && !fest.late, '節慶當天：手機收到通知、會場有提示與標記；過了時間就結束', fest);
const badge = await page.evaluate(async () => { const l = window.NNC.life(); l.day = 7; l.min = 660; l.district = 'green'; l.loc = 'district:green'; window.__go('home'); window.__go('city'); await new Promise((r) => setTimeout(r, 900)); const c = document.querySelector('#cvDistrict .pl-v[data-vid="park"]'), t = c && c.querySelector('.pl-prog.has-story'); const o = [...document.querySelectorAll('#cvDistrict .pl-v')].find((x) => !x.querySelector('.has-story')); return c && t ? { h: t.getBoundingClientRect().height, card: c.getBoundingClientRect().height, other: o ? o.getBoundingClientRect().height : 0, pos: getComputedStyle(t).position } : null; });
ok(badge && badge.h < 30 && badge.pos === 'static' && Math.abs(badge.card - badge.other) < 40, '場所列表上的「有故事」是一個小標籤，不會蓋住整張卡片', badge);

/* ---------- 七、每日委託、邀約、心願 ---------- */
section('七、每日委託、邀約、心願');
const daily = await page.evaluate(() => {
  const NS = window.NEON_STORY, NV = window.NEON_VENUES, l = window.NNC.life(), s = NS.state(), vs = l.vs; s.req = []; s.inv = null; l.msgs = [];
  for (const n of ['黃站務員', '林姐・失物招領', '劉阿姨・服務志工', '墨婆婆・店主']) { vs.met[n] = 1; vs.fr[n] = 7; }
  const kinds = {}, items = []; let inv = 0, texts = 0, bad = [];
  for (let d = 60; d < 100; d++) { l.day = d; l.min = 480; s.req = []; NS.tick(); for (const c of s.req) { kinds[c.k] = (kinds[c.k] || 0) + 1; if (c.k === 'bring') { items.push(c.item); if (!NV.canUse(c.item)) bad.push(c.item); if (!NS._buyables().some((b) => b.item === c.item)) bad.push('買不到 ' + c.item); } } if (s.inv && s.inv.d === d) inv++; }
  texts = l.msgs.filter((m) => ['黃站務員', '林姐', '劉阿姨', '墨婆婆'].includes(m.f)).length;
  /* 完成一件「帶東西」的委託 */
  s.req = [{ id: 't1', k: 'bring', who: '黃站務員', item: 'snack', vn: '便利商店', did: 'center', rw: 200, d: l.day, due: l.day + 3, t: '幫我帶包零食。' }]; l.inv.snack = 1; const m0 = l.money, f0 = vs.fr['黃站務員'];
  const v = NV.list('center').find((q) => q.id === 'station'), acts = NS.npcActs(v, v.rooms[0], { p: NV.npc('黃站務員').p }); const a = acts.find((q) => /交付委託/.test(q.t)); if (a) a.run();
  const wishes = (s.wish || {}).list || [];
  return { kinds, n: items.length, bad, inv, texts, paid: l.money - m0, fr: vs.fr['黃站務員'] - f0, left: s.req.length, snack: l.inv.snack, wishes: wishes.length, done: s.c.reqDone };
});
ok(daily.kinds.bring > 0 && (daily.kinds.help > 0 || daily.kinds.relay > 0) && daily.bad.length === 0, '40 天裡出現了帶東西／幫忙／轉交等委託，要帶的東西都真的買得到', daily);
ok(daily.inv > 0 && daily.texts > 0, '熟人會主動約你（' + daily.inv + ' 次）、傳訊息（' + daily.texts + ' 則）');
ok(daily.paid === 200 && daily.fr === 2 && daily.left === 0 && daily.snack === 0, '把東西交給委託人：拿到酬謝、熟悉度 +2、東西交出去、委託消失', daily);
ok(daily.wishes === 3, '每天有 3 個心願');

/* ---------- 八、存檔與舊存檔 ---------- */
section('八、存檔與舊存檔');
await page.evaluate(() => { const l = window.NNC.life(), s = window.NEON_STORY.state(); l.day = 3; s.b = { 'tag/find': 2 }; s.f = { tag_have: 1 }; s.e = { citizen: { id: 'stamped', t: '', d: 2 } }; s.mem = [{ d: 2, w: '', t: '測試回憶' }]; s.hist = [{ d: 2, t: '測試紀事' }]; window.NNC.save(); });
await page.waitForTimeout(900); await page.reload(); await page.waitForFunction(() => window.__go && window.NNC && window.NEON_STORY, null, { timeout: 30000 });
const sv = await page.evaluate(() => { const s = (window.NNC.life().story) || {}; return { b: s.b, f: s.f, e: s.e && s.e.citizen && s.e.citizen.id, mem: (s.mem || []).length, hist: (s.hist || []).length }; });
ok(sv.b && sv.b['tag/find'] === 2 && sv.f.tag_have === 1 && sv.e === 'stamped' && sv.mem === 1 && sv.hist === 1, '重新整理之後，故事進度、旗標、結局、回憶、紀事都還在', sv);
const old = await page.evaluate(() => { const l = window.NNC.life(); l.story = {}; l.day = 9; l.entered = true; l.loc = 'home'; l.msgs = []; window.__go('city'); const s = window.NEON_STORY.state(); return { vet: s.f.veteran, nc: s.f.newcomer, go: s.go, msg: l.msgs.some((m) => /開始有故事了/.test(m.t)) }; });
await page.waitForTimeout(900);
ok(old.vet === 1 && !old.nc && !old.go && old.msg && !(await page.evaluate(() => window.NEON_VENUES.active())), '舊存檔（沒有劇情資料）：不重播開場、不會被帶去車站，只收到一則說明訊息', old);
ok(await page.evaluate(() => { const NS = window.NEON_STORY; return NS._beats().filter((b) => b.s.id === 'citizen' || b.s.id === 'tag').some((b) => NS._avail(b)) && !NS._beats().filter((b) => b.s.id === 'arrival').some((b) => NS._avail(b)); }), '舊存檔一樣遇得到「新市民報到」「行李牌」，只是沒有抵達那一段');
ok(C.errs.length === 0, '到這裡沒有任何錯誤', C.errs.slice(0, 6));
await C.ctx.close();

/* ---------- 九、手機尺寸 ---------- */
section('九、手機尺寸（390×844）');
const P = await newPage({ width: 390, height: 844 }); page = P.page; await settle(page, 'green');
await page.waitForFunction(() => window.NEON_STORY.busy(), null, { timeout: 12000 });
let fit = null;
for (let i = 0; i < 60; i++) { const s = await dlg(page); if (s.ch.length) { fit = await page.evaluate(() => { const r = (e) => e.getBoundingClientRect(), box = r(document.querySelector('.ns-box')), room = r(document.querySelector('.nv-room')), W = innerWidth, H = innerHeight; const opts = [...document.querySelectorAll('.ns-opt')].map(r); return { in: box.left >= 0 && box.right <= W + 0.5 && box.bottom <= H + 0.5 && box.top >= 0, opts: opts.length, h44: opts.every((o) => o.height >= 44), clear: box.top >= room.bottom - 40, over: document.documentElement.scrollWidth > W + 1 }; }); await page.screenshot({ path: OUT + '06-phone-choice.png' }); break; }
  if (s.title) await page.locator('.ns-title').click().catch(() => {}); else await page.locator('.ns-dlg').click({ position: { x: 20, y: 20 } }).catch(() => {}); await page.waitForTimeout(120); }
ok(fit && fit.in && !fit.over, '對話框完整在畫面裡，沒有橫向捲動', fit);
ok(fit && fit.opts === 3 && fit.h44, '三個選項都按得到（高度 44 以上）', fit);
ok(fit && fit.clear, '對話框沒有蓋住房間裡的人', fit);
await playThrough(page, () => 0);
ok(await page.evaluate(() => !window.NEON_STORY.busy() && !!window.NEON_STORY.state().b['arrival/arrive']), '手機上一樣可以把開場按完');
ok(P.errs.length === 0, '手機尺寸沒有任何錯誤', P.errs.slice(0, 6));
await P.ctx.close();

await browser.close(); srv.close();
console.log('\n劇情系統：共 ' + pass + ' 過、' + fail + ' 失敗　截圖在 ' + OUT);
process.exit(fail ? 1 : 0);
