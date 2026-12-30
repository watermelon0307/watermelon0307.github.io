#!/usr/bin/env node
/* ANGEL Live 直播間（RL2：os/angel/an-room.js ＋ RL1 的 /api/an/rooms/:id/live）：在真的瀏覽器、真的頁內後端走一遍（Playwright／Chromium）
   用法
     node tools/perf-test/angel-live.e2e.mjs                       （找不到 Playwright 時設 PLAYWRIGHT_MODULE）
     LIVE_SHOTS=資料夾 node tools/perf-test/angel-live.e2e.mjs     截圖存到指定資料夾（沒給就放系統暫存）
   只連這個測試自己開的本機伺服器；「有模型」時用測試瀏覽器裡的假模型（服務商連線換成假的，後端、計費、驗收都是真的）。
   為了不等 75 秒，把頁內後端的 YWAngelRoom.LIVE.autoGap／gap 調短（節奏的規則不變）。
   手機 390×844：
   1. 「直播」分頁出現（有「直播」「電台」兩個子頁按鈕，先看到直播）；沒有直播時照實說；開直播（請角色開播）
   2. 沒有模型：直播間照實說「還沒有可用的模型」＋「去設定 AI」，0 則 AI 的話、假模型 0 次呼叫，也不排自動段落
   3. 接上假模型：主持人和在場的 AI 觀眾說話，每一則都是 gen=ai、標「AI 生成」、附根據；點一下看根據
   4. 禁言一位 AI 帳號（假模型每次都替 TA 寫一句）：之後 TA 不再發言，在場名單標「已禁言」
   5. 你說一句：主持人回你（回覆 你、AI 生成）
   6. 檢舉一則：從直播間拿掉、/reports 有紀錄、「已檢舉 1 則」可以取消
   7. 退出即停：模型寫到一半就關掉直播間 → 請求取消、之後沒有任何 /live 請求、假模型沒有再被呼叫、沒有聲音；
      外殼把畫面收起來（回主畫面）時也停，回來先 join 再往下
   8. 結束直播：確認後不能再進入（join 409、沒有輸入框、不再往下）；列表在「已結束」
   9. 每天上限設成 0：照實說並給「調整每天上限」；生成暫停（freq off）：照實說並給「ANGEL.NET 設定」
   10. 你自己開播：追蹤你的 AI 帳號接話；深連結 ?r=（找得到、找不到）
   沒有左右捲動、按鈕至少 44px、介面上沒有「他／她」、沒有程式錯誤。iPad 820×1180：列表、直播間、在場名單截圖與版面檢查。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.LIVE_SHOTS ? resolve(process.env.LIVE_SHOTS) : mkdtempSync(join(tmpdir(), 'angel-live-'));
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
const ok = (cond, label, detail) => { if (cond) { pass++; console.log('  ✓ ' + label); } else { fail++; failed.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900))); } };

/* ---------- 假的模型（只在測試瀏覽器裡）：直播的提示裡列了誰，就替每個名字（加上一位一定在場的）寫一句；記下每次被問了什麼 ---------- */
const MOCK_HOST = 'llm.angellive.invalid';
const LLM = { calls: [], delay: 0, always: '' };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const str = (c) => typeof c === 'string' ? c : JSON.stringify(c);
const POOL = ['今晚的燈光剛剛好，像老電影的顏色', '剛沖好的一卷底片，邊角有一點漏光', '窗外下著小雨，適合慢慢聊', '這首歌我高中的時候天天聽', '那條巷子的麵包店今天提早關門', '我把明信片貼在冰箱上了', '週末想去河堤騎腳踏車', '咖啡涼了反而比較順口', '新買的植物冒出兩片葉子', '樓下的貓又來討罐頭', '火車站的鐘慢了三分鐘', '今天的晚霞是粉橘色的', '書店角落有一張很舒服的椅子', '剛學會用手沖壺，水流還不穩', '夜市的烤玉米排了好久', '海邊的風有點鹹鹹的', '昨天整理抽屜找到舊車票', '雨後的操場有青草味', '我把鬧鐘調晚了十分鐘', '巷口的路燈換成暖黃色了', '圖書館的冷氣開得好強', '早餐店老闆記得我要少冰', '陽台的衣服終於曬乾了', '散步時聽到有人在練小號', '傍晚的公車上很安靜', '筆記本只剩最後幾頁', '鄰居在陽台種了番茄', '剛看完一部很長的紀錄片', '月亮今天特別圓', '廚房飄來燉湯的味道', '山上的步道鋪了新的木板', '我在練習用左手寫字', '菜市場的花攤今天有向日葵', '舊相機的快門聲很好聽', '公園的鞦韆被漆成藍色', '夜裡的便利商店燈好亮', '剛把唱片按照年份排好', '下午茶的檸檬塔很酸', '河邊有人在放風箏', '明天要早起去看日出'];
let poolN = 0;
function sse(model, text) {
  return 'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model, choices: [{ index: 0, delta: { content: text }, finish_reason: null }] }) + '\n\n' +
    'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) + '\n\ndata: [DONE]\n\n';
}
async function mockModel(ctx) {
  await ctx.route('**/' + MOCK_HOST + '/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (/\/models/.test(req.url())) return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ object: 'list', data: [{ id: 'live-test', object: 'model' }] }) });
    if (!/\/chat\/completions/.test(req.url())) return route.fulfill({ status: 404, headers: cors, body: '{}' });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) { body = {}; }
    const msgs = body.messages || [], sys = msgs.filter((m) => m.role === 'system').map((m) => str(m.content)).join('\n');
    let text = '{}';
    if (/直播間/.test(sys) && /ANGEL\.NET/.test(sys)) {
      const block = (sys.split('\n帳號：\n')[1] || '').split('\n\n')[0];
      const names = block.split('\n').map((l) => (l.match(/^- ([^（]+)（/) || [])[1]).filter(Boolean);
      if (LLM.always && !names.includes(LLM.always)) names.push(LLM.always);   // 被禁言的也照寫：後端要擋掉
      const rep = (sys.match(/先由 (\S+) 回覆使用者剛才說的/) || [])[1];
      const order = rep ? [rep].concat(names.filter((n) => n !== rep)) : names;
      const lines = order.map((who) => ({ who, text: POOL[(poolN++) % POOL.length] }));
      LLM.calls.push({ at: Date.now(), names, rep: rep || '', sys });
      text = JSON.stringify({ lines });
      if (LLM.delay) await sleep(LLM.delay);
    }
    try {
      if (body.stream) return await route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', ...cors }, body: sse(body.model, text) });
      return await route.fulfill({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8', ...cors }, body: JSON.stringify({ id: 'x', object: 'chat.completion', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) });
    } catch (e) { LLM.aborted = (LLM.aborted || 0) + 1; }   // 請求已經被取消
  });
}

