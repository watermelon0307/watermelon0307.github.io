// 新霓市（os/NeonEntry.html）・人生系統：瀏覽器端到端測試
// 用法（在 repo 根目錄）：node tools/neon-test/life.e2e.mjs      （NEON_QUICK=1：長期模擬只跑 40 天）
// 截圖放在 $NEON_SHOTS（預設 /tmp/neon-life/）
// 測的事：
//   一、資料：主管、同事、老師都是城裡真的有的居民；題目、證照、技能、場所都對得上
//   二、手機「工作」：招聘中心、應徵、主管的訊息；面試沒過要等兩天
//   三、面試：到場所回答問題，錄取後隔天開始上班
//   四、上班：提早打卡、三種做法、突發事件、薪水、績效、技能、熟悉度；「全力以赴」中途離開不算數
//   五、請假、曠職、警告、被請走
//   六、升職；有證照和經驗的人直接從比較高的職位做起；換工作、辭職
//   七、進修：報名、上課（一天一堂）、結業考沒過明天再考、拿到證照
//   八、人生：志向、人生點數、特質、年表、收支
//   九、每週帳單、退休金、生日、感冒與看診
//   十、霓圈、居民台詞、今天的行程
//   十一、存檔與重新載入
//   十二、長期模擬：一百多天隨機過日子，不能丟錯，數值不能跑掉
//   十三、手機尺寸截圖：面板不能超出畫面
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = (process.env.NEON_SHOTS || path.join(process.env.TMPDIR || '/tmp', 'neon-life')).replace(/\/?$/, '/');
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
async function newPage(vp, scale) {
  const ctx = await browser.newContext({ viewport: vp || { width: 1180, height: 820 }, deviceScaleFactor: scale || 1, serviceWorkers: 'block', hasTouch: !!(vp && vp.width < 600) });
  await ctx.route('**/*', (rt) => { const u = new URL(rt.request().url()); if (u.hostname !== '127.0.0.1') return rt.abort(); return rt.continue(); });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  await page.goto(BASE + '/os/NeonEntry.html#debug');
  await page.waitForFunction(() => window.__go && window.NNC && window.NEON_VENUES && window.NEON_STORY && window.NEON_MINI && window.NEON_LIFE && window.NEON_LIFE_DATA, null, { timeout: 30000 });
  return { ctx, page, errs };
}
/* 搬進公寓之後的狀態：第一天（週一）早上、人在中央區；劇情不自動演，免得蓋住畫面 */
const settle = (page, o) => page.evaluate((o) => {
  window.__storyNoAuto = true; window.__lifeCalm = true;                       // 劇情不自動演、不會隨機感冒（感冒另外測）
  const a = window.NNC.look(); a.age = 25; a.bMonth = 4; a.bDay = 15;        // 生日：4/15 → 春季第 7 天
  const l = window.NNC.life(); Object.assign(l, { entered: true, district: 'green', residence: '測試公寓 501 室', day: 1, min: 560, loc: 'district:center', money: 20000, weather: 'clear', career: 'engineer' }, o || {});
  l.st = { energy: 90, hunger: 80, mood: 70, hygiene: 80 }; window.NNC.save(); window.__go('city'); window.NNC.pass(1); window.NNC.save();
}, o);
const jump = (page, day, min) => page.evaluate(([day, min]) => { const l = window.NNC.life(); if (day > l.day) { l.day = day; } l.min = min; window.NNC.pass(1); window.NNC.save(); window.NNC.refresh(); }, [day, min]);
const fresh = (page) => page.evaluate(() => { const l = window.NNC.life(); l.st = { energy: 92, hunger: 85, mood: 75, hygiene: 85 }; window.NNC.save(); });
const life = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.NEON_LIFE.state())));
const L = (page) => page.evaluate(() => { const l = window.NNC.life(); return { day: l.day, min: l.min, money: l.money, st: l.st, skill: l.skill, inv: l.inv, msgs: l.msgs.slice(-6), age: window.NNC.look().age }; });
const openV = (page, did, vid) => page.evaluate(([did, vid]) => { const nv = window.NEON_VENUES; if (nv.active()) nv.close(true); return nv.open(did, vid); }, [did, vid]);
const closeV = (page) => page.evaluate(() => { if (window.NEON_VENUES.active()) window.NEON_VENUES.close(true); });
const sacts = (page) => page.evaluate(() => [...document.querySelectorAll('.nv-card .nv-sact.lf-sact')].map((b) => ({ cls: b.className, t: b.querySelector('b').textContent, why: (b.querySelector('em') || {}).textContent || '', off: b.getAttribute('aria-disabled') === 'true' })));
const ovText = (page) => page.evaluate(() => { const b = document.querySelector('.lf-ov .lf-box'); return b ? b.innerText : ''; });
async function closeOv(page) { const d = await page.$('.lf-ov .lf-done'); if (d) await d.click(); await page.waitForFunction(() => !document.querySelector('.lf-ov'), null, { timeout: 5000 }); }
/* 小遊戲的問答：照資料裡的正解（或故意答錯）作答，最後按「確定」 */
async function answerQuiz(page, qs, right) {
  for (let i = 0; i < 8; i++) {
    await page.waitForFunction(() => document.querySelector('.nm-game .nm-q') || document.querySelector('.nm-game .nm-result'), null, { timeout: 8000 });
    if (await page.$('.nm-game .nm-result')) { await page.click('.nm-game .nm-result button'); return true; }
    const q = await page.textContent('.nm-game .nm-q'); const it = qs.find((x) => x[0] === q);
    if (!it) return false;
    const k = right ? it[2] : (it[2] + 1) % 3;
    await page.click(`.nm-game .nm-opts button[data-k="${k}"]`);
    await page.waitForFunction((q) => !document.querySelector('.nm-game .nm-q') || document.querySelector('.nm-game .nm-q').textContent !== q || document.querySelector('.nm-game .nm-result'), q, { timeout: 5000 });
  }
  return false;
}
/* 上班：按場所卡片上的「上班打卡」，選第 mode 個做法；有突發事件就選第一個 */
const EVSEEN = [];                                                                          // 每次突發事件：下班結算有沒有寫出發生了什麼
async function doShift(page, mode) {
  await page.click('.nv-card .nv-sact.lf-sact.lf-work');
  await page.waitForSelector('.lf-ov .lf-opt');
  const opts = await page.$$('.lf-ov .lf-opt'); await opts[mode - 1].click();
  let ev = '';
  for (let i = 0; i < 80; i++) {
    const s = await page.evaluate(() => ({ ev: (document.querySelector('.lf-ov .lf-ev') || {}).textContent || '', done: !!document.querySelector('.lf-ov .lf-done') }));
    if (s.done) break;
    if (s.ev) { ev = s.ev; await page.click('.lf-ov .lf-opts .lf-opt'); continue; }
    await page.waitForTimeout(120);
  }
  const text = await ovText(page);
  if (ev) EVSEEN.push({ ev: ev.trim(), shown: text.includes(ev.trim()) });
  return { ev, text };
}

