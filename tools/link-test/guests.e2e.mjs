#!/usr/bin/env node
/* 混合群聊：兩個人各帶一個 AI 角色進同一個群（Playwright／Chromium＋真的 PostgreSQL）
   用法：PGHOST=/var/run/postgresql node tools/link-test/guests.e2e.mjs（要能用 psql 建資料庫；跑兩、三分鐘；CHAT_SHOTS=資料夾 可以指定截圖位置）
   做的事：建一個用完就刪的資料庫，放進 stub-auth.sql 和兩份聯機遷移 → 三個人（小禾、阿原、小魚）互加好友、建群 →
   三個瀏覽器各自打開 os/Link.html（聯機函式的請求轉給這個資料庫，所以「角色 6 秒內不能再說話」這類規則是真的）→
   小禾帶「阿澈」、阿原帶「小雪」進群（假的模型，看提示詞回話）。
   檢查：兩個角色都開「每句都回」時會輪流接對方的話，連著 4 句就停下來等真人、不搶話、不重複回；第二個角色的提示詞裡有第一個角色剛說的話；
   產生回話時標題顯示「… 正在回覆…」；同一個角色兩次說話隔大約 6.5 秒（以前是 8 秒）；角色叫另一個角色的名字，對方也會接；
   頁面被蓋住時先記著、回來再補回；伺服器說「角色說得太快了」時等一下再送，不把回好的話丟掉。 */
import { createServer } from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { createReadStream, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.CHAT_SHOTS ? resolve(process.env.CHAT_SHOTS) : mkdtempSync(join(tmpdir(), 'guests-'));
mkdirSync(SHOTS, { recursive: true });
const DB = 'warmth_guests_' + process.pid;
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

/* ---------- 結果 ---------- */
let pass = 0, fail = 0; const failed = [];
const ok = (cond, label, detail) => { if (cond) { pass++; console.log('  ✓ ' + label); } else { fail++; failed.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail)))); } };
const until = async (fn, ms = 9000, step = 200) => { const t = Date.now(); for (;;) { let v = null; try { v = await fn(); } catch (e) { v = null; } if (v || Date.now() - t > ms) return v; await sleep(step); } };

/* ---------- 資料庫 ---------- */
const psql = (args, input) => spawnSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', ...args], { input, encoding: 'utf8' });
function su(sql) { const r = psql(['-d', DB, '-At'], sql); if (r.status !== 0) throw new Error('管理者 SQL 失敗：' + r.stderr); return r.stdout.trim(); }
const q = (s) => { let t = 'q'; while (String(s).includes('$' + t + '$')) t += 'x'; return '$' + t + '$' + s + '$' + t + '$'; };
const lit = (v) => v == null ? 'null' : typeof v === 'number' || typeof v === 'boolean' ? String(v)
  : Array.isArray(v) ? (v.every((x) => typeof x === 'number') ? 'array[' + v.join(',') + ']::bigint[]' : 'array[' + v.map(q).join(',') + ']::uuid[]')
  : typeof v === 'object' ? q(JSON.stringify(v)) + '::jsonb' : q(v);
