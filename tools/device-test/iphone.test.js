/* iphone 線的測試：捷徑收件匣函式（supabase/functions/inbox）＋ yw-device-iphone.js 轉接檔
 *   node tools/device-test/run.js iphone
 * 不連網：假的 Supabase（PostgREST＋Auth）在這裡用記憶體做；函式本身是 TypeScript，Node 22.6 以上直接 import。 */
'use strict';
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '../..');
const BASE = 'https://proj.supabase.co/functions/v1/inbox';
const ORIGIN = 'https://watermelon0307.github.io';
const U1 = '11111111-1111-4111-8111-111111111111', U2 = '22222222-2222-4222-8222-222222222222';

/* ---------- 假的 Supabase：PostgREST（只做函式用到的語法）＋ Auth ---------- */
function fakeSupabase(o = {}) {
  const now = o.now || (() => Date.now());
  const T = { warmth_inbox_devices: [], warmth_inbox_items: [], warmth_inbox_nudge: [], warmth_push_queue: [] };
  if (o.noPush) delete T.warmth_push_queue;
  if (o.noTables) { delete T.warmth_inbox_devices; delete T.warmth_inbox_items; delete T.warmth_inbox_nudge; }
  const calls = [];
  let seq = 0;
  const uuid = () => { seq++; const h = seq.toString(16).padStart(12, '0'); return 'aaaaaaaa-bbbb-4ccc-8ddd-' + h; };
  const J = (s, b) => new Response(b === undefined ? '' : JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
  const val = (r, k) => (r[k] === undefined ? null : r[k]);
  function test(r, k, v) {
    const x = val(r, k);
    if (v === 'is.null') return x === null;
    if (v === 'not.is.null') return x !== null;
    let m;
    if ((m = /^eq\.(.*)$/.exec(v))) return String(x) === m[1];
    if ((m = /^in\.\((.*)\)$/.exec(v))) return m[1].split(',').map((s) => s.replace(/^"|"$/g, '')).includes(String(x));
    if ((m = /^(gt|lt|lte|gte)\.(.*)$/.exec(v))) {
      const a = Date.parse(x), b = Date.parse(m[2]);
      return m[1] === 'gt' ? a > b : m[1] === 'lt' ? a < b : m[1] === 'lte' ? a <= b : a >= b;
    }
    throw new Error('假 PostgREST 不認得 ' + k + '=' + v);
  }
  const tokens = { 'jwt-a': U1, 'jwt-b': U2 };
  async function fx(input, init = {}) {
    const url = new URL(typeof input === 'string' ? input : input.url);
    const h = new Headers(init.headers || {});
    calls.push({ method: init.method || 'GET', url: url.pathname + url.search });
    if (url.pathname === '/auth/v1/user') {
      if (h.get('apikey') !== 'sb_publishable_TEST') return J(401, { msg: 'no apikey' });
      const t = (h.get('authorization') || '').replace(/^Bearer /, '');
      return tokens[t] ? J(200, { id: tokens[t] }) : J(401, { msg: 'bad jwt' });
    }
    if (!url.pathname.startsWith('/rest/v1/')) return J(404, {});
    if (h.get('apikey') !== 'sb_secret_TEST') return J(401, { message: 'no key' });
    const name = url.pathname.slice(9);
    if (name === 'rpc/warmth_inbox_bytes') return o.noRpc ? J(404, { code: 'PGRST202' }) : J(200, T.warmth_inbox_items.reduce((n, r) => n + (Number(r.bytes) || 0), 0) + (o.extraBytes ? o.extraBytes() : 0));
    const rows = T[name];
    if (!rows) return J(404, { code: 'PGRST205', message: 'Could not find the table public.' + name });
    const filters = []; let sel = '', conflict = '', limit = Infinity, order = '';
    url.searchParams.forEach((v, k) => { if (k === 'select') sel = v; else if (k === 'on_conflict') conflict = v; else if (k === 'limit') limit = Number(v); else if (k === 'order') order = v; else filters.push([k, v]); });
    const match = (r) => filters.every(([k, v]) => test(r, k, v));
    const pick = (r) => { if (!sel) return { ...r }; const x = {}; sel.split(',').forEach((c) => (x[c] = val(r, c))); return x; };
    const method = init.method || 'GET';
    const prefer = h.get('prefer') || '';
    if (method === 'GET') {
      let hit = rows.filter(match);
      if (order) { const [col, dir] = order.split('.'); hit = hit.slice().sort((a, b) => (String(a[col]) < String(b[col]) ? -1 : 1) * (dir === 'desc' ? -1 : 1)); }
      return J(200, hit.slice(0, limit).map(pick));
    }
    if (method === 'DELETE') {
      const gone = rows.filter(match);
      T[name] = rows.filter((r) => !match(r));
      return /return=representation/.test(prefer) ? J(200, gone) : new Response(null, { status: 204 });
    }
    if (method === 'PATCH') {
      const b = JSON.parse(String(init.body));
      const hit = rows.filter(match);
      hit.forEach((r) => Object.assign(r, b));
      return /return=representation/.test(prefer) ? J(200, hit.map((r) => ({ ...r }))) : new Response(null, { status: 204 });
    }
    if (method === 'POST') {
      const list = [].concat(JSON.parse(String(init.body)));
      const keys = conflict ? conflict.split(',') : ['id'];
      const made = [];
      for (const b of list) {
        const row = { ...b };
        if (name === 'warmth_inbox_devices' && T[name].some((r) => r.token_hash === row.token_hash)) return J(409, { message: 'token_hash unique' });
        const ex = row[keys[0]] !== undefined ? T[name].find((r) => keys.every((k) => r[k] === row[k])) : null;
        if (ex) { if (/merge-duplicates/.test(prefer)) { Object.assign(ex, row); made.push(ex); continue; } return J(409, { message: 'dup' }); }
        if (name !== 'warmth_inbox_nudge' && name !== 'warmth_push_queue' && !row.id) row.id = uuid();
        if (!row.created_at) row.created_at = new Date(now()).toISOString();
        if (name === 'warmth_inbox_items' && !row.expires_at) row.expires_at = new Date(now() + 72 * 3600e3).toISOString();
        if (name === 'warmth_inbox_items' && row.fetched_at === undefined) row.fetched_at = null;
        if (name === 'warmth_inbox_devices' && row.last_used_at === undefined) row.last_used_at = null;
        if (name === 'warmth_inbox_nudge') { if (row.rules === undefined) row.rules = []; if (row.preview === undefined) row.preview = false; if (row.state === undefined) row.state = {}; }
        T[name].push(row); made.push(row);
      }
      return /return=representation/.test(prefer) ? J(201, made.map((r) => ({ ...r }))) : new Response(null, { status: 201 });
    }
    return J(405, {});
  }
  return { T, fx, calls };
}

const ENV = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_SECRET_KEYS: '{"default":"sb_secret_TEST"}', SUPABASE_PUBLISHABLE_KEYS: '{"default":"sb_publishable_TEST"}' };
// 小 JPEG／PNG／HEIC 檔頭（內容不用是真的圖，函式只看檔頭）
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
const HEIC = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63, 0, 0, 0, 0]);