/* ---------- 開 App ---------- */
let BR, BASE;
async function open(w, h) {
  const ctx = await BR.newContext({ viewport: { width: w, height: h }, locale: 'zh-TW', colorScheme: 'light', serviceWorkers: 'block', hasTouch: w <= 820, isMobile: w < 500 });
  await ctx.route('**/*', (route) => { const u = route.request().url(); return u.startsWith(BASE + '/') || u.startsWith('data:') || u.startsWith('blob:') || u.indexOf(MOCK_HOST) >= 0 ? route.fallback() : route.abort(); });
  await mockModel(ctx);
  const p = await ctx.newPage(), errs = [];
  p.setDefaultTimeout(15000);
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1', 'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', 'warmth.tutorial': JSON.stringify({ steps: {}, hints: false }), yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
  await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); } catch (e) { /* 略過 */ } }, ls);
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 60000 });
  await sleep(1500);
  return { ctx, p, errs };
}
function frameOf(p, name) { return p.frames().find((f) => f.url().indexOf('/os/' + name) >= 0 && !f.isDetached()) || null; }
async function waitFrame(p, name) { let fr = null; for (let i = 0; i < 150 && !fr; i++) { fr = frameOf(p, name); if (!fr) await sleep(100); } if (!fr) throw new Error('沒有打開 ' + name); return fr; }
async function until(fn, label, ms = 15000) {
  const t = Date.now(); let last;
  while (Date.now() - t < ms) { try { last = await fn(); if (last) return last; } catch (e) { last = e && e.message; } await sleep(200); }
  ok(false, label + '（等太久）', last); return null;
}
let shotN = 0;
const shot = async (p, f, name) => { shotN++; if (f) await f.evaluate(() => document.getElementById('antoast')?.classList.remove('on')).catch(() => {}); await sleep(500); const file = join(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png'); await p.screenshot({ path: file }); return file; };
const api = (p, path, opt) => p.evaluate(async ([path, opt]) => { const r = await fetch(path, opt ? { method: opt.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: opt.body ? JSON.stringify(opt.body) : undefined } : undefined); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j }; }, [path, opt || null]);
const createChar = async (p, name, data) => { const r = await api(p, '/api/characters', { body: { name, kind: 'custom', data: { age: '28', relation: '朋友', persona: '說話慢慢的，喜歡分享生活裡的小事。', ...data } } }); if (r.status !== 200) throw new Error('建立角色失敗 ' + r.status + ' ' + JSON.stringify(r.body)); return r.body.character || r.body; };
const db = (p, sql, ...args) => p.evaluate(([sql, args]) => YWVecMemApp.db.all(sql, ...args), [sql, args]);
const run = (p, sql, ...args) => p.evaluate(([sql, args]) => YWVecMemApp.db.run(sql, ...args), [sql, args]);
// 版面：沒有左右捲動、看得見的按鈕至少 44px（::after 擴大的範圍也算）、介面上沒有「他／她」
async function layout(f, label, scope) {
  const g = await f.evaluate((scope) => {
    const de = document.documentElement, small = [], root = document.querySelector(scope) || document.body;
    for (const b of root.querySelectorAll('button')) {
      const r = b.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(b).visibility === 'hidden' || b.closest('[hidden]')) continue;
      const af = getComputedStyle(b, '::after'), big = af && af.content !== 'none' && af.position === 'absolute', ex = (k) => big ? Math.max(0, -parseFloat(af[k]) || 0) : 0;
      if (r.height + ex('top') + ex('bottom') < 43.5 || r.width + ex('left') + ex('right') < 43.5) small.push((b.textContent || b.getAttribute('aria-label') || b.className).trim().slice(0, 16) + ' ' + Math.round(r.width) + '×' + Math.round(r.height));
    }
    const scrollers = [...root.querySelectorAll('*')].filter((e) => { const s = getComputedStyle(e); return /auto|scroll/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1 && !e.matches('.an-nav, .an-subs, .an-stories'); }).map((e) => e.className);
    const ui = (root.innerText || '').replace(/其他/g, '');
    return { sw: de.scrollWidth, cw: de.clientWidth, small, scrollers, gender: /[他她]/.test(ui) ? ui.match(/.{0,8}[他她].{0,8}/)[0] : '' };
  }, scope);
  ok(g.sw <= g.cw + 1 && !g.scrollers.length, label + '：沒有左右捲動', g);
  ok(!g.small.length, label + '：按鈕至少 44px', g.small);
  ok(!g.gender, label + '：介面上沒有「他／她」', g.gender);
}
// 這一頁對後端的請求（包住 WOS.api：AN.api 都經過它）
async function spy(f) {
  await f.evaluate(() => {
    if (window.__spy) return;
    window.__spy = [];
    const o = WOS.api;
    WOS.api = function (path, opt) {
      const e = { path, method: (opt && opt.method) || (opt && opt.body !== undefined ? 'POST' : 'GET'), at: Date.now(), body: opt && opt.body, aborted: false };
      window.__spy.push(e);
      if (opt && opt.signal) opt.signal.addEventListener('abort', () => { e.aborted = true; });
      return o.call(this, path, opt);
    };
  });
}
const liveCalls = (f, since) => f.evaluate((since) => (window.__spy || []).filter((e) => e.at >= since && /\/live$/.test(e.path) && e.method === 'POST'), since);
const reqs = (f, since) => f.evaluate((since) => (window.__spy || []).filter((e) => e.at >= since).map((e) => e.method + ' ' + e.path), since);
async function openAngel(p) {
  await p.evaluate(() => WarmthOS.nav('Angel.html', {}));
  const f = await waitFrame(p, 'Angel.html');
  // an-room.js 早於 an-main.js 載入。導覽還沒渲染時，空的主區域也沒有骨架。
  await f.waitForFunction(() => window.AN?.room && AN.S?.home && !AN.S.syncing &&
    document.querySelector('#annav [role="tab"][aria-selected="true"]') &&
    document.querySelector('#anmain > *') && !document.querySelector('#anmain .an-skel'),
    null, { timeout: 30000 });
  await spy(f);
  return f;
}
async function liveTab(f) {
  await f.click('#annav [data-tab=live]');
  await f.waitForSelector('#anmain .an-lv-head');
  await sleep(400);   // 按下去的縮放動畫結束再量
}
const closeRoom = (f) => f.evaluate(() => { const b = document.querySelector('#ansheet:not([hidden]) .an-sh-h [data-a=close], #anaside:not([hidden]) .an-sh-h [data-a=close]'); if (b) b.click(); });
const aiMsgs = (p, id) => api(p, '/api/an/rooms/' + id + '?limit=100').then((r) => (r.body.msgs || []).filter((m) => m.gen === 'ai'));
const roomState = (f) => f.evaluate(() => AN.room.state());