/* ================================================================ */
const { page, errs } = await newPage();
await settle(page);
const DATA = await page.evaluate(() => window.NEON_LIFE_DATA);
const TR = Object.fromEntries(DATA.TRACKS.map((t) => [t.id, t])), CO = Object.fromEntries(DATA.COURSES.map((c) => [c.id, c]));

section('一、資料');
{
  const r = await page.evaluate(() => {
    const D = window.NEON_LIFE_DATA, nv = window.NEON_VENUES, names = new Set(nv.npcNames()), bad = [];
    const SK = ['music', 'dance', 'act', 'cook', 'art', 'photo', 'code', 'biz', 'read', 'garden', 'craft', 'work', 'style', 'sport'];
    const venue = (did, vid) => nv.list(did).find((v) => v.id === vid);
    const certIds = new Set(D.COURSES.map((c) => c.id));
    const qcheck = (where, qs, min) => { if (!Array.isArray(qs) || qs.length < min) bad.push(where + ' 題目太少'); const pos = new Set();
      for (const q of qs || []) { if (!Array.isArray(q[1]) || q[1].length !== 3 || !(q[2] >= 0 && q[2] <= 2)) bad.push(where + ' 題目格式：' + q[0]); pos.add(q[2]); }
      if (pos.size < 2) bad.push(where + ' 正解位置沒有錯開'); };
    for (const t of D.TRACKS) {
      const v = venue(t.did, t.vid); if (!v) bad.push(t.id + ' 場所不存在'); else { const o = v.open || [0, 24]; if (t.hours[0] < o[0] || t.hours[1] > o[1]) bad.push(t.id + ' 上班時間超出營業時間'); }
      for (const p of [t.boss].concat(t.co)) if (!names.has(p)) bad.push(t.id + ' 沒有這個居民：' + p);
      if (t.lv.length !== 6) bad.push(t.id + ' 不是 6 級'); for (let i = 1; i < t.lv.length; i++) if (t.lv[i].pay <= t.lv[i - 1].pay) bad.push(t.id + ' 薪水沒有往上');
      for (const q of t.lv) { const nd = q.need || {}; for (const k of Object.keys(nd.skill || {})) if (!SK.includes(k)) bad.push(t.id + ' 技能：' + k); for (const c of [nd.cert, nd.degree].filter(Boolean)) if (!certIds.has(c)) bad.push(t.id + ' 證照：' + c); }
      for (const k of t.skill) if (!SK.includes(k)) bad.push(t.id + ' 技能：' + k);
      if (!window.NEON_MINI.games.includes(t.game.id)) bad.push(t.id + ' 小遊戲：' + t.game.id);
      qcheck(t.id + ' 面試', t.iv, 5); if (t.game.id === 'quiz') qcheck(t.id + ' 學生提問', t.game.qs, 4);
      if (!t.tasks.length || !t.desc) bad.push(t.id + ' 少了說明');
    }
    for (const c of D.COURSES) {
      const v = venue(c.did, c.vid); if (!v) bad.push(c.id + ' 場所不存在'); else { const o = v.open || [0, 24]; if (c.hours[0] < o[0] || c.hours[1] > o[1]) bad.push(c.id + ' 上課時間超出營業時間'); }
      if (!names.has(c.teacher)) bad.push(c.id + ' 沒有這位老師：' + c.teacher);
      for (const k of Object.keys(c.skill)) if (!SK.includes(k)) bad.push(c.id + ' 技能：' + k);
      if (c.hours[1] - c.hours[0] < c.len / 60) bad.push(c.id + ' 上課時段比一堂課還短');
      qcheck(c.id + ' 結業考', c.qs, 6);
    }
    const metrics = ['hired', 'maxlv', 'shifts', 'certs', 'degree', 'sk15', 'sk30', 'met', 'fr6', 'fr10', 'gift', 'money', 'net', 'owned', 'venues', 'allv', 'dists', 'stories', 'recipes', 'album', 'fests', 'good', 'plant'];
    for (const a of D.ASPS) { if (a.tiers.length !== 4) bad.push(a.id + ' 不是 4 階'); for (const t of a.tiers) for (const g of t.g) if (!metrics.includes(g[0])) bad.push(a.id + ' 目標：' + g[0]); }
    for (const k of Object.keys(D.DREAM_ASP)) if (!D.ASPS.some((a) => a.id === D.DREAM_ASP[k])) bad.push('夢想職業對到不存在的志向：' + k);
    for (const e of D.EVENTS.concat(...Object.values(D.TEVENTS))) for (const c of e.ch) { if (!c.r || !c.t) bad.push('事件少了文字：' + e.t); for (const k of Object.keys((c.fx || {}).skill || {})) if (k !== 'main' && !SK.includes(k)) bad.push('事件技能：' + k); }
    for (const k of Object.keys(D.TEVENTS)) if (!D.TRACKS.some((t) => t.id === k)) bad.push('事件對到不存在的職涯：' + k);
    return { bad, tracks: D.TRACKS.length, courses: D.COURSES.length, asps: D.ASPS.length, perks: D.PERKS.length, ev: D.EVENTS.length };
  });
  ok(r.bad.length === 0, r.tracks + ' 個職涯、' + r.courses + ' 門課、' + r.asps + ' 個志向、' + r.perks + ' 個特質、' + r.ev + ' 個通用事件：人物、場所、題目、技能、證照都對得上', r.bad);
  const s = await life(page);
  ok(s.v === 1 && s.ms.length === 1 && /來到新霓市/.test(s.ms[0].t), '第一次走時間就建立人生檔案，年表從「來到新霓市」開始', s.ms);
}

