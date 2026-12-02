// 假的 Supabase（只給測試用）：登入（GoTrue 的幾條路）、資料表（PostgREST 的一小部分）、Storage（簽名上傳／下載、列出、刪除），
// 再把 /functions/v1/studio 交給「真的」supabase/functions/studio/index.ts 處理——測的是要部署的那份程式，不是另寫一份。
//
//   node --experimental-strip-types fake-supabase.mjs --port 9015
//   import { start } from './fake-supabase.mjs'; const f = await start({ port: 0 });
//
// 測試用的路：GET /__test/state、POST /__test/clock {offsetMs}、POST /__test/expire-access、POST /__test/revoke-refresh、
//            GET /__test/otp?email=、POST /__test/down {on}（信箱壞掉：函式回 503）、POST /__test/reset、
//            POST /__test/hook {onRemove, token}（下一次刪檔前先替 iPhone 送 DELETE /studio<onRemove>：測取消競態）
import http from 'node:http';
import crypto from 'node:crypto';
import { makeHandler } from '../../../supabase/functions/studio/index.ts';

const MB = 1024 * 1024;

export async function start(o = {}) {
  const port = o.port ?? 0;
  const SERVICE = o.serviceKey || 'svc-test-key';
  const PUB = o.publishable || 'sb_publishable_test';
  const st = {
    users: new Map(), access: new Map(), refresh: new Map(), otp: new Map(),
    tables: o.tables === false ? null : { studio_jobs: [], studio_pcs: [] },
    bucket: !!o.bucketExists, objects: new Map(), upTok: new Map(), downTok: new Map(),
    offset: 0, down: false, accessTtl: o.accessTtl || 3600, calls: {},
  };
  for (const u of o.users || [{ email: 'me@example.com', password: 'test-pass-1' }, { email: 'other@example.com', password: 'test-pass-2' }]) {
    st.users.set(u.email, { id: u.id || crypto.randomUUID(), email: u.email, password: u.password });
  }
  const now = () => Date.now() + st.offset;
  const count = (k) => { st.calls[k] = (st.calls[k] || 0) + 1; };
  let base = '';
  let handler = null;

  // ------------------------------------------------------------ 小工具
  const readBody = (req, limit = 80 * MB) => new Promise((res, rej) => {
    const chunks = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > limit) { rej(Object.assign(new Error('too big'), { tooBig: true })); req.destroy(); return; } chunks.push(c); });
    req.on('end', () => res(Buffer.concat(chunks)));
    req.on('error', rej);
  });
  const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-upsert, x-client-info, cache-control', 'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS' };
  function send(res, status, body, headers = {}) {
    const isBuf = Buffer.isBuffer(body);
    const data = body == null ? '' : isBuf ? body : JSON.stringify(body);
    res.writeHead(status, { ...CORS, ...(isBuf ? {} : { 'Content-Type': 'application/json' }), ...headers });
    res.end(data);
  }
  const keyOf = (req) => req.headers.apikey || '';
  const bearer = (req) => (/^Bearer\s+(.+)$/i.exec(req.headers.authorization || '') || [])[1] || '';
  const isService = (req) => keyOf(req) === SERVICE && (!req.headers.authorization || bearer(req) === SERVICE);
  const tok = () => crypto.randomBytes(18).toString('base64url');
  function session(u) {
    const a = 'at_' + tok(), r = 'rt_' + tok();
    st.access.set(a, { uid: u.id, exp: now() + st.accessTtl * 1000 });
    st.refresh.set(r, u.id);
    return { access_token: a, refresh_token: r, token_type: 'bearer', expires_in: st.accessTtl, expires_at: Math.floor(now() / 1000) + st.accessTtl, user: { id: u.id, email: u.email } };
  }
  const userById = (id) => [...st.users.values()].find((u) => u.id === id);

  // ------------------------------------------------------------ 登入
  async function auth(req, res, url, path) {
    if (keyOf(req) !== PUB && keyOf(req) !== SERVICE) return send(res, 401, { message: 'No API key found in request' });
    if (path === '/auth/v1/user' && req.method === 'GET') {
      const a = st.access.get(bearer(req));
      if (!a || a.exp < now()) return send(res, 401, { code: 401, error_code: 'bad_jwt', msg: 'invalid JWT: token is expired' });
      const u = userById(a.uid);
      return send(res, 200, { id: u.id, email: u.email, aud: 'authenticated' });
    }
    const b = JSON.parse((await readBody(req)).toString() || '{}');
    if (path === '/auth/v1/token' && req.method === 'POST') {
      const g = url.searchParams.get('grant_type');
      if (g === 'password') {
        count('login');
        const u = st.users.get(String(b.email || '').toLowerCase());
        if (!u || u.password !== b.password) return send(res, 400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
        return send(res, 200, session(u));
      }
      if (g === 'refresh_token') {
        count('refresh');
        const uid = st.refresh.get(b.refresh_token);
        if (!uid) return send(res, 400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' });
        st.refresh.delete(b.refresh_token);   // 換新：舊的就不能再用
        return send(res, 200, session(userById(uid)));
      }
    }
    if (path === '/auth/v1/otp' && req.method === 'POST') {
      const u = st.users.get(String(b.email || '').toLowerCase());
      if (!u) return send(res, 422, { code: 422, error_code: 'otp_disabled', msg: 'Signups not allowed for otp' });
      const code = String(100000 + crypto.randomInt(900000));
      st.otp.set(u.email, code);
      return send(res, 200, {});
    }
    if (path === '/auth/v1/verify' && req.method === 'POST') {
      const u = st.users.get(String(b.email || '').toLowerCase());
      if (!u || st.otp.get(u.email) !== String(b.token || '')) return send(res, 403, { code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' });
      st.otp.delete(u.email);
      return send(res, 200, session(u));
    }
    return send(res, 404, { msg: 'not found' });
  }

  // ------------------------------------------------------------ 資料表（PostgREST 的一小部分）
  function parseVal(s) { return s === 'null' ? null : s; }
  function match(row, filters) {
    return filters.every(([col, op, val]) => {
      const v = row[col];
      if (op === 'eq') return String(v) === val;
      if (op === 'neq') return String(v) !== val;
      if (op === 'lt') return v != null && (typeof v === 'number' ? v < Number(val) : String(v) < val);
      if (op === 'gt') return v != null && (typeof v === 'number' ? v > Number(val) : String(v) > val);
      if (op === 'in') return val.replace(/^\(|\)$/g, '').split(',').map(decodeURIComponent).includes(String(v));
      if (op === 'is') return val === 'null' ? v == null : String(v) === val;
      throw new Error('op ' + op);
    });
  }
  function defaults(table, r) {
    const t = new Date(now()).toISOString();
    if (table === 'studio_jobs') return { origin: 'phone', status: 'uploading', title: '', opts: {}, files: {}, progress: {}, result: null, error: null, pc_id: null, attempts: 0, created_at: t, updated_at: t, started_at: null, finished_at: null, expires_at: new Date(now() + 7 * 864e5).toISOString(), ...r };
    return { name: '', info: {}, last_seen: t, ...r };
  }
  async function rest(req, res, url, table) {
    count('rest');
    if (!st.tables) return send(res, 404, { code: 'PGRST205', message: "Could not find the table 'public." + table + "' in the schema cache" });
    if (!(table in st.tables)) return send(res, 404, { code: 'PGRST205', message: 'no table' });
    if (!isService(req)) {   // RLS 開著、沒有政策：公開金鑰讀到空的、寫不進去
      if (req.method === 'GET') return send(res, 200, []);
      return send(res, 401, { code: '42501', message: 'new row violates row-level security policy' });
    }
    const rows = st.tables[table];
    const filters = [], q = url.searchParams;
    for (const [k, v] of q) {
      if (['select', 'order', 'limit', 'on_conflict', 'offset'].includes(k)) continue;
      const i = v.indexOf('.');
      filters.push([k, v.slice(0, i), parseVal(v.slice(i + 1))]);
    }
    const prefer = String(req.headers.prefer || '');
    const repr = /return=representation/.test(prefer);
    const pick = (r) => { const s = q.get('select'); if (!s || s === '*') return { ...r }; const o2 = {}; for (const c of s.split(',')) o2[c] = r[c]; return o2; };
    if (req.method === 'GET') {
      let out = rows.filter((r) => match(r, filters));
      const ord = q.get('order');
      if (ord) { const [c, d] = ord.split('.'); out.sort((a, b) => (String(a[c]) < String(b[c]) ? -1 : String(a[c]) > String(b[c]) ? 1 : 0) * (d === 'desc' ? -1 : 1)); }
      if (q.get('limit')) out = out.slice(0, +q.get('limit'));
      return send(res, 200, out.map(pick));
    }
    const body = JSON.parse((await readBody(req)).toString() || 'null');
    if (req.method === 'POST') {
      const list = Array.isArray(body) ? body : [body];
      const out = [];
      for (const b of list) {
        const conflict = q.get('on_conflict');
        if (conflict && /merge-duplicates/.test(prefer)) {
          const keys = conflict.split(',');
          const hit = rows.find((r) => keys.every((k) => String(r[k]) === String(b[k])));
          if (hit) { Object.assign(hit, b); out.push(hit); continue; }
        } else if (table === 'studio_jobs' && rows.some((r) => r.id === b.id)) return send(res, 409, { code: '23505', message: 'duplicate key' });
        const r = defaults(table, b); rows.push(r); out.push(r);
      }
      return repr ? send(res, 201, out.map(pick)) : send(res, 201, null);
    }
    if (req.method === 'PATCH') {
      const hit = rows.filter((r) => match(r, filters));
      for (const r of hit) Object.assign(r, body);
      return repr ? send(res, 200, hit.map(pick)) : send(res, 204, null);
    }
    if (req.method === 'DELETE') {
      st.tables[table] = rows.filter((r) => !match(r, filters));
      return send(res, 204, null);
    }
    return send(res, 405, { message: 'method' });
  }

  // ------------------------------------------------------------ Storage
  async function storage(req, res, url, path) {
    count('storage');
    const p = path.slice('/storage/v1/'.length);
    let m;
    if (req.method === 'GET' && (m = /^bucket\/([^/]+)$/.exec(p))) {
      if (!isService(req)) return send(res, 400, { statusCode: '403', error: 'Unauthorized' });
      return st.bucket ? send(res, 200, { id: m[1], name: m[1], public: false }) : send(res, 400, { statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' });
    }
    if (req.method === 'POST' && p === 'bucket') {
      if (!isService(req)) return send(res, 400, { statusCode: '403', error: 'Unauthorized' });
      await readBody(req); st.bucket = true; return send(res, 200, { name: 'studio' });
    }
    if ((m = /^object\/upload\/sign\/studio\/(.+)$/.exec(p))) {
      const key = decodeURIComponent(m[1]);
      if (req.method === 'POST') {
        if (!isService(req)) return send(res, 400, { statusCode: '403', error: 'Unauthorized' });
        await readBody(req);
        const t = 'up_' + tok(); st.upTok.set(t, { key, exp: now() + 2 * 3600e3 });
        return send(res, 200, { url: '/object/upload/sign/studio/' + m[1] + '?token=' + t });
      }
      if (req.method === 'PUT') {
        count('upload');
        const t = st.upTok.get(url.searchParams.get('token') || '');
        if (!t || t.key !== key || t.exp < now()) return send(res, 400, { statusCode: '403', error: 'Unauthorized', message: 'invalid signature' });
        let buf;
        try { buf = await readBody(req, 50 * MB); } catch (e) { return send(res, 413, { statusCode: '413', error: 'Payload too large', message: 'The object exceeded the maximum allowed size' }); }
        st.objects.set(key, { bytes: buf, type: String(req.headers['content-type'] || 'application/octet-stream'), at: now() });
        return send(res, 200, { Key: 'studio/' + key });
      }
    }
    if ((m = /^object\/sign\/studio\/(.+)$/.exec(p))) {
      const key = decodeURIComponent(m[1]);
      if (req.method === 'POST') {
        if (!isService(req)) return send(res, 400, { statusCode: '403', error: 'Unauthorized' });
        const b = JSON.parse((await readBody(req)).toString() || '{}');
        if (!st.objects.has(key)) return send(res, 400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
        const t = 'dl_' + tok(); st.downTok.set(t, { key, exp: now() + (b.expiresIn || 60) * 1000 });
        return send(res, 200, { signedURL: '/object/sign/studio/' + m[1] + '?token=' + t });
      }
      if (req.method === 'GET') {
        count('download');
        const t = st.downTok.get(url.searchParams.get('token') || '');
        if (!t || t.key !== key || t.exp < now()) return send(res, 400, { statusCode: '400', error: 'InvalidJWT', message: 'jwt expired' });
        const ob = st.objects.get(key);
        if (!ob) return send(res, 400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
        return send(res, 200, ob.bytes, { 'Content-Type': ob.type, 'Content-Length': String(ob.bytes.length) });
      }
    }
    if (req.method === 'POST' && p === 'object/list/studio') {
      if (!isService(req)) return send(res, 200, []);
      const b = JSON.parse((await readBody(req)).toString() || '{}');
      const pre = String(b.prefix || '').replace(/\/$/, '') + '/';
      const out = [];
      for (const [k, v] of st.objects) if (k.startsWith(pre) && !k.slice(pre.length).includes('/')) out.push({ name: k.slice(pre.length), id: k, metadata: { size: v.bytes.length, mimetype: v.type } });
      return send(res, 200, out);
    }
    if (req.method === 'DELETE' && p === 'object/studio') {
      if (!isService(req)) return send(res, 400, { statusCode: '403', error: 'Unauthorized' });
      if (st.hook) {   // 測試競態：在函式刪檔的那一下，先讓 iPhone 取消
        const h = st.hook; st.hook = null;
        await fetch(base + '/functions/v1/studio' + h.onRemove, { method: 'DELETE', headers: { apikey: PUB, Authorization: 'Bearer ' + h.token } });
      }
      const b = JSON.parse((await readBody(req)).toString() || '{}');
      const out = [];
      for (const k of b.prefixes || []) if (st.objects.delete(k)) out.push({ name: k });
      return send(res, 200, out);
    }
    return send(res, 404, { message: 'storage route ' + req.method + ' ' + p });
  }

  // ------------------------------------------------------------ 函式（真的 index.ts）
  async function fn(req, res, url) {
    count('fn');
    count('fn ' + req.method + ' ' + url.pathname.replace(/[0-9a-f-]{36}/g, ':id'));
    if (st.down) return send(res, 503, { message: 'Service Unavailable' });
    const body = req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS' ? undefined : await readBody(req);
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
    const r = await handler(new Request(base + url.pathname + url.search, { method: req.method, headers, body }));
    const h = {}; r.headers.forEach((v, k) => { h[k] = v; });
    const buf = Buffer.from(await r.arrayBuffer());
    res.writeHead(r.status, h); res.end(buf);
  }

  // ------------------------------------------------------------ 測試用
  async function test(req, res, url, path) {
    if (path === '/__test/state') {
      return send(res, 200, { jobs: st.tables ? st.tables.studio_jobs : null, pcs: st.tables ? st.tables.studio_pcs : null, bucket: st.bucket,
        objects: [...st.objects].map(([k, v]) => ({ path: k, size: v.bytes.length, type: v.type })), calls: st.calls, offset: st.offset,
        users: [...st.users.values()].map((u) => ({ id: u.id, email: u.email })) });
    }
    if (path === '/__test/otp') return send(res, 200, { code: st.otp.get(url.searchParams.get('email')) || '' });
    const b = req.method === 'POST' ? JSON.parse((await readBody(req)).toString() || '{}') : {};
    if (path === '/__test/clock') { st.offset = Number(b.offsetMs) || 0; return send(res, 200, { offset: st.offset }); }
    if (path === '/__test/expire-access') { for (const a of st.access.values()) a.exp = 0; return send(res, 200, {}); }
    if (path === '/__test/revoke-refresh') { st.refresh.clear(); for (const a of st.access.values()) a.exp = 0; return send(res, 200, {}); }
    if (path === '/__test/hook') { st.hook = b.onRemove ? { onRemove: String(b.onRemove), token: String(b.token || '') } : null; return send(res, 200, {}); }
    if (path === '/__test/down') { st.down = !!b.on; return send(res, 200, { down: st.down }); }
    if (path === '/__test/session') { const u = st.users.get(b.email || 'me@example.com'); return send(res, 200, session(u)); }
    if (path === '/__test/tables') { st.tables = b.on ? (st.tables || { studio_jobs: [], studio_pcs: [] }) : null; return send(res, 200, {}); }
    if (path === '/__test/reset') { if (st.tables) { st.tables.studio_jobs = []; st.tables.studio_pcs = []; } st.objects.clear(); st.calls = {}; st.offset = 0; st.down = false; return send(res, 200, {}); }
    return send(res, 404, {});
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const path = url.pathname;
    try {
      if (req.method === 'OPTIONS' && !path.startsWith('/functions/')) return send(res, 200, null);
      if (path.startsWith('/__test/')) return await test(req, res, url, path);
      if (path.startsWith('/functions/v1/studio')) return await fn(req, res, url);
      if (path.startsWith('/auth/v1/')) return await auth(req, res, url, path);
      if (path.startsWith('/rest/v1/')) return await rest(req, res, url, path.slice('/rest/v1/'.length));
      if (path.startsWith('/storage/v1/')) return await storage(req, res, url, path);
      send(res, 404, { message: 'fake supabase: no route ' + path });
    } catch (e) {
      send(res, 500, { message: String(e && e.stack || e) });
    }
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + server.address().port;
  // STUDIO_USERS：真的部署時她自己填（只有她的 email）；測試預設兩個測試帳號都能用（「別人看不到她的工作」那一項要用到第二個）
  const env = { SUPABASE_URL: base, SUPABASE_SERVICE_ROLE_KEY: SERVICE, SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: PUB }), STUDIO_USERS: 'me@example.com,other@example.com', ...(o.env || {}) };
  handler = makeHandler({ get: (k) => env[k] }, fetch, now);
  return {
    url: base, fn: base + '/functions/v1/studio', publishable: PUB, serviceKey: SERVICE, state: st,
    user: (email = 'me@example.com') => st.users.get(email),
    session: (email = 'me@example.com') => session(st.users.get(email)),
    close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(r); }),
  };
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const i = process.argv.indexOf('--port');
  const f = await start({ port: i > 0 ? +process.argv[i + 1] : 9015, bucketExists: process.argv.includes('--bucket') });
  console.log('fake supabase on ' + f.url + ' (function ' + f.fn + ')');
}