/** 像 PostgREST 一樣叫一支聯機函式（以這個使用者、authenticated 角色）；不會卡住其他請求 */
function rpc(uid, name, args) {
  return new Promise((done) => {
    if (!/^[a-z_]+$/.test(name)) return done({ status: 404, body: { code: 'PGRST202', message: 'Could not find the function' } });
    const sql = (uid ? "set request.jwt.claim.sub = '" + String(uid).replace(/[^0-9a-f-]/gi, '') + "'; " : '') + 'set role authenticated; select public.warmth_link_' + name + '(' +
      Object.entries(args || {}).map(([k, v]) => k.replace(/[^a-z_]/g, '') + ' => ' + lit(v)).join(', ') + ');';
    const p = spawn('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', DB, '-At']); let o = '', e = '';
    p.stdout.on('data', (d) => { o += d; }); p.stderr.on('data', (d) => { e += d; });
    p.on('close', (code) => {
      if (code !== 0) { const m = /ERROR:\s*(.*)/.exec(e), msg = m ? m[1].trim() : e.trim(); return done(/function .* does not exist/.test(msg) ? { status: 404, body: { code: 'PGRST202', message: msg } } : { status: 400, body: { code: 'P0001', message: msg } }); }
      const last = o.trim().split('\n').pop();
      if (!last) return done({ status: 200, body: null });
      try { done({ status: 200, body: JSON.parse(last) }); } catch (x) { done({ status: 500, body: { message: o } }); }
    });
    p.stdin.end(sql);
  });
}
const UID = { a: '00000000-0000-4000-8000-0000000000a1', b: '00000000-0000-4000-8000-0000000000b1', c: '00000000-0000-4000-8000-0000000000c1' };
let G = '';
/** 這個群裡的訊息（直接從資料庫讀；t 是伺服器收到的時間，毫秒） */
const rows = () => JSON.parse(su("select coalesce(json_agg(json_build_object('id',id,'kind',kind,'name',meta->>'name','body',body,'t',(extract(epoch from created_at)*1000)::bigint,'cid',client_id) order by id),'[]') from public.warmth_link_messages where room_id='" + G + "'"));
const botsAfter = (id) => rows().filter((m) => m.id > id && m.kind === 'bot');
const lastId = () => { const r = rows(); return r.length ? r[r.length - 1].id : 0; };

/* ---------- 假的 AI 模型（只在測試的瀏覽器裡） ---------- */
const MOCK_HOST = 'llm.guesttest.invalid';
const LLM = { calls: [], delay: 0, n: {} };
async function mockModel(ctx) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await ctx.route('**/' + MOCK_HOST + '/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (/\/models/.test(req.url())) return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ object: 'list', data: [{ id: 'guest-test', object: 'model' }] }) });
    if (!/\/chat\/completions/.test(req.url())) return route.fulfill({ status: 404, headers: cors, body: '{}' });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) { body = {}; }
    const msgs = body.messages || [], str = (m) => typeof m.content === 'string' ? m.content : JSON.stringify(m.content);
    const sys = msgs.filter((m) => m.role === 'system').map(str).join('\n'), user = msgs.filter((m) => m.role !== 'system').map(str).join('\n');
    let text = body.response_format ? '{}' : '嗯，我在。';
    if (/聯機聊天室/.test(sys)) {
      const name = (/你是 AI 角色「([^」]+)」/.exec(sys) || [])[1] || '?', n = LLM.n[name] = (LLM.n[name] || 0) + 1;
      LLM.calls.push({ name, sys, user, t: Date.now() });
      text = name === '阿澈' && /剛剛說的「[^」]*問問學姊/.test(user) ? '我覺得不錯耶，小雪你覺得呢？' : name + '的第' + n + '句話。';
      if (LLM.delay) await sleep(LLM.delay);
    }
    if (body.stream) {
      const sse = 'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta: { content: text }, finish_reason: null }] }) + '\n\n' +
        'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) + '\n\ndata: [DONE]\n\n';
      return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', ...cors }, body: sse });
    }
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8', ...cors }, body: JSON.stringify({ id: 'x', object: 'chat.completion', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) });
  });
}