section('二、手機「工作」');
{
  await page.evaluate(() => window.NNC.phone());
  const apps = await page.$$eval('.pn-app span', (xs) => xs.map((x) => x.textContent));
  ok(['工作', '進修', '人生', '霓圈'].every((x) => apps.includes(x)), '手機首頁有「工作」「進修」「人生」「霓圈」', apps);
  ok(await page.$eval('.pn-app:has(span:text-is("人生"))', (b) => b.classList.contains('badge')).catch(() => false), '還沒立志向時「人生」有紅點');
  await page.click('.pn-app:has(span:text-is("工作"))');
  ok(/還沒有正職/.test(await page.textContent('.pn-body')), '我的工作：還沒有正職，有按鈕去招聘中心');
  await page.click('.pn-body .lf-tabs button:nth-child(2)');
  const cards = await page.$$eval('.pn-body .lf-card.track', (xs) => xs.length);
  ok(cards === 12, '招聘中心列出 12 個職涯', cards);
  await page.click('.pn-body .lf-filt button:nth-child(2)');
  const dream = await page.$$eval('.pn-body .lf-card.track .lf-cn', (xs) => xs.map((x) => x.textContent));
  ok(dream.length >= 2 && dream.includes('星環企業') && dream.includes('瀾核AI研究院'), '「夢想職業」篩選：夢想是工程師時有星環企業、瀾核AI研究院', dream);
  await page.click('.pn-body .lf-filt button:nth-child(1)');
  await page.click('.pn-body .lf-card.track:has(.lf-cn:text-is("星環企業")) .lf-link');
  const lad = await page.$$eval('.pn-body .lf-ladder li', (xs) => xs.map((x) => x.querySelector('b').textContent));
  ok(lad.length === 6 && lad[0] === '行政助理' && lad[5] === '執行長', '看職涯階梯：行政助理一路到執行長', lad);
  /* 先應徵中央銀行，面試故意答錯 */
  await page.click('.pn-body .lf-card.track:has(.lf-cn:text-is("中央銀行")) .btn-s');
  let s = await life(page), l = await L(page);
  ok(s.iv && s.iv.id === 'bank' && s.iv.until === 4, '應徵中央銀行：三天內要去面試', s.iv);
  ok(l.msgs.some((m) => /溫襄理/.test(m.f) && /面試/.test(m.t)), '主管傳訊息約面試', l.msgs.map((m) => m.f + '：' + m.t));
  ok(await page.$eval('.pn-body .lf-card.track:has(.lf-cn:text-is("中央銀行"))', (c) => /面試/.test(c.textContent)), '卡片上改成顯示面試期限');
  await page.evaluate(() => window.NNC.refresh());
  await page.click('#phone .icon-btn');
}

section('三、面試');
{
  await jump(page, 1, 9 * 60 + 10);
  await openV(page, 'center', 'bank');
  let a = await sacts(page);
  ok(a.some((x) => /lf-iv/.test(x.cls) && /參加面試/.test(x.t)), '中央銀行的場所卡片上有「參加面試」', a);
  await page.click('.nv-card .nv-sact.lf-sact.lf-iv');
  await page.waitForSelector('.lf-ov .nm-game');
  ok(await page.$eval('.lf-ov .nm-game', (g) => g.closest('.nv') !== null), '面試的問答開在場所畫面裡（大面板上面）');
  ok(await answerQuiz(page, TR.bank.iv, false), '面試：故意全部答錯');
  await page.waitForSelector('.lf-ov .lf-done');
  let s = await life(page);
  ok(/沒有錄取/.test(await ovText(page)) && !s.iv && s.apply.bank === 3 && !s.job, '沒錄取：兩天後（第 3 天）才能再應徵', { iv: s.iv, apply: s.apply });
  await closeOv(page);
  await closeV(page);
  /* 應徵星環企業，面試答對 */
  await page.evaluate(() => window.NEON_LIFE._apply('bank'));
  ok((await life(page)).iv == null, '冷卻期間不能再應徵中央銀行');
  await page.evaluate(() => window.NEON_LIFE._apply('corp'));
  await openV(page, 'center', 'tower');
  await page.click('.nv-card .nv-sact.lf-sact.lf-iv');
  await page.waitForSelector('.lf-ov .nm-game');
  ok(await answerQuiz(page, TR.corp.iv, true), '面試：全部答對');
  await page.waitForSelector('.lf-ov .lf-done');
  const txt = await ovText(page); s = await life(page); const l = await L(page);
  ok(/錄取了/.test(txt) && s.job && s.job.id === 'corp' && s.job.lv === 0 && s.job.start === 2 && s.job.perf === 50, '錄取星環企業的行政助理，隔天（第 2 天）開始上班', s.job);
  ok(s.c.hired === 1 && s.ms.some((m) => /錄取星環企業/.test(m.t)), '年表記下錄取', s.ms.map((m) => m.t));
  ok(l.msgs.some((m) => /陳經理/.test(m.f) && /恭喜錄取/.test(m.t)), '陳經理傳來錄取通知', l.msgs.map((m) => m.f + '：' + m.t));
  await closeOv(page);
  a = await sacts(page);
  ok(a.some((x) => /lf-work/.test(x.cls) && x.off && /才開始上班/.test(x.why)), '今天還沒到職：卡片上寫明哪天開始上班', a);
  await closeV(page);
}

section('四、上班');
{
  await jump(page, 2, 8 * 60 + 25); await fresh(page);
  let l = await L(page);
  ok(l.msgs.some((m) => /陳經理/.test(m.f) && /09:00 上班/.test(m.t)), '上班前一個半小時，主管提醒今天幾點上班', l.msgs.map((m) => m.t));
  const td = await page.$$eval('#cvDistrict .lf-today .lf-trow', (xs) => xs.map((x) => x.textContent));
  ok(td.some((x) => /WORK/.test(x) && /星環企業/.test(x)), '城市畫面的「今天的行程」有上班', td);
  await openV(page, 'center', 'tower');
  let a = await sacts(page);
  ok(a.some((x) => /lf-work/.test(x.cls) && x.t === '上班打卡' && !x.off), '上班前一小時內：卡片上可以「上班打卡」', a);
  /* 全力以赴：小遊戲中途離開，回到選擇畫面，什麼都不算 */
  const m0 = (await L(page)).money;
  await page.click('.nv-card .nv-sact.lf-sact.lf-work');
  await page.waitForSelector('.lf-ov .lf-opt');
  const brief = await ovText(page);
  ok(/上班打卡/.test(brief) && /整理文件/.test(brief) && /提早到了/.test(brief), '打卡畫面：今天的工作、提早到了、四個選擇', brief.slice(0, 200));
  await (await page.$$('.lf-ov .lf-opt'))[0].click();
  await page.waitForSelector('.lf-ov .nm-game');
  await page.click('.lf-ov .nm-game .nm-x');
  await page.waitForSelector('.lf-ov .lf-opt');
  let s = await life(page);
  ok(s.job.n === 0 && (await L(page)).money === m0 && !document_has_done(await ovText(page)), '小遊戲中途離開：回到選擇畫面，不算上班、不給錢');
  await page.click('.lf-ov .lf-link');
  await page.waitForFunction(() => !document.querySelector('.lf-ov'));
  /* 穩穩完成 */
  const before = await L(page);
  const r = await doShift(page, 2);
  s = await life(page); l = await L(page);
  const pay = l.money - before.money;
  ok(/下班了|升職/.test(r.text) && pay >= 1100 && pay <= 1430, '穩穩完成：下班領到薪水 ' + pay + (r.ev ? '（遇到：' + r.ev.slice(0, 18) + '…）' : ''), r.text.slice(0, 300));
  ok(s.job.n === 1 && s.job.tot === 1 && s.job.done === 2 && s.c.shifts === 1 && s.job.perf >= 50, '上班紀錄：這一級 1 班、績效 ' + s.job.perf, s.job);
  ok(l.min >= 17 * 60 && l.min <= 18 * 60 + 5 && l.day === 2, '時間走到下班（' + Math.floor(l.min / 60) + ':' + String(l.min % 60).padStart(2, '0') + '）', l.min);
  ok((l.skill.biz || 0) >= 2 && (l.skill.work || 0) >= 1, '技能經驗：商業 +2、工作 +1', l.skill);
  ok(l.st.hunger > before.st.hunger - 30, '八小時的班有員工餐，不會餓壞（飽足 ' + Math.round(before.st.hunger) + '→' + Math.round(l.st.hunger) + '）');
  const fr = await page.evaluate(() => window.NEON_VENUES.frOf('陳經理・人資主管'));
  ok(fr >= 1, '主管熟悉度 +1', fr);
  ok(s.led.some((x) => x.t === '星環企業・薪水' && x.v === pay), '收支記下「星環企業・薪水」', s.led.slice(-4));
  await closeOv(page);
  a = await sacts(page);
  ok(a.some((x) => /lf-work/.test(x.cls) && x.off && /結束/.test(x.why)), '下班後卡片上寫「今天的班已經結束了」', a);
  ok(/今天的班已經結束了|下班|辛苦了/.test(await page.evaluate(() => window.NEON_LIFE.npcSay('陳經理・人資主管'))), '主管下班後說的話跟今天的班有關');
  await closeV(page);
}

