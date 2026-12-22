#!/usr/bin/env node
/* 混合群聊：角色的主人不在時，由官方模型代 TA 說話（Playwright／Chromium＋真的 PostgreSQL＋同一份官方後端程式）
   用法：PGHOST=/var/run/postgresql node tools/link-test/away.e2e.mjs（要能用 psql 建資料庫；跑三、四分鐘；CHAT_SHOTS=資料夾 可以指定截圖位置）
   做的事：建一個用完就刪的資料庫，放進 stub-auth.sql 和聯機遷移（含 20270113 至 20270116 的代答檢查）→ 小禾、阿原、小魚建群 →
   三個瀏覽器各自打開 os/Link.html；聯機函式的請求轉給這個資料庫；/functions/v1/llm 交給 supabase/functions/llm/index.ts 的同一份程式
   （它叫的 warmth_link__away_* 用 service role 在這個資料庫跑；扣點、退點記下來；上游模型是假的）→ 小禾帶「阿澈」、阿原帶「小雪」進群。
   檢查：帶角色進來時「我不在時也能聊」預設開、說明寫清楚；角色卡存到伺服器、成員拿不到人設；主人在的時候照舊由主人的裝置回、不代說也不扣點；
   主人放到背景之後，叫到角色的人的 App 請官方模型代說（標題顯示「… 正在輸入…」、扣叫的人的額度，撤回點名會退額度），主人回來不會再回一次；
   代說的角色和主人在的角色可以互相接話，連著 4 句就停，第二次代說扣的是叫到 TA 的那個角色的主人；
   關掉開關就清掉伺服器上的角色卡、不再代說，打開又存回去；這個開關出現之前帶進來的角色當成關著。 */
import { createServer } from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { createReadStream, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SHOTS = process.env.CHAT_SHOTS ? resolve(process.env.CHAT_SHOTS) : mkdtempSync(join(tmpdir(), 'away-'));
mkdirSync(SHOTS, { recursive: true });
const DB = 'warmth_away_e2e_' + process.pid;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ping = spawnSync('psql', ['-X', '-d', 'postgres', '-Atc', 'select 1'], { encoding: 'utf8' });
if (ping.status !== 0) { console.error('連不上 PostgreSQL（psql -d postgres 失敗）：' + String(ping.stderr || ping.error || '').trim() + '\n這支測試沒有跑。'); process.exit(2); }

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
const ok = (cond, label, detail) => { if (cond) { pass++; console.log('  ✓ ' + label); } else { fail++; failed.push(label); console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 700))); } };
const until = async (fn, ms = 9000, step = 200) => { const t = Date.now(); for (;;) { let v = null; try { v = await fn(); } catch (e) { v = null; } if (v || Date.now() - t > ms) return v; await sleep(step); } };

/* ---------- 資料庫 ---------- */
const psql = (args, input) => spawnSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', ...args], { input, encoding: 'utf8' });
function su(sql) { const r = psql(['-d', DB, '-At'], sql); if (r.status !== 0) throw new Error('管理者 SQL 失敗：' + r.stderr); return r.stdout.trim(); }
const q = (s) => { let t = 'q'; while (String(s).includes('$' + t + '$')) t += 'x'; return '$' + t + '$' + s + '$' + t + '$'; };
const lit = (v) => v == null ? 'null' : typeof v === 'number' || typeof v === 'boolean' ? String(v)
  : Array.isArray(v) ? (v.every((x) => typeof x === 'number') ? 'array[' + v.join(',') + ']::bigint[]' : 'array[' + v.map(q).join(',') + ']::uuid[]')
  : typeof v === 'object' ? q(JSON.stringify(v)) + '::jsonb' : q(v);