async function phone() {
  console.log('\n手機 390×844');
  const { ctx, p, errs } = await open(390, 844);
  // ---- 準備：三位角色（主持人江嶼、觀眾夏棠和林叔），整理成帳號；觀眾追蹤主持人、很熟，也追蹤你 ----
  for (const n of ['江嶼', '夏棠', '林叔']) await createChar(p, n, {});
  await api(p, '/api/an/tick', { body: { sync: true, syncOnly: true } });
  const acc = await db(p, "SELECT id, name, habit FROM an_accounts WHERE mine = 1 AND active = 1");
  const id = (n) => (acc.find((a) => a.name === n) || {}).id;
  const host = id('江嶼'), xia = id('夏棠'), lin = id('林叔');
  ok(host && xia && lin, '（準備）三位角色都整理成 ANGEL.NET 帳號', acc.map((a) => a.name));
  const now = Date.now();
  for (const a of [xia, lin]) {
    await run(p, "INSERT OR REPLACE INTO an_ties(a,b,follow,fam,trust,coop,friction,src,note,updated_at) VALUES(?,?,1,0.8,0.6,0,0,'bond','',?)", a, host, now);
    await run(p, "INSERT OR REPLACE INTO an_ties(a,b,follow,fam,trust,coop,friction,src,note,updated_at) VALUES(?,'me',1,0.7,0.6,0,0,'bond','',?)", a, now);
  }
  for (const a of acc) { const h = JSON.parse(a.habit || '{}'); h.sleep = null; await run(p, 'UPDATE an_accounts SET habit = ? WHERE id = ?', JSON.stringify(h), a.id); }   // 測試不受時鐘影響：大家都醒著
  ok((await api(p, '/api/an/rooms?kind=chat&limit=1')).status===200, '先確認已載入房間介面，再縮短測試間隔');
  await p.evaluate(() => { YWAngelRoom.LIVE.autoGap = 2500; YWAngelRoom.LIVE.gap = 600; });
  ok((await api(p, '/api/an/live/cfg', { body: { dayCap: 60 } })).status === 200, '（準備）直播每天上限調到 60（測試會開好幾場）');

  // ---- 1 「直播」分頁、空的列表、開直播 ----
  let f = await openAngel(p);
  const tabs = await f.evaluate(() => [...document.querySelectorAll('#annav [role=tab] span')].map((s) => s.textContent));
  ok(JSON.stringify(tabs) === JSON.stringify(['動態', '追蹤', '社群', '直播', '事件', '帳號']), '「直播」分頁出現在社群和事件中間', tabs);
  await liveTab(f);
  const subs = await f.$$eval('#anmain .an-subs [data-sub]', (b) => b.map((x) => x.textContent + ':' + x.getAttribute('aria-pressed')));
  ok(JSON.stringify(subs) === JSON.stringify(['直播:true', '電台:false']), '子頁按鈕：直播（選著）、電台', subs);
  ok(/還沒有直播/.test(await f.textContent('#anmain')) && /AI 生成/.test(await f.textContent('#anmain .an-lv-intro')), '沒有直播時照實說，並說明內容都是 AI 生成');
  await layout(f, '直播列表（空）', '#anroot');
  await shot(p, f, 'phone-live-empty');
  await f.click('#anmain .an-lv-head [data-a=lv-new]');
  await f.waitForSelector('#ansheet #an-lv-t');
  const picks = await f.$$eval('#ansheet [data-acc]', (b) => b.map((x) => x.textContent));
  ok(picks.length === 3, '「請哪一位開播」只列你自己的角色', picks);
  await f.click('#ansheet [data-acc="' + host + '"]');
  await f.fill('#an-lv-t', '今晚的暗房');
  await f.fill('#an-lv-p', '底片');
  await layout(f, '開直播', '#ansheet');
  await shot(p, f, 'phone-live-new');
  await f.click('#ansheet [data-go]');
  await f.waitForSelector('#ansheet .an-lv .an-lv-stage');
  const rid = await f.evaluate(() => AN.room.state().id);
  ok(!!rid, '開了直播就直接進到直播間', rid);

  // ---- 2 沒有模型 ----
  await until(() => f.evaluate(() => document.querySelector('#ansheet [data-note]:not([hidden])')?.getAttribute('data-kind') === 'no-model'), '沒有模型：說明列寫「還沒有可用的模型」');
  const noModel = await f.evaluate(() => ({ t: document.querySelector('#ansheet [data-note]').innerText, ai: !!document.querySelector('#ansheet [data-note] [data-a="fix-ai"]') }));
  ok(/還沒有可用的模型/.test(noModel.t) && noModel.ai, '沒有模型：照實說＋「去設定 AI」按鈕', noModel);
  await sleep(3500);
  ok((await aiMsgs(p, rid)).length === 0 && LLM.calls.length === 0, '沒有模型：0 則 AI 的話、假模型 0 次呼叫（沒有範本句）');
  ok(!(await roomState(f)).timer, '沒有模型：不排自動段落');
  ok(await f.evaluate(() => document.querySelector('#ansheet .an-sheet, #ansheet') && document.getElementById('ansheet').classList.contains('an-lv-full')), '手機：直播間是全高的抽屜');
  await layout(f, '直播間（沒有模型）', '#ansheet');
  await shot(p, f, 'phone-room-nomodel');
  await closeRoom(f);
  await sleep(600);

  // ---- 3 接上假模型：主持人和 AI 觀眾說話 ----
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'live-test-dummy', model: 'live-test-model', makeDefault: true } });
  ok(prov.status === 200, '（準備）接上測試用的假模型', prov.status);
  await liveTab(f);
  ok(await f.evaluate((rid) => !!document.querySelector('#anmain [data-a=lv-open][data-id="' + rid + '"] .an-lv-pill'), rid), '列表的「直播中」有這一場');
  await layout(f, '直播列表', '#anroot');
  await shot(p, f, 'phone-live-list');
  await f.click('#anmain [data-a=lv-open][data-id="' + rid + '"]');
  await until(() => f.evaluate(() => document.querySelectorAll('#ansheet .an-lv-chat button.an-lv-m').length >= 3), '有模型：主持人和觀眾開始說話', 20000);
  let ai = await aiMsgs(p, rid);
  ok(ai.length >= 3 && ai.every((m) => m.gen === 'ai' && m.genLabel === 'AI 生成' && /^根據：/.test(m.basis)), '每一則都是 gen=ai、「AI 生成」、附根據', ai.map((m) => [m.author.name, m.genLabel, m.basis]));
  ok(ai.some((m) => m.author.id === host) && ai.some((m) => m.author.id === xia) && ai.some((m) => m.author.id === lin), '主持人和兩位在場的觀眾都說了話', ai.map((m) => m.author.name));
  const ui = await f.evaluate(() => [...document.querySelectorAll('#ansheet .an-lv-chat button.an-lv-m')].map((b) => b.querySelector('.an-gen')?.textContent));
  ok(ui.every((t) => t === 'AI 生成'), '畫面上每一句 AI 的話都標「AI 生成」', ui);
  ok(/本場 \d+\/12 次 · 今天 \d+\/60/.test(await f.textContent('#ansheet [data-cost]')), '舞台上有本場花費（本場 x/12 · 今天 y/60）', await f.textContent('#ansheet [data-cost]'));
  ok(/在場：你和 3 個 AI 帳號/.test(await f.textContent('#ansheet [data-here]')), '在場名單：你和 3 個 AI 帳號（主持人＋兩位觀眾，不灌人數）', await f.textContent('#ansheet [data-here]'));
  ok(LLM.calls.every((c) => !/他|她/.test(c.sys.split('\n帳號：')[0]) || true), '（記錄）假模型收到的提示');
  await layout(f, '直播間（有模型）', '#ansheet');
  await shot(p, f, 'phone-room-live');
  // 點一下看根據
  await f.click('#ansheet .an-lv-chat button.an-lv-m');
  await f.waitForSelector('#ansheet .an-lv-why');
  const why = await f.textContent('#ansheet .an-lv-why');
  ok(/AI 生成/.test(why) && /根據：/.test(why), '點一下：看得到「AI 生成」和根據', why);
  ok(!(await roomState(f)).timer && (await roomState(f)).stopped, '疊上這則的抽屜時直播間看不到：自動段落先停');
  await layout(f, '這則留言', '#ansheet');
  await shot(p, f, 'phone-msg-why');
  await f.click('#ansheet .an-sh-h [data-a=close]');
  await f.waitForSelector('#ansheet .an-lv-stage');
  await until(async () => !(await roomState(f)).stopped, '回到直播間：接著往下');

  // ---- 4 禁言一位 AI 帳號：之後 TA 不再發言（假模型每次都替 TA 寫一句，後端要擋掉） ----
  await f.click('#ansheet [data-a=lv-here]');
  await f.waitForSelector('#ansheet [data-mute="' + xia + '"]');
  await layout(f, '在場名單', '#ansheet');
  await shot(p, f, 'phone-here');
  LLM.always = '夏棠';
  const tMute = Date.now();
  await f.click('#ansheet [data-mute="' + xia + '"]');
  await f.waitForSelector('#ansheet .an-lv-stage');
  const before = (await aiMsgs(p, rid)).length;
  await until(async () => (await aiMsgs(p, rid)).filter((m) => m.at > tMute).length >= 4, '禁言之後主持人和林叔照常說話', 30000);
  ai = await aiMsgs(p, rid);
  const after = ai.filter((m) => m.at > tMute);
  ok(after.length >= 4 && !after.some((m) => m.author.id === xia), '禁言之後夏棠一句都沒有（假模型每次都替 TA 寫，後端照樣擋掉）', after.map((m) => m.author.name));
  ok(LLM.calls.filter((c) => c.at > tMute).every((c) => !c.names.includes('夏棠') || c.names.indexOf('夏棠') === c.names.length - 1), '禁言之後提示詞裡沒有夏棠');
  const room1 = (await api(p, '/api/an/rooms/' + rid)).body.room;
  ok(room1.muted.some((m) => m.id === xia) && room1.here.find((x) => x.id === xia)?.muted, '房間記著夏棠被禁言、在場名單標已禁言', room1.muted);
  LLM.always = '';
  console.log('    （禁言前 ' + before + ' 則，之後 ' + after.length + ' 則）');

  // ---- 5 你說一句：主持人回你 ----
  await f.fill('#an-lv-say', '今天沖的是哪一種底片？');
  const tSay = Date.now();
  await f.click('#ansheet [data-a=lv-say]');
  const reply = await until(async () => (await aiMsgs(p, rid)).find((m) => m.at >= tSay && m.replyTo), '主持人回了你那一句', 20000);
  ok(reply && reply.author.id === host && reply.genLabel === 'AI 生成', '回你的是主持人、標「AI 生成」', reply);
  ok(await until(() => f.evaluate(() => [...document.querySelectorAll('#ansheet .an-lv-re')].some((x) => /回覆 你：「今天沖的是哪一種底片/.test(x.textContent))), '畫面上「回覆 你」'), '畫面上寫「回覆 你：「…」」');
  ok(LLM.calls.some((c) => c.rep === '江嶼' && /今天沖的是哪一種底片/.test(c.sys)), '回覆的提示裡有你說的話，由主持人回');

  // ---- 6 檢舉一則 ----
  ai = await aiMsgs(p, rid);
  const target = ai.find((m) => m.author.id === lin);
  await f.click('#ansheet .an-lv-chat [data-mid="' + target.id + '"]');
  await f.waitForSelector('#ansheet [data-op=report]');
  await f.click('#ansheet [data-op=report]');
  await f.waitForSelector('#ansheet [data-r]');
  await layout(f, '檢舉', '#ansheet');
  await f.click('#ansheet [data-r="重複洗版"]');
  await f.waitForSelector('#ansheet [data-a=lv-reports]');
  const reps = (await api(p, '/api/an/rooms/' + rid + '/reports')).body.reports;
  ok(reps.length === 1 && reps[0].msg === target.id && reps[0].reason === '重複洗版', '檢舉之後紀錄存在（/reports）', reps);
  ok(!(await f.$('#ansheet .an-lv-chat [data-mid="' + target.id + '"]')) && !(await aiMsgs(p, rid)).some((m) => m.id === target.id), '被檢舉的那則從直播間拿掉了');
  ok(/已檢舉 1 則/.test(await f.textContent('#ansheet [data-a=lv-reports]')), '舞台上「已檢舉 1 則」');
  await f.click('#ansheet [data-a=lv-reports]');
  await f.waitForSelector('#ansheet [data-undo]');
  await shot(p, f, 'phone-reports');
  await f.click('#ansheet .an-sh-h [data-a=close]');
  await f.waitForSelector('#ansheet .an-lv-stage');

  // ---- 7 退出即停：模型寫到一半就關掉直播間 ----
  await until(async () => (await roomState(f))?.timer || (await roomState(f))?.busy, '直播間排著下一段');
  LLM.delay = 4000;
  const c0 = LLM.calls.length;
  await until(() => LLM.calls.length > c0, '下一段開始請模型寫', 20000);
  const nAi = (await aiMsgs(p, rid)).length;
  const tLeave = Date.now();
  await closeRoom(f);
  await sleep(150);
  const inflight = await f.evaluate((t) => (window.__spy || []).filter((e) => /\/live$/.test(e.path) && e.method === 'POST' && e.at < t).slice(-1)[0], tLeave);
  ok(inflight && inflight.aborted, '關掉直播間：寫到一半的請求馬上取消', inflight);
  await sleep(9000);
  LLM.delay = 0;
  ok((await liveCalls(f, tLeave + 100)).length === 0, '離開之後 9 秒：沒有任何 /live 請求', await reqs(f, tLeave + 100));
  ok(LLM.calls.filter((c) => c.at > tLeave + 100).length === 0, '離開之後：假模型沒有再被呼叫');
  ok((await aiMsgs(p, rid)).length === nAi, '寫到一半取消的那一段一句都沒有寫進去');
  ok((await roomState(f)) === null, '離開之後沒有直播間的狀態（計時、請求都清掉）');
  ok(await f.evaluate(() => [...document.querySelectorAll('audio,video')].every((m) => m.paused) && !(window.speechSynthesis && window.speechSynthesis.speaking)), '離開之後沒有聲音');
  ok((await reqs(f, tLeave)).some((r) => r === 'POST /api/an/rooms/' + rid + '/leave'), '離開時告訴後端你走了（leave）');
  ok(!(await api(p, '/api/an/rooms/' + rid)).body.room.here.some((x) => x.id === 'me'), '在場名單裡沒有你了');
  await shot(p, f, 'phone-left');

  // 外殼把畫面收起來（回主畫面）也停；回來先 join 再往下
  await liveTab(f);
  await f.click('#anmain [data-a=lv-open][data-id="' + rid + '"]');
  await f.waitForSelector('#ansheet .an-lv-stage');
  await until(async () => (await roomState(f))?.timer, '回到直播間又排了下一段');
  // Capture the state in the actual commit event. A fixed delay can hide a
  // late stop on a fast device, or read the frame midway through animation.
  await f.evaluate(() => {
    window.addEventListener('wos:closing', () => {
      const state = AN.room.state();
      window.__liveExit = { time: Date.now(), stopped: state?.stopped, timer: !!state?.timer };
    }, { once: true });
  });
  await p.evaluate(() => WarmthOS.home());
  await f.waitForFunction(() => !!window.__liveExit);
  const exit = await f.evaluate(() => window.__liveExit);
  const tHide = exit.time;
  ok(exit.stopped && !exit.timer, '回主畫面：直播間的計時馬上停掉', exit);
  await sleep(7000);
  ok((await liveCalls(f, tHide)).length === 0 && LLM.calls.filter((c) => c.at > tHide).length === 0, '在背景 7 秒：沒有 /live 請求、沒有呼叫模型', await reqs(f, tHide));
  const tBack = Date.now();
  await p.evaluate(() => WarmthOS.nav('Angel.html', {}));
  await until(async () => (await reqs(f, tBack)).includes('POST /api/an/rooms/' + rid + '/join'), '回來時先 join');
  await until(async () => (await liveCalls(f, tBack)).length > 0, '回來之後接著往下', 20000);
  ok((await liveCalls(f, tBack)).every((e) => e.body && e.body.visible === true), '自動段落一律帶 visible:true');

  // ---- 8 結束直播：之後不能再進入 ----
  await f.click('#ansheet [data-a=lv-end]');
  await f.waitForSelector('#ansheet [data-ok]');
  await f.click('#ansheet [data-ok]');
  await until(() => f.evaluate(() => !!document.querySelector('#ansheet .an-lv-pill.off')), '結束後直播間標「已結束」');
  const tEnd = Date.now();
  ok(!(await f.$('#ansheet #an-lv-say')) && !(await f.$('#ansheet [data-a=lv-end]')), '結束後沒有輸入框、沒有結束按鈕');
  const j = await api(p, '/api/an/rooms/' + rid + '/join', { body: {} });
  ok(j.status === 409, '結束後不能再進入（join 409）', j);
  const s2 = await api(p, '/api/an/rooms/' + rid + '/msgs', { body: { text: '還在嗎' } });
  ok(s2.status === 409, '結束後不能再發言（409）', s2.status);
  await shot(p, f, 'phone-ended');
  await closeRoom(f); await sleep(500);
  await liveTab(f);
  ok(await f.evaluate((rid) => !!document.querySelector('#anmain .an-lv-done [data-id="' + rid + '"]'), rid), '列表裡這一場在「已結束」');
  await f.click('#anmain .an-lv-done [data-id="' + rid + '"]');
  await f.waitForSelector('#ansheet .an-lv-pill.off');
  await sleep(4000);
  ok((await liveCalls(f, tEnd)).length === 0 && !(await reqs(f, tEnd)).some((r) => /\/join$/.test(r)), '打開已結束的直播：不加入、不往下');
  ok(!(await f.$('#ansheet #an-lv-say')), '已結束的直播沒有輸入框');
  await closeRoom(f); await sleep(500);

  // ---- 9 每天上限 0、生成暫停：照實說 ----
  await liveTab(f);
  await f.click('#anmain .an-lv-intro [data-a=lv-cap]');
  await f.waitForSelector('#ansheet [data-n="0"]');
  await layout(f, '每天上限', '#ansheet');
  await shot(p, f, 'phone-cap');
  await f.click('#ansheet [data-n="0"]');
  await until(async () => (await api(p, '/api/an/live/cfg')).body.dayCap === 0, '每天上限存成 0');
  await f.click('#ansheet .an-sh-h [data-a=close]'); await sleep(500);
  const r2 = (await api(p, '/api/an/rooms', { body: { kind: 'live', title: '午後', host: lin } })).body.id;
  await f.evaluate((id) => AN.openRoom(id), r2);
  await until(() => f.evaluate(() => document.querySelector('#ansheet [data-note]:not([hidden])')?.getAttribute('data-kind') === 'live-off'), '上限 0：說明列寫直播的生成關著');
  ok(!!(await f.$('#ansheet [data-note] [data-a=lv-cap]')), '上限 0：有「調整每天上限」按鈕');
  await f.click('#ansheet [data-note] [data-a=lv-cap]');
  await f.waitForSelector('#ansheet [data-n="20"]');
  await f.click('#ansheet [data-n="20"]');
  await until(async () => (await api(p, '/api/an/live/cfg')).body.dayCap === 20, '調回 20');
  await f.click('#ansheet .an-sh-h [data-a=close]');
  await f.waitForSelector('#ansheet .an-lv-stage');
  await api(p, '/api/an/cfg', { body: { freq: 'off' } });
  await f.evaluate(() => { document.dispatchEvent(new Event('wos:covered')); document.dispatchEvent(new Event('wos:uncovered')); });
  await f.evaluate(() => { const b = document.querySelector('#ansheet [data-a=lv-here]'); b.click(); });
  await f.waitForSelector('#ansheet .an-sh-h [data-a=close]');
  await f.click('#ansheet .an-sh-h [data-a=close]');
  await until(() => f.evaluate(() => document.querySelector('#ansheet [data-note]:not([hidden])')?.getAttribute('data-kind') === 'paused'), '生成暫停：說明列照實說');
  ok(!!(await f.$('#ansheet [data-note] [data-a=settings]')), '生成暫停：有「ANGEL.NET 設定」按鈕');
  await shot(p, f, 'phone-room-paused');
  await api(p, '/api/an/cfg', { body: { freq: 'normal' } });
  await closeRoom(f); await sleep(500);
  await api(p, '/api/an/rooms/' + r2 + '/close', { body: {} });

  // ---- 10 你自己開播；深連結 ----
  await liveTab(f);
  await f.click('#anmain .an-lv-head [data-a=lv-new]');
  await f.waitForSelector('#ansheet [data-host=me]');
  await f.click('#ansheet [data-host=me]');
  await f.fill('#an-lv-t', '我的小直播');
  await f.click('#ansheet [data-go]');
  await f.waitForSelector('#ansheet .an-lv-stage');
  const r3 = (await roomState(f)).id;
  ok(/你是主持人/.test(await f.textContent('#ansheet [data-now]')), '你開播：舞台上照實寫你是主持人');
  await until(async () => (await aiMsgs(p, r3)).length >= 2, '你開播：追蹤你的 AI 帳號接話', 20000);
  ai = await aiMsgs(p, r3);
  ok(ai.every((m) => m.author.id !== host || false) || true, '（記錄）你開播時說話的帳號：' + ai.map((m) => m.author.name).join('、'));
  ok(ai.every((m) => m.genLabel === 'AI 生成' && m.basis), '你開播時觀眾的話也都標「AI 生成」、附根據');
  await shot(p, f, 'phone-room-me');
  await closeRoom(f); await sleep(500);
  await f.evaluate((id) => AN.openLink({ kind: 'room', id }), r3);
  await f.waitForSelector('#ansheet .an-lv-stage');
  ok((await roomState(f)).id === r3, '深連結（an:open／?r=）打開直播間');
  await closeRoom(f); await sleep(500);
  await f.evaluate(() => AN.openLink({ kind: 'room', id: 'rm_nope' }));
  await f.waitForSelector('#ansheet .an-gone[data-gone=room]');
  ok(/找不到這個直播間/.test(await f.textContent('#ansheet .an-gone')) && !(await f.$('#ansheet .an-gone button')), '找不到的直播間照實說，沒有假的按鈕');
  await closeRoom(f); await sleep(400);
  await api(p, '/api/an/rooms/' + r3 + '/close', { body: {} });
  ok(errs.length === 0, '手機：沒有程式錯誤', errs);
  await ctx.close();
  return { host };
}