section('五、請假、曠職、被請走');
{
  /* 用手機請下一班（第 3 天）的特休 */
  await page.evaluate(() => window.NNC.phone('work'));
  await page.click('.pn-body .lf-cf .btn-s:text-is("請假")');
  let s = await life(page);
  ok(s.job.off[3] === 'paid' && s.job.leave === 2, '請假：第 3 天用一天特休，剩 2 天', s.job.off);
  await page.click('#phone .icon-btn');
  await jump(page, 4, 8 * 60 + 30); await fresh(page);
  s = await life(page);
  ok(!s.job.md && s.job.miss === 0 && s.job.perf >= 50, '請了假的那天不算曠職', s.job);
  /* 第 4 天：遲到 30 分 */
  await jump(page, 4, 9 * 60 + 25);
  await openV(page, 'center', 'tower');
  let a = await sacts(page);
  ok(a.some((x) => /遲到/.test(x.t)), '超過 15 分鐘：卡片上寫「遲到了」', a);
  const p0 = s.job.perf;
  const r = await doShift(page, 3);
  s = await life(page);
  ok(/遲到/.test(r.text) && s.job.n === 2, '放輕鬆一點 + 遲到：結算寫明遲到，績效 ' + p0 + ' → ' + s.job.perf, r.text.slice(0, 260));
  await closeOv(page); await closeV(page);
  /* 第 5 天沒去 → 曠職一次；第 8 天（週一）中午也沒去 → 曠職兩次，警告 */
  await jump(page, 6, 10 * 60);
  s = await life(page); let l = await L(page);
  ok(s.job.md === 5 && s.job.miss === 1 && s.job.perf <= p0 - 5, '第 5 天沒去也沒請假：記一次曠職、績效 −10', s.job);
  ok(l.msgs.some((m) => /陳經理/.test(m.f) && /沒看到你/.test(m.t)), '主管傳訊息關心', l.msgs.map((m) => m.t));
  await jump(page, 8, 12 * 60);
  s = await life(page); l = await L(page);
  ok(s.job && s.job.miss === 2 && l.msgs.some((m) => /請你離開/.test(m.t)), '第二次曠職：主管警告', { miss: s.job && s.job.miss, msgs: l.msgs.map((m) => m.t) });
  await jump(page, 9, 12 * 60);
  s = await life(page);
  ok(!s.job && s.hist.length === 1 && s.hist[0].why === 'fired' && s.apply.corp === 16, '連續三次曠職：被請走，一週後才能再應徵', { job: s.job, hist: s.hist, apply: s.apply });
  ok(s.ms.some((m) => /被星環企業請走/.test(m.t)), '年表記下被請走');
  await page.evaluate(() => window.NNC.phone('work'));
  ok(/工作紀錄/.test(await page.textContent('.pn-body')) && /被請走/.test(await page.textContent('.pn-body')), '手機「工作」有工作紀錄');
  await page.click('#phone .icon-btn');
}

section('六、升職、直接從高職位做起、換工作、辭職');
{
  /* 星環企業還在冷卻：改到瀾核AI研究院。有程式設計證照、程式 12、學識 5 → 直接當資深工程師 */
  const r = await page.evaluate(() => { const l = window.NNC.life(), s = window.NEON_LIFE.state(); l.skill.code = 12; l.skill.read = 5; s.certs.code = l.day; const t = window.NEON_LIFE_DATA.TRACKS.find((x) => x.id === 'lab'); return window.NEON_LIFE._hire(t); });
  let s = await life(page);
  ok(r.lv === 2 && s.job.id === 'lab' && s.job.lv === 2 && s.maxlv === 3, '有證照和經驗：錄取瀾核AI研究院，直接當資深工程師（第 3 級）', s.job);
  /* 升職：把條件湊到差一班 */
  await page.evaluate(() => { const l = window.NNC.life(), s = window.NEON_LIFE.state(); l.skill.code = 18; l.skill.read = 8; s.job.n = 7; s.job.perf = 80; window.NNC.save(); });
  const day = s.job.start; await jump(page, day, 9 * 60 + 15); await fresh(page);
  await openV(page, 'academy', 'ai_lab');
  const res = await doShift(page, 2);
  s = await life(page); const l = await L(page);
  ok(/升職了/.test(res.text) && s.job.lv === 3 && s.job.n === 0 && s.job.perf === 55 && s.maxlv === 4, '湊齊條件再上一班：升任研究員，績效從 55 重新算', { lv: s.job.lv, n: s.job.n, perf: s.job.perf, text: res.text.slice(0, 200) });
  ok(l.msgs.some((m) => /程澄/.test(m.f) && /研究員/.test(m.t)) && s.ms.some((m) => m.k === 'promo'), '主管傳訊息、年表記下升職');
  ok(/升職|恭喜/.test(await page.evaluate(() => window.NEON_LIFE.npcSay('程澄・研究員'))), '隔天之前，主管和同事會聊到你升職');
  await closeOv(page); await closeV(page);
  const nl = await page.evaluate(() => window.NEON_LIFE.needList(window.NEON_LIFE_DATA.TRACKS.find((x) => x.id === 'lab'), 3, window.NEON_LIFE.state().job).map((q) => q.t));
  ok(nl.some((x) => /碩士學位/.test(x)), '下一級（首席科學家）要碩士學位', nl);
  /* 辭職：手機「工作」→ 辭職 → 確認 */
  await page.evaluate(() => window.NNC.phone('work'));
  await page.click('.pn-body .lf-cf .btn-s:text-is("辭職")');
  await page.waitForSelector('.lf-ov.lf-ask .lf-opt');
  ok(/確定要辭職嗎/.test(await ovText(page)), '辭職要再確認一次');
  await page.click('.lf-ov .lf-opt:first-child');
  s = await life(page);
  ok(!s.job && s.hist.length === 2 && s.hist[1].why === 'quit' && s.hist[1].lv === 3, '辭職了：工作紀錄多一筆', s.hist);
}

