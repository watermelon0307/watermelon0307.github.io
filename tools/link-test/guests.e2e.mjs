#!/usr/bin/env node
/* 混合群聊：兩個人各帶一個 AI 角色進同一個群（Playwright／Chromium＋真的 PostgreSQL）
   用法：PGHOST=/var/run/postgresql node tools/link-test/guests.e2e.mjs（要能用 psql 建資料庫；跑五、六分鐘；CHAT_SHOTS=資料夾 可以指定截圖位置）
   做的事：建一個用完就刪的資料庫，放進 stub-auth.sql 和兩份聯機遷移 → 三個人（小禾、阿原、小魚）互加好友、建群 →
   三個瀏覽器各自打開 os/Link.html（聯機函式的請求轉給這個資料庫，所以「角色 6 秒內不能再說話」這類規則是真的）→
   小禾帶「阿澈」、阿原帶「小雪」進群（假的模型，看提示詞回話）。
   檢查：兩個角色都開「每句都回」時會輪流接對方的話，連著 4 句就停下來等真人、不搶話、不重複回，每一句都是看過上一句才寫的；
   預設最快，核對主人、群主、說話者與角色的群內關係，生成時標題顯示「… 正在輸入…」；很短的一句很快就回，
   但同一個角色兩句之間至少 6 秒；角色叫另一個角色的名字，對方也會接；離開聊天室、整個離開聯機好友、頁面被蓋住，角色都照樣回話；
   App 放到背景時先記著，回到前景再補回；伺服器說「角色說得太快了」時等一下再送，不把回好的話丟掉。 */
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
const turns = process.env.WARMTH_LINK_LEGACY !== '1';
const checked = turns && process.env.WARMTH_LINK_LEGACY !== 'turn';
const turnRoute=checked?'send_checked':'send_turn';
const writes = [], claims = [];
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
      text = name === '阿澈' && /剛剛說的「[^」]*問問學姊/.test(user) ? '我覺得不錯耶，小雪你覺得呢？' : /剛剛說的「[^」]*(只回一個字|再一個字)/.test(user) ? '好' : name + '的第' + n + '句話。';
      LLM.calls.push({ name, sys, user, text, t: Date.now() });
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
    if (name === 'send_turn' || name === 'send_checked' || (name === 'send' && args.p_kind === 'bot')) {
      writes.push({ name, id: args.p_client_id, stamped:/^[0-9a-f]{64}$/.test(args.p_stamp) });
    }
    if (name === 'begin_turn') claims.push(args);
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
  const ls = { 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.create.auto': 'off', 'warmth.beta.welcome.v1': '1', 'warmth.guide.offer.v1': '1', yowen_session: JSON.stringify({ id: 'u_' + tag, login: tag, nick }) };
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
  const ch = await api(U.p, '/api/characters', { name, data: { age: 24, persona, relation:'測試用私下關係',speech:{callUser:'小禾同學',notes:'先聽再說'} } });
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
async function profile(fr) {
  await fr.click('#lk-chead .lk-guest.mine');await sheetOpen(fr);
  await sfn(fr,'profile');await sheetOpen(fr);
  await fr.waitForSelector('#lksheet [data-f="saveRole"]',{timeout:3000});
}
async function editProfile(fr) {
  const field=name=>fr.locator('#lksheet [aria-label="'+name+'"]');
  const mine=field('與我的關係和稱呼'),style=field('群內說話習慣'),other=field('與對方的關係和稱呼');
  await profile(fr);
  ok(await field('回覆速度').inputValue()==='0'&&!(await mine.inputValue())&&!(await style.inputValue()),'預設最快，未自動填入私下稱呼或習慣');
  await sfn(fr,'fillRole');
  ok(await until(async()=>/小禾同學/.test(await mine.inputValue())&&/先聽再說/.test(await style.inputValue()),5000),'邀請人可以先預覽角色卡裡的稱呼與語氣');
  await closeSheet(fr);await profile(fr);
  ok(!(await mine.inputValue())&&!(await style.inputValue()),'預覽後取消，設定仍留白');
  await mine.fill('烘焙課搭檔，叫小禾班長');
  await style.fill('習慣拿烘焙比喻，只在這群用');
  const peer=field('選擇群內對象');
  const choose=async label=>{
    const i=(await peer.locator('option').allTextContents()).findIndex(n=>n.includes(label));
    if(i<0)throw Error('對象不在名單：'+label);
    await peer.selectOption(String(i));
  };
  await choose('小魚');await other.fill('攝影社同學，叫魚仔');
  await choose('小雪');await other.fill('一起策展的學姊');
  await sfn(fr,'saveRole');await sheetGone(fr);
  await profile(fr);await choose('小魚');
  ok(/小禾班長/.test(await mine.inputValue())&&/魚仔/.test(await other.inputValue()),'重新開啟，邀請人與其他真人關係分開儲存');
  await choose('小雪');ok(/策展/.test(await other.inputValue()),'另一位成員帶來的 AI 有自己獨立的關係');
  await closeSheet(fr);
}

async function run() {
  /* ============ 準備：資料庫、三個人、一個群 ============ */
  console.log('\n準備');
  ok(psql(['-d', 'postgres', '-c', "create database " + DB + " encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0"]).status === 0, '建立用完就刪的資料庫 ' + DB);
  for (const f of [resolve(HERE, 'stub-auth.sql'), resolve(ROOT, 'supabase/migrations/20270104_warmth_link.sql'), resolve(ROOT, 'supabase/migrations/20270109_warmth_friends.sql'),
    ...(checked ? [resolve(ROOT,'supabase/migrations/20270113_warmth_link_away.sql')] : []),
    ...(turns ? [resolve(ROOT, 'supabase/migrations/20270114_warmth_link_turn.sql')] : []),
    ...(checked ? ['20270115_warmth_link_away_guard','20270116_warmth_link_circle','20270119_warmth_link_begin','20270214_warmth_link_review','20270223_warmth_link_direct','20270228_warmth_link_profile'].map(n=>resolve(ROOT,'supabase/migrations/'+n+'.sql')) : [])]) {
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

  await editProfile(fa);
  const storage=await A.p.evaluate(()=>{
    const keys=Array.from({length:localStorage.length},(_,i)=>localStorage.key(i));
    const entries=keys.filter(k=>/小禾班長|魚仔|策展的學姊|烘焙比喻/.test(localStorage.getItem(k)));
    return {count:entries.length,local:entries.every(k=>k.includes('warmth.local.link.role.'))};
  });
  ok(storage.count===1&&storage.local,'群內補充只寫入裝置專用儲存區，不寫入可同步的角色或角色卡',storage);
  if(checked) {
    const shared=async u=>(await rpc(u,'ai',{p_room:G})).body.shared;
    ok(!await shared(UID.a),'儲存與預覽都不自動同步');
    const cards=async()=>((await rpc(UID.c,'guest_cards',{p_room:G})).body||[]);
    ok(!(await cards()).length,'兩個人帶角色進群都不會自動上傳人設');
    await profile(fa);
    ok(!(await fa.locator('#lksheet [data-f="shareRole"]').count()),'沒有代答卡時不會傳送群內補充');
    await closeSheet(fa);
    const review=async()=>{
      await fa.click('#lk-chead .lk-guest.mine');await sheetOpen(fa);
      await sfn(fa,'away');
      await fa.waitForSelector('#lksheet [data-card-preview]',{timeout:6000});
      ok(await fa.textContent('#lksheet [data-card-preview]')==='說話很溫和的咖啡店店員。','預覽只包含本機人設，不夾帶私下稱呼、記憶或群內補充');
    };
    await review();
    await closeSheet(fa);
    ok(!(await cards()).length,'取消核對後不會上傳代答卡');
    await review();
    await sfn(fa,'cardAccept');await sheetGone(fa);
    ok(await until(async()=>(await cards()).length===1,5000),'只有明確啟用的角色會代答');
    await profile(fa);await sfn(fa,'shareRole');
    await fa.click('#lksheet [data-profile=review]');
    ok(!await shared(UID.a),'核對補充期間不會上傳草稿');
    await fa.click('#lksheet [data-profile=save]');await sheetGone(fa);
    ok(await shared(UID.a)&&!await shared(UID.b),'只同步本人的代答補充');
    await profile(fa);await sfn(fa,'clearRole');
    await fa.click('#lksheet [data-profile=remove]');await sheetGone(fa);
    ok(!await shared(UID.a),'可以單獨清除代答補充，保留本機設定');
  }
  /* ============ 一、兩個角色互相接話，連著 4 句就停 ============ */
  console.log('\n兩個角色都開「每句都回」：會互相接話，但不會聊個不停');
  let base = lastId(), c0 = LLM.calls.length;
  await say(fc, '週末大家想去哪裡玩？');
  const sent = await until(() => rows().find((m) => m.id > base && m.kind === 'text'), 6000);
  await until(() => botsAfter(base).length >= 4, 120000, 300);
  await sleep(20000);
  let bots = botsAfter(base);
  ok(bots.length === 4, '小魚說一句話之後：角色們連著說了 4 句，然後停下來等真人（之後 20 秒沒有再多）', names(bots));
  ok(bots.length >= 2 && bots.every((m, i) => i === 0 || m.name !== bots[i - 1].name) && new Set(names(bots)).size === 2, '阿澈和小雪輪流說，同一個角色不會連說兩句', names(bots));
  ok(sent&&bots[0]&&bots[0].t-sent.t<5100,'第一位在 5.1 秒內回覆，包含接收和授權，不等舊版打字時長',sent&&bots[0]&&secs(bots[0].t-sent.t));
  const calls = LLM.calls.slice(c0), callOf = (m) => calls.find((c) => c.text === m.body);
  ok(calls.length >= 4 && calls.length <= 6, '模型被叫了 4～6 次（打字時看到別的角色先說了，會看完再改寫一次，不重複回同一批話）', calls.map((c) => c.name + '：' + c.text));
  const waits=bots.map(m=>m.t-(callOf(m)?.t||0));
  console.log(JSON.stringify({path:turns?turnRoute:'legacy',firstMs:bots[0]?.t-sent?.t,
    elapsedMs:bots.map(m=>m.t-sent?.t),modelToSendMs:waits,modelCalls:calls.length}));
  ok(waits[0]>=0&&waits[0]<2000&&waits[1]>=0&&waits[1]<2000&&waits.every(t=>t>=0&&t<8500),'前兩位不同角色不用互等打字，後兩句保留同角色冷卻',waits);
  ok(bots.length===4&&[0,1].every(i=>bots[i+2].t-bots[i].t>=6000),'同角色再接話要過伺服器的六秒間隔');
  const ac=calls.filter(c=>c.name==='阿澈'),snow=calls.filter(c=>c.name==='小雪');
  ok(ac.length&&ac.every(c=>c.sys.includes('小禾班長')&&c.sys.includes('烘焙比喻')&&c.sys.includes('魚仔')&&c.user.includes('小魚（其他成員）')),'阿澈知道邀請人和本次發言者不同，也有這個群的說話習慣');
  ok(ac.some(c=>c.sys.includes('一起策展的學姊')&&c.sys.includes('由「阿原」帶來')),'阿澈認得小雪由誰帶來、兩位 AI 是什麼關係');
  ok(snow.length&&snow.every(c=>c.sys.includes('帶你來的「阿原」')&&!/小禾班長|魚仔|策展的學姊|烘焙比喻/.test(c.sys)),'小雪只收到自己的人設和邀請人，沒有讀到阿澈的群內設定');
  ok(calls.every(c=>![G,P.a.id,P.b.id,P.c.id,'測試用私下關係','小禾同學','先聽再說'].some(key=>(c.sys+c.user).includes(key))),'模型沒有收到聊天室與會員識別碼或取消帶入的私下關係');
  const chain = bots.slice(1).map((m, i) => { const c = callOf(m); return !!c && c.user.indexOf(bots[i].body) >= 0; });
  ok(chain.length === 3 && chain.every(Boolean), '每一句都是看過上一句才寫的（不各說各的）', chain);
  const second = bots[1] && callOf(bots[1]);
  ok(second && second.name === bots[1].name && /（AI 角色）/.test(second.user), '第二個角色的提示詞裡有第一個角色剛說的話，標著「（AI 角色）」', second && second.user.slice(-260));
  ok(second && /聊天室裡還有別人帶來的 AI 角色/.test(second.sys) && second.sys.indexOf(bots[0].name) >= 0, '系統提示說明群裡還有別的 AI 角色，可以接他們的話', second && second.sys.slice(0, 200));
  ok(second && (second.user.indexOf('回應' + bots[0].name + '（AI 角色）剛剛說的') >= 0 || second.user.indexOf(bots[0].name + '（AI 角色）已經先接了「' + bots[0].body) >= 0), '第二個角色接著第一個角色的話說', second && second.user.slice(-160));
  const third = bots[2] && callOf(bots[2]), fourth = bots[3] && callOf(bots[3]);
  ok(third && /簡短收尾/.test(third.user) && fourth && /簡短收尾/.test(fourth.user), '後面兩句提示模型簡短收尾、把話題交回給真人', [third, fourth].map((c) => !!c && /簡短收尾/.test(c.user)));
  ok(third && /（你自己）/.test(third.user), '角色看得到自己剛剛說過的話，標著「（你自己）」');
  await until(async () => (await fc.evaluate(() => document.querySelectorAll('#lk-msgs .lk-msg.bot').length)) >= 4, 8000);
  await C.p.screenshot({ path: join(SHOTS, '01-two-guests-chat.png') });

  /* ============ 二、最快回覆與同角色冷卻 ============ */
  console.log('\n回話速度：模型完成、確認授權後直接送出');
  await setEvery(fb, false);                            // 這一段只看阿澈
  await sleep(8000);                                    // 上一段最後一句之後，讓每個角色的間隔都過去
  base = lastId(); LLM.delay = 2500;
  let cA = LLM.calls.length;
  await say(fa, '阿澈 幫我想一下晚餐吃什麼');
  ok(await until(async () => /阿澈 正在輸入…/.test(await head(fa)), 4000, 100), '寫和打字的時候，標題下面顯示「阿澈 正在輸入…」', await head(fa));
  await A.p.screenshot({ path: join(SHOTS, '02-typing.png') });
  const x1 = await until(() => botsAfter(base)[0], 25000, 100);
  LLM.delay = 0;
  const k1 = LLM.calls.slice(cA).find((c) => c.name === '阿澈');
  ok(x1 && x1.name === '阿澈', '阿澈回了', x1);
  console.log(JSON.stringify({syntheticDelayMs:2500,modelToSendMs:x1?.t-k1?.t}));
  ok(x1&&k1&&x1.t-k1.t>=2400&&x1.t-k1.t<4300,'模型花 2.5 秒，寫完和核對完就送，不再逐字等候',x1&&k1&&secs(x1.t-k1.t));
  ok(k1&&k1.user.includes('回應小禾（帶你來的人）剛剛說的')&&k1.sys.includes('小禾班長'),'邀請人親自發言時帶入他的身分和稱呼');
  ok(await until(async () => !/阿澈 正在輸入/.test(await head(fa)), 3000), '送出之後就不顯示「正在輸入」了', await head(fa));
  await sleep(7000);
  const y0 = lastId(); cA = LLM.calls.length;
  await say(fa, '阿澈 只回一個字就好');
  const y1 = await until(() => botsAfter(y0)[0], 15000, 100), ky = LLM.calls.slice(cA).find((c) => c.name === '阿澈');
  ok(y1 && y1.body === '好' && ky && y1.t - ky.t <= 2600, '很短的一句（「好」）：不模擬打字等候', y1 && ky && { body: y1.body, wait: secs(y1.t - ky.t) });
  console.log(JSON.stringify({oneCharacterMs:y1?.t-ky?.t}));
  ok(ky && ky.user.indexOf('阿澈（你自己）：' + x1.body) >= 0, '提示詞裡阿澈自己剛說的話標著「（你自己）」', ky && ky.user.slice(-200));
  await say(fa, '阿澈 再一個字');
  const y2 = await until(() => botsAfter(y0)[1], 20000, 100);
  ok(y1 && y2 && y2.name === '阿澈' && y2.t - y1.t >= 6000 && y2.t - y1.t < 9500, '馬上又叫 TA：同一個角色兩句之間至少隔 6 秒（伺服器的規定），所以很短的一句也等到 6 秒多', y1 && y2 && secs(y2.t - y1.t));
  await sleep(4000);
  ok(botsAfter(base).every((m) => m.name === '阿澈'), '小雪關了「每句都回」、沒被叫到名字：不會插話', names(botsAfter(base)));

  /* ============ 三、角色叫角色 ============ */
  console.log('\n角色叫另一個角色的名字');
  await profile(fa);
  const timing=await fa.locator('#lksheet [data-guest-timing]').textContent({timeout:4000});
  ok(/候位.*模型.*等待與覆核.*送出/.test(timing)&&!/阿澈|小禾/.test(timing),'僅這台裝置看到最近一次送出的分段耗時，不含對話或身分');
  await fa.selectOption('#lksheet [aria-label="回覆速度"]','80');
  await sfn(fa,'saveRole');await sheetGone(fa);
  await profile(fa);
  ok(await fa.inputValue('#lksheet [aria-label="回覆速度"]')==='80','速度選項只寫入本角色本群的設定');
  await closeSheet(fa);
  await setEvery(fa, false);
  await sleep(7000);
  base = lastId();
  const beforePaced=LLM.calls.length;
  await say(fc, '阿澈 週末要不要去海邊？幫我問問學姊');
  await until(() => botsAfter(base).length >= 2, 60000, 300);
  await sleep(15000);
  bots = botsAfter(base);
  const picked=LLM.calls.slice(beforePaced).find(c=>c.name==='阿澈');
  const desired=Array.from(picked?.text||'').length*150;
  const observed=bots[0]?.t-picked?.t;
  console.log(JSON.stringify({wpm:80,expectedMs:desired,observedMs:observed}));
  ok(picked&&desired>0&&observed>=desired-450&&observed<desired+1600,'80 WPM 包含模型時間，誤差只留給本機請求與授權',observed);
  await profile(fa);await fa.selectOption('#lksheet [aria-label="回覆速度"]','0');await sfn(fa,'saveRole');await sheetGone(fa);
  ok(bots.length === 2 && bots[0].name === '阿澈' && /小雪你覺得呢/.test(bots[0].body) && bots[1].name === '小雪', '只叫了阿澈；阿澈問「小雪你覺得呢？」→ 小雪接話；之後沒人再叫名字就停', bots.map((m) => m.name + '：' + m.body));
  await sleep(7000);
  base = lastId(); const c2 = LLM.calls.length;
  await say(fc, '小雪 阿澈 你們兩個誰比較會煮飯？');
  await until(() => botsAfter(base).length >= 2, 60000, 300);
  await sleep(15000);
  bots = botsAfter(base);
  ok(bots.length === 2 && bots[0].name === '小雪' && bots[1].name === '阿澈', '一句話叫了兩個角色：先叫到的小雪先說、阿澈等她說完再說（兩台裝置收到的時間不一樣也一樣）', names(bots));
  const late2 = LLM.calls.slice(c2).filter((c) => c.name === '阿澈').pop();
  ok(late2 && (late2.user.indexOf('小雪（AI 角色）已經先接了「' + bots[0].body) >= 0 || late2.user.indexOf('回應小雪（AI 角色）剛剛說的') >= 0), '阿澈的提示詞裡知道小雪已經先回了什麼，順著說', late2 && late2.user.slice(-160));

  /* ============ 四、離開聊天室、關掉聯機好友、頁面被蓋住、App 到背景 ============ */
  console.log('\n離開聊天室也照樣回話');
  await sleep(7000);
  await fa.click('#lk-chead [data-a="back"]');                       // 小禾回到聯機好友的首頁……
  await fa.waitForSelector('#lk-home', { timeout: 6000 });
  await A.p.evaluate(() => WarmthOS.home());                            // ……再整個離開聯機好友，回到主畫面
  const away = await until(async () => { try { return await fa.evaluate(() => document.documentElement.classList.contains('wos-parked')); } catch (e) { return true; } }, 8000);
  ok(away, '小禾離開了聯機好友（畫面收起來了）', away);
  base = lastId();
  LLM.delay=900; // 讓測試有機會觀察到產生中的狀態。
  await say(fc, '阿澈 你還在嗎？');
  const typingTop = await until(() => A.p.evaluate((g) => window.WarmthGuests && window.WarmthGuests.typing(g), G), 15000, 100);
  const r1 = await until(() => botsAfter(base)[0], 30000, 200);
  LLM.delay=0;
  ok(typingTop === '阿澈' && r1 && r1.name === '阿澈', '小禾不在聊天室、也不在聯機好友：阿澈照樣回話（App 最外層在打字）', { typingTop, r1: r1 && r1.body });

  await sleep(7000);
  await fb.evaluate(() => document.documentElement.classList.add('wos-covered'));   // 阿原那台切到別的畫面，聊天室被蓋住
  base = lastId();
  await say(fc, '小雪 妳也在嗎？');
  const r2 = await until(() => botsAfter(base)[0], 30000, 200);
  ok(r2 && r2.name === '小雪', '阿原的聊天室被別的畫面蓋住：小雪也照樣回話（以前要等回到聊天室才補回）', r2 && r2.body);
  await fb.evaluate(() => { document.documentElement.classList.remove('wos-covered'); document.dispatchEvent(new CustomEvent('wos:uncovered')); });

  console.log('\nApp 放到背景');
  await sleep(7000);
  const hide = (on) => B.p.evaluate((on) => {
    if (on) { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); }
    else { delete document.hidden; delete document.visibilityState; }
    document.dispatchEvent(new Event('visibilitychange'));
  }, on);
  await hide(true);
  base = lastId();
  await say(fc, '小雪 晚安');
  await sleep(9000);
  ok(botsAfter(base).length === 0, 'App 在背景（手機會暫停網頁）：小雪先不回', names(botsAfter(base)));
  const front = Date.now();
  await hide(false);
  const r3 = await until(() => botsAfter(base)[0], 25000, 200);
  ok(r3 && r3.name === '小雪' && r3.t - front < 16000, '回到 App（離開不到 5 分鐘）：小雪補回剛剛那句', r3 && secs(r3.t - front));

  await A.p.evaluate(() => WarmthOS.nav('Link.html', {}));            // 小禾回到聯機好友、打開群：阿澈剛剛說的只出現一次
  const fa2 = await openLink(A);
  await openRoom(fa2, G);
  const shown = await fa2.evaluate((t) => [...document.querySelectorAll('#lk-msgs .lk-msg.bot')].filter((n) => n.innerText.indexOf(t) >= 0).length, r1 ? r1.body : '?');
  ok(shown === 1, '小禾回到群裡：阿澈在他離開時說的話看得到，而且只有一則', shown);

  /* ============ 五、伺服器說太快：等一下再送 ============ */
  console.log('\n伺服器說角色說得太快');
  await sleep(7000);
  base = lastId();
  let refused = 0, refusedAt = 0;
  HOOK.before = async (U, name, args) => {
    if (U !== A || refused || (turns ? name !== turnRoute : name !== 'send' || args.p_kind !== 'bot')) return null;
    refused++; refusedAt = Date.now();
    return { status: 400, body: { code: 'P0001', message: 'LINK_RATE: 角色說得太快了' } };
  };
  const c1 = LLM.calls.length;
  await say(fc, '阿澈 最後一個問題');
  const kept = await until(() => botsAfter(base)[0], 40000, 200);
  HOOK.before = null;
  await sleep(2500);
  ok(refused === 1 && kept && kept.name === '阿澈' && kept.t - refusedAt >= 6000, '第一次送出被擋：等 6 秒多後用同一則再送，回好的話沒有丟掉', { refused, wait: kept && secs(kept.t - refusedAt) });
  ok(botsAfter(base).length === 1 && LLM.calls.length - c1 === 1, '只有一句，也沒有為了重送再叫一次模型', { bots: botsAfter(base).length, calls: LLM.calls.length - c1 });

  const routes = writes.filter(w => w.name === turnRoute);
  if(checked)ok(claims.length>0&&claims.every(c=>c.p_epoch&&c.p_key&&c.p_origin<=c.p_trigger),'網頁只按觸發訊息和現有邀請向伺服器領取生成資料');
  if(checked)ok(writes.every(w=>w.name==='send_checked'&&w.stamped),'每次發言都帶上伺服器核發的對話版本，沒有降級');
  const legacy = writes.filter(w => w.name === 'send');
  ok(turns ? routes.length > 0 && !legacy.length : routes.length === 2 && legacy.length > 0,
    turns ? '新版每次都在資料庫鎖內驗證回合' : '舊版每個登入階段只試一次新函式，確認尚未部署才沿用舊版', [routes.length, legacy.length]);
  const retryIds=writes.slice(-2).map(w=>w.id);
  ok(retryIds.length===2 && !!retryIds[0] && retryIds[0]===retryIds[1], '伺服器要求稍後再送，使用原本的訊息編號');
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