/* ---------- 聯機伺服器：請求轉給資料庫 ---------- */
const LINK_URL = 'https://link.guesttest.invalid';
const HOOK = { before: null, after: null };   // 個別步驟用來動手腳（例如假裝伺服器說太快、在回應送到之前把頁面蓋住）
async function linkRoutes(ctx, U) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await ctx.route(LINK_URL + '/**', (route) => route.request().method() === 'OPTIONS' ? route.fulfill({ status: 204, headers: cors }) : route.fulfill({ status: 404, headers: { ...cors, 'content-type': 'application/json' }, body: '{"message":"not found"}' }));
  await ctx.route('**/rest/v1/rpc/warmth_link_*', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const name = /warmth_link_([a-z_]+)/.exec(req.url())[1], auth = req.headers().authorization || '';
    let uid = ''; try { uid = JSON.parse(Buffer.from(auth.replace(/^Bearer\s+/, '').split('.')[1], 'base64').toString()).sub || ''; } catch (e) { uid = ''; }
    let args = {}; try { args = JSON.parse(req.postData() || '{}'); } catch (e) { args = {}; }
    if (!uid) return route.fulfill({ status: 401, headers: { ...cors, 'content-type': 'application/json' }, body: '{"message":"JWT missing"}' });
    const early = HOOK.before && await HOOK.before(U, name, args);
    const r = early || await rpc(uid, name, args);
    if (HOOK.after) await HOOK.after(U, name, args, r);
    return route.fulfill({ status: r.status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(r.body === undefined ? null : r.body) });
  });
}

/* ---------- 開瀏覽器、進 App ---------- */
let BR, BASE;
async function openUser(tag, nick, dsf) {
  const ctx = await BR.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: dsf || 1, locale: 'zh-TW', colorScheme: 'light', serviceWorkers: 'block' });
  const U = { ctx, tag, uid: UID[tag], nick, errs: [] };
  await mockModel(ctx); await linkRoutes(ctx, U);
  const p = U.p = await ctx.newPage();
  p.on('pageerror', (e) => U.errs.push(String(e.message).slice(0, 240)));
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({ id: 'u_' + tag, login: tag, nick }) };
  await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { try { return window.top.__cfg || {}; } catch (e) { return {}; } }, set() {}, configurable: false }); } catch (e) { /* 略過 */ } }, ls);
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 60000 });
  await sleep(1200);
  // 接上「雲端」並登入：token 裡的 sub 就是這個人
  await p.evaluate((url) => { window.__cfg = { supabaseUrl: url, supabasePublishableKey: 'pk_test_guests' }; }, LINK_URL);
  const tok = 'eyJhbGciOiJub25lIn0.' + Buffer.from(JSON.stringify({ sub: U.uid, role: 'authenticated' })).toString('base64') + '.sig' + tag;
  await p.evaluate(([tok, uid, nick]) => { const old = window.YowenID; window.YowenID = Object.assign({}, old, { accessToken: async () => tok, session: () => ({ id: uid, login: uid, nick }), mode: 'supabase', status: () => ({ expired: false, offline: '', signedIn: true, mode: 'supabase' }) }); }, [tok, U.uid, nick]);
  return U;
}
const api = (p, path, body) => p.evaluate(async ([path, body]) => { const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j }; }, [path, body]);
async function aiSetup(U, name, persona) {
  const prov = await api(U.p, '/api/providers', { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'guest-dummy', model: 'guest-model', makeDefault: true });
  const ch = await api(U.p, '/api/characters', { name, data: { age: 24, persona } });
  return { prov: prov.status, id: ch.body && (ch.body.id || (ch.body.character && ch.body.character.id)) };
}
async function openLink(U) {
  await U.p.evaluate(() => WarmthOS.nav('Link.html', {}));
  let fr = null;
  for (let i = 0; i < 100 && !fr; i++) { fr = U.p.frames().find((f) => f.url().indexOf('/os/Link.html') >= 0) || null; if (!fr) await sleep(100); }
  if (!fr) throw new Error('找不到聯機頁面');
  await fr.waitForSelector('#lkroot .wk-seg', { timeout: 15000 });
  return fr;
}
const text = (fr, sel) => fr.evaluate((s) => { const e = document.querySelector(s); return e ? e.innerText : ''; }, sel);
const act = (fr, a) => fr.click('#lkroot [data-a="' + a + '"]');
const sfn = (fr, f) => fr.click('#lksheet [data-f="' + f + '"]');
const sheetOpen = (fr) => fr.waitForSelector('#lksheet.on', { timeout: 6000 }).then(() => sleep(420));
const sheetGone = (fr) => until(() => fr.evaluate(() => document.getElementById('lksheet').hidden), 4000);
const closeSheet = async (fr) => { await fr.click('#lksheet [data-a="sheet-close"]'); await sheetGone(fr); };
const head = (fr) => text(fr, '#lk-chead');
async function openRoom(fr, id) {
  await fr.evaluate(() => document.dispatchEvent(new Event('wos:shown'))); await sleep(700);
  await fr.click('#lk-home .lk-row.room[data-id="' + id + '"]');
  await fr.waitForSelector('#lk-in', { timeout: 8000 });
  await until(() => fr.evaluate(() => !document.querySelector('#lk-msgs .lk-loading')), 6000); await sleep(350);
}
const say = async (fr, t) => { await fr.fill('#lk-in', t); await fr.click('#lkroot [data-a="send"]'); };
async function bringGuest(fr, name) {
  const open = await fr.evaluate(() => document.querySelector('.lk-comp [data-p="plus"]').getAttribute('aria-expanded') === 'true');
  if (!open) { await fr.click('.lk-comp [data-p="plus"]'); await sleep(250); }
  await act(fr, 'guest-new'); await sheetOpen(fr);
  await fr.waitForSelector('#lksheet .lk-list.pick [role="radio"]', { timeout: 6000 });
  await fr.evaluate((n) => { [...document.querySelectorAll('#lksheet .lk-list.pick [role="radio"]')].find((x) => x.innerText.indexOf(n) >= 0).click(); }, name);
  await sfn(fr, 'every'); await sfn(fr, 'ok'); await sheetGone(fr);
}
async function setEvery(fr, on) {
  await fr.click('#lk-chead .lk-guest.mine'); await sheetOpen(fr);
  if ((await fr.getAttribute('#lksheet [data-f="every"]', 'aria-checked')) !== String(on)) await sfn(fr, 'every');
  await sleep(150); await closeSheet(fr);
}
const names = (list) => list.map((m) => m.name);
const secs = (ms) => (ms / 1000).toFixed(1) + ' 秒';