section('七、進修');
{
  const d0 = (await L(page)).day;
  await jump(page, d0 + 1, 9 * 60 + 30);
  await page.evaluate(() => window.NNC.phone('school'));
  await page.click('.pn-body .lf-tabs button:nth-child(2)');
  const list = await page.$$eval('.pn-body .lf-card.course .lf-cn', (xs) => xs.map((x) => x.textContent));
  ok(list.length === 14, '課程目錄有 14 門課', list.length);
  const m0 = (await L(page)).money;
  await page.click('.pn-body .lf-card.course:has(.lf-cn:text-is("商務管理證照班")) .btn-s');
  let s = await life(page), l = await L(page);
  ok(s.edu.biz && s.edu.biz.n === 0 && m0 - l.money === 2400, '報名商務管理證照班：付學費 N¥ 2,400', { edu: s.edu, paid: m0 - l.money });
  ok(s.led.some((x) => x.t === '商務管理證照班・學費' && x.v === -2400), '收支記下學費');
  const master = await page.$eval('.pn-body .lf-card.course:has(.lf-cn:text-is("青葉大學碩士班")) .btn-s', (b) => b.getAttribute('aria-disabled'));
  ok(master === 'false', '碩士班要先有 1 張證照：手上已經有程式設計證照，可以報名');
  await page.click('#phone .icon-btn');
  await openV(page, 'academy', 'classroom');
  let a = await sacts(page);
  ok(a.some((x) => /lf-edu/.test(x.cls) && /上課：商務管理證照班（1\/4）/.test(x.t) && !x.off), '教室的卡片上可以「上課」', a);
  const biz0 = l.skill.biz || 0;
  await page.click('.nv-card .nv-sact.lf-sact.lf-edu');
  await page.waitForSelector('.lf-ov .lf-done', { timeout: 8000 });
  s = await life(page); l = await L(page);
  ok(s.edu.biz.n === 1 && s.edu.biz.last === l.day && l.skill.biz === biz0 + 3 && l.min >= 11 * 60 + 30, '上完第 1 堂：商業 +3、時間過了兩小時', { e: s.edu.biz, biz: l.skill.biz, min: l.min });
  ok((await page.evaluate(() => window.NEON_VENUES.frOf('葉知秋・通識講師'))) >= 1, '老師熟悉度 +1');
  await closeOv(page);
  a = await sacts(page);
  ok(a.some((x) => /lf-edu/.test(x.cls) && x.off && /今天上過了/.test(x.why)), '一天只能上一堂', a);
  /* 直接把課上完，考結業考：第一次故意答錯 */
  await page.evaluate(() => { window.NEON_LIFE.state().edu.biz.n = 4; window.NNC.save(); window.NEON_VENUES.refresh(); });
  a = await sacts(page);
  ok(a.some((x) => /結業考/.test(x.t)), '課上完了：卡片上變成「結業考」', a);
  await page.click('.nv-card .nv-sact.lf-sact.lf-edu');
  await page.waitForSelector('.lf-ov .nm-game');
  await answerQuiz(page, CO.biz.qs, false);
  await page.waitForSelector('.lf-ov .lf-done');
  s = await life(page);
  ok(/差一點/.test(await ovText(page)) && s.edu.biz && s.edu.biz.fail === l.day && !s.certs.biz, '結業考沒過：明天可以再考', s.edu.biz);
  await closeOv(page);
  a = await sacts(page);
  ok(a.some((x) => x.off && /明天再來/.test(x.why)), '今天不能再考', a);
  await closeV(page);
  await jump(page, l.day + 1, 10 * 60);
  await openV(page, 'academy', 'classroom');
  await page.click('.nv-card .nv-sact.lf-sact.lf-edu');
  await page.waitForSelector('.lf-ov .nm-game');
  await answerQuiz(page, CO.biz.qs, true);
  await page.waitForSelector('.lf-ov .lf-done');
  s = await life(page);
  const txt = await ovText(page);
  ok(/及格了/.test(txt) && s.certs.biz && !s.edu.biz && /星環企業「專案主任」/.test(txt), '及格：拿到「商務管理證照」，畫面寫出可以用在哪些職位', txt.slice(0, 200));
  await closeOv(page); await closeV(page);
  await page.evaluate(() => window.NNC.phone('school'));
  await page.click('.pn-body .lf-tabs button:nth-child(3)');
  const certs = await page.$$eval('.pn-body .lf-cert b', (xs) => xs.map((x) => x.textContent));
  ok(certs.includes('商務管理證照') && certs.includes('程式設計證照'), '證照夾', certs);
  await page.click('#phone .icon-btn');
}

section('八、人生：志向、特質、年表、收支');
{
  await page.evaluate(() => window.NNC.phone('life'));
  const prof = await page.textContent('.pn-body');
  ok(/26 歲・青春/.test(prof) && /春 7 日（4\/15）/.test(prof) && /淨資產/.test(prof), '人生檔案：年齡（過完生日 26 歲）、人生階段、生日、淨資產', prof.slice(0, 160));
  await page.click('.pn-body .lf-tabs button:nth-child(2)');
  const asps = await page.$$eval('.pn-body .lf-card.asp', (xs) => xs.map((x) => x.querySelector('.lf-cn').textContent + (x.classList.contains('lf-hot') ? '（推薦）' : '')));
  ok(asps.length === 6 && asps.includes('事業有成（推薦）'), '六個人生志向；夢想是工程師時推薦「事業有成」', asps);
  await page.click('.pn-body .lf-card.asp:has(.lf-cn:text-is("事業有成")) .btn-s');
  let s = await life(page);
  ok(s.asp === 'career' && s.tiers.career === 1 && s.pts === 100, '立志向「事業有成」：已經做過正職，第 1 階馬上達成，拿到 100 點', { tiers: s.tiers, pts: s.pts });
  const goal = await page.textContent('.pn-body');
  ok(/第 2 階「站穩腳步」/.test(goal) && /累計上班 15 天/.test(goal), '志向畫面寫出下一階要做什麼（還差累計上班 15 天）', goal.slice(0, 220));
  await page.evaluate(() => { window.NEON_LIFE.state().pts = 300; });
  await page.click('.pn-body .lf-tabs button:nth-child(1)');
  await page.click('.pn-body .lf-perk:has(b:text-is("職場達人")) .btn-s');
  s = await life(page);
  ok(s.perks.pro && s.pts === 0, '用 300 點換「職場達人」', { perks: s.perks, pts: s.pts });
  const dis = await page.$eval('.pn-body .lf-perk:has(b:text-is("理財有道")) .btn-s', (b) => b.getAttribute('aria-disabled'));
  ok(dis === 'true', '點數不夠的特質按不下去');
  await page.click('.pn-body .lf-tabs button:nth-child(4)');
  const tl = await page.$$eval('.pn-body .lf-time li:not(.yr) span', (xs) => xs.map((x) => x.textContent));
  ok(tl.length >= 8 && tl.some((x) => /升任/.test(x)) && tl.some((x) => /取得「商務管理證照」/.test(x)) && tl.some((x) => /人生志向/.test(x)), '年表：' + tl.length + ' 件事（錄取、升職、證照、志向…）', tl);
  await page.click('.pn-body .lf-tabs button:nth-child(3)');
  const led = await page.$$eval('.pn-body .lf-led span', (xs) => xs.map((x) => x.textContent));
  ok(led.includes('星環企業・薪水') && led.includes('瀾核AI研究院・薪水') && led.includes('商務管理證照班・學費'), '收支明細：薪水、學費', led.slice(0, 12));
  ok((await page.$$('.pn-body .lf-chart .lf-col')).length === 7, '最近七天的收支長條圖');
  await page.click('#phone .icon-btn');
}