module.exports = async function (t) {
  const M = await import(pathToFileURL(path.join(ROOT, 'supabase/functions/inbox/index.ts')).href);

  /* ================= 1. 小工具 ================= */
  t.section('權杖與雜湊');
  const tk = M.newToken();
  t.ok(M.tokenShape(tk), '權杖長這樣：wmt_＋43 個 base64url 字（32 位元組亂數）');
  t.ok(M.newToken() !== tk, '每次產生的權杖都不一樣');
  t.eq(await M.sha256hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', 'SHA-256（NIST 範例 abc）');
  t.ok(M.same('abc', 'abc') && !M.same('abc', 'abd') && !M.same('abc', 'ab'), '固定時間比較：一樣才 true');
  t.ok(!M.tokenShape('wmt_short') && !M.tokenShape('Bearer xyz'), '形狀不對的權杖不查資料庫');

  t.section('認圖與 App 名稱');
  t.eq([M.sniff(JPEG), M.sniff(PNG), M.sniff(HEIC), M.sniff(new Uint8Array(20))], ['image/jpeg', 'image/png', 'heic', ''], '看檔頭認 JPEG、PNG、HEIC、不是圖');
  t.eq([M.appId('抖音'), M.appId('小紅書'), M.appId('douyin'), M.appId('XHS'), M.appId('不存在 的 App')], ['douyin', 'xhs', 'douyin', 'xhs', ''], '捷徑裡選的 App 名稱（中文或代號）都認得');
  const cr = M.cleanRules([{ app: '抖音', afterMin: 30, name: '沈硯', lines: ['休息一下好不好', ''], url: '/chat/c1' }, { app: 'douyin', afterMin: 10 }, { app: 'xhs', afterMin: 0 }, { app: 'x', afterMin: 5, url: '//evil.com' }]);
  t.eq(cr.rules.map((r) => [r.app, r.afterMin, r.name, r.lines.length, r.url]), [['douyin', 30, '沈硯', 1, '/chat/c1'], ['x', 5, 'TA', 0, '/']], '提醒規則：同一個 App 只留一條、分鐘要在 1～240、網址只能是站內路徑');

  /* ================= 2. 函式路由 ================= */
  let NOW = Date.UTC(2026, 11, 2, 4, 0, 0);
  const S = fakeSupabase({ now: () => NOW });
  const H = M.makeHandler({ get: (k) => ENV[k] }, S.fx, { now: () => NOW });
  const call = async (p, method = 'GET', body, hdr = {}) => {
    const init = { method, headers: { origin: ORIGIN, ...hdr } };
    if (body !== undefined) {
      if (body instanceof FormData || body instanceof URLSearchParams || typeof body === 'string' || body instanceof Uint8Array) init.body = body;
      else { init.body = JSON.stringify(body); init.headers['content-type'] = 'application/json'; }
    }
    const r = await H(new Request(BASE + p, init));
    const txt = await r.text();
    let j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) { j = txt; }
    return { status: r.status, j, h: r.headers };
  };
  const A = { authorization: 'Bearer jwt-a' }, B = { authorization: 'Bearer jwt-b' };

  t.section('GET：後端有沒有架好');
  let r = await call('');
  t.eq([r.status, r.j.ok, r.j.ready], [200, true, true], 'GET /inbox → ready');
  t.eq(r.h.get('access-control-allow-origin'), ORIGIN, 'CORS 允許餘溫的網站');
  const evil = await H(new Request(BASE, { headers: { origin: 'https://evil.example.com' } }));
  t.eq(evil.headers.get('access-control-allow-origin'), null, '別的網站不給 CORS');
  const S0 = fakeSupabase({ now: () => NOW, noTables: true });
  const r0 = await (await M.makeHandler({ get: (k) => ENV[k] }, S0.fx, { now: () => NOW })(new Request(BASE))).json();
  t.eq([r0.ready, /inbox\.sql/.test(r0.why)], [false, true], '還沒建資料表：ready=false，說要先執行 inbox.sql');
  const rN = await (await M.makeHandler({ get: () => '' }, S.fx)(new Request(BASE))).json();
  t.eq(rN.ready, false, '拿不到服務金鑰：ready=false');

  t.section('登入：讀與管理都要 JWT');
  r = await call('/items');
  t.eq([r.status, r.j.code], [401, 'auth'], '沒登入不能拉收件匣');
  r = await call('/devices', 'POST', { label: 'x' }, { authorization: 'Bearer jwt-wrong' });
  t.eq(r.status, 401, '登入憑證不對不能產生權杖');

  t.section('產生權杖');
  r = await call('/devices', 'POST', { label: '我的 iPhone' }, A);
  t.eq([r.status, r.j.ok, M.tokenShape(r.j.token), r.j.label], [200, true, true, '我的 iPhone'], '產生權杖：只回這一次');
  const tokA = r.j.token, devA = r.j.id;
  t.eq(S.T.warmth_inbox_devices[0].token_hash, await M.sha256hex(tokA), '資料庫只存權杖的 SHA-256');
  t.ok(!JSON.stringify(S.T).includes(tokA), '資料庫裡找不到權杖明文');
  r = await call('/devices', 'GET', undefined, A);
  t.eq([r.j.devices.length, r.j.devices[0].label, 'token' in r.j.devices[0], 'token_hash' in r.j.devices[0]], [1, '我的 iPhone', false, false], '列出權杖：只有名字與時間，沒有權杖也沒有雜湊');
  r = await call('/devices', 'GET', undefined, B);
  t.eq(r.j.devices.length, 0, '別的帳號看不到她的權杖');
  r = await call('/items', 'GET', undefined, { authorization: 'Bearer ' + tokA });
  t.eq(r.status, 401, '權杖只能寫：拿權杖讀收件匣回 401');

  t.section('捷徑送東西進來（表單）');
  const T = { authorization: 'Bearer ' + tokA };
  let fd = new FormData();
  fd.append('kind', 'image'); fd.append('src', 'backtap'); fd.append('file', new Blob([JPEG], { type: 'image/jpeg' }), 'IMG_0001.jpeg');
  r = await call('', 'POST', fd, T);
  t.eq([r.status, r.j.ok, r.j.message], [200, true, '收到了：打開餘溫，看過預覽再交給 TA'], '背面輕點截圖（multipart 表單、file 欄）→ 收到了，打開餘溫看過預覽才交給 TA');
  t.eq([S.T.warmth_inbox_items.length, S.T.warmth_inbox_items[0].mime, S.T.warmth_inbox_items[0].source, S.T.warmth_inbox_items[0].bytes], [1, 'image/jpeg', 'backtap', JPEG.length], '存成一件圖（base64）');
  t.ok(S.T.warmth_inbox_devices[0].last_used_at, '記下權杖最後一次用的時間');
  fd = new FormData(); fd.append('file', new Blob([PNG], { type: 'image/png' }), 'Screenshot.png');
  r = await call('', 'POST', fd, T);
  t.eq([r.status, S.T.warmth_inbox_items[1].kind, S.T.warmth_inbox_items[1].mime], [200, 'image', 'image/png'], '沒寫 kind 也認得是圖（PNG）');
  fd = new FormData(); fd.append('kind', 'image'); fd.append('file', new Blob([HEIC], { type: 'image/heic' }), 'IMG.HEIC');
  r = await call('', 'POST', fd, T);
  t.eq([r.status, r.j.code, /JPEG/.test(r.j.message)], [415, 'heic', true], 'HEIC 不收，告訴她在捷徑裡先轉 JPEG');
  fd = new FormData(); fd.append('kind', 'image'); fd.append('file', new Blob([new Uint8Array(1536 * 1024 + 10)]), 'big.jpg');
  r = await call('', 'POST', fd, T);
  t.eq([r.status, /調整影像大小/.test(r.j.message)], [413, true], '超過 1.5 MB 不收，告訴她先調整影像大小');
  const junk = new Uint8Array(4096); junk.set([0xff, 0xd8, 0xff, 0xe0]); junk[4095] = 7;
  fd = new FormData(); fd.append('kind', 'image'); fd.append('file', new Blob([junk], { type: 'image/jpeg' }), 'junk.jpg');
  r = await call('', 'POST', fd, T);
  t.eq([r.status, r.j.code], [415, 'broken'], '只有 JPEG 檔頭、後面是亂塞的：不收');
  t.eq([M.whole(JPEG, 'image/jpeg'), M.whole(PNG, 'image/png'), M.whole(junk, 'image/jpeg'), M.whole(PNG.slice(0, 16), 'image/png')], [true, true, false, false], '檢查檔尾：完整的圖才收');
  r = await call('', 'POST', new URLSearchParams({ kind: 'url', text: '【測試標題】 https://v.douyin.com/abc123/ 複製此鏈接，打開Dou音搜索', app: '抖音' }), T);
  t.eq([r.status, S.T.warmth_inbox_items[2].url, S.T.warmth_inbox_items[2].app, /測試標題/.test(S.T.warmth_inbox_items[2].text)], [200, 'https://v.douyin.com/abc123/', 'douyin', true], '分享連結（x-www-form-urlencoded）：網址抓出來、分享文案留著');
  r = await call('', 'POST', new URLSearchParams({ kind: 'message', from: '小安', text: '晚上要不要一起吃飯？' }), T);
  t.eq([r.status, S.T.warmth_inbox_items[3].sender, S.T.warmth_inbox_items[3].app, /回覆/.test(r.j.message)], [200, '小安', 'imessage', true], 'iMessage 轉進來：寄件人、內容');
  r = await call('', 'POST', { kind: 'text', text: '今天好累' }, T);
  t.eq([r.status, S.T.warmth_inbox_items[4].text], [200, '今天好累'], 'JSON 也收');
  fd = new FormData(); fd.append('kind', 'url'); fd.append('file', new Blob(['https://xhslink.com/a/AbCd 看看這個'], { type: 'text/plain' }), 'note.txt');
  r = await call('', 'POST', fd, T);
  t.eq([r.status, S.T.warmth_inbox_items.slice(-1)[0].url], [200, 'https://xhslink.com/a/AbCd'], '捷徑把網址放進「檔案」欄（文字檔）也認得');
  S.T.warmth_inbox_items.pop();
  r = await call('', 'POST', 'just some words', { ...T, 'content-type': 'text/plain' });
  t.eq([r.status, S.T.warmth_inbox_items[5].kind], [200, 'text'], '純文字也收');
  r = await call('', 'POST', new URLSearchParams({ kind: 'text', text: '' }), T);
  t.eq(r.status, 400, '空的不收');
  r = await call('', 'POST', new URLSearchParams({ kind: 'weird', text: 'x' }), T);
  t.eq(r.status, 400, '不認得的 kind 不收');

  t.section('權杖不對、撤銷');
  r = await call('', 'POST', new URLSearchParams({ text: 'x' }));
  t.eq([r.status, r.j.code, /重新產生/.test(r.j.message)], [401, 'token', true], '沒帶權杖：401，說去重新產生');
  r = await call('', 'POST', new URLSearchParams({ text: 'x' }), { authorization: 'Bearer ' + M.newToken() });
  t.eq(r.status, 401, '隨便編一把：401');
  r = await call('', 'POST', new URLSearchParams({ text: 'x' }), A);
  t.eq(r.status, 401, '登入憑證（JWT）不能拿來寫收件匣');

  t.section('拉收件匣、交給 TA、刪掉');
  r = await call('/items', 'GET', undefined, B);
  t.eq(r.j.items.length, 0, '別的帳號拉不到她的東西');
  r = await call('/items', 'GET', undefined, A);
  t.eq([r.status, r.j.items.length, r.j.more], [200, 6, false], '拉得到 6 件');
  const it0 = r.j.items[0];
  t.eq([it0.kind, it0.source, it0.image.slice(0, 23)], ['image', 'backtap', 'data:image/jpeg;base64,'], '圖是 data:URL，交給 TA 看圖');
  t.ok(r.j.items.every((x) => 'id' in x && 'at' in x && !('image_b64' in x) && !('user_id' in x)), '回給頁面的欄位整理過（沒有 user_id、資料庫欄名）');
  t.ok(S.T.warmth_inbox_items.every((x) => x.fetched_at), '拉過的記下時間');
  r = await call('/items/ack', 'POST', { ids: [it0.id, r.j.items[1].id] }, B);
  t.eq(S.T.warmth_inbox_items.length, 6, '別的帳號刪不到她的東西');
  r = await call('/items/ack', 'POST', { ids: [it0.id, 'not-an-id'] }, A);
  t.eq([r.status, S.T.warmth_inbox_items.length], [200, 5], '交給 TA 之後刪掉（不合法的 id 略過）');
  r = await call('/items', 'DELETE', undefined, A);
  t.eq([r.status, S.T.warmth_inbox_items.length], [200, 0], '「全部刪掉」');

  t.section('一次拉太多：分批');
  for (let i = 0; i < 11; i++) await call('', 'POST', new URLSearchParams({ text: '第 ' + i + ' 句' }), T);
  r = await call('/items', 'GET', undefined, A);
  t.eq([r.j.items.length, r.j.more, r.j.items[0].text], [8, true, '第 0 句'], '一次最多 8 件、照時間先後、告訴頁面還有');
  await call('/items/ack', 'POST', { ids: r.j.items.map((x) => x.id) }, A);
  r = await call('/items', 'GET', undefined, A);
  t.eq([r.j.items.length, r.j.more], [3, false], '收完再拉剩下的');
  await call('/items', 'DELETE', undefined, A);

  t.section('過期的不給');
  await call('', 'POST', new URLSearchParams({ text: '很久以前' }), T);
  NOW += 73 * 3600e3;
  r = await call('/items', 'GET', undefined, A);
  t.eq(r.j.items.length, 0, '72 小時沒拉的不再給（排程會刪）');
  await call('/items', 'DELETE', undefined, A);

  t.section('流量上限');
  const tokB = (await call('/devices', 'POST', { label: 'iPad' }, A)).j.token;
  let last = null;
  for (let i = 0; i < 31; i++) last = await call('', 'POST', new URLSearchParams({ text: 'r' + i }), { authorization: 'Bearer ' + tokB });
  t.eq([last.status, last.j.code], [429, 'rate'], '同一把權杖一分鐘超過 30 次：429');
  r = await call('', 'POST', new URLSearchParams({ text: 'other' }), T);
  t.eq(r.status, 200, '另一把權杖不受影響');
  await call('/items', 'DELETE', undefined, A);
  NOW += 61e3;
  for (let i = 0; i < 59; i++) await call('', 'POST', new URLSearchParams({ text: 'f' + i }), i % 2 ? T : { authorization: 'Bearer ' + tokB });
  NOW += 61e3;
  r = await call('', 'POST', new URLSearchParams({ text: 'full?' }), T);
  r = await call('', 'POST', new URLSearchParams({ text: 'full!' }), T);
  t.eq([r.status, r.j.code, /收一收/.test(r.j.message)], [429, 'full', true], '收件匣滿了（60 件沒拉）：先不收，說打開餘溫收一收');
  await call('/items', 'DELETE', undefined, A);
  NOW += 61e3;

  t.section('防灌爆：每個帳號、全部帳號的容量上限、帳號名單');
  const BIG = new Uint8Array(1400 * 1024); BIG.set([0xff, 0xd8, 0xff, 0xe0]); BIG.set([0xff, 0xd9], BIG.length - 2);
  const sendBig = (hdr) => { const f = new FormData(); f.append('kind', 'image'); f.append('file', new Blob([BIG], { type: 'image/jpeg' }), 'big.jpg'); return call('', 'POST', f, hdr); };
  let okN = 0;
  for (let i = 0; i < 13; i++) { r = await sendBig(T); if (r.status === 200) okN++; else break; }
  t.eq([okN, r.status, r.j.code], [11, 429, 'full'], '每個帳號還沒拉的圖合計 16 MB：第 12 張 1.4 MB 的不收');
  await call('/items', 'DELETE', undefined, A);
  NOW += 61e3;
  const SG = fakeSupabase({ now: () => NOW, extraBytes: () => 95 * 1024 * 1024 });
  const HG = M.makeHandler({ get: (k) => ENV[k] }, SG.fx, { now: () => NOW });
  const tg = await (await HG(new Request(BASE + '/devices', { method: 'POST', headers: { ...A, origin: ORIGIN, 'content-type': 'application/json' }, body: '{"label":"g"}' }))).json();
  const fg = new FormData(); fg.append('kind', 'image'); fg.append('file', new Blob([BIG], { type: 'image/jpeg' }), 'big.jpg');
  const rg = await HG(new Request(BASE, { method: 'POST', headers: { authorization: 'Bearer ' + tg.token, origin: ORIGIN }, body: fg }));
  t.eq([rg.status, (await rg.json()).code], [507, 'server_full'], '全部帳號加起來超過 96 MB（INBOX_TOTAL_MB）：先不收');
  const fg2 = new FormData(); fg2.append('kind', 'text'); fg2.append('text', '文字還是收');
  t.eq((await HG(new Request(BASE, { method: 'POST', headers: { authorization: 'Bearer ' + tg.token, origin: ORIGIN }, body: fg2 }))).status, 200, '滿了也照收文字（很小）');
  const SN = fakeSupabase({ now: () => NOW, noRpc: true });
  const HN = M.makeHandler({ get: (k) => ENV[k] }, SN.fx, { now: () => NOW });
  const tn = await (await HN(new Request(BASE + '/devices', { method: 'POST', headers: { ...A, origin: ORIGIN, 'content-type': 'application/json' }, body: '{"label":"n"}' }))).json();
  const fn = new FormData(); fn.append('kind', 'image'); fn.append('file', new Blob([JPEG], { type: 'image/jpeg' }), 'a.jpg');
  t.eq((await HN(new Request(BASE, { method: 'POST', headers: { authorization: 'Bearer ' + tn.token, origin: ORIGIN }, body: fn }))).status, 200, '舊版 inbox.sql 沒有總量函式：照常收（不因為這個壞掉）');
  const ENVL = { ...ENV, WARMTH_USERS: U1 };
  const HL = M.makeHandler({ get: (k) => ENVL[k] }, S.fx, { now: () => NOW });
  const rl = await HL(new Request(BASE + '/devices', { method: 'POST', headers: { ...B, origin: ORIGIN, 'content-type': 'application/json' }, body: '{"label":"x"}' }));
  t.eq([rl.status, (await rl.json()).code], [403, 'not_allowed'], 'WARMTH_USERS 有填：名單外的帳號不能產生權杖');
  const tokBx = (await call('/devices', 'POST', { label: 'bx' }, B)).j;
  const rl2 = await HL(new Request(BASE, { method: 'POST', headers: { authorization: 'Bearer ' + tokBx.token, origin: ORIGIN }, body: new URLSearchParams({ text: 'x' }) }));
  t.eq(rl2.status, 403, '名單外帳號的舊權杖也不能送');
  const rl3 = await HL(new Request(BASE, { method: 'POST', headers: { ...T, origin: ORIGIN }, body: new URLSearchParams({ text: '名單上的' }) }));
  t.eq(rl3.status, 200, '名單上的帳號照常送');
  await call('/items', 'DELETE', undefined, A);
  await call('/devices/' + tokBx.id, 'DELETE', undefined, B);

  t.section('撤銷');
  r = await call('/devices/' + devA, 'DELETE', undefined, B);
  t.eq(r.j.revoked, 0, '別的帳號撤銷不了她的權杖');
  r = await call('/devices/' + devA, 'DELETE', undefined, A);
  t.eq([r.status, r.j.revoked], [200, 1], '撤銷');
  r = await call('', 'POST', new URLSearchParams({ text: 'after revoke' }), T);
  t.eq([r.status, r.j.code], [401, 'token'], '撤銷後同一把權杖立刻回 401');
  const lst = (await call('/devices', 'GET', undefined, A)).j.devices;
  t.eq(lst.map((d) => d.label), ['iPad'], '清單裡只剩另一把');
  for (let i = 0; i < 9; i++) await call('/devices', 'POST', { label: 'd' + i }, A);
  r = await call('/devices', 'POST', { label: 'one too many' }, A);
  t.eq([r.status, r.j.code], [409, 'too_many'], '每個帳號最多 10 把');

  t.section('放下手機：打開抖音時排推播、關掉時取消');
  const tokC = (await call('/devices', 'POST', { label: 'c' }, B)).j.token;
  const C = { authorization: 'Bearer ' + tokC };
  r = await call('', 'POST', new URLSearchParams({ kind: 'event', event: 'app.open', app: '抖音' }), C);
  t.eq([r.status, /還沒設定提醒/.test(r.j.message), S.T.warmth_push_queue.length], [200, true, 0], '還沒設定規則：只記時間，不排推播');
  r = await call('/nudge', 'PUT', { rules: [{ app: 'douyin', afterMin: 30, characterId: 'official_shenyan', name: '沈硯', lines: ['滑很久了，起來動一動好不好'], url: '/chat/c9' }], preview: false }, B);
  t.eq([r.status, r.j.rules], [200, 1], '存提醒規則');
  r = await call('/nudge', 'GET', undefined, B);
  t.eq([r.j.rules[0].app, r.j.preview], ['douyin', false], '讀回規則');
  r = await call('', 'POST', new URLSearchParams({ kind: 'event', event: 'app.open', app: 'douyin' }), C);
  let qrow = S.T.warmth_push_queue[0];
  t.eq([r.status, /30 分鐘後 沈硯/.test(r.j.message), qrow.kind, qrow.body, qrow.device_id, qrow.url, Date.parse(qrow.due_at) - NOW], [200, true, 'nudge', '沈硯想跟妳說句話', null, '/chat/c9', 30 * 60e3], '打開抖音：30 分鐘後推播；預覽關著只寫「沈硯想跟妳說句話」、每台裝置都收');
  t.eq(S.T.warmth_inbox_items.filter((x) => x.user_id === U2).length, 0, '打開時不放進收件匣');
  NOW += 12 * 60e3;
  r = await call('', 'POST', new URLSearchParams({ kind: 'event', event: 'app.close', app: 'douyin' }), C);
  t.eq([r.status, r.j.message, !!S.T.warmth_push_queue[0].cancelled_at], [200, '記下了：抖音 12 分鐘', true], '12 分鐘就關掉：取消那則提醒');
  const ev = S.T.warmth_inbox_items.find((x) => x.user_id === U2 && x.kind === 'event');
  t.eq([ev && ev.text, ev && ev.app], ['抖音 用了 12 分鐘', 'douyin'], '記一筆「用了多久」給 TA 知道');
  await call('/nudge', 'PUT', { rules: [{ app: 'douyin', afterMin: 20, name: '沈硯', lines: ['眼睛休息一下'] }], preview: true }, B);
  await call('', 'POST', new URLSearchParams({ kind: 'event', event: 'app.open', app: 'douyin' }), C);
  qrow = S.T.warmth_push_queue[0];
  t.eq([S.T.warmth_push_queue.length, qrow.body, qrow.cancelled_at, qrow.sent_at], [1, '沈硯：眼睛休息一下', null, null], '再打開：同一則重新排（不會疊兩則）；預覽開著才帶那句話');
  r = await call('/nudge', 'PUT', { rules: [], preview: false }, B);
  t.ok(!!S.T.warmth_push_queue[0].cancelled_at, '規則清空：還沒送的提醒一起取消');
  r = await call('', 'POST', new URLSearchParams({ kind: 'event', event: 'app.jump', app: 'douyin' }), C);
  t.eq(r.status, 400, '不認得的事件不收');
  // 帳號沒有任何一台開通知：照實說到時候不會跳
  S.T.warmth_push_subs = [];
  await call('/nudge', 'PUT', { rules: [{ app: 'douyin', afterMin: 30, name: '沈硯' }], preview: false }, B);
  r = await call('', 'POST', new URLSearchParams({ kind: 'event', event: 'app.open', app: 'douyin' }), C);
  t.ok(/還沒有一台裝置打開/.test(r.j.message) && !/分鐘後/.test(r.j.message), '沒有裝置開通知：不說「30 分鐘後會提醒妳」，照實說到時候不會跳');
  S.T.warmth_push_subs.push({ id: 's1', user_id: U2, device_id: 'd1' });
  r = await call('', 'POST', new URLSearchParams({ kind: 'event', event: 'app.open', app: 'douyin' }), C);
  t.ok(/30 分鐘後 沈硯/.test(r.j.message), '有一台開了通知：照常說幾分鐘後提醒');
  delete S.T.warmth_push_subs;
  const SP = fakeSupabase({ now: () => NOW, noPush: true });
  const HP = M.makeHandler({ get: (k) => ENV[k] }, SP.fx, { now: () => NOW });
  const tokP = (await (await HP(new Request(BASE + '/devices', { method: 'POST', headers: { ...A, 'content-type': 'application/json' }, body: '{}' }))).json()).token;
  await HP(new Request(BASE + '/nudge', { method: 'PUT', headers: { ...A, 'content-type': 'application/json' }, body: JSON.stringify({ rules: [{ app: 'xhs', afterMin: 15, name: '沈硯' }] }) }));
  const rp = await (await HP(new Request(BASE, { method: 'POST', headers: { authorization: 'Bearer ' + tokP }, body: new URLSearchParams({ kind: 'event', event: 'app.open', app: 'xhs' }) }))).json();
  t.ok(rp.ok && /push\.sql/.test(rp.message), '推播還沒架好：照實說「到時候不會跳通知」');

  /* ================= 3. 轉接檔 yw-device-iphone.js ================= */
  await adapterTests(t);
};

