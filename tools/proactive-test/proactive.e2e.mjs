#!/usr/bin/env node
/* 誰可以主動找你 · 在真的瀏覽器裡走一遍（Playwright／Chromium，手機 390×844，本機假 AI，不連外）
   用法：node tools/proactive-test/proactive.e2e.mjs [engine|cloud|ui|pause|toggles]（PROACTIVE_SHOTS=資料夾 可以指定截圖位置）
   第五段 toggles（2026-12-17）：建角的「TA 自己會做的事」、免打擾、忙的時候晚點回，存在角色資料（autoOff／proactiveCallOff／quietOff／busyReplies），
   後端真的照著做：關掉發朋友圈＝0 個發動態請求、關掉打電話＝0 通來電、關掉分享生活／世界事件＝不挑那些話題、關掉寫日記＝不寫、
   關掉免打擾＝你睡覺的時段（跨午夜）也排得到；忙碌回覆開著＝忙的時段排一個 busy_reply，關著＝照常回。沒有這些欄位的角色照舊。
   第四段 pause：一鍵暫停所有自主活動（GET／PUT /api/autonomy/pause）：背景 0 請求、ANGEL.NET 與世界頻道不動、TA 的生活停住、
   重新整理和雲端存檔還原後還在、恢復回到暫停前存的樣子、不補發、今天的背景用量＝用量紀錄；手機與 iPad 截圖。
   後端：index.app.js 的 ywInitOf／ywInitJobOff／ywInitSweep、GET／PUT /api/proactive；畫面：os/Proactive.html、角色設定的「主動找你」、串門頁的說明、設定的那一列。
   怎麼測「背景排程沒有送出 AI 請求」：直接在資料庫插入「現在就到期」的背景工作（主動訊息、早安、發動態、留紙條、關心、節日、追問約定、留言），
   等排程跑完，數假模型收到的請求（請求內容裡有哪位角色的名字就算那位的）。被擋下的角色＝0 次，而且工作是「送出前取消」（last_error＝init）。 */
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.PROACTIVE_SHOTS ? resolve(process.env.PROACTIVE_SHOTS) : mkdtempSync(join(tmpdir(), 'proactive-'));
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

/* ---------- 假的模型：每一個請求都記下來 ---------- */
const MOCK_HOST = 'llm.proactive.invalid';
const LLM = { reqs: [] };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const str = (c) => typeof c === 'string' ? c : JSON.stringify(c);
function sse(model, text) {
  return 'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model, choices: [{ index: 0, delta: { content: text }, finish_reason: null }] }) + '\n\n' +
    'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) + '\n\ndata: [DONE]\n\n';
}
let seq = 0;
async function mockModel(ctx) {
  await ctx.route('**/' + MOCK_HOST + '/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (/\/models/.test(req.url())) return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ object: 'list', data: [{ id: 'pro-test', object: 'model' }] }) });
    if (!/\/chat\/completions/.test(req.url())) return route.fulfill({ status: 404, headers: cors, body: '{}' });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) { body = {}; }
    const raw = req.postData() || '', msgs = body.messages || [], sys = msgs.filter((m) => m.role === 'system').map((m) => str(m.content)).join('\n');
    const json = !!body.response_format || /JSON/.test(sys.slice(0, 600));
    LLM.reqs.push({ at: Date.now(), raw, json });
    seq++;
    const text = json ? '{}' : ['剛剛路過一間新開的咖啡店，下次一起去', '今天的雲很好看，想拍給你看', '我在整理房間，翻到以前的照片', '晚餐吃了咖哩，好飽'][seq % 4] + '（' + seq + '）';
    if (body.stream) return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', ...cors }, body: sse(body.model, text) });
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8', ...cors }, body: JSON.stringify({ id: 'x', object: 'chat.completion', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) });
  });
}

/* ---------- 開 App ---------- */
let BR, BASE;
const KNOWN = /reading 'who'\)\s+at Component\.sheetVals/;
function watchErrs(p, errs) {
  p.on('pageerror', (e) => errs.push('PAGEERR ' + String(e.message).slice(0, 240)));
  p.on('console', (m) => { const u = (m.location() || {}).url || ''; if (m.type() === 'error' && !/^Error: <\w+> attribute [\w-]+: .*\{\{/.test(m.text()) && !/%7B%7B|llm\.proactive\.invalid/.test(u) && !(/^Failed to load resource/.test(m.text()) && u.indexOf(BASE) !== 0) && !KNOWN.test(m.text()) && !/^Access to fetch at 'https:\/\/(?!127\.0\.0\.1)[^']*' from origin .* blocked by CORS/.test(m.text())) errs.push('CONSOLE ' + m.text().slice(0, 600) + ' @ ' + u); });
}
async function newCtx() {
  const ctx = await BR.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-TW', colorScheme: 'light', serviceWorkers: 'block' });
  await mockModel(ctx);
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1', 'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
  await ctx.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { return {}; }, set() {}, configurable: false }); } catch (e) { /* 略過 */ } }, ls);
  return ctx;
}
async function boot(p) {
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && window.YWVecMemApp && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 60000 });
  await sleep(1200);
}
function frameOf(p, name) { return p.frames().find((f) => f.url().indexOf('/os/' + name) >= 0) || null; }
async function waitFrame(p, name) { let fr = null; for (let i = 0; i < 100 && !fr; i++) { fr = frameOf(p, name); if (!fr) await sleep(100); } if (!fr) throw new Error('沒有打開 ' + name); return fr; }
async function page(p, name) { await p.evaluate((n) => WarmthOS.nav(n, {}), name); const fr = await waitFrame(p, name); await sleep(1200); return fr; }
let shotN = 0;
const shot = async (p, name) => { shotN++; await sleep(450); const f = join(SHOTS, String(shotN).padStart(2, '0') + '-' + name + '.png'); await p.screenshot({ path: f }); return f; };
const api = (p, path, opt) => p.evaluate(async ([path, opt]) => { const r = await fetch(path, opt ? { method: opt.method || 'POST', headers: { 'Content-Type': 'application/json' }, body: opt.body ? JSON.stringify(opt.body) : undefined } : undefined); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j }; }, [path, opt || null]);
const sql = (p, q, ...args) => p.evaluate(([q, args]) => YWVecMemApp.db.all(q, ...args), [q, args]);
const run = (p, q, ...args) => p.evaluate(([q, args]) => { YWVecMemApp.db.run(q, ...args); return true; }, [q, args]);

const INIT = ['proactive', 'greeting', 'care', 'festival', 'gift_give', 'gift_hint', 'home_note', 'promise_checkin', 'char_post', 'char_comment', 'npc_comment', 'percept'];
// 誰的請求：請求裡有那位角色的名字
const who = (r, chars) => chars.filter((c) => r.raw.indexOf(c.tag) >= 0).map((c) => c.key);
async function quiet(ms) { let last = LLM.reqs.length, t = Date.now(); while (Date.now() - t < ms) { await sleep(400); if (LLM.reqs.length !== last) { last = LLM.reqs.length; t = Date.now(); } } }
/** 把背景工作塞進排程（現在就到期），等它們跑完，回傳這段時間每位角色收到幾個 AI 請求，以及工作的下場 */
async function background(p, chars, label) {
  await quiet(2500);
  // 清掉上一輪的節制紀錄（每天上限、每小時上限、最短間隔都看這個），不然第二輪起會被「太頻繁」擋下，看不出是誰擋的
  await run(p, "DELETE FROM jobs WHERE type = 'proactive_log'");
  await run(p, "UPDATE jobs SET status = 'cancelled', last_error = 'test-reset' WHERE status = 'pending' AND type IN (" + INIT.map(() => '?').join(',') + ')', ...INIT);
  await run(p, "DELETE FROM posts WHERE author_type = 'character'");
  const now = Date.now(), ids = [];
  for (const c of chars) {
    await p.evaluate((id) => { const db = YWVecMemApp.db, k = 'pstate:' + id, s = db.getSetting(k, {}) || {}; s.lastUserAt = null; s.unanswered = 0; db.setSetting(k, s); }, c.id);
    const jobs = [['proactive', {}], ['char_post', {}], ['home_note', {}], ['greeting', { when: 'morning' }], ['care', { said: '我今天頭有點痛', madeAt: now - 3 * 36e5 }], ['festival', { name: '測試節', amount: 52 }], ['promise_checkin', { text: '明天要早點睡', owner: 'user', kind: 'checkin', topic: '早睡', expiresAt: now + 864e5, madeAt: now - 36e5 }]];
    for (const [type, pl] of jobs) {
      const id = 'jt_' + Math.random().toString(36).slice(2);
      ids.push(id);
      await run(p, "INSERT INTO jobs(id, type, character_id, run_at, payload, created_at) VALUES(?,?,?,?,?,?)", id, type, c.id, now - 1000, JSON.stringify(pl), now);
    }
  }
  const t0 = Date.now();
  // 排程每 5 秒跑一次、一次最多 8 件：等全部都不是 pending／running，再多等一下讓還在路上的請求回來
  for (let i = 0; i < 160; i++) {
    const left = (await sql(p, 'SELECT COUNT(*) n FROM jobs WHERE id IN (' + ids.map(() => '?').join(',') + ") AND status IN ('pending','running')", ...ids))[0].n;
    if (!left) break;
    await sleep(500);
  }
  await quiet(3000);
  const reqs = LLM.reqs.filter((r) => r.at >= t0), per = {};
  for (const c of chars) per[c.key] = 0;
  for (const r of reqs) for (const k of who(r, chars)) per[k]++;
  const st = await sql(p, 'SELECT j.type, j.character_id cid, j.status, j.last_error err FROM jobs j WHERE id IN (' + ids.map(() => '?').join(',') + ')', ...ids);
  const jobs = {};
  for (const c of chars) jobs[c.key] = st.filter((x) => x.cid === c.id);
  console.log('    ' + label + '：請求 ' + reqs.length + ' 個；每位 ' + JSON.stringify(per));
  return { total: reqs.length, per, jobs };
}
const allInit = (js) => js.length > 0 && js.every((j) => j.status === 'cancelled' && j.err === 'init');
const pendingInit = (p) => sql(p, "SELECT character_id cid, type FROM jobs WHERE status = 'pending' AND character_id IS NOT NULL AND type IN (" + INIT.map(() => '?').join(',') + ')', ...INIT);
const view = (p) => api(p, '/api/proactive').then((r) => r.body);
const setPro = (p, body) => api(p, '/api/proactive', { method: 'PUT', body });