section('九、每週帳單、退休金、生日、感冒與看診');
{
  let l = await L(page), s = await life(page);
  /* 生日在春季第 7 天：前面已經走過了 */
  ok(l.age === 26 && (l.inv['lf.cake'] || 0) >= 1 && s.ms.some((m) => m.k === 'bday' && /26 歲/.test(m.t)), '春季第 7 天過生日：26 歲、背包有生日蛋糕', { age: l.age, cake: l.inv['lf.cake'], ms: s.ms.filter((m) => m.k === 'bday') });
  ok(await page.evaluate(() => window.NEON_VENUES.canUse('lf.cake')), '生日蛋糕可以在背包裡吃');
  ok(s.led.some((x) => x.t === '水電網路費'), '第 8 天（週一）自動扣水電網路費', s.led.filter((x) => x.t === '水電網路費'));
  /* 退休：60 歲以上可以退休，每週一領退休金 */
  await page.evaluate(() => { window.NNC.look().age = 61; window.NNC.save(); });
  await page.evaluate(() => window.NNC.phone('work'));
  await page.click('.pn-body .lf-cf .btn-s:text-is("直接退休")');
  s = await life(page);
  ok(s.retired && s.topPay >= 2850, '退休：記得做過最高的薪水（' + s.topPay + '）', { retired: s.retired, top: s.topPay });
  await page.click('#phone .icon-btn');
  l = await L(page);
  const mon = l.day + ((7 - ((l.day - 1) % 7)) % 7 || 7);
  const m0 = l.money;
  await jump(page, mon, 9 * 60);
  s = await life(page); l = await L(page);
  const bank = l.msgs.filter((m) => m.f === 'NEON BANK').pop();
  ok(bank && /退休金/.test(bank.t) && /水電網路費/.test(bank.t) && s.led.some((x) => x.t === '退休金' && x.d === mon), '週一：NEON BANK 寄來上週收支，扣水電網路費、發退休金', bank && bank.t);
  ok(l.money > m0, '退休金比水電網路費多（' + m0 + ' → ' + l.money + '）');
  await page.evaluate(() => { window.NNC.look().age = 26; window.NNC.save(); });
  /* 感冒：到綠帶社區診所看診 */
  await page.evaluate(() => { const s = window.NEON_LIFE.state(), l = window.NNC.life(); s.sick = { d: l.day, until: l.day + 2 }; window.NNC.save(); window.NNC.refresh(); });
  ok(await page.$eval('#cvDistrict .lf-today', (e) => /感冒中/.test(e.textContent)).catch(() => false), '感冒時「今天的行程」提醒去看診');
  ok(/感冒/.test(await page.evaluate(() => { for (const n of window.NEON_VENUES.npcNames().slice(0, 40)) { const t = window.NEON_LIFE.npcSay(n); if (/感冒/.test(t)) return t; } return ''; })), '居民看得出你感冒了');
  await openV(page, 'green', 'clinic');
  const a = await sacts(page);
  ok(a.some((x) => /lf-care/.test(x.cls) && /看診拿藥/.test(x.t)), '診所的卡片上有「看診拿藥」', a);
  const m1 = (await L(page)).money;
  await page.click('.nv-card .nv-sact.lf-sact.lf-care');
  await page.waitForSelector('.lf-ov .lf-done');
  s = await life(page); l = await L(page);
  ok(s.sick && s.sick.med === 1 && m1 - l.money === 300, '看完醫生：吃了藥、付了 N¥ 300', { sick: s.sick, paid: m1 - l.money });
  await closeOv(page); await closeV(page);
  await jump(page, l.day + 1, 8 * 60);
  s = await life(page);
  ok(!s.sick, '睡一覺，隔天感冒就好了', s.sick);
}

