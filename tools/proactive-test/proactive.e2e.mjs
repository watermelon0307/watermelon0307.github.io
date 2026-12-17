#!/usr/bin/env node
/* 誰可以主動找你 · 在真的瀏覽器裡走一遍（Playwright／Chromium，手機 390×844，本機假 AI，不連外）
   用法：node tools/proactive-test/proactive.e2e.mjs（PROACTIVE_SHOTS=資料夾 可以指定截圖位置）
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
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }) };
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
  ok(v.aiChats === false && priv === false, '「角色之間會私下聊天」關掉：真正的開關和設定頁那一列一起改', { ai: v.aiChats, priv });
  await fr.click('[data-b="ai"]'); await sleep(700);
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

async function main() {
  const chromium = await loadPlaywright();
  const srv = await serve(); BASE = 'http://127.0.0.1:' + srv.address().port;
  BR = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const only = process.argv[2] || '';
  try {
    if (!only || only === 'engine' || only === 'cloud') await partEngine();
    if (!only || only === 'cloud') await partCloud();
    if (!only || only === 'ui') await partUI();
  }
  catch (e) { fail++; failed.push('例外：' + e.message); console.log('  ✗ 例外：' + (e.stack || e.message)); }
  finally { await BR.close(); srv.close(); }
  console.log('\n截圖在：' + SHOTS);
  console.log(fail ? '\n有 ' + fail + ' 項沒過（' + pass + ' 項通過）：\n  - ' + failed.join('\n  - ') : '\n全部通過（' + pass + ' 項）');
  process.exit(fail ? 1 : 0);
}
main();