async function mkChar(p, name, persona, extra) {
  const r = await api(p, '/api/characters', { body: { name, data: Object.assign({ persona, relation: '朋友', age: '25', proactiveDailyCap: 4, activeness: 75, proactiveCallOff: true, opening: '' }, extra || {}) } });
  if (r.status !== 200) throw new Error('建角色失敗：' + JSON.stringify(r));
  return { id: r.body.character.id, conv: r.body.conversationId, name };
}
async function say(p, c, text) {
  const cnt = async () => (await sql(p, "SELECT COUNT(*) n FROM messages WHERE conversation_id = ? AND sender = ?", c.conv, c.id))[0].n;
  const n0 = await cnt();
  const r = await api(p, '/api/conversations/' + encodeURIComponent(c.conv) + '/messages', { body: { text } });
  for (let i = 0; i < 120; i++) { if (await cnt() > n0) break; await sleep(250); }
  await quiet(1500);
  return r;
}

/* ================= 第一段：背景排程到底有沒有花 AI ================= */
let FILES = null;
async function partEngine() {
  console.log('\n第一段：背景排程（假 AI，數請求）');
  const ctx = await newCtx(), p = await ctx.newPage(), errs = []; watchErrs(p, errs);
  await boot(p);
  const prov = await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'pro-dummy', model: 'pro-model', makeDefault: true } });
  ok(prov.status === 200, '（準備）接上測試用的假模型', prov.status);
  const A = await mkChar(p, '晴川', '溫柔的花店老闆，喜歡分享路上的小事。');
  const B = await mkChar(p, '夜嵐', '話不多的夜班護理師。');
  const C = await mkChar(p, '白榆', '熱血的社團學長，常常傳訊息。');
  const D = await mkChar(p, '<b>粗體</b>小米', '會把聊天記錄帶過來的老朋友。', { proactiveCallOff: false });
  const chars = [{ key: 'A', tag: '晴川', ...A }, { key: 'B', tag: '夜嵐', ...B }, { key: 'C', tag: '白榆', ...C }, { key: 'D', tag: '粗體</b>小米', ...D }];
  for (const c of chars) c.tag = c.key === 'D' ? '小米' : c.tag;
  let v = await view(p);
  ok(v && v.mode === 'all', '預設維持原本的行為：「都可以」', v && v.mode);
  ok(v && v.chars.length === 4 && v.chars.every((c) => c.allow && !c.chatted && c.ok), '四位角色都允許、都還沒聊過、現在都可以主動找你', v && v.chars.map((c) => [c.name, c.allow, c.chatted, c.ok]));
  // 聊過：A、C 你傳過訊息；D 只有匯入的聊天記錄
  await say(p, A, '嗨，今天好嗎');
  await say(p, C, '學長在幹嘛');
  const imp = await api(p, '/api/conversations/' + encodeURIComponent(D.conv) + '/history', { body: { messages: [{ from: 'user', text: '這是以前在別的 App 說的話' }, { from: 'ta', text: '我記得' }] } });
  ok(imp.status === 200, '（準備）D 匯入一段有你說話的聊天記錄', imp);
  v = await view(p);
  const ch = (k) => v.chars.find((c) => c.id === chars.find((x) => x.key === k).id);
  ok(ch('A').chatted && ch('C').chatted, '你傳過訊息的 A、C 算「主動聊過」', [ch('A').chatted, ch('C').chatted]);
  ok(!ch('B').chatted, '只有角色開場、你沒說過話的 B 不算', ch('B'));
  ok(!ch('D').chatted, '匯入的聊天記錄（就算裡面有你說的話）不算', ch('D'));

  // ---- 都可以：每位都照常主動 ----
  let r = await background(p, chars, '都可以');
  ok(['A', 'B', 'C', 'D'].every((k) => r.per[k] > 0), '「都可以」：四位都照常在背景用 AI（主動訊息、發動態…）', r.per);
  const sentA = (await sql(p, "SELECT COUNT(*) n FROM messages WHERE conversation_id = ? AND sender = ? AND created_at > ?", A.conv, A.id, Date.now() - 120000))[0].n;
  ok(sentA > 0, '允許的角色真的主動傳了訊息', sentA);

  // ---- 只有我主動聊過的 ----
  v = (await setPro(p, { mode: 'chatted' })).body;
  ok(v.mode === 'chatted', '改成「只有我主動聊過的角色」', v.mode);
  let pend = await pendingInit(p);
  ok(!pend.some((j) => j.cid === B.id || j.cid === D.id), '改了之後：沒聊過的 B、D 排好的背景工作都取消了，也沒有再排新的', pend.filter((j) => j.cid === B.id || j.cid === D.id));
  ok(pend.some((j) => j.cid === A.id && j.type === 'proactive') && pend.some((j) => j.cid === C.id && j.type === 'proactive'), '聊過的 A、C 有排下一次主動訊息', pend.map((j) => j.type + ':' + j.cid.slice(-4)));
  r = await background(p, chars, '只有聊過的');
  ok(r.per.B === 0 && r.per.D === 0, '「只有聊過的」：沒聊過的 B、D 沒有送出任何 AI 請求', r.per);
  ok(allInit(r.jobs.B) && allInit(r.jobs.D), 'B、D 的背景工作全部在送出前取消（不是先呼叫再丟掉）', r.jobs.B.concat(r.jobs.D).map((j) => j.type + ':' + j.status + ':' + j.err));
  ok(r.per.A > 0 && r.per.C > 0, '聊過的 A、C 照常主動', r.per);

  // ---- 單一角色禁止 ----
  v = (await setPro(p, { chars: [{ id: C.id, allow: false }] })).body;
  ok(v.chars.find((c) => c.id === C.id).allow === false, '把 C 單獨禁止', v.chars.find((c) => c.id === C.id));
  r = await background(p, chars, '禁止 C');
  ok(r.per.C === 0 && allInit(r.jobs.C), '單獨禁止的 C：0 個 AI 請求、工作都在送出前取消', { n: r.per.C, jobs: r.jobs.C.map((j) => j.type + ':' + j.err) });
  ok(r.per.A > 0, '其他允許的（A）照常', r.per);

  // ---- 沒聊過 → 傳一則之後就可以 ----
  await say(p, B, '你好，第一次跟你說話');
  v = await view(p);
  ok(v.chars.find((c) => c.id === B.id).chatted && v.chars.find((c) => c.id === B.id).ok, '你跟 B 傳了一則之後，B 就算聊過、可以主動找你', v.chars.find((c) => c.id === B.id));
  pend = await pendingInit(p);
  ok(pend.some((j) => j.cid === B.id && j.type === 'proactive'), '傳完訊息就幫 B 排上下一次主動訊息', pend.map((j) => j.type + ':' + j.cid.slice(-4)));
  r = await background(p, chars, 'B 聊過之後');
  ok(r.per.B > 0, 'B 開始會主動了', r.per);
  ok(r.per.D === 0, '還是沒聊過的 D 依然 0 個請求', r.per);

  // ---- 全部都不要 ----
  v = (await setPro(p, { mode: 'none' })).body;
  pend = await pendingInit(p);
  ok(v.mode === 'none' && pend.length === 0, '「全部都不要」：所有背景工作都取消、沒有排新的', pend);
  r = await background(p, chars, '全部都不要');
  ok(r.total === 0, '「全部都不要」：背景排程一個 AI 請求都沒有送出', r.total);
  ok(['A', 'B', 'C', 'D'].every((k) => allInit(r.jobs[k])), '每位的背景工作都在送出前取消', Object.keys(r.jobs).map((k) => k + ':' + r.jobs[k].map((j) => j.err).join(',')));
  // 你傳訊息時照常回
  const before = LLM.reqs.length;
  await say(p, A, '在嗎？');
  ok(LLM.reqs.length > before, '「全部都不要」時你傳訊息，TA 照常回（有送出請求）', LLM.reqs.length - before);
  const rep = (await sql(p, "SELECT COUNT(*) n FROM messages WHERE conversation_id = ? AND sender = ? AND created_at > ?", A.conv, A.id, Date.now() - 30000))[0].n;
  ok(rep > 0, '…而且真的回了', rep);
  // 回你在 TA 動態底下的留言：不算主動，照常
  await run(p, "INSERT INTO posts(id, author_type, author_id, content, created_at) VALUES('p_test', 'character', ?, '今天的花', ?)", A.id, Date.now() - 60000);
  await run(p, "INSERT INTO comments(id, post_id, author_type, author_id, content, reply_to, created_at) VALUES('cm_test', 'p_test', 'user', 'user', '好漂亮', NULL, ?)", Date.now());
  const jid = await p.evaluate(([aid]) => { const id = 'jt_cm'; YWVecMemApp.db.run("INSERT INTO jobs(id, type, character_id, run_at, payload, created_at) VALUES(?,?,?,?,?,?)", id, 'char_comment', aid, Date.now() - 1000, JSON.stringify({ postId: 'p_test', replyTo: 'cm_test' }), Date.now()); return id; }, [A.id]);
  for (let i = 0; i < 40; i++) { const s = (await sql(p, 'SELECT status FROM jobs WHERE id = ?', jid))[0].status; if (s !== 'pending' && s !== 'running') break; await sleep(500); }
  const cmj = (await sql(p, 'SELECT status, last_error err FROM jobs WHERE id = ?', jid))[0];
  ok(cmj.status === 'done', '「全部都不要」時，TA 回你在動態底下的留言照常（不算主動）', cmj);

  // ---- 串門：被擋下的不自己去、不被選去；手動照常 ----
  v = (await setPro(p, { mode: 'all', chars: [{ id: C.id, allow: true }, { id: A.id, allow: false }] })).body;
  await api(p, '/api/characters/' + C.id + '/visit', { method: 'PUT', body: { freq: 'mid', friends: [{ id: A.id, on: true, note: '常去花店' }] } });
  await api(p, '/api/characters/' + A.id + '/visit', { method: 'PUT', body: { freq: 'mid', friends: [{ id: C.id, on: true, note: '學長' }] } });
  let cfg = (await api(p, '/api/characters/' + A.id + '/visit')).body;
  ok(cfg.init && cfg.init.ok === false && cfg.init.why === 'off', '串門設定讀得到「A 現在不會自己去」（主動找你關著）', cfg.init);
  cfg = (await api(p, '/api/characters/' + C.id + '/visit')).body;
  ok(cfg.friends.find((f) => f.id === A.id).auto === false, 'C 的朋友清單裡，A 標著「不會被自己選去」', cfg.friends);
  // 讓自動串門的檢查馬上跑：時間往後撥（白天）、亂數固定、上次檢查是 6 分鐘前
  await p.evaluate(() => {
    const r0 = Date.now.bind(Date); window.__off = 0; Date.now = () => r0() + window.__off;
    const app = YWVecMemApp, n0 = app.now.bind(app), t = new Date(r0()); t.setHours(14, 0, 0, 0); if (t.getTime() < r0()) t.setDate(t.getDate() + 1);
    const d = t.getTime() - r0(); app.now = () => new Date(n0().getTime() + d); app.rand = () => 0;
  });
  await quiet(2000);
  let tv = Date.now();
  for (let k = 0; k < 3; k++) { await p.evaluate(() => { window.__off += 6 * 60000; }); await sleep(6000); }
  let runs = await sql(p, "SELECT COUNT(*) n FROM messages WHERE kind = 'system' AND json_extract(meta, '$.visit.head') = 1 AND created_at > ?", tv - 5000);
  const vreq = LLM.reqs.filter((x) => x.at >= tv && /串門/.test(x.raw)).length;
  ok(runs[0].n === 0 && vreq === 0, '被禁止的 A 不會自己去串門；C 想自己去時也不會選 A（沒有任何串門請求）', { runs: runs[0].n, vreq });
  const man = await api(p, '/api/characters/' + A.id + '/visit-now', { body: {} });
  ok(man.status === 200 && man.body.ok, '你自己按「現在讓 TA 去串門」照常可以（手動）', man);
  for (let i = 0; i < 120; i++) { const nr = (await api(p, '/api/visits/now')).body; if (!nr || !nr.running) break; await sleep(500); }
  // 允許之後，自動串門會發生（證明上面的 0 是被擋，不是沒跑）
  await setPro(p, { chars: [{ id: A.id, allow: true }] });
  await run(p, "DELETE FROM settings WHERE key LIKE 'visitLast:%'").catch(() => {});
  await p.evaluate(() => { const db = YWVecMemApp.db; for (const r of db.all("SELECT id FROM characters")) db.setSetting('visitLast:' + r.id, 0); });
  tv = Date.now();
  for (let k = 0; k < 3; k++) { await p.evaluate(() => { window.__off += 6 * 60000; }); await sleep(6000); runs = await sql(p, "SELECT COUNT(*) n FROM messages WHERE kind = 'system' AND json_extract(meta, '$.visit.head') = 1 AND json_extract(meta, '$.visit.by') = 'auto' AND created_at > ?", tv - 5000); if (runs[0].n) break; }
  ok(runs[0].n > 0, '對照：A 允許之後，自動串門就會發生', runs[0].n);
  for (let i = 0; i < 120; i++) { const nr = (await api(p, '/api/visits/now')).body; if (!nr || !nr.running) break; await sleep(500); }
  await boot(p);

  // ---- 重新整理後還在 ----
  await setPro(p, { mode: 'chatted', chars: [{ id: C.id, allow: false }, { id: B.id, cap: 2 }] });
  await p.evaluate(() => window.__yuwenLocal.flush());
  await boot(p);
  v = await view(p);
  ok(v.mode === 'chatted' && v.chars.find((c) => c.id === C.id).allow === false && v.chars.find((c) => c.id === B.id).cap === 2, '重新整理之後：總開關、單一角色的禁止、每天次數都還在', { mode: v.mode, C: v.chars.find((c) => c.id === C.id), B: v.chars.find((c) => c.id === B.id).cap });
  // 雲端存檔帶的就是這些檔案（yw-cloud-save.js 的 snapshot＝__yuwenLocal.files），照它還原的方式放到一台新的裝置
  FILES = await p.evaluate(async () => { await window.__yuwenLocal.flush(); const out = []; window.__yuwenLocal.files.forEach((b, k) => { if (String(k).indexOf('/tts/') < 0) { let s = ''; const u = new Uint8Array(b); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); out.push([k, btoa(s)]); } }); return out; });
  ok(FILES.length > 0, '（準備）取出這台要上傳雲端的檔案', FILES.length);
  ok(!errs.length, '第一段：沒有錯誤訊息', errs);
  await ctx.close();
  return chars;
}