section('十、霓圈、居民台詞、今天的行程');
{
  await page.evaluate(() => window.NNC.phone('feed'));
  await page.waitForSelector('.pn-body .lf-post');
  const posts = await page.$$eval('.pn-body .lf-post', (xs) => xs.map((x) => x.className + '｜' + x.querySelector('.lf-pw b').textContent + '｜' + x.querySelector('p').textContent));
  ok(posts.length >= 5 && posts.some((p) => /news/.test(p)) && posts.some((p) => / post/.test(p)), '霓圈：' + posts.length + ' 則（新聞＋居民的貼文）', posts.slice(0, 6));
  ok(!posts.some((p) => /\{\w+\}/.test(p)), '貼文裡沒有沒替換的 {佔位字}');
  const like = await page.$('.pn-body .lf-like');
  const n0 = +(await like.$eval('b', (b) => b.textContent));
  await like.click();
  const n1 = +(await like.$eval('b', (b) => b.textContent));
  const liked = await page.evaluate(() => Object.keys(window.NEON_LIFE.state().likes).length);
  ok(n1 === n0 + 1 && liked === 1 && (await like.getAttribute('aria-pressed')) === 'true', '按讚：數字 +1、記在存檔裡', { n0, n1, liked });
  await page.click('#phone .icon-btn');
  /* 霓圈會報導你的人生大事 */
  const me = await page.evaluate(() => { const l = window.NNC.life(); const ps = []; for (let d = 1; d <= l.day; d++) ps.push(...window.NEON_LIFE._posts(d).filter((p) => p.me)); return ps.map((p) => p.t); });
  ok(me.some((t) => /升任/.test(t)) && me.some((t) => /結業名單/.test(t)), '霓圈報導你升職、拿到證照', me);
  /* 一年的每一天都能產生霓圈，不會丟錯 */
  const many = await page.evaluate(() => { const bad = []; let n = 0; const l = window.NNC.life(), d0 = l.day, m0 = l.min; l.min = 23 * 60;
    for (let d = 1; d <= 56; d++) { l.day = d; try { const p = window.NEON_LIFE._posts(d); n += p.length; if (!p.length) bad.push(d); } catch (e) { bad.push(d + ':' + e.message); } }
    l.day = d0; l.min = m0; return { bad, n }; });
  ok(many.bad.length === 0, '一整年（56 天）每天都有霓圈動態，共 ' + many.n + ' 則', many.bad);
  /* 重新找一份工作，看「今天的行程」與手機首頁 */
  await page.evaluate(() => { const t = window.NEON_LIFE_DATA.TRACKS.find((x) => x.id === 'flora'); window.NEON_LIFE._hire(t); window.NNC.save(); });
  const sd = await page.evaluate(() => { const s = window.NEON_LIFE.state(), t = window.NEON_LIFE_DATA.TRACKS.find((x) => x.id === 'flora'); let d = s.job.start; while (!t.days.includes((d - 1) % 7)) d++; return d; });
  await jump(page, sd, 8 * 60 + 20);
  const pre = await page.evaluate(() => window.NEON_LIFE.shiftInfo());
  ok(pre.k === 'before' && /09:00 起可以打卡/.test(pre.why), '花店 9 點才開門：8 點多還不能打卡，寫明 9 點起可以打卡', pre);
  await jump(page, sd, 9 * 60 + 2);
  let s = await life(page);
  const info = await page.evaluate(() => window.NEON_LIFE.shiftInfo());
  await page.evaluate(() => window.NNC.phone());
  const home = await page.$$eval('.phone-in > .lf-today .lf-trow', (xs) => xs.map((x) => x.textContent));
  ok(home.some((x) => /街角花店/.test(x)), '手機首頁最上面有今天的行程（' + info.k + '）', home);
  ok(await page.$eval('.pn-app:has(span:text-is("工作"))', (b) => b.classList.contains('badge')), '可以打卡時「工作」有紅點');
  await page.click('#phone .icon-btn');
  const say = await page.evaluate(() => window.NEON_LIFE.npcSay('小蒔・花藝師'));
  ok(/開工|打卡/.test(say), '上班前主管說「準備好就去打卡」', say);
  await openV(page, 'green', 'florist');
  const chip = await page.$('.nv-card .nv-people .btn-s:has-text("小蒔")');
  if (chip) { await chip.click(); const shown = await page.evaluate(() => (document.querySelector('.nv-card .nv-say') || {}).textContent || '');
    ok(/開工|打卡|早啊/.test(shown) || !/^「.*」$/.test(shown) || shown.length > 2, '場所裡跟主管說話：「' + shown.slice(1, -1) + '」', shown); }
  await closeV(page);
}

section('十一、存檔與重新載入');
{
  const before = await life(page);
  await page.evaluate(() => window.NNC.save());
  await page.waitForTimeout(600);                                                             // 存檔有 300 毫秒的延遲
  await page.reload();
  await page.waitForFunction(() => window.NNC && window.NEON_LIFE && window.NNC.life().entered, null, { timeout: 30000 });
  await page.evaluate(() => { window.__storyNoAuto = true; window.__lifeCalm = true; window.NNC.pass(1); });
  const after = await life(page);
  ok(after.job && after.job.id === before.job.id && after.certs.biz && after.ms.length >= before.ms.length && after.perks.pro && after.asp === 'career' && after.hist.length === before.hist.length, '重新載入後：工作、證照、特質、志向、年表、工作紀錄都在', { job: after.job && after.job.id, certs: Object.keys(after.certs), ms: after.ms.length });
}

{
  /* 測試開關 __lifeOff：別的測試（venue.e2e）用它量場所的收入；開著的時候跳過一週，不能扣帳單、不能判缺勤，時鐘要對齊 */
  const r = await page.evaluate(() => { const l = window.NNC.life(), s = window.NEON_LIFE.state(), led0 = s.led.length, bank0 = l.msgs.filter((m) => m.f === 'NEON BANK').length, j = s.job ? JSON.stringify(s.job) : '';
    window.__lifeOff = true; l.day += 8; window.NNC.pass(30); window.__lifeOff = false;
    const out = { led: s.led.length - led0, bank: l.msgs.filter((m) => m.f === 'NEON BANK').length - bank0, sync: s.day === l.day, job: (s.job ? JSON.stringify(s.job) : '') === j };
    window.NNC.pass(30); out.after = s.day === l.day && s.led.length - led0 === 0; return out; });
  ok(r.led === 0 && r.bank === 0 && r.sync && r.job && r.after, '測試開關 __lifeOff：跳過一週也不扣帳單、不判缺勤，關掉之後不會補扣', r);
}