/* ---------- 轉接檔：在假的 window 裡跑（fetch 也是假的） ---------- */
async function adapterTests(t) {
  const FN = 'https://proj.supabase.co/functions/v1/inbox';
  function env(o = {}) {
    const e = t.env(o);
    e.setTimeout = setTimeout; e.clearTimeout = clearTimeout;
    const log = [];
    e.YOWEN_AUTH_CONFIG = { supabaseUrl: 'https://proj.supabase.co', supabasePublishableKey: 'sb_publishable_TEST' };
    if (o.login !== false) e.localStorage.setItem('yowen_supabase_auth_v1', JSON.stringify({ access_token: 'jwt-a' }));
    const reply = o.reply || {};
    e.fetch = async (url, init = {}) => {
      const u = new URL(url), p = u.pathname.replace(/^.*\/inbox/, '');
      const method = init.method || 'GET';
      log.push({ method, path: p, auth: (init.headers && (init.headers.Authorization || init.headers.authorization)) || '', body: init.body ? JSON.parse(init.body) : null });
      const key = method + ' ' + p;
      const r = reply[key] || (key === 'GET ' ? { status: 200, body: { ok: true, ready: true } } : { status: 200, body: { ok: true } });
      return { ok: r.status < 300, status: r.status, text: async () => JSON.stringify(r.body), json: async () => r.body };
    };
    e.__log = log;
    return e;
  }
  const boot = (e) => t.boot(e, ['yw-device-iphone.js']);

  t.section('轉接檔：登記與平台');
  let e = env({ ua: 'iphone' });
  let D = boot(e);
  t.ok(D.adapters.includes('iphone'), 'iPhone 網頁版登記 iphone 轉接檔');
  let e2 = env({ ua: 'androidXiaomi' }), D2 = boot(e2);
  t.ok(D2.adapters.includes('iphone'), 'Android 網頁版也登記（收件匣每個平台都能用）');
  const e3 = env({ ua: 'iphone', native: 'ios' }), D3 = boot(e3);
  t.ok(D3.adapters.includes('iphone'), 'iPhone 原生 App 也登記（收件匣落到這裡）');

  t.section('轉接檔：App 清單（iOS）');
  const dy = D.apps.find('douyin');
  t.eq([dy.ios.scheme, dy.ios.verified, /^https:\/\/apps\.apple\.com\//.test(dy.ios.store)], ['snssdk1128://', false, true], '抖音：scheme、沒在真機驗證、App Store 連結');
  const lst = await D.apps.list();
  t.ok(lst.ok && lst.apps.length >= 20 && lst.apps.every((a) => a.installed === null), 'apps.list：網頁不知道有沒有裝（installed:null）');
  const lstA = await D2.apps.list();
  t.ok(lstA.ok === false || lstA.by !== 'iphone', 'Android 網頁不由 iphone 轉接檔回 App 清單');

  t.section('轉接檔：收件匣');
  let st = await D.inbox.status();
  t.eq([st.ok, st.ready, st.loggedIn], [true, true, true], 'inbox.status：後端好了、登入了');
  let cr = await D.inbox.createDevice({ label: '我的 iPhone' });
  t.eq([cr.ok, cr.code], [false, 'off'], '收件匣開關沒開：不能產生權杖（核心擋）');
  D.privacy.set('inbox', true);
  e.__log.length = 0;
  const e4 = env({ ua: 'iphone', reply: { 'POST /devices': { status: 200, body: { ok: true, id: 'aaaaaaaa-bbbb-4ccc-8ddd-000000000001', token: 'wmt_' + 'A'.repeat(43), label: '我的 iPhone' } } } });
  const D4 = boot(e4); D4.privacy.set('inbox', true);
  cr = await D4.inbox.createDevice({ label: '我的 iPhone' });
  t.eq([cr.ok, cr.token.slice(0, 4), cr.url], [true, 'wmt_', FN], '產生權杖：回權杖與要貼進捷徑的網址');
  t.eq([e4.__log[0].method, e4.__log[0].path, e4.__log[0].auth], ['POST', '/devices', 'Bearer jwt-a'], '帶登入憑證呼叫 POST /devices');
  t.ok(!String(e4.__store && JSON.stringify([...e4.__store.entries()])).includes('wmt_AAAA'), '權杖不存進 localStorage');
  const e5 = env({ ua: 'iphone', login: false }), D5 = boot(e5); D5.privacy.set('inbox', true);
  cr = await D5.inbox.createDevice({});
  t.eq([cr.ok, cr.code], [false, 'need-setup'], '沒登入：need-setup（要先登入）');
  const items = [{ id: 'aaaaaaaa-bbbb-4ccc-8ddd-00000000000a', kind: 'text', text: '今天好累', at: 1, source: 'shortcut' }, { id: 'aaaaaaaa-bbbb-4ccc-8ddd-00000000000b', kind: 'image', image: 'data:image/jpeg;base64,/9j/', at: 2, source: 'backtap' }];
  const e6 = env({ ua: 'iphone', reply: { 'GET /items': { status: 200, body: { ok: true, items, more: false } } } });
  const D6 = boot(e6);
  let got = null; D6.on('inbox', (p) => { got = p; });
  let pl = await D6.inbox.pull();
  t.eq([pl.ok, pl.code], [false, 'off'], '收件匣開關沒開：不拉');
  D6.privacy.set('inbox', true);
  pl = await D6.inbox.pull();
  t.eq([pl.ok, pl.items.length, !!got, got && got.items.length], [true, 2, true, 2], '拉到 2 件、發 inbox 事件');
  t.ok(D6.privacy.entries()[0] && /收件匣/.test(D6.privacy.entries()[0].what), '記進「TA 讀過什麼」');
  pl = await D6.inbox.pull();
  t.eq(pl.items.length, 0, '同一批（還沒 ack）不會重複交給 TA');
  const ack = await D6.call('inbox.ack', { ids: items.map((x) => x.id) });
  t.eq([ack.ok, e6.__log.filter((x) => x.path === '/items/ack').length], [true, 1], 'inbox.ack：交給 TA 之後叫伺服器刪掉');
  const rv = await D6.inbox.revokeDevice({ id: 'aaaaaaaa-bbbb-4ccc-8ddd-000000000001' });
  t.eq([rv.ok, e6.__log.slice(-1)[0].method, e6.__log.slice(-1)[0].path], [true, 'DELETE', '/devices/aaaaaaaa-bbbb-4ccc-8ddd-000000000001'], '撤銷：DELETE /devices/:id');
  const e7 = env({ ua: 'iphone', reply: { 'GET ': { status: 404, body: null } } }), D7 = boot(e7);
  st = await D7.inbox.status();
  t.eq([st.ok, st.ready, /部署/.test(st.why)], [true, false, true], '函式還沒部署：ready=false，說要部署');

  t.section('轉接檔：放下手機（網頁版轉給收件匣）');
  D6.privacy.set('nudge', true);
  const ns = await D6.nudge.set({ rules: [{ app: 'douyin', afterMin: 30, characterId: 'c1', name: '沈硯', lines: ['休息一下'] }], preview: false });
  t.eq([ns.ok, e6.__log.slice(-1)[0].method, e6.__log.slice(-1)[0].path, e6.__log.slice(-1)[0].body.rules[0].app], [true, 'PUT', '/nudge', 'douyin'], 'nudge.set → PUT /inbox/nudge');
  await D6.privacy.set('nudge', false);
  await new Promise((ok) => setTimeout(ok, 0));
  t.eq([e6.__log.slice(-1)[0].path, e6.__log.slice(-1)[0].body.rules.length], ['/nudge', 0], '關掉「提醒放下手機」：清空伺服器上的規則');
  const n3 = await D3.call('nudge.set', { rules: [] });
  t.ok(n3.by !== 'iphone', '原生 App 的 nudge 不由 iphone 轉接檔處理（交給 ios）');

  t.section('轉接檔：能力表');
  const caps = await D6.capabilities({ fresh: true });
  t.eq([caps.inbox.level, caps.inbox.by], ['yes', 'iphone'], '登入＋後端好了＋開了：收件匣「能」');
  const capsOut = await D5.capabilities({ fresh: true });
  t.eq([capsOut.inbox.level, capsOut.inbox.needs], ['setup', ['login']], '沒登入：要先登入');
  const capsA = await D2.capabilities({ fresh: true });
  t.eq(capsA.shortcuts.level, 'no', 'Android：「捷徑」那一項還是做不到');
}