async function partCloud() {
  console.log('\n第二段：雲端存檔換到新裝置');
  const ctx = await newCtx(), p = await ctx.newPage(), errs = []; watchErrs(p, errs);
  await boot(p);
  let v = await view(p);
  ok(v.mode === 'all' && v.chars.length === 0, '新裝置：一開始是預設的「都可以」、沒有角色', v);
  await p.evaluate(async (files) => {
    const L = window.__yuwenLocal; L.halt(); await L.wipe();
    for (const [k, b64] of files) { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); await L.put(k, u); }
  }, FILES);
  await boot(p);
  v = await view(p);
  const C = v.chars.find((c) => c.name === '白榆'), B = v.chars.find((c) => c.name === '夜嵐');
  ok(v.mode === 'chatted' && C && C.allow === false && B && B.cap === 2, '從雲端存檔還原後：總開關、禁止的角色、每天次數都帶過來了', { mode: v.mode, C: C && C.allow, B: B && B.cap });
  ok(!errs.length, '第二段：沒有錯誤訊息', errs);
  await ctx.close();
}

/* ================= 第三段：畫面 ================= */
async function partUI() {
  console.log('\n第三段：畫面（設定頁、角色設定、串門頁）');
  const ctx = await newCtx(), p = await ctx.newPage(), errs = []; watchErrs(p, errs);
  await boot(p);
  await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'pro-dummy', model: 'pro-model', makeDefault: true } });
  const A = await mkChar(p, '晴川', '溫柔的花店老闆。');
  const B = await mkChar(p, '夜嵐', '話不多的夜班護理師。', { proactiveDailyCap: 2 });
  const D = await mkChar(p, '<b>粗體</b>小米', '測試名字。', { proactiveCallOff: false });
  await say(p, A, '嗨');
  // 設定 → 陪伴與聊天 → 誰可以主動找你
  const sf = await page(p, 'Settings.dc.html');
  await sf.click('.sh-cat[data-cat="companion"]'); await sleep(600);
  const rowTxt = await sf.evaluate(() => { const r = document.querySelector('[data-wos="initpolicy"]'); return r && r.classList.contains('sh-on') ? r.innerText.replace(/\s+/g, ' ') : ''; });
  ok(/誰可以主動找你/.test(rowTxt) && /都可以/.test(rowTxt) && /3 位角色/.test(rowTxt), '設定 → 陪伴與聊天 有「誰可以主動找你」，寫著現在的選擇和幾位角色', rowTxt);
  await shot(p, 'settings-row');
  await sf.click('[data-wos="initpolicy"]');
  const fr = await waitFrame(p, 'Proactive.html'); await sleep(1500);
  await fr.waitForSelector('.pv-mode', { timeout: 15000 });
  const usage = fr.locator('[data-help="usage"]');
  ok(!(await usage.locator('.pv-save').isVisible()), '估算細節預設收起');
  await usage.locator('summary').click();
  await usage.locator('.pv-save').waitFor();
  const s0 = await fr.evaluate(() => ({ big: document.querySelector('.pv-big').innerText, sub: document.querySelector('.pv-sub').innerText, save: (document.querySelector('.pv-save') || {}).innerText || '', modes: [...document.querySelectorAll('.pv-mode')].map((b) => [b.getAttribute('data-v'), b.getAttribute('aria-checked'), b.innerText.replace(/\s+/g, ' ')]), rows: [...document.querySelectorAll('.pv-row[data-cid]')].map((r) => ({ name: r.querySelector('.pv-tx b').textContent, html: r.querySelector('.pv-tx b').innerHTML, st: r.querySelector('.pv-tx small').textContent, on: r.querySelector('[data-b="one"]').getAttribute('aria-checked') })), bold: !!document.querySelector('.pv-tx b b') }));
  ok(/3/.test(s0.big) && /大約最多 \d+ 次/.test(s0.sub), '最上面寫「3 位角色可以主動找你，每天大約最多 X 次」', s0.big + ' / ' + s0.sub);
  // 估算：A 4 則＋B 2 則＋D 4 則，每位再加 2 次 → 16；只聊過 A → 6，少 10
  ok(/每天大約最多 16 次/.test(s0.sub) && /少 10 次/.test(s0.save) && /全部關掉，每天大約少 16 次/.test(s0.save), '估算照每位的每天次數算（4＋2＋4，每位再加 2）：16 次；改成只聊過的少 10 次', s0.sub + ' / ' + s0.save);
  ok(s0.modes.length === 3 && s0.modes[0][1] === 'true' && /推薦/.test(s0.modes[1][2]), '三選一：目前「都可以」，「只有我主動聊過的角色」標著推薦', s0.modes);
  await usage.locator('summary').click();
  await usage.locator('.pv-save').waitFor({ state: 'hidden' });
  const dRow = s0.rows.find((r) => /小米/.test(r.name));
  ok(dRow && dRow.name === '<b>粗體</b>小米' && !s0.bold && /&lt;b&gt;/.test(dRow.html), '角色名裡的 <b> 是純文字，沒有變成粗體', dRow);
  await shot(p, 'proactive-all');
  // 選「只有我主動聊過的」
  await fr.click('.pv-mode[data-v="chatted"]'); await sleep(900);
  let v = await view(p);
  const s1 = await fr.evaluate(() => ({ big: document.querySelector('.pv-big').innerText, rows: [...document.querySelectorAll('.pv-row[data-cid]')].map((r) => ({ name: r.querySelector('.pv-tx b').textContent, st: r.querySelector('.pv-tx small').textContent, cls: r.className })) }));
  ok(v.mode === 'chatted' && /1/.test(s1.big), '點「只有我主動聊過的角色」：存起來了，變成 1 位', { mode: v.mode, big: s1.big });
  const bRow = s1.rows.find((r) => r.name === '夜嵐');
  ok(bRow && /你還沒跟 TA 聊過，所以 TA 不會主動找你/.test(bRow.st), '沒聊過的角色寫著「你還沒跟 TA 聊過，所以 TA 不會主動找你」', bRow);
  await fr.evaluate(() => { document.querySelector('.pv-view').scrollTop = 520; }); await sleep(300);
  await shot(p, 'proactive-chatted-list');
  // 單一角色開關
  await fr.click('.pv-row[data-cid="' + A.id + '"] [data-b="one"]'); await sleep(900);
  v = await view(p);
  ok(v.chars.find((c) => c.id === A.id).allow === false, '點 A 的開關：A 被禁止', v.chars.find((c) => c.id === A.id));
  // 每天次數
  await fr.selectOption('.pv-row[data-cid="' + B.id + '"] select[data-b="cap"]', '6'); await sleep(900);
  v = await view(p);
  ok(v.chars.find((c) => c.id === B.id).cap === 6, '改 B 的每天最多：6 則', v.chars.find((c) => c.id === B.id).cap);
  // 全部禁止 / 全部允許
  await fr.click('[data-b="all-off"]'); await sleep(900);
  v = await view(p);
  ok(v.chars.every((c) => !c.allow), '「全部禁止」：每位都禁止', v.chars.map((c) => c.allow));
  const s2 = await fr.evaluate(() => document.querySelector('.pv-big').innerText);
  ok(/^\s*0/.test(s2), '全部禁止後寫著 0 位', s2);
  await fr.evaluate(() => { document.querySelector('.pv-view').scrollTop = 0; }); await sleep(200);
  await shot(p, 'proactive-all-off');
  await fr.click('[data-b="all-on"]'); await sleep(900);
  v = await view(p);
  ok(v.chars.every((c) => c.allow), '「全部允許」：每位都允許', v.chars.map((c) => c.allow));
  // 下面的說明：會停、不受影響、私下聊天開關
  const cov = await fr.evaluate(() => document.querySelector('.pv-view').innerText);
  ok(['主動傳訊息', '主動打電話', '串門', '角色之間私下聊天', '每天的生活紀錄', '感知叫醒', '不受影響', '照常回你'].every((w) => cov.indexOf(w) >= 0), '頁面寫清楚禁止後哪些會停、哪些不受影響');
  await fr.click('[data-b="ai"]'); await sleep(900);
  v = await view(p);
  const priv = await fr.evaluate(() => { try { return JSON.parse(localStorage.getItem('warmth.settings') || '{}').priv; } catch (e) { return 'x'; } });
  ok(v.aiChats === true && priv === true, '「角色之間會私下聊天」預設關閉，主動開啟才同步設定頁', { ai: v.aiChats, priv });
  await fr.click('[data-b="ai"]'); await sleep(700);
  ok((await view(p)).aiChats === false, '關閉角色之間的對話後，後端也要停下');
  await fr.evaluate(() => { const el = document.querySelector('.pv-view'); el.scrollTop = el.scrollHeight; }); await sleep(300);
  await shot(p, 'proactive-coverage');

  // 角色設定：同一個開關
  await setPro(p, { mode: 'chatted' });
  await p.evaluate((id) => { sessionStorage.setItem('warmth.charset.open', JSON.stringify({ id, t: Date.now() })); }, B.id);
  const cf = await page(p, 'Create.html');
  await cf.waitForSelector('.ce-init .cr-sw', { timeout: 15000 }); await sleep(800);
  let ci = await cf.evaluate(() => { const b = document.querySelector('.ce-init .cr-sw'); return { on: b.getAttribute('aria-checked'), st: b.querySelector('small').textContent, link: (document.querySelector('[data-act="cs-initall"]') || {}).innerText || '' }; });
  ok(ci.on === 'true' && /還沒跟 TA 聊過/.test(ci.st) && /誰可以主動找你/.test(ci.link), '角色設定裡看得到同一個開關，寫著「你還沒跟 TA 聊過…」，也連到總設定', ci);
  await cf.evaluate(() => { document.querySelector('.ce-init').scrollIntoView({ block: 'center' }); }); await sleep(300);
  await shot(p, 'charset-init');
  await cf.click('.ce-init .cr-sw'); await sleep(1200);
  v = await view(p);
  ci = await cf.evaluate(() => { const b = document.querySelector('.ce-init .cr-sw'); return { on: b.getAttribute('aria-checked'), st: b.querySelector('small').textContent }; });
  ok(v.chars.find((c) => c.id === B.id).allow === false && ci.on === 'false', '在角色設定關掉 → 總設定那邊也變成禁止', { api: v.chars.find((c) => c.id === B.id).allow, ui: ci });
  // 串門頁的說明
  await cf.click('[data-act="cs-visit"]'); await cf.waitForSelector('.ce-visit', { timeout: 10000 }); await sleep(500);
  const vw = await cf.evaluate(() => (document.querySelector('.ce-vwhy') || {}).innerText || '');
  ok(/不會自己去串門/.test(vw) && /還是可以/.test(vw), '串門頁：被禁止時說明「不會自己去串門，你按的還是可以」', vw);
  await shot(p, 'visit-why');
  // 從總設定那邊再打開，角色設定頁回來時會更新
  await setPro(p, { chars: [{ id: B.id, allow: true }] });
  await cf.click('[data-act="back"]').catch(() => {}); await sleep(400);
  await cf.evaluate(() => document.dispatchEvent(new Event('wos:uncovered'))); await sleep(1200);
  ci = await cf.evaluate(() => { const b = document.querySelector('.ce-init .cr-sw'); return b ? b.getAttribute('aria-checked') : null; });
  ok(ci === 'true', '總設定改了之後，回到角色設定頁會跟著更新', ci);
  ok(!errs.length, '第三段：沒有錯誤訊息', errs);
  await ctx.close();
}