/** 跑一段 SQL、拿最後一行的 JSON（像 PostgREST 一樣回 status／body）；不會卡住其他請求 */
function sqlCall(prefix, fn, args) {
  return new Promise((done) => {
    const sql = prefix + 'select public.' + fn + '(' + Object.entries(args || {}).map(([k, v]) => k.replace(/[^a-z_]/g, '') + ' => ' + lit(v)).join(', ') + ');';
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
/** 以這個使用者（authenticated）叫一支聯機函式 */
function rpc(uid, name, args) {
  if (!/^[a-z_]+$/.test(name)) return Promise.resolve({ status: 404, body: { code: 'PGRST202', message: 'Could not find the function' } });
  return sqlCall((uid ? "set request.jwt.claim.sub = '" + String(uid).replace(/[^0-9a-f-]/gi, '') + "'; " : '') + 'set role authenticated; ', 'warmth_link_' + name, args);
}
const UID = { a: '00000000-0000-4000-8000-0000000000a1', b: '00000000-0000-4000-8000-0000000000b1', c: '00000000-0000-4000-8000-0000000000c1' };
const WHO = { [UID.a]: '小禾', [UID.b]: '阿原', [UID.c]: '小魚' };
const PERSONA = { a: '說話很溫和的咖啡店店員，喜歡看星星。', b: '冷淡但很照顧人的學姊。' };
let G = '';
const rows = () => JSON.parse(su("select coalesce(json_agg(json_build_object('id',id,'kind',kind,'name',meta->>'name','body',body,'t',(extract(epoch from created_at)*1000)::bigint,'cid',coalesce(client_id,'')) order by id),'[]') from public.warmth_link_messages where room_id='" + G + "'"));
const botsAfter = (id) => rows().filter((m) => m.id > id && m.kind === 'bot');
const lastId = () => { const r = rows(); return r.length ? r[r.length - 1].id : 0; };
/** 伺服器上這位主人的角色卡（只有測試用管理者身分看得到） */
const card = (uid) => JSON.parse(su("select coalesce((select json_build_object('persona',c.persona,'every',c.every,'alive',c.alive_at is not null and c.alive_at > now() - interval '60 seconds') from public.warmth_friend_cards c join public.warmth_link_profiles p on p.id = c.owner_id where c.room_id='" + G + "' and p.user_id='" + uid + "'),'null')"));

/* ---------- 官方後端：supabase/functions/llm/index.ts（同一份程式），假的 Auth／PostgREST／上游模型 ---------- */
const OFF = { calls: [], n: {} };            // 官方模型被叫的紀錄
const CHARGE = [];                          // warmth_consume2（扣點）、warmth_refund（退點）
const RESP = [];                            // 每個瀏覽器從「伺服器」拿到的每一個回傳：檢查人設沒有外流
const ENV = { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'svc', SUPABASE_ANON_KEY: 'anon', WARMTH_LLM_BASE: 'https://llm.test/v1', WARMTH_LLM_KEY: 'k', WARMTH_MODEL_BASIC: 'basic', WARMTH_ADMIN_TOKEN: '' };
const jsonRes = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
async function backendFetch(url, init = {}) {
  const u = new URL(String(url)), hd = new Headers(init.headers || {});
  if (u.host === 'sb.test' && u.pathname === '/auth/v1/user') {
    let sub = ''; try { sub = JSON.parse(Buffer.from(String(hd.get('authorization') || '').replace(/^Bearer\s+/, '').split('.')[1], 'base64').toString()).sub || ''; } catch (e) { sub = ''; }
    return WHO[sub] ? jsonRes({ id: sub, email: sub.slice(-2) + '@away.example' }) : new Response('', { status: 401 });
  }
  if (u.host === 'sb.test' && u.pathname.startsWith('/rest/v1/rpc/')) {
    const fn = u.pathname.slice('/rest/v1/rpc/'.length); let args = {}; try { args = JSON.parse(init.body || '{}'); } catch (e) { args = {}; }
    if (/^warmth_link__away_[a-z]+$/.test(fn)) { const r = await sqlCall('set role service_role; ', fn, args); return jsonRes(r.body, r.status); }
    if (fn === 'warmth_consume2') { CHARGE.push({ fn, user: args.p_user, cat: args.p_cat, cost: args.p_cost, charge: args.p_charge, t: Date.now() }); return jsonRes({ ok: true, src: 'day', used: 1, month: 1, pack: 0 }); }
    if (fn === 'warmth_refund') { CHARGE.push({ fn, charge: args.p_charge, t: Date.now() }); return jsonRes({ ok: true }); }
    return new Response('not found', { status: 404 });
  }
  if (u.host === 'sb.test' && u.pathname.startsWith('/rest/v1/')) return jsonRes([]);
  if (u.host === 'llm.test') {
    let body = {}; try { body = JSON.parse(init.body || '{}'); } catch (e) { body = {}; }
    const msgs = body.messages || [], sys = msgs.filter((m) => m.role === 'system').map((m) => m.content).join('\n'), user = msgs.filter((m) => m.role !== 'system').map((m) => m.content).join('\n');
    const name = (/你是 AI 角色「([^」]+)」/.exec(sys) || [])[1] || '?', n = OFF.n[name] = (OFF.n[name] || 0) + 1, text = name + '代說第' + n + '句';
    const call={name,sys,user,text,model:body.model,t:Date.now()};
    OFF.calls.push(call);
    if(OFF.hold) await OFF.hold;
    call.ready=Date.now();
    return jsonRes({ id: 'x', object: 'chat.completion', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } });
  }
  return new Response('?', { status: 599 });
}
let LLMH = null;

/* ---------- 每台裝置自己的 AI（假的模型，只在測試的瀏覽器裡） ---------- */
const MOCK_HOST = 'llm.awaytest.invalid';
const DEV = { calls: [], n: {} };
async function mockModel(ctx) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await ctx.route('**/' + MOCK_HOST + '/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (/\/models/.test(req.url())) return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', ...cors }, body: JSON.stringify({ object: 'list', data: [{ id: 'away-test', object: 'model' }] }) });
    if (!/\/chat\/completions/.test(req.url())) return route.fulfill({ status: 404, headers: cors, body: '{}' });
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) { body = {}; }
    const msgs = body.messages || [], str = (m) => typeof m.content === 'string' ? m.content : JSON.stringify(m.content);
    const sys = msgs.filter((m) => m.role === 'system').map(str).join('\n'), user = msgs.filter((m) => m.role !== 'system').map(str).join('\n');
    let text = body.response_format ? '{}' : '嗯，我在。';
    if (/聯機聊天室/.test(sys)) {
      const name = (/你是 AI 角色「([^」]+)」/.exec(sys) || [])[1] || '?', n = DEV.n[name] = (DEV.n[name] || 0) + 1;
      text = name === '小雪' ? '小雪的第' + n + '句，阿澈呢？' : name + '的第' + n + '句話。';   // 小雪每一句都叫到阿澈：看角色之間能不能接話
      DEV.calls.push({ name, sys, user, text, t: Date.now() });
    }
    if (body.stream) {
      const sse = 'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta: { content: text }, finish_reason: null }] }) + '\n\n' +
        'data: ' + JSON.stringify({ id: 'x', object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) + '\n\ndata: [DONE]\n\n';
      return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', ...cors }, body: sse });
    }
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8', ...cors }, body: JSON.stringify({ id: 'x', object: 'chat.completion', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) });
  });
}