async function run() {
  /* ============ 準備：資料庫、三個人、一個群 ============ */
  console.log('\n準備');
  ok(psql(['-d', 'postgres', '-c', "create database " + DB + " encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0"]).status === 0, '建立用完就刪的資料庫 ' + DB);
  for (const f of [resolve(HERE, 'stub-auth.sql'), resolve(ROOT, 'supabase/migrations/20270104_warmth_link.sql'), resolve(ROOT, 'supabase/migrations/20270109_warmth_friends.sql')]) {
    const r = psql(['-d', DB, '-f', f]); if (r.status !== 0) throw new Error('套用 ' + f + ' 失敗：' + r.stderr);
  }
  su(Object.values(UID).map((u) => "insert into auth.users(id, email) values ('" + u + "', '" + u.slice(-2) + "@guests.example');").join(' '));
  const P = {};
  for (const [k, nick] of [['a', '小禾'], ['b', '阿原'], ['c', '小魚']]) P[k] = (await rpc(UID[k], 'hello', { p_nick: nick })).body;
  for (const k of ['b', 'c']) {
    await rpc(UID.a, 'request', { p_code: P[k].code });
    const rq = (await rpc(UID[k], 'requests', {})).body;
    await rpc(UID[k], 'respond', { p_id: rq.incoming[0].id, p_accept: true });
  }
  G = ((await rpc(UID.a, 'group_create', { p_name: '週末小組', p_ids: [P.b.id, P.c.id] })).body || {}).room || '';
  ok(!!G, '小禾、阿原、小魚互加好友，建了群「週末小組」');

  const A = await openUser('a', '小禾'), B = await openUser('b', '阿原'), C = await openUser('c', '小魚', 2);
  const ai1 = await aiSetup(A, '阿澈', '說話很溫和的咖啡店店員。'), ai2 = await aiSetup(B, '小雪', '冷淡但很照顧人的學姊。');
  ok(ai1.prov === 200 && ai1.id && ai2.prov === 200 && ai2.id, '小禾這台有角色「阿澈」、阿原這台有角色「小雪」（各自接上假模型）', [ai1, ai2]);
  const fa = await openLink(A), fb = await openLink(B), fc = await openLink(C);
  await openRoom(fa, G); await openRoom(fb, G); await openRoom(fc, G);
  await bringGuest(fa, '阿澈'); await bringGuest(fb, '小雪');
  const scope0 = (await rpc(UID.a, 'ai', { p_room: G })).body;
  ok(scope0 && scope0.guests && scope0.guests.length === 2, '群裡有兩個角色（兩個人都開了「每句都回」）', scope0 && scope0.guests);
  for (const k of ['a', 'b', 'c']) await rpc(UID[k], 'ai', { p_room: G, p_consent: true, p_expected: scope0.epoch });
  ok((await rpc(UID.c, 'ai', { p_room: G })).body.enabled === true, '三個人都同意 AI 讀取新對話');
  ok(await until(async () => /AI 已授權/.test(await head(fa)) && /AI 已授權/.test(await head(fb)), 20000), '兩個帶角色的人那邊都看到「AI 已授權」', [await head(fa), await head(fb)]);

  /* ============ 一、兩個角色互相接話，連著 4 句就停 ============ */
  console.log('\n兩個角色都開「每句都回」：會互相接話，但不會聊個不停');
  let base = lastId(), c0 = LLM.calls.length;
  await say(fc, '週末大家想去哪裡玩？');
  const sent = await until(() => rows().find((m) => m.id > base && m.kind === 'text'), 6000);
  await until(() => botsAfter(base).length >= 4, 50000, 300);
  await sleep(14000);
  let bots = botsAfter(base);
  ok(bots.length === 4, '小魚說一句話之後：角色們連著說了 4 句，然後停下來等真人（之後 14 秒沒有再多）', names(bots));
  ok(bots.length >= 2 && bots.every((m, i) => i === 0 || m.name !== bots[i - 1].name) && new Set(names(bots)).size === 2, '阿澈和小雪輪流說，同一個角色不會連說兩句', names(bots));
  ok(sent && bots[0] && bots[0].t - sent.t < 6000, '第一個角色在幾秒內就回了', sent && bots[0] && secs(bots[0].t - sent.t));
  ok(bots[1] && bots[1].t - bots[0].t < 6000, '第二個角色接著說，不用等很久', bots[1] && secs(bots[1].t - bots[0].t));
  const calls = LLM.calls.slice(c0);
  ok(calls.length === 4, '模型一共只被叫了 4 次（沒有白做、也沒有重複回同一批話）', calls.map((c) => c.name));
  const second = calls[1];
  ok(second && second.name === bots[1].name && second.user.indexOf(bots[0].body) >= 0 && /（AI 角色）/.test(second.user), '第二個角色的提示詞裡有第一個角色剛說的話，標著「（AI 角色）」', second && second.user.slice(-260));
  ok(second && /聊天室裡還有別人帶來的 AI 角色/.test(second.sys) && second.sys.indexOf(bots[0].name) >= 0, '系統提示說明群裡還有別的 AI 角色，可以接他們的話', second && second.sys.slice(0, 200));
  // 看第二個角色開始時頁面收到第一句了沒：收到了就直接回那句；還沒收到（模型看得到）就回真人那句，並提示「已經先接了」要順著說
  ok(second && (second.user.indexOf('回應' + bots[0].name + '（AI 角色）剛剛說的') >= 0 || second.user.indexOf(bots[0].name + '（AI 角色）已經先接了「' + bots[0].body) >= 0), '第二個角色接著第一個角色的話說（不是各說各的）', second && second.user.slice(-160));
  ok(calls[2] && /簡短收尾/.test(calls[2].user) && calls[3] && /簡短收尾/.test(calls[3].user), '後面兩句提示模型簡短收尾、把話題交回給真人', calls.map((c) => /簡短收尾/.test(c.user)));
  ok(calls[2] && /（你自己）/.test(calls[2].user), '角色看得到自己剛剛說過的話，標著「（你自己）」');
  await until(async () => (await fc.evaluate(() => document.querySelectorAll('#lk-msgs .lk-msg.bot').length)) >= 4, 8000);
  await C.p.screenshot({ path: join(SHOTS, '01-two-guests-chat.png') });

  /* ============ 二、正在回覆、6.5 秒的間隔 ============ */
  console.log('\n回話速度');
  await setEvery(fb, false);                            // 這一段只看阿澈
  await sleep(8000);                                    // 上一段最後一句之後，讓每個角色的間隔都過去
  base = lastId(); LLM.delay = 2500;
  await say(fa, '阿澈 幫我想一下晚餐吃什麼');
  ok(await until(async () => /阿澈 正在回覆…/.test(await head(fa)), 2500, 100), '產生回話的時候，標題下面顯示「阿澈 正在回覆…」', await head(fa));
  await A.p.screenshot({ path: join(SHOTS, '02-replying.png') });
  const x1 = await until(() => botsAfter(base)[0], 12000, 100);
  LLM.delay = 0;
  ok(x1 && x1.name === '阿澈', '阿澈回了', x1);
  ok(await until(async () => !/正在回覆/.test(await head(fa)), 3000), '回完就不顯示「正在回覆」了', await head(fa));
  await say(fa, '還有甜點呢');
  const x2 = await until(() => botsAfter(base)[1], 15000, 100);
  ok(x2 && x2.name === '阿澈' && x2.t - x1.t >= 6000 && x2.t - x1.t < 7900, '馬上再說一句：阿澈隔大約 6.5 秒就回（以前要等 8 秒）', x2 && secs(x2.t - x1.t));
  const own = LLM.calls[LLM.calls.length - 1];
  ok(own && own.name === '阿澈' && own.user.indexOf('阿澈（你自己）：' + x1.body) >= 0, '提示詞裡阿澈自己剛說的話標著「（你自己）」', own && own.user.slice(-200));
  await sleep(4000);
  ok(botsAfter(base).length === 2, '小雪關了「每句都回」、沒被叫到名字：不會插話', names(botsAfter(base)));

  /* ============ 三、角色叫角色 ============ */
  console.log('\n角色叫另一個角色的名字');
  await setEvery(fa, false);
  await sleep(7000);
  base = lastId();
  await say(fc, '阿澈 週末要不要去海邊？幫我問問學姊');
  await until(() => botsAfter(base).length >= 2, 25000, 300);
  await sleep(9000);
  bots = botsAfter(base);
  ok(bots.length === 2 && bots[0].name === '阿澈' && /小雪你覺得呢/.test(bots[0].body) && bots[1].name === '小雪', '只叫了阿澈；阿澈問「小雪你覺得呢？」→ 小雪接話；之後沒人再叫名字就停', bots.map((m) => m.name + '：' + m.body));
  await sleep(7000);
  base = lastId(); const c2 = LLM.calls.length;
  await say(fc, '小雪 阿澈 你們兩個誰比較會煮飯？');
  await until(() => botsAfter(base).length >= 2, 25000, 300);
  await sleep(9000);
  bots = botsAfter(base);
  ok(bots.length === 2 && bots[0].name === '小雪' && bots[1].name === '阿澈', '一句話叫了兩個角色：先叫到的小雪先說、阿澈等她說完再說（兩台裝置收到的時間不一樣也一樣）', names(bots));
  const late2 = LLM.calls.slice(c2).find((c) => c.name === '阿澈');
  ok(late2 && (late2.user.indexOf('小雪（AI 角色）已經先接了「' + bots[0].body) >= 0 || late2.user.indexOf('回應小雪（AI 角色）剛剛說的') >= 0), '阿澈的提示詞裡知道小雪已經先回了什麼，順著說', late2 && late2.user.slice(-160));

  /* ============ 四、頁面被蓋住時先記著，回來再補回 ============ */
  console.log('\n頁面被蓋住');
  await sleep(7000);
  base = lastId();
  let covered = false;
  HOOK.after = async (U, name, args, r) => {             // 小雪那台收到「小雪 在嗎」的那一刻，剛好切到別的 App（頁面被蓋住）
    if (U !== B || covered || name !== 'messages' || JSON.stringify(r.body || '').indexOf('小雪 在嗎') < 0) return;
    covered = true;
    await fb.evaluate(() => document.documentElement.classList.add('wos-covered'));
  };
  await say(fc, '小雪 在嗎？');
  await until(() => covered, 12000, 100);
  HOOK.after = null;
  await sleep(5000);
  ok(covered && botsAfter(base).length === 0, '小雪那台收到了，但頁面被蓋著：先不回', { covered, bots: names(botsAfter(base)) });
  const back = Date.now();
  await fb.evaluate(() => { document.documentElement.classList.remove('wos-covered'); document.dispatchEvent(new CustomEvent('wos:uncovered')); });
  const late = await until(() => botsAfter(base)[0], 8000, 100);
  ok(late && late.name === '小雪' && late.t - back < 4000, '回到聊天室：小雪馬上補回剛剛那句', late && secs(late.t - back));

  /* ============ 五、伺服器說太快：等一下再送 ============ */
  console.log('\n伺服器說角色說得太快');
  await sleep(7000);
  base = lastId();
  let refused = 0, refusedAt = 0;
  HOOK.before = async (U, name, args) => {
    if (U !== A || name !== 'send' || args.p_kind !== 'bot' || refused) return null;
    refused++; refusedAt = Date.now();
    return { status: 400, body: { code: 'P0001', message: 'LINK_RATE: 角色說得太快了' } };
  };
  const c1 = LLM.calls.length;
  await say(fc, '阿澈 最後一個問題');
  const kept = await until(() => botsAfter(base)[0], 20000, 200);
  HOOK.before = null;
  await sleep(2500);
  ok(refused === 1 && kept && kept.name === '阿澈' && kept.t - refusedAt >= 6000, '第一次送出被擋：等 6.5 秒後用同一則再送，回好的話沒有丟掉', { refused, wait: kept && secs(kept.t - refusedAt) });
  ok(botsAfter(base).length === 1 && LLM.calls.length - c1 === 1, '只有一句，也沒有為了重送再叫一次模型', { bots: botsAfter(base).length, calls: LLM.calls.length - c1 });

  /* ============ 頁面錯誤 ============ */
  console.log('\n頁面錯誤');
  const errs = [...A.errs, ...B.errs, ...C.errs];
  ok(errs.length === 0, '三個瀏覽器都沒有程式錯誤', errs.slice(0, 5));
  await C.p.screenshot({ path: join(SHOTS, '03-end.png') });
}

const server = await serve(); BASE = 'http://127.0.0.1:' + server.address().port;
const chromium = await loadPlaywright();
BR = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try { await run(); } catch (e) { fail++; failed.push('執行中斷'); console.error(e); }
finally {
  await BR.close().catch(() => {}); server.close();
  psql(['-d', 'postgres', '-c', 'drop database if exists ' + DB + ' with (force)']);
}
console.log('\n結果：' + pass + ' 項通過，' + fail + ' 項失敗' + (failed.length ? '\n  ' + failed.join('\n  ') : '') + '\n截圖：' + SHOTS);
process.exit(fail ? 1 : 0);