/* ================= 第四段：一鍵暫停所有自主活動 ================= */
const PKEYS = ['yw:initMode', 'an:cfg', 'social:cfg', 'angel:auto', 'yw:pauseAll'];
const rawSettings = async (p) => Object.fromEntries((await sql(p, 'SELECT key, value FROM settings WHERE key IN (' + PKEYS.map(() => '?').join(',') + ')', ...PKEYS)).map((r) => [r.key, r.value]));
const pauseApi = (p, on) => on === undefined ? api(p, '/api/autonomy/pause?usage=1').then((r) => r.body) : api(p, '/api/autonomy/pause', { method: 'PUT', body: { paused: on } });
const BG_TAGS = ['proactive', 'percept', 'letter', 'post', 'comment', 'homenote', 'dream', 'life', 'artifact', 'self', 'angel', 'social'];
const bgUsage = (p, since) => sql(p, 'SELECT purpose, COUNT(*) n FROM usage WHERE at >= ? AND purpose IN (' + BG_TAGS.map(() => '?').join(',') + ') GROUP BY purpose', since, ...BG_TAGS);
const charSets = (v) => v.chars.map((c) => [c.name, c.allow, c.cap, c.callOff]).sort();
async function partPause() {
  console.log('\n第四段：一鍵暫停所有自主活動（暫停、背景 0 請求、ANGEL 不動、重新整理與雲端存檔、恢復回到原本、不補發、今天的用量）');
  const ctx = await newCtx(), p = await ctx.newPage(), errs = []; watchErrs(p, errs);
  await boot(p);
  await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'pro-dummy', model: 'pro-model', makeDefault: true } });
  const A = await mkChar(p, '晴川', '溫柔的花店老闆，喜歡分享路上的小事。');
  const B = await mkChar(p, '夜嵐', '話不多的夜班護理師。', { proactiveDailyCap: 2 });
  const C = await mkChar(p, '白榆', '熱血的社團學長。', { proactiveCallOff: false });
  const chars = [{ key: 'A', tag: '晴川', ...A }, { key: 'B', tag: '夜嵐', ...B }, { key: 'C', tag: '白榆', ...C }];
  await say(p, A, '嗨，今天好嗎');
  await say(p, C, '學長在幹嘛');
  // 暫停前的設定：每一項都不是預設，恢復時才看得出有沒有還原「原本的」
  await setPro(p, { mode: 'chatted', chars: [{ id: B.id, allow: false }, { id: C.id, cap: 5 }] });
  const an = await api(p, '/api/an/cfg', { body: { freq: 'high' } });
  ok(an.status === 200 && an.body.freq === 'high', '（準備）ANGEL.NET 生成頻率設成「多」', an);
  const auto = await api(p, '/api/angel/auto', { method: 'PUT', body: { on: true } });
  ok(auto.status === 200 && auto.body.on === true, '（準備）舊版動態廣場的世界回合打開', auto.body);
  const raw0 = await rawSettings(p), view0 = await view(p);
  ok(!raw0['social:cfg'] && !raw0['yw:pauseAll'], '（準備）世界頻道沒存過設定（預設開著），也還沒暫停', raw0);
  let P = await pauseApi(p);
  ok(P && P.paused === false && P.at === null, 'GET /api/autonomy/pause：一開始沒有暫停 { paused:false, at:null }', P);
  ok(view0.pause && view0.pause.paused === false, '「誰可以主動找你」的資料也帶著暫停狀態', view0.pause);
  // TA 幫你設的鬧鐘（外殼 os/phone-agent.js）：一小時後一個，給畫面顯示
  await p.evaluate(() => YWPhoneAgent.clock.snooze({ kind: 'ta', id: 'ta_later', label: '起床', by: '', name: '晴川' }, 60));

  // ---- 畫面：最上面的控制（手機）----
  let fr = await page(p, 'Proactive.html');
  await fr.waitForSelector('[data-b="pause"]', { timeout: 15000 });
  const u0 = await fr.evaluate(() => { const b = document.querySelector('[data-b="pause"]'), r = b.getBoundingClientRect(), sec = document.querySelector('.pv-pause'); return { txt: sec.innerText.replace(/\s+/g, ' '), h: r.height, w: r.width, top: sec.getBoundingClientRect().top, first: document.querySelector('.pv-view').firstElementChild === sec, sw: document.querySelector('.pv-view').scrollWidth, cw: document.querySelector('.pv-view').clientWidth }; });
  ok(u0.first && /暫停所有自主活動/.test(u0.txt) && /你傳訊息，TA 照常回/.test(u0.txt), '「暫停所有自主活動」在最上面，寫清楚停什麼、TA 照常回你', u0.txt);
  ok(u0.h >= 44 && u0.sw <= u0.cw + 1, '按鈕至少 44px 高、沒有左右捲動', u0);
  ok(/1 個鬧鐘/.test(u0.txt), '先講清楚：TA 幫你設的鬧鐘暫停時不會響', u0.txt);
  await quiet(2000); await sleep(6000);   // 等上面的通知橫幅收起來再截圖
  await shot(p, 'pause-control-390');
  await p.setViewportSize({ width: 820, height: 1180 }); await sleep(700);
  await shot(p, 'pause-control-820');
  await p.setViewportSize({ width: 390, height: 844 }); await sleep(500);

  // ---- 按下暫停 ----
  const reqBefore = LLM.reqs.length;
  await fr.click('[data-b="pause"]');
  await fr.waitForSelector('[data-b="resume"]', { timeout: 15000 }); await sleep(800);
  P = await pauseApi(p);
  ok(P.paused === true && Number.isFinite(P.at) && Math.abs(P.at - Date.now()) < 60000, '按下之後：{ paused:true, at }', { paused: P.paused, at: P.at });
  const raw1 = await rawSettings(p), rec = JSON.parse(raw1['yw:pauseAll'] || 'null');
  ok(rec && rec.prev && rec.prev.mode.v === 'chatted' && rec.prev.angel.v === 'high' && rec.prev.world.had === false && rec.prev.legacy.v === true,
    '設定鍵 yw:pauseAll 記下暫停前的每一項（主動聯絡、ANGEL.NET、世界頻道沒存過、舊版世界回合）', rec);
  let v = await view(p);
  ok(v.mode === 'none' && JSON.parse(raw1['an:cfg']).freq === 'off' && JSON.parse(raw1['social:cfg']).paused === true && JSON.parse(raw1['angel:auto']).on === false,
    '一次做完：主動聯絡→全部都不要、ANGEL.NET→暫停、世界頻道→暫停、舊版世界回合→關', { mode: v.mode, an: raw1['an:cfg'], w: raw1['social:cfg'], l: raw1['angel:auto'] });
  ok(JSON.stringify(charSets(v)) === JSON.stringify(charSets(view0)), '每位角色自己的開關、每天次數、來電都沒有被改', { before: charSets(view0), after: charSets(v) });
  ok(!(await pendingInit(p)).length, '排好的主動工作都取消了（排程裡一個都不剩）', await pendingInit(p));
  ok(await p.evaluate(async () => { for (let i = 0; i < 30 && !YWPhoneAgent.paused; i++) await new Promise((r) => setTimeout(r, 100)); return YWPhoneAgent.paused; }), '外殼也知道暫停了（TA 設的鬧鐘、手機動作）');
  const u1 = await fr.evaluate(() => ({ txt: document.querySelector('.pv-pause').innerText.replace(/\s+/g, ' '), modes: [...document.querySelectorAll('.pv-mode')].map((b) => b.getAttribute('aria-disabled')), lock: (document.querySelector('.pv-lock') || {}).innerText || '' }));
  ok(/所有自主活動已暫停/.test(u1.txt) && /恢復後：只有我主動聊過的角色/.test(u1.txt) && /恢復後：多/.test(u1.txt) && /1 個不會響/.test(u1.txt), '暫停中的卡片：每一項現在的狀態、恢復後回到什麼、TA 的鬧鐘不會響', u1.txt);
  ok(u1.modes.every((x) => x === 'true') && /恢復/.test(u1.lock), '暫停中總開關三選一不能改，寫著要先按「恢復」', u1);
  await sleep(3500);   // 等「都暫停了」的提示收起來再截圖
  await shot(p, 'paused-390');
  await p.setViewportSize({ width: 820, height: 1180 }); await sleep(700);
  await shot(p, 'paused-820');
  const ipad = await fr.evaluate(() => { const v = document.querySelector('.pv-view'), b = document.querySelector('[data-b="resume"]').getBoundingClientRect(); return { sw: v.scrollWidth, cw: v.clientWidth, h: b.height }; });
  ok(ipad.sw <= ipad.cw + 1 && ipad.h >= 44, 'iPad 820×1180：沒有左右捲動，「恢復」至少 44px', ipad);
  await p.setViewportSize({ width: 390, height: 844 }); await sleep(500);
  // 暫停中不能從別處把總開關打開（「我的」的在線也是這一支），也不能用「暫停」蓋掉原本記下的
  const put = await setPro(p, { mode: 'all' });
  ok(put.status === 409 && /恢復/.test(put.body.error), '暫停中改總開關（例如「我的」切回在線）：409，說要先按「恢復」', put);
  const again = await pauseApi(p, true);
  ok(again.body.changed === false && JSON.parse((await rawSettings(p))['yw:pauseAll']).prev.mode.v === 'chatted', '再按一次暫停不會蓋掉暫停前的設定', again.body);
  // 每位角色自己的設定照常可以改（恢復時不會被蓋回去）
  const cb = await setPro(p, { chars: [{ id: C.id, cap: 3 }] });
  ok(cb.status === 200 && cb.body.chars.find((c) => c.id === C.id).cap === 3, '暫停中每位角色自己的每天次數照常可以改', cb.status);

  // ---- 背景：0 個 AI 請求 ----
  const pauseAt = P.at;
  let r = await background(p, chars, '暫停中');
  ok(r.total === 0, '暫停中：插進去的到期背景工作（主動訊息、發動態、留紙條、早安、關心、節日、追問約定）0 個 AI 請求', r.total);
  ok(['A', 'B', 'C'].every((k) => allInit(r.jobs[k])), '…全部在送出前取消', Object.keys(r.jobs).map((k) => k + ':' + r.jobs[k].map((j) => j.err).join(',')));
  const t0 = Date.now(), n0 = LLM.reqs.length;
  const tick = await api(p, '/api/an/tick', { body: { force: true } });
  const wtick = await api(p, '/api/social/tick', { body: { force: true } });
  await quiet(1500);
  ok(tick.body && tick.body.paused === true && !tick.body.ai && !tick.body.made, 'ANGEL.NET 的 tick（連「再試一次」的 force）什麼都不做', tick.body);
  ok(wtick.body && wtick.body.paused === true && !wtick.body.ai, '世界頻道的 tick 也不動', wtick.body);
  ok(LLM.reqs.length === n0, 'ANGEL.NET、世界頻道：0 個 AI 請求', LLM.reqs.length - n0);
  // 你傳訊息 TA 照常回；但不替 TA 記生活（時間往後撥 8 小時，聊天、打開「此刻的 TA」都不會走生活、不寫足跡、不做夢）
  const fp0 = (await sql(p, 'SELECT COUNT(*) n FROM footprints WHERE character_id = ?', A.id))[0].n;
  await p.evaluate(() => { const app = YWVecMemApp; app.__now0 = app.now; const n0 = app.now.bind(app); app.now = () => new Date(n0().getTime() + 8 * 36e5); });
  const nChat = LLM.reqs.length;
  await say(p, A, '我回來了，在忙嗎');
  ok(LLM.reqs.length > nChat, '暫停中你傳訊息，TA 照常回（有送出請求）', LLM.reqs.length - nChat);
  await api(p, '/api/characters/' + A.id + '/inner');
  await quiet(2000);
  const fp1 = (await sql(p, 'SELECT COUNT(*) n FROM footprints WHERE character_id = ?', A.id))[0].n;
  const life1 = await sql(p, "SELECT json_extract(data,'$.life.steppedAt') s FROM inner_state WHERE character_id = ?", A.id);
  ok(fp1 === fp0, '暫停中（往後 8 小時）聊天、看「此刻的 TA」：沒有新的生活足跡', { fp0, fp1 });
  ok(life1.length && life1[0].s <= pauseAt, 'TA 的生活停在按下暫停那一刻', { steppedAt: life1[0] && life1[0].s, pauseAt });
  const bg = await bgUsage(p, pauseAt - 1000);
  ok(!bg.length, '暫停之後，用量紀錄裡沒有任何背景功能的呼叫（主動、生活、夢、作品、ANGEL.NET、世界頻道…）', bg);
  await p.evaluate(() => { const app = YWVecMemApp; app.now = app.__now0; delete app.__now0; });
  // TA 設的鬧鐘：暫停中到點不響，也不補響
  const ta = await p.evaluate(() => { YWPhoneAgent.clock.snooze({ kind: 'ta', id: 'ta_soon', label: '喝水', by: '', name: '晴川' }, 1); const r = YWPhoneAgent.clock.claim(Date.now() + 61000); return { hit: r.hit, text: r.text, left: YWPhoneAgent.alarms().filter((a) => a.label === '喝水').length }; });
  ok(!ta.hit && /晴川 幫你設的 \d\d:\d\d 鬧鐘沒有響/.test(ta.text) && ta.left === 0, 'TA 設的鬧鐘：暫停中到點不響、跟你說一聲，之後也不會補響', ta);

  // ---- 今天的背景 AI 用量：照用量紀錄 ----
  await run(p, 'DELETE FROM usage');
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const seedU = [['proactive', 3], ['life', 2], ['angel', 1], ['social', 1], ['chat', 4], ['neon_npc', 1]];
  let k = 0;
  for (const [tag, n] of seedU) for (let i = 0; i < n; i++) await run(p, "INSERT INTO usage(id, at, provider, model, purpose) VALUES(?,?,?,?,?)", 'u_t' + (k++), today.getTime() + 60000 + k, '測試', 'm', tag);
  for (let i = 0; i < 5; i++) await run(p, "INSERT INTO usage(id, at, provider, model, purpose) VALUES(?,?,?,?,?)", 'u_y' + i, today.getTime() - 3600000, '測試', 'm', 'proactive');
  P = await pauseApi(p);
  const byTag = (items) => JSON.stringify(items.map((x) => [x.tag, x.n]).sort());
  ok(byTag(P.usage.items) === byTag([{ tag: 'proactive', n: 3 }, { tag: 'life', n: 2 }, { tag: 'angel', n: 1 }, { tag: 'social', n: 1 }]) && P.usage.items.every((x, i, a) => !i || a[i - 1].n >= x.n) && P.usage.total === 7 && P.usage.foreground === 5,
    '今天的背景用量＝用量紀錄裡今天的（昨天的、你自己開始的聊天和遊戲不算）', P.usage);
  await fr.evaluate(() => document.dispatchEvent(new Event('wos:shown'))); await sleep(1500);
  const ux = await fr.evaluate(() => { const s = document.querySelector('.pv-use'); return s ? { rows: [...s.querySelectorAll('.pv-urow')].map((r) => r.innerText.replace(/\s+/g, ' ')), txt: s.innerText.replace(/\s+/g, ' ') } : null; });
  ok(ux && JSON.stringify(ux.rows) === JSON.stringify(P.usage.items.map((x) => x.label + ' ' + x.n + ' 次').concat('合計 7 次')) && ux.rows[0] === '主動找你 3 次' && ux.rows[1] === '生活足跡 2 次' && /依資料整理/.test(ux.txt) && /今天 5 次/.test(ux.txt),
    '畫面上的次數＝用量紀錄（標「依資料整理」，自己開始的另外寫）', ux);
  await fr.evaluate(() => { const s = document.querySelector('.pv-use'); s.scrollIntoView({ block: 'center' }); }); await sleep(300);
  await shot(p, 'usage-390');

  // ---- 重新整理、雲端存檔還原：暫停和原本的設定都還在 ----
  await p.evaluate(() => window.__yuwenLocal.flush());
  await boot(p);
  P = await pauseApi(p);
  ok(P.paused === true && P.at === pauseAt, '重新整理之後還是暫停中（同一個開始時間）', { paused: P.paused, at: P.at });
  const files = await p.evaluate(async () => { await window.__yuwenLocal.flush(); const out = []; window.__yuwenLocal.files.forEach((b, k) => { if (String(k).indexOf('/tts/') < 0) { let s = ''; const u = new Uint8Array(b); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); out.push([k, btoa(s)]); } }); return out; });
  await p.evaluate(async (files) => {
    const L = window.__yuwenLocal; L.halt(); await L.wipe();
    for (const [k, b64] of files) { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); await L.put(k, u); }
  }, files);
  await boot(p);
  P = await pauseApi(p);
  const raw2 = await rawSettings(p);
  ok(P.paused === true && raw2['yw:pauseAll'] === raw1['yw:pauseAll'] && (await view(p)).mode === 'none', '從雲端存檔還原：還是暫停中，暫停前的設定跟著帶過來', { paused: P.paused });
  ok(await p.evaluate(async () => { for (let i = 0; i < 40 && !YWPhoneAgent.paused; i++) await new Promise((r) => setTimeout(r, 100)); return YWPhoneAgent.paused; }), '還原後外殼一開機就知道還在暫停');
  // 模型金鑰不在雲端存檔裡（跟第二段一樣是「換到新裝置」）：重新接上假模型，下面的對照才看得出恢復後真的會再主動
  await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'pro-dummy', model: 'pro-model', makeDefault: true } });
  await quiet(1500);

  // ---- 恢復 ----
  const msgs0 = (await sql(p, "SELECT COUNT(*) n FROM messages WHERE sender NOT IN ('user','system')"))[0].n;
  fr = await page(p, 'Proactive.html');
  await fr.waitForSelector('[data-b="resume"]', { timeout: 15000 });
  const resumeAt = Date.now(), n1 = LLM.reqs.length;
  await fr.click('[data-b="resume"]');
  await fr.waitForSelector('[data-b="pause"]', { timeout: 15000 }); await sleep(800);
  const raw3 = await rawSettings(p);
  v = await view(p);
  ok(raw3['yw:initMode'] === raw0['yw:initMode'] && raw3['an:cfg'] === raw0['an:cfg'] && raw3['angel:auto'] === raw0['angel:auto'] && raw3['social:cfg'] === raw0['social:cfg'] && !raw3['yw:pauseAll'],
    '恢復：每一項回到暫停前存的樣子（世界頻道沒存過的也不留下設定），yw:pauseAll 拿掉', { before: raw0, after: raw3 });
  const want = charSets(view0).map((x) => x[0] === '白榆' ? [x[0], x[1], 3, x[3]] : x);
  ok(v.mode === 'chatted' && JSON.stringify(charSets(v)) === JSON.stringify(want), '「誰可以主動找你」回到「只有我主動聊過的角色」；每位角色的設定沒被蓋回去（暫停中改的 3 次留著）', { mode: v.mode, chars: charSets(v) });
  ok((await pauseApi(p)).paused === false && await p.evaluate(async () => { for (let i = 0; i < 30 && YWPhoneAgent.paused; i++) await new Promise((r) => setTimeout(r, 100)); return !YWPhoneAgent.paused; }), '後端和外殼都回到沒暫停');
  const thaw = await sql(p, "SELECT json_extract(data,'$.life.steppedAt') s FROM inner_state WHERE character_id = ?", A.id);
  const st = JSON.parse(raw3['angel:auto'] ? (await rawSettings(p))['angel:auto'] : '{}');
  const tickSt = await p.evaluate(() => YWVecMemApp.db.getSetting('angel:tick', null));
  const soc = await p.evaluate(() => YWVecMemApp.db.getSetting('social:state', null));
  ok(thaw[0].s >= resumeAt - 2000 && (!tickSt || tickSt.last >= resumeAt - 2000) && soc && soc.at >= resumeAt - 2000, '不補發：TA 的生活、舊版世界回合、世界頻道都從恢復那一刻起算', { life: thaw[0].s, tick: tickSt, soc: soc && soc.at, resumeAt, st });
  await quiet(7000);
  const due = await sql(p, "SELECT type, run_at FROM jobs WHERE status = 'pending' AND character_id IS NOT NULL AND run_at <= ? AND type IN (" + INIT.map(() => '?').join(',') + ')', Date.now(), ...INIT);
  const msgs1 = (await sql(p, "SELECT COUNT(*) n FROM messages WHERE sender NOT IN ('user','system')"))[0].n;
  ok(!due.length && msgs1 === msgs0 && LLM.reqs.length === n1, '恢復之後沒有補發：沒有到期的主動工作、TA 沒有多傳訊息、沒有 AI 請求', { due, msgs: msgs1 - msgs0, reqs: LLM.reqs.length - n1 });
  const cancelled = (await sql(p, "SELECT COUNT(*) n FROM jobs WHERE status = 'cancelled' AND last_error = 'init' AND created_at >= ?", pauseAt - 60000))[0].n;
  ok(cancelled > 0, '暫停時取消的工作還是取消的（不會復活）', cancelled);
  const taAfter = await p.evaluate(() => { YWPhoneAgent.clock.snooze({ kind: 'ta', id: 'ta_after', label: '出門', by: '', name: '晴川' }, 1); const r = YWPhoneAgent.clock.claim(Date.now() + 61000); return r.hit && r.hit.kind; });
  ok(taAfter === 'ta', '恢復後 TA 設的鬧鐘照常響（對照）', taAfter);
  // 對照：恢復後允許的角色真的又會主動（證明暫停時的 0 是被擋下，不是本來就不會）
  r = await background(p, chars, '恢復之後');
  ok(r.per.A > 0 && r.per.B === 0, '恢復之後：聊過、允許的 A 又會主動；暫停前就禁止的 B 照樣不會', r.per);
  ok(!errs.length, '第四段：沒有錯誤訊息', errs);
  await ctx.close();
}