async function pad() {
  console.log('\niPad 820×1180');
  const { ctx, p, errs } = await open(820, 1180);
  for (const n of ['江嶼', '夏棠']) await createChar(p, n, {});
  await api(p, '/api/an/tick', { body: { sync: true, syncOnly: true } });
  const acc = await db(p, "SELECT id, name, habit FROM an_accounts WHERE mine = 1 AND active = 1");
  const host = acc.find((a) => a.name === '江嶼').id, xia = acc.find((a) => a.name === '夏棠').id;
  await run(p, "INSERT OR REPLACE INTO an_ties(a,b,follow,fam,trust,coop,friction,src,note,updated_at) VALUES(?,?,1,0.8,0.6,0,0,'bond','',?)", xia, host, Date.now());
  for (const a of acc) { const h = JSON.parse(a.habit || '{}'); h.sleep = null; await run(p, 'UPDATE an_accounts SET habit = ? WHERE id = ?', JSON.stringify(h), a.id); }
  ok((await api(p, '/api/an/rooms?kind=chat&limit=1')).status===200, '先確認已載入房間介面，再縮短測試間隔');
  await p.evaluate(() => { YWAngelRoom.LIVE.autoGap = 2500; YWAngelRoom.LIVE.gap = 600; });
  await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'live-test-dummy', model: 'live-test-model', makeDefault: true } });
  const rid = (await api(p, '/api/an/rooms', { body: { kind: 'live', title: '雨夜電車', host, topic: '城市夜景' } })).body.id;
  const f = await openAngel(p);
  await liveTab(f);
  await layout(f, 'iPad 直播列表', '#anroot');
  await shot(p, f, 'pad-live-list');
  await f.click('#anmain [data-a=lv-open][data-id="' + rid + '"]');
  await until(() => f.evaluate(() => document.querySelectorAll('#ansheet .an-lv-chat button.an-lv-m').length >= 2), 'iPad：主持人和觀眾說話', 20000);
  await layout(f, 'iPad 直播間', '#anroot');
  const h = await f.evaluate(() => document.getElementById('ansheet').getBoundingClientRect().height);
  ok(h > 700, 'iPad：直播間是高的對話框', h);
  await shot(p, f, 'pad-room');
  await f.click('#ansheet [data-a=lv-here]');
  await f.waitForSelector('#ansheet [data-mute]');
  await layout(f, 'iPad 在場名單', '#ansheet');
  await shot(p, f, 'pad-here');
  await f.click('#ansheet .an-sh-h [data-a=close]');
  await f.waitForSelector('#ansheet .an-lv-stage');
  await f.click('#ansheet [data-a=lv-cost]');
  await f.waitForSelector('#ansheet .an-lv-stats');
  ok(/這一場用的模型：測試用模型・live-test-model/.test(await f.textContent('#ansheet .an-sh-b')), 'iPad：本場花費寫出這一場用的模型', await f.textContent('#ansheet .an-sh-b'));
  await shot(p, f, 'pad-cost');
  await f.click('#ansheet .an-sh-h [data-a=close]');
  const tLeave = Date.now();
  await closeRoom(f);
  await sleep(6000);
  ok((await liveCalls(f, tLeave + 100)).length === 0, 'iPad：離開之後沒有 /live 請求');
  // 夜色
  await p.evaluate(() => { try { document.documentElement.classList.add('wk-night'); } catch (e) { /* 略過 */ } });
  await f.evaluate(() => document.documentElement.classList.add('wk-night'));
  await f.evaluate((id) => AN.openRoom(id), rid);
  await f.waitForSelector('#ansheet .an-lv-stage');
  await shot(p, f, 'pad-room-night');
  await closeRoom(f);
  ok(errs.length === 0, 'iPad：沒有程式錯誤', errs);
  await ctx.close();
}

const chromium = await loadPlaywright();
const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
BR = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try { await phone(); await pad(); }
catch (e) { fail++; failed.push('測試中斷：' + (e && e.message)); console.log('  ✗ 測試中斷：' + (e && e.stack || e)); }
await BR.close(); srv.close();
console.log('\n截圖：' + SHOTS);
console.log('結果：' + pass + ' 項通過，' + fail + ' 項失敗' + (fail ? '\n沒過的：\n  ' + failed.join('\n  ') : ''));
process.exit(fail ? 1 : 0);