/* ---------- 雲端：聯機函式轉給資料庫；官方後端轉給 index.ts ---------- */
const LINK_URL = 'https://link.awaytest.invalid';
const AWAY = [];                            // 每台裝置送出的代說請求
const HOOK = { before: null };              // 個別步驟用來動手腳（例如假裝伺服器暫時有狀況）
async function linkRoutes(ctx, U) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const sub = (req) => { try { return JSON.parse(Buffer.from(String(req.headers().authorization || '').replace(/^Bearer\s+/, '').split('.')[1], 'base64').toString()).sub || ''; } catch (e) { return ''; } };
  await ctx.route(LINK_URL + '/**', (route) => route.request().method() === 'OPTIONS' ? route.fulfill({ status: 204, headers: cors }) : route.fulfill({ status: 404, headers: { ...cors, 'content-type': 'application/json' }, body: '{"message":"not found"}' }));
  await ctx.route('**/rest/v1/rpc/warmth_link_*', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const name = /warmth_link_([a-z_]+)/.exec(req.url())[1], uid = sub(req);
    let args = {}; try { args = JSON.parse(req.postData() || '{}'); } catch (e) { args = {}; }
    if (!uid) return route.fulfill({ status: 401, headers: { ...cors, 'content-type': 'application/json' }, body: '{"message":"JWT missing"}' });
    const r = (HOOK.before && await HOOK.before(U, name, args)) || await rpc(uid, name, args), body = JSON.stringify(r.body === undefined ? null : r.body);
    RESP.push({ tag: U.tag, name, body });
    return route.fulfill({ status: r.status, headers: { ...cors, 'content-type': 'application/json' }, body });
  });
  await ctx.route(LINK_URL + '/functions/v1/llm/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const path = new URL(req.url()).pathname, body = req.postData() || '';
    const it = { tag: U.tag, path, body: (() => { try { return JSON.parse(body); } catch (e) { return null; } })(), t: Date.now(), status: 0, out: null };
    AWAY.push(it);
    const res = await LLMH(new Request('https://sb.test' + path, { method: req.method(), headers: { authorization: req.headers().authorization || '', 'content-type': 'application/json', origin: BASE }, body: body || undefined }));
    const text = await res.text();
    it.status = res.status; it.done = Date.now(); try { it.out = JSON.parse(text); } catch (e) { it.out = text; }
    RESP.push({ tag: U.tag, name: path, body: text });
    return route.fulfill({ status: res.status, headers: { ...cors, 'content-type': res.headers.get('content-type') || 'application/json' }, body: text });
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
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', 'warmth.beta.welcome.v1': '1', 'warmth.guide.offer.v1': '1', yowen_session: JSON.stringify({ id: 'u_' + tag, login: tag, nick }) };
  await p.addInitScript((ls) => { try { if (window.top === window) { if (!sessionStorage.getItem('__seeded')) { for (const k in ls) localStorage.setItem(k, ls[k]); sessionStorage.setItem('__seeded', '1'); } sessionStorage.setItem('warmth.intro.session', '1'); } Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get() { try { return window.top.__cfg || {}; } catch (e) { return {}; } }, set() {}, configurable: false }); } catch (e) { /* 略過 */ } }, ls);
  await p.goto(BASE + '/index.html?from=intro');
  await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && document.getElementById('root') && document.getElementById('root').children.length, null, { timeout: 60000 });
  await sleep(1200);
  await p.evaluate((url) => { window.__cfg = { supabaseUrl: url, supabasePublishableKey: 'pk_test_away' }; }, LINK_URL);
  const tok = 'eyJhbGciOiJub25lIn0.' + Buffer.from(JSON.stringify({ sub: U.uid, role: 'authenticated' })).toString('base64') + '.sig' + tag;
  await p.evaluate(([tok, uid, nick]) => { const old = window.YowenID; window.YowenID = Object.assign({}, old, { accessToken: async () => tok, session: () => ({ id: uid, login: uid, nick }), mode: 'supabase', status: () => ({ expired: false, offline: '', signedIn: true, mode: 'supabase' }) }); }, [tok, U.uid, nick]);
  return U;
}
const api = (p, path, body) => p.evaluate(async ([path, body]) => { const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j }; }, [path, body]);
async function aiSetup(U, name, persona) {
  const prov = await api(U.p, '/api/providers', { kind: 'openai', name: '測試用模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'away-dummy', model: 'away-model', makeDefault: true });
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
const sheetText = (fr) => text(fr, '#lksheet');
const head = (fr) => text(fr, '#lk-chead');
async function openRoom(fr, id) {
  await fr.evaluate(() => document.dispatchEvent(new Event('wos:shown'))); await sleep(700);
  await fr.click('#lk-home .lk-row.room[data-id="' + id + '"]');
  await fr.waitForSelector('#lk-in', { timeout: 8000 });
  await until(() => fr.evaluate(() => !document.querySelector('#lk-msgs .lk-loading')), 6000); await sleep(350);
}
const say = async (fr, t) => { await fr.fill('#lk-in', t); await fr.click('#lkroot [data-a="send"]'); };
async function openGuestNew(fr) {
  const open = await fr.evaluate(() => document.querySelector('.lk-comp [data-p="plus"]').getAttribute('aria-expanded') === 'true');
  if (!open) { await fr.click('.lk-comp [data-p="plus"]'); await sleep(250); }
  await act(fr, 'guest-new'); await sheetOpen(fr);
  await fr.waitForSelector('#lksheet .lk-list.pick [role="radio"]', { timeout: 6000 });
}
async function approveCard(fr, id) {
  await fr.waitForSelector('#lksheet [data-card-preview]',{timeout:8000});
  if(process.env.WARMTH_REVIEW_SHOTS==='1'&&id==='a'){
    await sheetOpen(fr);
    await fr.page().screenshot({path:join(SHOTS,'06-preview.png'),scale:'css'});
  }
  const preview=await fr.textContent('#lksheet [data-card-preview]');
  ok(preview===PERSONA[id]&&!card(UID[id])?.persona,'上傳前只在本機核對人設，伺服器沒有這張代答卡');
  await sfn(fr,'cardAccept');
  if(!await sheetGone(fr))throw Error('核對後未完成 · '+(await sheetText(fr)).slice(-120));
}
async function pickAndBring(fr, name, id) {
  await fr.evaluate((n) => { [...document.querySelectorAll('#lksheet .lk-list.pick [role="radio"]')].find((x) => x.innerText.indexOf(n) >= 0).click(); }, name);
  await sfn(fr, 'ok');
  if(id)await approveCard(fr,id);
  else if(!await sheetGone(fr))throw Error('邀請尚未完成');
}
/** 打開聊天室標題列上某個角色的小卡 */
async function guestCard(fr, name) {
  const found = await until(() => fr.evaluate((n) => [...document.querySelectorAll('#lk-chead .lk-guest')].some((x) => x.innerText.indexOf(n) >= 0), name), 20000);   // 別人帶進來的角色：等聊天室資料更新
  if (!found) throw new Error('標題列上找不到角色「' + name + '」：' + await head(fr));
  await fr.evaluate((n) => { [...document.querySelectorAll('#lk-chead .lk-guest')].find((x) => x.innerText.indexOf(n) >= 0).click(); }, name);
  await sheetOpen(fr);
}
async function setSwitch(fr, name, f, on) {
  await guestCard(fr, name);
  if ((await fr.getAttribute('#lksheet [data-f="' + f + '"]', 'aria-checked')) !== String(on)) await sfn(fr, f);
  if(f==='away'&&on){await approveCard(fr,name==='阿澈'?'a':'b');return;}
  await sleep(200); await closeSheet(fr);
}
/** 假裝 App 放到背景（手機會暫停網頁）／回到前景 */
const hide = (U, on) => U.p.evaluate((on) => {
  if (on) { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); }
  else { delete document.hidden; delete document.visibilityState; }
  document.dispatchEvent(new Event('visibilitychange'));
}, on);
const names = (list) => list.map((m) => m.name);
const isAway = (m) => /^away:\d+:\d+$/.test(m.cid || '');
const charges = (from) => CHARGE.filter((c) => c.fn === 'warmth_consume2' && c.t >= from);

async function run() {
  /* ============ 準備：資料庫、三個人、一個群 ============ */
  console.log('\n準備');
  ok(psql(['-d', 'postgres', '-c', "create database " + DB + " encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0"]).status === 0, '建立用完就刪的資料庫 ' + DB);
  for (const f of [resolve(HERE, 'stub-auth.sql'), resolve(ROOT, 'supabase/migrations/20270104_warmth_link.sql'), resolve(ROOT, 'supabase/migrations/20270109_warmth_friends.sql'), resolve(ROOT, 'supabase/migrations/20270113_warmth_link_away.sql'),
    resolve(ROOT, 'supabase/migrations/20270114_warmth_link_turn.sql'),
    resolve(ROOT, 'supabase/migrations/20270115_warmth_link_away_guard.sql'),
    resolve(ROOT, 'supabase/migrations/20270116_warmth_link_circle.sql'),
    resolve(ROOT, 'supabase/migrations/20270119_warmth_link_begin.sql'),
    resolve(ROOT, 'supabase/migrations/20270214_warmth_link_review.sql')]) {
    const r = psql(['-d', DB, '-f', f]); if (r.status !== 0) throw new Error('套用 ' + f + ' 失敗：' + r.stderr);
  }
  su(Object.values(UID).map((u) => "insert into auth.users(id, email) values ('" + u + "', '" + u.slice(-2) + "@away.example');").join(' '));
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
  const ai1 = await aiSetup(A, '阿澈', PERSONA.a), ai2 = await aiSetup(B, '小雪', PERSONA.b);
  ok(ai1.prov === 200 && ai1.id && ai2.prov === 200 && ai2.id, '小禾這台有角色「阿澈」、阿原這台有角色「小雪」（各自接上假模型）', [ai1, ai2]);
  const fa = await openLink(A), fb = await openLink(B), fc = await openLink(C);
  await openRoom(fa, G); await openRoom(fb, G); await openRoom(fc, G);

  await openGuestNew(fa);
  if(process.env.WARMTH_REVIEW_SHOTS==='1'){
    await fa.locator('#lksheet .lk-list.pick [role="radio"]').filter({hasText:'阿澈'}).first().click();
    await A.p.screenshot({path:join(SHOTS,'01-invite.png'),scale:'css'});
  }
  ok((await fa.getAttribute('#lksheet [data-f="away"]', 'aria-checked')) === 'false', '新角色預設不啟用代答，不上傳人設');
  await sfn(fa,'away');
  let st = await sheetText(fa);
  ok(/我不在時也能聊/.test(st) && /只有伺服器讀得到/.test(st) && /餘溫官方模型/.test(st) && /費用算叫 TA 的那個人的/.test(st) && /關掉並連線清除成功後，伺服器才會移除角色卡/.test(st) && /核對代答卡/.test(st) && /代答時會送給官方模型處理/.test(st), '帶入時標明會上傳角色卡、官方模型代說、誰叫誰付、清除需要網路', st.slice(0, 400));
  await A.p.screenshot({ path: join(SHOTS, '01-bring-guest-away-switch.png') });
  await sfn(fa, 'away');
  st = await sheetText(fa);
  ok(!/核對代答卡/.test(st) && /「我不在時也能聊」關著/.test(st) && /只有 TA 的名字、頭像和說出來的話/.test(st), '關掉時說明跟著換：只傳名字、頭像和說出來的話，你不在時 TA 就安靜', st.slice(0, 400));
  await sfn(fa, 'away');
  await pickAndBring(fa, '阿澈','a');
  await openGuestNew(fb); await pickAndBring(fb, '小雪');
  ok(!card(UID.b)?.persona,'先以預設關閉帶小雪進群，不建立遠端人設');
  await setSwitch(fb,'小雪','away',true);
  const scope0 = (await rpc(UID.a, 'ai', { p_room: G })).body;
  ok(scope0 && scope0.guests && scope0.guests.length === 2, '群裡有阿澈和小雪（都沒開「每句都回」，叫名字才回）', scope0 && scope0.guests);
  for (const k of ['a', 'b', 'c']) await rpc(UID[k], 'ai', { p_room: G, p_consent: true, p_expected: scope0.epoch });
  ok((await rpc(UID.c, 'ai', { p_room: G })).body.enabled === true, '三個人都同意 AI 讀取新對話');

  const cardA = await until(() => { const c = card(UID.a); return c && c.persona && c.alive ? c : null; }, 15000);
  ok(cardA && cardA.persona === PERSONA.a && cardA.every === false, '小禾的 App 把阿澈的角色卡存到伺服器（人設、每句都回）', card(UID.a));
  ok(cardA && cardA.alive, '小禾的 App 開著、這台會回話：伺服器知道「主人在」', card(UID.a));
  ok(!!(await until(() => { const c = card(UID.b); return c && c.persona === PERSONA.b && c.alive; }, 15000)), '阿原的 App 也存了小雪的角色卡、報了「我在」', card(UID.b));
  const cardsC = (await rpc(UID.c, 'guest_cards', { p_room: G })).body;
  ok(Array.isArray(cardsC) && cardsC.length === 2 && cardsC.every((x) => Object.keys(x).sort().join() === 'every,key,mine,owner'), '小魚只查得到哪些角色開了這個功能（owner、key、every、mine），沒有人設、也看不到主人在不在', cardsC);

  await guestCard(fc, '阿澈');
  ok(!!(await until(async () => /由餘溫官方模型照 TA 的角色設定代 TA 說話/.test(await sheetText(fc)) && /扣你自己的對話額度/.test(await sheetText(fc)), 6000)), '小魚打開阿澈的小卡：說明主人不在時由官方模型代說、扣自己的對話額度', (await sheetText(fc)).slice(0, 300));
  const disclosure = await sheetText(fc);
  ok(/邀請人不在時/.test(disclosure) && /你或你帶來的角色/.test(disclosure)
    && /其他群友叫到 TA，不會扣你的額度/.test(disclosure)
    && !/目前在場|目前不在|現在在線|現在離線/.test(disclosure),
    '群友看得到代答觸發條件和扣額對象，畫面不透露邀請人是否在場');
  await C.p.screenshot({ path: join(SHOTS, '02-others-guest-card.png') });
  await closeSheet(fc);

  if(process.env.WARMTH_CARD_REVIEW_ONLY==='1'){
    const preview='#lksheet [data-card-preview]',state='#lksheet [data-card-state]';
    const change=async persona=>{
      const status=await A.p.evaluate(async({id,persona})=>(await fetch('/api/characters/'+id,{
        method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:{persona}})
      })).status,{id:ai1.id,persona});
      ok(status===200,'本機真實編輯角色人設');
      await A.p.evaluate(()=>window.WarmthGuests.sync());
    };
    let shot=false;
    const review=async()=>{
      await guestCard(fa,'阿澈');
      await fa.waitForSelector('#lksheet [data-f="cardUpdate"]',{timeout:8000});
      if(process.env.WARMTH_REVIEW_SHOTS==='1'&&!shot){
        await A.p.screenshot({path:join(SHOTS,'02-card.png'),scale:'css'});
        shot=true;
      }
      await sfn(fa,'cardUpdate');
      await fa.waitForSelector(preview,{timeout:6000});
    };
    await review();
    const first='第一版留在裝置，不能傳給群聊。';
    await change(first);
    await sfn(fa,'cardAccept');
    ok(await until(async()=>/剛剛變更/.test(await sheetText(fa)),5000),'核對後人設變更，禁止送出舊預覽');
    ok(await fa.isDisabled('#lksheet [data-f="cardAccept"]'),'需重新核對，不重試舊人設');
    await closeSheet(fa);
    await hide(A,true);await hide(A,false);
    await review();
    ok(await fa.textContent(preview)===first&&card(UID.a)?.persona===PERSONA.a,'本機更新、回前景與預覽均不覆寫已啟用的代答卡');
    await closeSheet(fa);
    const second='目前測試的公開人設，僅在確認後代答。';
    await change(second);
    await review();await sfn(fa,'cardAccept');await sheetGone(fa);
    ok(await until(()=>card(UID.a)?.persona===second,6500),'只有核對並按確認後才替換雲端人設');
    await change('這段一直保持私人。');
    await setSwitch(fa,'阿澈','every',true);
    ok(await until(()=>card(UID.a)?.every===true,8000)&&card(UID.a).persona===second,'改接話方式不會夾帶本機新人設');
    await review();
    const A2=await openUser('a','小禾');
    const fa2=await openLink(A2);
    await openRoom(fa2,G);
    await guestCard(fa2,'阿澈');
    await fa2.locator(state).filter({hasText:'伺服器已啟用代答'}).waitFor({timeout:7500});
    ok(!await fa2.locator('#lksheet [data-f="cardUpdate"]').count()&&!await fa2.locator(preview).count(),
      '另一台裝置沒有這個角色時也能確認雲端狀態，不會下載人設');
    await sfn(fa2,'away');
    await fa2.locator(state).filter({hasText:'伺服器已確認關閉代答'}).waitFor({timeout:7500});
    ok(card(UID.a).persona==='','另一台裝置可關閉與清除');
    await sfn(fa,'cardAccept');
    ok(await until(async()=>await fa.isDisabled('#lksheet [data-f="cardAccept"]'),7500)&&card(UID.a).persona==='',
      '跨裝置撤回後，原裝置不能用舊核對畫面復原卡片');
    await closeSheet(fa);await guestCard(fa,'阿澈');
    await fa.locator(state).filter({hasText:'伺服器已確認關閉代答'}).waitFor({timeout:7500});
    ok(await fa.getAttribute('#lksheet [data-f="away"]','aria-checked')==='false','重新開啟後以伺服器目前授權為準');
    const secrets=[first,second,'這段一直保持私人。',PERSONA.a,PERSONA.b];
    ok(!RESP.some(entry=>secrets.some(s=>entry.body.includes(s))),'四個畫面都沒有向其他裝置披露人設');
    const errors=[A,B,C,A2].flatMap(u=>u.errs);
    ok(errors.length===0,'核對與跨裝置清除沒有頁面錯誤',errors.slice(0,4));
    return;
  }
  /* ============ 一、主人在：照舊由主人的裝置回，不代說、不扣點 ============ */
  console.log('\n主人開著 App：照舊由主人的裝置回');
  let base = lastId(), off0 = OFF.calls.length, t0 = Date.now();
  await say(fc, '阿澈 你今天在店裡嗎？');
  const r1 = await until(() => botsAfter(base)[0], 30000, 200);
  ok(r1 && r1.name === '阿澈' && !isAway(r1) && /^阿澈的第\d+句話。$/.test(r1.body), '阿澈由小禾的裝置回（用小禾自己的 AI）', r1);
  await sleep(26000);                                    // 小魚的 App 20 秒後再問一次：看到阿澈回過了就不問了
  ok(botsAfter(base).length === 1, '只有一句，沒有代說第二次', names(botsAfter(base)));
  ok(OFF.calls.length === off0 && charges(t0).length === 0, '官方模型沒有被叫、小魚沒有被扣點', { off: OFF.calls.length - off0, charges: charges(t0) });
  const ask1 = AWAY.filter((x) => x.t >= t0 && x.tag === 'c');
  ok(ask1.length >= 1 && ask1.every((x) => x.status === 200 && x.out && x.out.skip === true), '小魚的 App 問過能不能代說，伺服器說「主人在，等一下」', ask1.map((x) => x.out));

  /* ============ 二、主人不在：叫到角色的人的 App 請官方模型代說 ============ */
  console.log('\n主人把 App 放到背景：官方模型代說');
  await hide(A, true);
  ok(!!(await until(() => { const c = card(UID.a); return c && !c.alive; }, 8000)), '小禾的 App 一放到背景就報「不在」', card(UID.a));
  base = lastId(); off0 = OFF.calls.length; t0 = Date.now();
  let release;
  OFF.hold=new Promise(resolve=>{release=resolve;});
  await say(fc, '阿澈 晚上要不要一起看星星？');
  const trig = await until(() => rows().find((m) => m.id > base && m.kind === 'text'), 6000);
  ok(!!(await until(async () => /阿澈 正在輸入…/.test(await head(fc)), 8000, 100)), '代說的時候，小魚的標題下面顯示「阿澈 正在輸入…」', await head(fc));
  await C.p.screenshot({ path: join(SHOTS, '03-away-typing.png') });
  OFF.hold=null;release();
  const a1 = await until(() => botsAfter(base)[0], 40000, 200);
  ok(a1 && a1.name === '阿澈' && a1.body === '阿澈代說第1句' && isAway(a1), '阿澈照樣回話：官方模型代說，記在阿澈名下', a1);
  ok(a1 && trig && a1.cid.startsWith('away:' + trig.id + ':'), '代說的那一則標著是回哪一句（client_id away:觸發的那則:看到哪一則）', a1 && a1.cid);
  const ch1 = charges(t0);
  ok(ch1.length === 1 && ch1[0].user === UID.c && ch1[0].cat === 'chat' && ch1[0].cost === 1 && /^00000000:lk:/.test(ch1[0].charge), '扣的是叫到阿澈的小魚：一般聊天一次', ch1);
  const oc = OFF.calls.slice(off0)[0];
  ok(oc && oc.sys.indexOf(PERSONA.a) >= 0 && /小禾現在不在/.test(oc.sys) && /一律全年齡/.test(oc.sys), '官方模型照阿澈的角色卡說話，知道小禾現在不在，內容一律全年齡', oc && oc.sys.slice(0, 260));
  ok(oc && /回應小魚（其他成員）剛剛說的「阿澈 晚上要不要一起看星星？」/.test(oc.user) && oc.user.split('阿澈 晚上要不要一起看星星？').length === 2 && /阿澈（你自己）：阿澈的第\d+句話。/.test(oc.user), '看得到聊天室最近的對話（包括阿澈剛剛由小禾的裝置說的話）', oc && oc.user.slice(0, 300));
  ok(a1&&oc&&a1.t>=oc.ready&&a1.t-oc.ready<2800,'代說等模型完成後直接核對並貼出，沒有額外逐字延遲',a1&&oc&&[a1.t-oc.ready]);
  ok(oc&&oc.sys.includes('「小禾」是你的邀請人')&&oc.user.includes('回應小魚（其他成員）'),'代答分清角色主人和提問的其他真人');
  ok(!!(await until(() => fc.evaluate((t) => [...document.querySelectorAll('#lk-msgs .lk-msg.bot')].some((n) => n.innerText.indexOf(t) >= 0), '阿澈代說第1句'), 6000)), '小魚的聊天室馬上看到代說的那句');
  ok(!!(await until(async () => !/阿澈 正在輸入/.test(await head(fc)), 4000)), '貼出來之後就不顯示「正在輸入」了', await head(fc));
  await C.p.screenshot({ path: join(SHOTS, '04-away-reply.png') });

  // 讓模型停在生成中，再用同一位成員的權限撤回，核對實際送出的退款編號。
  const recallBase = lastId(), callsBeforeRecall = OFF.calls.length, chargeIndex = CHARGE.length;
  OFF.hold = new Promise(resolve => { release = resolve; });
  try {
    await say(fc, '阿澈，我想改一下剛才的問題。');
    const started = await until(() => OFF.calls.length > callsBeforeRecall, 10000, 100);
    const question = rows().find(m => m.id > recallBase && m.kind === 'text');
    if (!started || !question) throw Error('未能在代答開始後撤回點名');
    const recalled = await rpc(UID.c, 'recall', { p_id: question.id });
    ok(recalled.body?.recalled === true, '小魚在官方模型生成途中撤回了自己的點名');
  } finally {
    OFF.hold = null;
    release();
  }
  await until(() => CHARGE.slice(chargeIndex).some(x => x.fn === 'warmth_refund'), 10000, 100);
  const ledger = CHARGE.slice(chargeIndex);
  ok(ledger.length === 2 && ledger[0].fn === 'warmth_consume2' && ledger[0].user === UID.c &&
     ledger[0].cost === 1 && ledger[1].fn === 'warmth_refund' && ledger[1].charge === ledger[0].charge,
     '撤回後精確退回原來那筆代答額度');
  ok(OFF.calls.length === callsBeforeRecall + 1 && botsAfter(recallBase).length === 0,
     '已經交給模型的問題也不再貼出或重複生成');

  const back = lastId();
  await hide(A, false);
  ok(!!(await until(() => { const c = card(UID.a); return c && c.alive; }, 8000)), '小禾回到 App：馬上報「我在」', card(UID.a));
  await sleep(14000);
  ok(rows().filter((m) => m.id > back).length === 0, '小禾回來之後，他的裝置看到官方模型已經代說了，不會再回一次', rows().filter((m) => m.id > back));

  /* ============ 三、代說的角色和主人在的角色互相接話，連著 4 句就停 ============ */
  console.log('\n角色之間互相接話（一個由官方代說）');
  await hide(A, true);
  await until(() => { const c = card(UID.a); return c && !c.alive; }, 8000);
  await setSwitch(fb, '小雪', 'every', true);              // 小雪每句都回，而且每一句都叫到阿澈
  await sleep(7000);
  base = lastId(); off0 = OFF.calls.length; t0 = Date.now();
  await say(fc, '阿澈 你好');
  await until(() => botsAfter(base).length >= 4, 150000, 300);
  await sleep(20000);
  let bots = botsAfter(base);
  ok(bots.length === 4, '小魚說一句話之後：角色們連著說了 4 句，然後停下來等真人（之後 20 秒沒有再多）', bots.map((m) => m.name + '：' + m.body));
  ok(names(bots).join() === '阿澈,小雪,阿澈,小雪', '阿澈先回（被叫到名字），小雪接著說，阿澈再接小雪的話', names(bots));
  ok(bots.length === 4 && isAway(bots[0]) && !isAway(bots[1]) && isAway(bots[2]) && !isAway(bots[3]), '阿澈的兩句都是官方代說，小雪的兩句是阿原的裝置回的', bots.map((m) => m.cid));
  const ch3 = charges(t0);
  ok(ch3.length === 2 && ch3[0].user === UID.c && ch3[1].user === UID.b, '第一次代說扣小魚（她叫的），第二次扣阿原（他帶來的小雪叫的）', ch3.map((c) => WHO[c.user]));
  const oc2 = OFF.calls.slice(off0)[1];
  ok(oc2 && bots[1] && oc2.user.includes('回應小雪（AI 角色）剛剛說的「' + bots[1].body + '」') && oc2.user.split(bots[1].body).length === 2 && /簡短收尾/.test(oc2.user), '第二次代說看得到小雪剛說的話，而且知道該簡短收尾了', oc2 && oc2.user.slice(-260));
  await setSwitch(fb, '小雪', 'every', false);

  /* ============ 四、關掉「我不在時也能聊」 ============ */
  console.log('\n主人關掉開關');
  await hide(A, false);
  await sleep(1500);
  await guestCard(fa, '阿澈');
  ok((await fa.getAttribute('#lksheet [data-f="away"]', 'aria-checked')) === 'true' && /「我不在時也能聊」開著/.test(await sheetText(fa)), '小禾打開阿澈的小卡：開關是開的，說明寫著角色卡存在伺服器', (await sheetText(fa)).slice(0, 300));
  await A.p.screenshot({ path: join(SHOTS, '05-own-guest-card.png') });
  // 關掉的那幾秒伺服器剛好有狀況：這一頁和外殼馬上清都沒清成，外殼之後要再清一次
  const clears = [], failUntil = Date.now() + 5000;
  HOOK.before = async (U, name, args) => {
    if (U !== A || name !== 'guest_review' || args.p_op !== 'stop') return null;
    const bad = Date.now() < failUntil; clears.push({ t: Date.now(), bad });
    return bad ? { status: 503, body: { message: 'upstream unavailable' } } : null;
  };
  await sfn(fa, 'away');
  ok(/「我不在時也能聊」關著/.test(await sheetText(fa)), '關掉：說明換成「關著」', (await sheetText(fa)).slice(0, 200));
  await closeSheet(fa);
  const cleared = await until(() => { const c = card(UID.a); return c && c.persona === ''; }, 45000, 500);
  HOOK.before = null;
  const firstOk = clears.find((x) => !x.bad);
  ok(!!cleared && clears.some((x) => x.bad) && firstOk && firstOk.t >= failUntil, '關掉的時候伺服器剛好有狀況，馬上清沒清成：外殼記著「待清除」，過一會兒再清，伺服器上的角色卡還是清掉了', { card: card(UID.a), clears: clears.map((x) => (x.bad ? '失敗' : '成功') + ' ' + ((x.t - failUntil) / 1000).toFixed(1)) });
  ok(!((await rpc(UID.c, 'guest_cards', { p_room: G })).body || []).some((x) => x.owner === P.a.id), '小魚查不到阿澈的角色卡了');
  await guestCard(fc, '阿澈');
  ok(!!(await until(async () => {
    const notice = await sheetText(fc);
    return /未開啟離線代答/.test(notice) && !/扣你自己的對話額度|已開啟離線代答/.test(notice);
  }, 6000)), '主人關掉並完成清除後，群友再開小卡只看到未啟用代答');
  await closeSheet(fc);
  await hide(A, true);
  await sleep(21000);                                    // 小魚的 App 記著的角色卡清單（20 秒）過期
  base = lastId(); t0 = Date.now();
  await say(fc, '阿澈 你還在嗎？');
  await sleep(20000);
  ok(botsAfter(base).length === 0 && charges(t0).length === 0, '小禾不在、又關了開關：阿澈不說話，也沒有人被扣點', { bots: names(botsAfter(base)), charges: charges(t0).length });
  await hide(A, false);
  await sleep(1200);
  await setSwitch(fa, '阿澈', 'away', true);
  ok(!!(await until(() => { const c = card(UID.a); return c && c.persona === PERSONA.a; }, 10000)), '再打開：角色卡又存回伺服器', card(UID.a));

  /* ============ 五、這個開關出現之前帶進來的角色 ============ */
  console.log('\n舊的角色設定（沒有這個開關）');
  await B.p.evaluate(() => {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i); if (!k || k.indexOf('warmth.link.guest.') !== 0) continue;
      const v = JSON.parse(localStorage.getItem(k) || '{}'); Object.keys(v).forEach((r) => { delete v[r].away; }); localStorage.setItem(k, JSON.stringify(v));
    }
    window.WarmthGuests.sync();
  });
  ok(!!(await until(() => { const c = card(UID.b); return c && c.persona === ''; }, 10000)), '沒有這一項的舊設定當成關著：小雪的角色卡從伺服器清掉（當時說好只傳名字、頭像和說出來的話）', card(UID.b));

  /* ============ 人設沒有外流、頁面錯誤 ============ */
  console.log('\n人設沒有外流、頁面錯誤');
  const leak = RESP.filter((r) => r.body.indexOf('咖啡店店員') >= 0 || r.body.indexOf('照顧人的學姊') >= 0);
  ok(RESP.length > 50 && leak.length === 0, '三個瀏覽器從伺服器拿到的 ' + RESP.length + ' 個回傳裡，都沒有角色的人設（主人自己也拿不回來）', leak.slice(0, 3).map((r) => r.tag + ' ' + r.name));
  const errs = [...A.errs, ...B.errs, ...C.errs];
  ok(errs.length === 0, '三個瀏覽器都沒有程式錯誤', errs.slice(0, 5));
}

const server = await serve(); BASE = 'http://127.0.0.1:' + server.address().port;
LLMH = (await import(pathToFileURL(resolve(ROOT, 'supabase/functions/llm/index.ts')).href)).makeHandler({ get: (k) => ENV[k] }, backendFetch);
const chromium = await loadPlaywright();
BR = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try { await run(); } catch (e) { fail++; failed.push('執行中斷'); console.error(e); }
finally {
  await BR.close().catch(() => {}); server.close();
  psql(['-d', 'postgres', '-c', 'drop database if exists ' + DB + ' with (force)']);
}
console.log('\n結果：' + pass + ' 項通過，' + fail + ' 項失敗' + (failed.length ? '\n  ' + failed.join('\n  ') : '') + '\n截圖：' + SHOTS);
process.exit(fail ? 1 : 0);