/* ================= 第五段：建角的開關接到真的後端 ================= */
const POST_MARK = '你想在社群平台發一則動態';
const inWin = (hm, w) => { const m = (x) => +x.slice(0, 2) * 60 + +x.slice(3, 5); const t = m(hm), a = m(w.start), b = m(w.end); return a <= b ? t >= a && t < b : t >= a || t < b; };
async function runJobs(p, list) {
  const now = await p.evaluate(() => YWVecMemApp.now().getTime()), ids = [];   // 照 App 的時間（測試會把時間撥到白天／半夜），不然會被當成過期的工作
  for (const [cid, type, pl] of list) {
    const id = 'jt_' + Math.random().toString(36).slice(2); ids.push(id);
    await run(p, "INSERT INTO jobs(id, type, character_id, run_at, payload, created_at) VALUES(?,?,?,?,?,?)", id, type, cid, now - 1000, JSON.stringify(pl || {}), now);
  }
  for (let i = 0; i < 160; i++) {
    const left = (await sql(p, 'SELECT COUNT(*) n FROM jobs WHERE id IN (' + ids.map(() => '?').join(',') + ") AND status IN ('pending','running')", ...ids))[0].n;
    if (!left) break;
    await sleep(500);
  }
  await quiet(2500);
  return sql(p, 'SELECT id, type, character_id cid, status, last_error err FROM jobs WHERE id IN (' + ids.map(() => '?').join(',') + ')', ...ids);
}
const freshState = (p, ids) => p.evaluate((ids) => { const db = YWVecMemApp.db; for (const id of ids) { const k = 'pstate:' + id, s = db.getSetting(k, {}) || {}; s.lastUserAt = null; s.unanswered = 0; s.lastProactiveAt = null; s.lastCallAt = null; db.setSetting(k, s); } db.run("DELETE FROM jobs WHERE type = 'proactive_log'"); }, ids);
async function partToggles() {
  console.log('\n第五段：建角的「TA 自己會做的事」、免打擾、忙的時候晚點回（後端真的照角色資料做）');
  const ctx = await newCtx(), p = await ctx.newPage(), errs = []; watchErrs(p, errs);
  await boot(p);
  await api(p, '/api/providers', { body: { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'pro-dummy', model: 'pro-model', makeDefault: true } });
  // 先切到當地白天再建角，避免半夜跑測試時睡眠規則擋下主動訊息。
  // 只移動這個測試設定檔的 App 時鐘。下面仍在 01:00 驗證免打擾。
  await p.evaluate(() => {
    const app = YWVecMemApp, original = app.now.bind(app);
    const now = original(), day = new Date(now);
    day.setHours(14, 0, 0, 0);
    if (day < now) day.setDate(day.getDate() + 1);
    const offset = day - now;
    app.__now0 = app.now;
    app.__rand0 = app.rand;
    app.now = () => new Date(original().getTime() + offset);
  });
  const open = { proactiveCallOff: false, growth: { enabled: false } };
  const A = await mkChar(p, '晴川', '溫柔的花店老闆，喜歡分享路上的小事。', open);                                    // 照預設：沒有任何自主行為的欄位
  const M = await mkChar(p, '夜嵐', '話不多的夜班護理師。', { ...open, autoOff: { moments: true } });               // 不發朋友圈
  const N = await mkChar(p, '白榆', '熱血的社團學長。', { proactiveCallOff: true, growth: { enabled: false } });     // 不打電話
  const S = await mkChar(p, '海音', '喜歡看海的研究生。', { ...open, autoOff: { share: true, world: true, diary: true } });   // 不分享生活、不聊新聞、不寫日記
  const Q = await mkChar(p, '星禾', '夜貓子插畫家。', { ...open, quietOff: true });                                   // 你睡覺的時間也可能找你
  const chars = [{ key: 'A', tag: '晴川', ...A }, { key: 'M', tag: '夜嵐', ...M }, { key: 'N', tag: '白榆', ...N }, { key: 'S', tag: '海音', ...S }, { key: 'Q', tag: '星禾', ...Q }];
  const data = async (c) => (await api(p, '/api/characters/' + c.id)).body.data;
  const dA = await data(A), dS = await data(S);
  ok(dA.autoOff === undefined && dA.quietOff === undefined && dA.busyReplies === false, '照預設的角色：角色資料裡沒有多出自主行為的欄位', [dA.autoOff, dA.quietOff, dA.busyReplies]);
  ok(JSON.stringify(dS.autoOff) === JSON.stringify({ share: true, diary: true, world: true }), '關掉的幾項存成 data.autoOff（只存關掉的）', dS.autoOff);
  const bad = (await api(p, '/api/characters/' + A.id, { method: 'PUT', body: { data: { autoOff: { share: 'yes', music: true, hack: true }, quietOff: 'x' } } })).body.data;
  ok(JSON.stringify(bad.autoOff) === JSON.stringify({ music: true }) && bad.quietOff === undefined, '寫進來的值會被整理：只留認得的項目、只認 true', [bad.autoOff, bad.quietOff]);
  await api(p, '/api/characters/' + A.id, { method: 'PUT', body: { data: { autoOff: null } } });
  ok((await data(A)).autoOff === undefined, '傳 null 就拿掉（回到全部開著）');
  let v = await view(p);
  const vc = (c) => v.chars.find((x) => x.id === c.id);
  ok(JSON.stringify(vc(S).autoOff) === JSON.stringify(['share', 'diary', 'world']) && vc(Q).quietOff === true && vc(N).callOff === true && vc(A).autoOff.length === 0 && vc(A).quietOff === false, '「誰可以主動找你」讀得到每位角色自己的開關', v.chars.map((c) => [c.name, c.autoOff, c.quietOff, c.callOff]));
  ok(v.sleep && /^\d\d:\d\d$/.test(v.sleep.start) && /^\d\d:\d\d$/.test(v.sleep.end), '「誰可以主動找你」帶著你現在的睡覺時段（建角頁的免打擾照這個寫）', v.sleep);

  // ---- 發朋友圈：關掉的 0 個發動態請求；照預設的照常 ----
  const dayHour = await p.evaluate(() => YWVecMemApp.now().getHours());
  ok(dayHour === 14 && !inWin('14:00', v.sleep), '白天的主動訊息對照在免打擾時段之外', v.sleep);
  await p.evaluate(() => { YWVecMemApp.rand = () => 0.5; });  // 避免隨機改成來電
  const said = async (c) => (await sql(p, "SELECT COUNT(*) n FROM messages WHERE conversation_id = ? AND sender = ?", c.conv, c.id))[0].n;
  const beforeM = await said(M);
  await run(p, "DELETE FROM posts WHERE author_type = 'character'");
  let t0 = Date.now();
  let st = await runJobs(p, [[A.id, 'char_post'], [M.id, 'char_post'], [M.id, 'proactive']]);
  const postReq = (c) => LLM.reqs.filter((r) => r.at >= t0 && r.raw.indexOf(POST_MARK) >= 0 && r.raw.indexOf(c.name) >= 0).length;
  const posts = async (c) => (await sql(p, "SELECT COUNT(*) n FROM posts WHERE author_type = 'character' AND author_id = ?", c.id))[0].n;
  ok(postReq(A) > 0 && await posts(A) > 0, '照預設的角色照常發動態（有發動態的請求、真的發了）', { req: postReq(A), posts: await posts(A) });
  ok(postReq(M) === 0 && await posts(M) === 0, '關掉「發布朋友圈」：一個發動態的 AI 請求都沒有，也沒有動態', { req: postReq(M), posts: await posts(M) });
  ok(LLM.reqs.some((r) => r.at >= t0 && r.raw.indexOf('夜嵐') >= 0 && r.raw.indexOf(POST_MARK) < 0)
    && await said(M) > beforeM, '…其他的事（主動訊息）照常', st.map((j) => j.type + ':' + j.status));

  // ---- 打電話、分享生活／世界事件：白天、亂數固定，讓「會打電話」「挑第一個話題」一定發生 ----
  await p.evaluate(() => { YWVecMemApp.rand = () => 0; });
  await api(p, '/api/characters/' + S.id + '/memories', { body: { content: '我們上次一起去看了海邊的煙火', importance: 4 } });
  const calls = async (c) => (await sql(p, "SELECT COUNT(*) n FROM collection WHERE kind = 'call' AND json_extract(data, '$.characterId') = ? AND json_extract(data, '$.autonomous') = 1", c.id))[0].n;
  const logs = async (c) => (await sql(p, "SELECT payload FROM jobs WHERE type = 'proactive_log' AND character_id = ?", c.id)).map((x) => JSON.parse(x.payload));
  // 一次只跑一位（每小時的總上限也算在 proactive_log 裡），跑之前清掉上一位的紀錄
  const one = async (c) => {
    // 時間撥快之後，之前排好的送禮暗示、早安等也會一起到期、先找你（算進最短間隔）：先全部取消，只看這一則主動訊息
    await run(p, "UPDATE jobs SET status = 'cancelled', last_error = 'test-reset' WHERE status = 'pending' AND type IN (" + INIT.map(() => '?').join(',') + ')', ...INIT);
    await freshState(p, [c.id]);
    const jobs = await runJobs(p, [[c.id, 'proactive']]);
    return { log: await logs(c), jobs: jobs.map((j) => j.status + ':' + (j.err || '')) };
  };
  // 亂數固定成很小的值：打電話的骰子一定過（照預設的那位真的打了＝對照），回覆也不會被亂數變成只有動作
  await p.evaluate(() => { YWVecMemApp.rand = () => 0.02; });
  const rA = await one(A), rN = await one(N);
  ok(await calls(A) > 0 && rA.log.some((x) => x.call), '對照：照預設（會打電話）的角色，這時候會直接打給你', { calls: await calls(A), ...rA });
  ok(await calls(N) === 0 && rN.log.length > 0 && rN.log.every((x) => !x.call), '關掉「主動打電話」：0 通來電，改成傳訊息', { calls: await calls(N), ...rN });
  // 話題：亂數換三個值，各跑一次；關掉分享生活／世界事件的那位，挑到的永遠不是今天的小事、在做什麼、夢、新聞
  const topics = { A: [], S: [] };
  for (const x of [0, 0.5, 0.97]) {
    await p.evaluate((x) => { YWVecMemApp.rand = () => x; }, x);
    for (const c of [{ key: 'A', ...A }, { key: 'S', ...S }]) topics[c.key].push(...(await one(c)).log.map((l) => l.topic));
  }
  await p.evaluate(() => { YWVecMemApp.rand = () => 0; });
  ok(topics.S.length === 3 && topics.S.every((t) => !['share', 'schedule', 'dream', 'news'].includes(t)), '關掉「主動分享生活」「參與世界事件」：主動找你時照樣會找，但挑別的話題（問候、你們的回憶），不聊今天的小事、在做什麼、夢、新聞', topics);
  ok(topics.A.some((t) => t === 'share' || t === 'schedule'), '對照：照預設的角色，同樣的條件會聊今天的小事／在做什麼', topics);

  // ---- 寫日記：關掉的不列「該寫的那天」、重試照實說是設定關的、不叫模型 ----
  await run(p, 'UPDATE characters SET created_at = ? WHERE id IN (?, ?)', Date.now() - 5 * 864e5, A.id, S.id);
  const dlA = (await api(p, '/api/characters/' + A.id + '/diary')).body, dlS = (await api(p, '/api/characters/' + S.id + '/diary')).body;
  ok(!!dlA.due && !dlA.off, '對照：照預設的角色有一篇「該寫了」的日記', { due: dlA.due, off: dlA.off });
  ok(dlS.off === true && !dlS.due && dlS.dates.length === 0, '關掉「寫日記」：日記本照實標著「不寫」，沒有該寫的那天', { due: dlS.due, off: dlS.off, dates: dlS.dates });
  t0 = Date.now();
  const rs = await api(p, '/api/characters/' + S.id + '/phone/retry', { body: { block: 'diary', date: dlA.due } });
  ok(rs.status === 409 && rs.body.why === 'off' && /不寫日記/.test(rs.body.error), '在 TA 的手機按「重寫日記」：照實說是設定關的', rs);
  const de = (await api(p, '/api/characters/' + S.id + '/diary?date=' + dlA.due)).body;
  ok(!de.entry, '直接讀那天的日記：沒有寫', de);
  await quiet(1500);
  ok(!LLM.reqs.some((r) => r.at >= t0 && r.raw.indexOf('海音') >= 0 && /日記/.test(r.raw)), '…而且沒有送出任何寫日記的 AI 請求', LLM.reqs.filter((r) => r.at >= t0).map((r) => r.raw.slice(0, 120)));

  // 關掉白天測試中仍在響的來電，再推進到夜間。否則前一段的
  // 超時工作會在下一段寫入未接來電紀錄，混淆訊息數量與每小時上限。
  const ringing = await sql(p, "SELECT id FROM collection WHERE kind = 'call' AND json_extract(data, '$.autonomous') = 1 AND json_extract(data, '$.status') = 'ringing'");
  for (const { id } of ringing) await api(p, '/api/calls/' + id + '/decline', { body: {} });
  await run(p, "UPDATE jobs SET status = 'cancelled', last_error = 'test-reset' WHERE status = 'pending' AND type IN (" + INIT.map(() => '?').join(',') + ')', ...INIT);

  // ---- 免打擾：你睡覺的時段（跨午夜）。照預設的排到醒來之後；關掉的排得到夜裡，夜裡到期也真的會找你 ----
  v = await view(p);
  const win = v.sleep;
  ok(win.start > win.end, '（準備）睡覺時段跨過午夜', win);
  await p.evaluate(() => {
    const app = YWVecMemApp, original = app.__now0.bind(app), night = app.now();
    night.setDate(night.getDate() + 1);
    night.setHours(1, 0, 0, 0);
    const offset = night - original();
    app.now = () => new Date(original().getTime() + offset);
  });
  await freshState(p, [A.id, Q.id]);
  await run(p, "UPDATE jobs SET status = 'cancelled', last_error = 'test-reset' WHERE status = 'pending' AND type = 'proactive'");
  await setPro(p, { mode: 'all' });   // 重新核對名單＋補排下一次主動訊息（ywInitSweep → M1 → ywNextContact）
  const next = async (c) => { const r = (await sql(p, "SELECT run_at FROM jobs WHERE type = 'proactive' AND status = 'pending' AND character_id = ?", c.id))[0]; return r ? await p.evaluate((t) => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }, r.run_at) : null; };
  const nA = await next(A), nQ = await next(Q);
  ok(nA && !inWin(nA, win), '照預設：凌晨一點排下一次主動訊息，排到你醒來之後', { next: nA, win });
  ok(nQ && inWin(nQ, win), '關掉免打擾：凌晨一點排的下一次就在夜裡（跨午夜的時段也照算）', { next: nQ, win });
  await run(p, "UPDATE jobs SET status = 'cancelled', last_error = 'test-reset' WHERE status = 'pending' AND type = 'proactive'");
  await freshState(p, [A.id, Q.id]);
  await run(p, "UPDATE jobs SET status = 'cancelled', last_error = 'test-reset' WHERE status = 'pending' AND type IN (" + INIT.map(() => '?').join(',') + ')', ...INIT);
  // 對照同一位角色：關掉發文不影響白天訊息，也不會繞過夜間免打擾。
  await freshState(p, [M.id]);
  const sA0 = await said(A), sQ0 = await said(Q), sM0 = await said(M);
  st = await runJobs(p, [[A.id, 'proactive'], [M.id, 'proactive']]);
  const retryM = await next(M);
  ok(await said(M) === sM0 && !(await logs(M)).length && retryM && !inWin(retryM, win),
    '關掉發布朋友圈的同一位角色，夜間也會延後到免打擾時段之外', { retryM, win });
  await freshState(p, [Q.id]);   // 一次一位（每小時的總上限）
  st = st.concat(await runJobs(p, [[Q.id, 'proactive']]));
  ok(await said(A) === sA0 && (await logs(A)).length === 0, '照預設：夜裡到期的主動訊息不送（延到醒來之後）', { n: await said(A) - sA0, st });
  ok(await said(Q) > sQ0, '關掉免打擾：夜裡到期的主動訊息照送', { n: await said(Q) - sQ0, st });
  // 你自己設的安靜時段（「誰可以主動找你」）照樣優先
  await setPro(p, { quiet: { enabled: true, start: '00:00', end: '06:00' } });
  await run(p, "UPDATE jobs SET status = 'cancelled', last_error = 'test-reset' WHERE status = 'pending' AND type = 'proactive'");
  await freshState(p, [Q.id]);
  await setPro(p, { mode: 'all' });
  const nQ2 = await next(Q);
  ok(nQ2 && nQ2 >= '06:00', '你自己設的安靜時段照樣優先：關掉免打擾的角色也排在安靜時段之後', nQ2);
  await setPro(p, { quiet: { enabled: false } });

  // ---- 忙的時候晚點回 ----
  await p.evaluate(() => { const app = YWVecMemApp; app.now = app.__now0; });
  const B1 = await mkChar(p, '沐言', '上班族工程師。', { busyReplies: true });
  const B0 = await mkChar(p, '安然', '上班族設計師。');
  const busyDay = [{ time: '00:00', activity: '上班開會', place: '公司', mood: '專心', busy: true }];
  await p.evaluate(([ids, slots]) => { const app = YWVecMemApp, d = app.now(), pad = (v) => String(v).padStart(2, '0'), date = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); for (const id of ids) app.db.run("INSERT OR REPLACE INTO daily(date, kind, ref, data) VALUES(?, 'schedule', ?, ?)", date, id, JSON.stringify(slots)); }, [[B1.id, B0.id], busyDay]);
  const sch1 = (await api(p, '/api/characters/' + B1.id + '/schedule')).body, sch0 = (await api(p, '/api/characters/' + B0.id + '/schedule')).body;
  ok(sch1.busyReplies === true && sch0.busyReplies === false, '行程 API 帶著「忙的時候晚點回」開了沒', [sch1.busyReplies, sch0.busyReplies]);
  const busyJobs = async (c) => (await sql(p, "SELECT payload FROM jobs WHERE type = 'busy_reply' AND status = 'pending'")).filter((j) => JSON.parse(j.payload).conversationId === c.conv).length;
  const replies = async (c, since) => (await sql(p, "SELECT COUNT(*) n FROM messages WHERE conversation_id = ? AND sender = ? AND created_at >= ?", c.conv, c.id, since))[0].n;
  t0 = Date.now();
  await api(p, '/api/conversations/' + encodeURIComponent(B1.conv) + '/messages', { body: { text: '在忙嗎？' } });
  await api(p, '/api/conversations/' + encodeURIComponent(B0.conv) + '/messages', { body: { text: '在忙嗎？' } });
  for (let i = 0; i < 60; i++) { if (await replies(B0, t0) > 0) break; await sleep(250); }
  await quiet(1500);
  ok(await busyJobs(B1) === 1 && await replies(B1, t0) === 0, '開著「忙的時候晚點回」：忙的時段先已讀，排了一個晚點回的工作（busy_reply）', { jobs: await busyJobs(B1), replies: await replies(B1, t0) });
  ok(await busyJobs(B0) === 0 && await replies(B0, t0) > 0, '關著（預設）：忙的時段也照常馬上回，沒有 busy_reply', { jobs: await busyJobs(B0), replies: await replies(B0, t0) });
  await p.evaluate(() => { const app = YWVecMemApp; app.rand = app.__rand0; });

  // ---- TA 的一天（Schedule 頁）：開關與文案 ----
  // 固定在當天下午兩點：晚上跑的時候 TA 正在睡，頁面會（正確地）寫「休息時段」，就看不到忙碌的文案
  await p.evaluate(() => { const app = YWVecMemApp, d = app.__now0.call(app); d.setHours(14, 0, 0, 0); const at = d.getTime(); app.now = () => new Date(at); });
  await p.evaluate((id) => sessionStorage.setItem('warmth.schedule.char', id), B0.id);
  const sf = await page(p, 'Schedule.html');
  await sf.waitForSelector('#sd-busy-on', { timeout: 15000 }); await sleep(400);
  const ui = () => sf.evaluate(() => ({ sw: document.querySelector('#sd-busy-on').getAttribute('aria-checked'), tag: (document.querySelector('#sd-now .sd-busy') || {}).textContent || '', line: [...document.querySelectorAll('#sd-line .sd-busy')].map((e) => e.textContent), foot: document.querySelector('#sd-foot').textContent, h: document.querySelector('#sd-busy-on').getBoundingClientRect().height, over: document.querySelector('#sd-scroll').scrollWidth > document.querySelector('#sd-scroll').clientWidth + 1 }));
  let u = await ui();
  ok(u.sw === 'false' && u.tag === '忙碌中（仍會照常回覆）' && !/回覆會慢|會晚一點/.test(u.foot + u.line.join('')), 'TA 的一天：關著的時候寫「忙碌中（仍會照常回覆）」，不說回覆會慢', u);
  ok(!u.over, 'TA 的一天：沒有左右溢出', u);
  await sf.evaluate(() => document.querySelector('#sd-reply').scrollIntoView({ block: 'center' }));
  await shot(p, 'schedule-busy-off');
  await sf.click('#sd-busy-on');
  for (let i = 0; i < 40; i++) { if ((await data(B0)).busyReplies === true) break; await sleep(200); }
  await sleep(300);
  u = await ui();
  ok((await data(B0)).busyReplies === true && u.sw === 'true' && u.tag === '忙，回覆會晚一點', 'TA 的一天：打開開關就存進角色資料，文案改成「忙，回覆會晚一點」', u);
  await sf.evaluate(() => document.querySelector('#sd-reply').scrollIntoView({ block: 'center' }));
  await shot(p, 'schedule-busy-on');
  await sf.click('#sd-busy-on');
  for (let i = 0; i < 40; i++) { if ((await data(B0)).busyReplies === false) break; await sleep(200); }
  ok((await data(B0)).busyReplies === false, 'TA 的一天：再按一次就關掉');
  // 內建角色：只能看
  const met = (await api(p, '/api/officials/official_shenyan/add', { body: {} })).body;
  ok(!!met && !!met.character, '（準備）認識一位內建角色', met && Object.keys(met));
  if (met && met.character) {
    await api(p, '/api/characters/' + met.character.id, { method: 'PUT', body: { data: { growth: { enabled: false } } } });   // 不用等關係，看得到行程
    await p.evaluate((id) => sessionStorage.setItem('warmth.schedule.char', id), met.character.id);
    await p.evaluate(() => WarmthOS.home && WarmthOS.home()); await sleep(800);
    const sf2 = await page(p, 'Schedule.html');
    await sf2.waitForSelector('#sd-busy-on', { timeout: 15000 }); await sleep(300);
    const o = await sf2.evaluate(() => ({ dis: document.querySelector('#sd-busy-on').disabled, txt: document.querySelector('#sd-reply').innerText }));
    ok(o.dis && /只能查看/.test(o.txt), 'TA 的一天：內建角色照原本的規則，開關只能看', o);
  }
  ok(!errs.length, '第五段：沒有錯誤訊息', errs);
  await ctx.close();
}

async function main() {
  const chromium = await loadPlaywright();
  const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
  BR = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const only = process.argv[2] || '';
  try {
    if (!only || only === 'engine' || only === 'cloud') await partEngine();
    if (!only || only === 'cloud') await partCloud();
    if (!only || only === 'ui') await partUI();
    if (!only || only === 'pause') await partPause();
    if (!only || only === 'toggles') await partToggles();
  }
  catch (e) { fail++; failed.push('例外：' + e.message); console.log('  ✗ 例外：' + (e.stack || e.message)); }
  finally { await BR.close(); srv.close(); }
  console.log('\n截圖在：' + SHOTS);
  console.log(fail ? '\n有 ' + fail + ' 項沒過（' + pass + ' 項通過）：\n  - ' + failed.join('\n  - ') : '\n全部通過（' + pass + ' 項）');
  process.exit(fail ? 1 : 0);
}
main();