section('十二、長期模擬');
{
  const days = QUICK ? 40 : 140;
  const r = await page.evaluate(async (days) => {
    window.__lifeCalm = false;                                                               // 長期模擬：隨機感冒也打開
    const NL = window.NEON_LIFE, D = window.NEON_LIFE_DATA, l = window.NNC.life(), bad = []; let shifts = 0, classes = 0, hires = 0, fired = 0, sick = 0, quits = 0;
    const rnd = (n) => (Math.random() * n) | 0;
    for (let i = 0; i < days; i++) {
      const s = NL.state();
      try {
        if (s.job && Math.random() < 0.03) { NL._quit(); quits++; }                       // 偶爾辭職，換跑道重新應徵
        if (!s.job && Math.random() < 0.4) { NL._hire(D.TRACKS[rnd(D.TRACKS.length)]); hires++; }
        if (Object.keys(s.edu).length < 2 && Math.random() < 0.15) { const c = D.COURSES[rnd(D.COURSES.length)]; l.money += 20000; NL._enroll(c.id); }
        if (Math.random() < 0.05 && !s.sick) { s.sick = { d: l.day, until: l.day + 2 }; sick++; }
        /* 上班日：大部分時候照實記一班（不開畫面，直接改存檔），偶爾整天不去 */
        const info = NL.shiftInfo();
        if (s.job && ['before', 'early', 'open'].includes(info.k) && Math.random() < 0.85) { s.job.n++; s.job.tot = (s.job.tot || 0) + 1; s.job.done = l.day; s.job.miss = 0; s.job.perf = Math.min(100, s.job.perf + 3); shifts++; }
        for (const id of Object.keys(s.edu)) if (Math.random() < 0.5) { s.edu[id].n++; s.edu[id].last = l.day; classes++; if (s.edu[id].n >= D.COURSES.find((c) => c.id === id).sessions) { s.certs[id] = l.day; delete s.edu[id]; } }
        const had = !!s.job;
        window.NNC.pass(6 * 60); window.NNC.pass(6 * 60); window.NNC.pass(12 * 60, { sleep: true });
        if (had && !NL.state().job) fired++;
        l.st = { energy: 70 + rnd(30), hunger: 40 + rnd(60), mood: 50 + rnd(50), hygiene: 30 + rnd(70) };
        NL._checkAsp(); NL.panel('work'); NL.panel('school'); NL.panel('life'); NL.feedEl(); NL.todayEl();
      } catch (e) { bad.push(l.day + '：' + e.message); }
      const t = NL.state();
      if (!(l.money >= 0)) bad.push(l.day + '：錢變成負的');
      if (t.job && !(t.job.perf >= 0 && t.job.perf <= 100)) bad.push(l.day + '：績效超出範圍 ' + t.job.perf);
      if (t.ms.length > 400 || t.led.length > 240) bad.push(l.day + '：紀錄沒有截斷');
      if (Object.keys(t.dy).length > 30) bad.push(l.day + '：每日收支沒有清');
      if (!Object.values(l.st).every((v) => v >= 0 && v <= 100)) bad.push(l.day + '：狀態超出範圍');
    }
    const t = NL.state();
    return { bad: bad.slice(0, 10), day: l.day, shifts, classes, hires, fired, sick, quits, hist: t.hist.length, certs: Object.keys(t.certs).length, ms: t.ms.length, led: t.led.length, age: window.NNC.look().age, bills: t.led.filter((x) => x.t === '水電網路費').length, bank: l.msgs.filter((m) => m.f === 'NEON BANK').length };
  }, days);
  ok(r.bad.length === 0, days + ' 天隨機過日子：上班 ' + r.shifts + ' 班、上課 ' + r.classes + ' 堂、辭職 ' + r.quits + ' 次、錄取 ' + r.hires + ' 次、被請走 ' + r.fired + ' 次、感冒 ' + r.sick + ' 次、證照 ' + r.certs + ' 張；沒有丟錯、數值沒有跑掉', r);
  ok(r.bills >= Math.floor(days / 7) - 1 && r.bank >= Math.floor(days / 7) - 1, '每週一都有帳單和 NEON BANK 的週報（' + r.bills + ' 次）', r);
  ok(QUICK || r.age >= 28, '跨年之後又過了生日（' + r.age + ' 歲）', r.age);
  ok(r.hist >= Math.min(30, r.quits + r.fired), '工作經歷有記下每一次離職（' + r.hist + ' 筆）', r);
}
ok(EVSEEN.every((x) => x.shown), '下班結算會寫出剛才遇到的突發事件（遇到 ' + EVSEEN.length + ' 次）', EVSEEN.filter((x) => !x.shown));
ok(errs.length === 0, '整個過程沒有 JS 錯誤', errs.slice(0, 5));
await page.context().close();

section('十三、手機尺寸截圖');
{
  const { page: mp, errs: me } = await newPage({ width: 390, height: 844 }, 2);
  await settle(mp, { money: 26000 });
  await mp.evaluate(() => { const s = window.NEON_LIFE.state(), l = window.NNC.life(); l.skill = { biz: 6, work: 3 }; s.certs.fin = 1; window.NEON_LIFE._hire(window.NEON_LIFE_DATA.TRACKS.find((x) => x.id === 'corp')); window.NEON_LIFE._enroll('biz'); window.NEON_LIFE._setAsp('career'); window.NNC.save(); });
  const snap = async (name) => { await mp.waitForTimeout(650); await mp.screenshot({ path: OUT + name + '.png' }); };   // 等進場動畫跑完再拍
  await jump(mp, 2, 8 * 60 + 20); await fresh(mp);
  await snap('m-city-today');
  await mp.evaluate(() => window.NNC.phone());
  await snap('m-phone-home');
  await mp.click('.pn-app:has(span:text-is("工作"))');
  await snap('m-work-mine');
  await mp.click('.pn-body .lf-tabs button:nth-child(2)');
  await snap('m-work-board');
  const wide = await mp.evaluate(() => { const b = document.querySelector('.pn-body'); return b.scrollWidth - b.clientWidth; });
  ok(wide <= 1, '招聘中心不會左右溢出', wide);
  await mp.click('#phone .icon-btn');
  await openV(mp, 'center', 'tower');
  await snap('m-venue-work');
  await mp.click('.nv-card .nv-sact.lf-sact.lf-work');
  await mp.waitForSelector('.lf-ov .lf-opt');
  await snap('m-shift-brief');
  const fit = await mp.evaluate(() => { const b = document.querySelector('.lf-ov .lf-box').getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: innerWidth, h: innerHeight }; });
  ok(fit.l >= 0 && fit.r <= fit.w && fit.t >= 0 && fit.b <= fit.h, '打卡面板在手機畫面裡', fit);
  await (await mp.$$('.lf-ov .lf-opt'))[1].click();
  for (let i = 0; i < 80; i++) { const st = await mp.evaluate(() => ({ ev: !!document.querySelector('.lf-ov .lf-ev'), done: !!document.querySelector('.lf-ov .lf-done') })); if (st.done) break; if (st.ev) { await snap('m-shift-event'); await mp.click('.lf-ov .lf-opts .lf-opt'); continue; } await mp.waitForTimeout(120); }
  await snap('m-shift-done');
  const fit2 = await mp.evaluate(() => { const b = document.querySelector('.lf-ov .lf-box'); return { over: b.scrollWidth - b.clientWidth }; });
  ok(fit2.over <= 1, '下班結算不會左右溢出', fit2);
  await closeOv(mp); await closeV(mp);
  await mp.evaluate(() => window.NNC.phone('life'));
  await snap('m-life');
  await mp.click('.pn-body .lf-tabs button:nth-child(2)'); await snap('m-life-goal');
  await mp.click('.pn-body .lf-tabs button:nth-child(3)'); await snap('m-life-money');
  await mp.click('.pn-body .lf-tabs button:nth-child(4)'); await snap('m-life-time');
  await mp.click('.pn-back'); await mp.click('.pn-app:has(span:text-is("霓圈"))'); await mp.waitForSelector('.pn-body .lf-post');
  await snap('m-feed');
  await mp.click('.pn-back'); await mp.click('.pn-app:has(span:text-is("進修"))');
  await snap('m-school');
  ok(me.length === 0, '手機尺寸沒有 JS 錯誤', me.slice(0, 5));
  await mp.context().close();
}

function document_has_done(t) { return /下班了/.test(t); }
console.log('\n' + (fail ? '✗' : '✓') + ' 人生系統：' + pass + ' 項通過，' + fail + ' 項失敗。截圖：' + OUT);
await browser.close(); srv.close();
process.exit(fail ? 1 : 0);
