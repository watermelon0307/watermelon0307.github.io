// 本機的整套環境：靜態網頁＋假的 Supabase（登入、RPC、Realtime、Edge Function），後面是真的 PostgreSQL 與全部 migrations。
// 只聽 127.0.0.1，不碰正式環境。資料庫用 PGHOST／PGPORT／PGUSER／DEV_DB 指定；一次跑完整套見 run.mjs。
import http from 'node:http';
import { createReadStream, statSync, readFileSync, existsSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { createHmac, randomUUID, randomBytes, scryptSync } from 'node:crypto';
import { createRequire } from 'node:module';
import { newSecret, totp } from './totp.mjs';
// 套件：CI 用 npm i --no-save pg ws 裝在專案根目錄；本機可以用 SOCIAL_DEPS 指到別的資料夾
const need = async (n) => { try { return await import(n); } catch { return createRequire(process.env.SOCIAL_DEPS || import.meta.url)(n); } };
const pgm = await need('pg'), wsm = await need('ws'), pg = pgm.default || pgm, WebSocketServer = wsm.WebSocketServer || wsm.default.WebSocketServer;

const ROOT = process.env.WEB_ROOT || normalize(new URL('../../', import.meta.url).pathname);
const DB = process.env.DEV_DB || 'warmth_dev';
const WEB = Number(process.env.WEB_PORT || 27555), API = Number(process.env.API_PORT || 27556);
const SECRET = 'dev-only-secret';
const conn = { host: process.env.PGHOST || '127.0.0.1', port: Number(process.env.PGPORT || 55471), user: process.env.PGUSER || 'warmth', database: DB };
const pool = new pg.Pool({ ...conn, max: 40 });
pool.on('error', () => {});
const VERBOSE = process.env.VERBOSE === '1';
const log = (...a) => { if (VERBOSE) console.log(...a); };

// ---------- static ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.glb': 'model/gltf-binary', '.txt': 'text/plain; charset=utf-8' };
http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = normalize(join(ROOT, p));
  if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  if (p === '/sw.js') { res.writeHead(404).end(); return; }
  let st; try { st = statSync(file); if (st.isDirectory()) throw 0; } catch { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('not found'); return; }
  const h = { 'Content-Type': MIME[extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache', ETag: '"' + st.size + '-' + Math.round(st.mtimeMs) + '"' };
  if (req.headers['if-none-match'] === h.ETag) { res.writeHead(304, h).end(); return; }
  const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
  if (range) { const a = +range[1], b = range[2] ? +range[2] : st.size - 1; res.writeHead(206, { ...h, 'Content-Range': `bytes ${a}-${b}/${st.size}`, 'Content-Length': b - a + 1, 'Accept-Ranges': 'bytes' }); createReadStream(file, { start: a, end: b }).pipe(res); return; }
  res.writeHead(200, { ...h, 'Content-Length': st.size, 'Accept-Ranges': 'bytes' }); createReadStream(file).pipe(res);
}).listen(WEB, '127.0.0.1');

// ---------- auth ----------
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
const sign = (claims) => { const h = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64(claims); return h + '.' + createHmac('sha256', SECRET).update(h).digest('base64url'); };
const verify = (tok) => { try { const [a, b, c] = String(tok).split('.'); if (createHmac('sha256', SECRET).update(a + '.' + b).digest('base64url') !== c) return null; const j = JSON.parse(Buffer.from(b, 'base64url')); return j.exp > Date.now() / 1000 ? j : null; } catch { return null; } };
const hashPw = (p) => { const s = randomBytes(8).toString('hex'); return s + ':' + scryptSync(p, s, 32).toString('hex'); };
const okPw = (p, h) => { const [s, v] = String(h || '').split(':'); return !!v && scryptSync(p, s, 32).toString('hex') === v; };
const userJson = (u) => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, phone: u.phone || '', email_confirmed_at: u.email_confirmed_at, confirmed_at: u.email_confirmed_at, last_sign_in_at: u.last_sign_in_at, app_metadata: u.raw_app_meta_data, user_metadata: u.raw_user_meta_data, identities: [], created_at: u.created_at, updated_at: u.updated_at, ...(u.factors?.length ? { factors: u.factors } : {}) });
// 驗證器：真的服務沒有開兩步驟驗證時根本不會有 factors 這一欄
async function withFactors(u) { if (u) u.factors = (await pool.query('select id, friendly_name, factor_type, status, created_at, updated_at from auth.mfa_factors where user_id=$1 order by created_at', [u.id])).rows; return u; }
async function newSession(u, ua) {
  const { rows: [s] } = await pool.query('insert into auth.sessions(user_id,user_agent,aal) values($1,$2,$3) returning id', [u.id, ua || '', 'aal1']);
  return tokens(u, s.id);
}
async function tokens(u, sid) {
  const now = Math.floor(Date.now() / 1000), rt = randomBytes(12).toString('hex');
  await pool.query('insert into auth.refresh_tokens(token,session_id,user_id) values($1,$2,$3)', [rt, sid, u.id]);
  const { rows: [s] } = await pool.query('select aal from auth.sessions where id=$1', [sid]); await withFactors(u);
  const access_token = sign({ sub: u.id, role: 'authenticated', aud: 'authenticated', email: u.email, session_id: sid, aal: s?.aal || 'aal1', ...(s?.aal === 'aal2' ? { amr: [{ method: 'totp', timestamp: now }, { method: 'password', timestamp: now }] } : {}), iat: now, exp: now + 86400 });
  return { access_token, token_type: 'bearer', expires_in: 86400, expires_at: now + 86400, refresh_token: rt, user: userJson(u) };
}

// 兩步驟驗證（TOTP），規則照 Supabase Auth：開了之後要 aal2 才能再加、再移除；驗證成功時，其他只有密碼的登入一起作廢；
// 移除驗證器時，用它驗證過的登入降回 aal1（下次換憑證生效）。
async function mfa([id, act], method, body, auth, send) {
  const no = (code, error_code, msg) => send(code, { code, error_code, msg }), one = async (q, ...v) => (await pool.query(q, v)).rows[0];
  const user = await withFactors(await one('select * from auth.users where id=$1', auth.sub)), on = user.factors.some((f) => f.status === 'verified'), { aal } = await one('select aal from auth.sessions where id=$1', auth.session_id);
  if (!id && method === 'POST') {
    if (body.factor_type !== 'totp') return no(400, 'validation_failed', 'factor_type needs to be totp');
    if (on && aal !== 'aal2') return no(403, 'insufficient_aal', 'AAL2 required to enroll a new factor');
    if (user.factors.length >= 10) return no(422, 'too_many_enrolled_mfa_factors', 'Maximum number of verified factors reached, unenroll to continue');
    if (user.factors.some((f) => f.friendly_name && f.friendly_name === body.friendly_name)) return no(422, 'mfa_factor_name_conflict', `A factor with the friendly name "${body.friendly_name}" for this user already exists`);
    const secret = newSecret(), f = await one("insert into auth.mfa_factors(user_id,friendly_name,factor_type,status,secret) values($1,$2,'totp','unverified',$3) returning id", user.id, body.friendly_name || '', secret), from = body.issuer || 'localhost';
    return send(200, { id: f.id, type: 'totp', friendly_name: body.friendly_name || '', totp: { qr_code: '<svg xmlns="http://www.w3.org/2000/svg"/>', secret, uri: `otpauth://totp/${encodeURIComponent(from)}:${encodeURIComponent(user.email)}?algorithm=SHA1&digits=6&issuer=${encodeURIComponent(from)}&period=30&secret=${secret}` } });
  }
  const f = await one('select * from auth.mfa_factors where id::text=$1 and user_id=$2', id, user.id); if (!f) return no(404, 'mfa_factor_not_found', 'Factor not found');
  if (!act && method === 'DELETE') {
    if (f.status === 'verified' && aal !== 'aal2') return no(422, 'insufficient_aal', 'AAL2 required to unenroll verified factor');
    await pool.query('delete from auth.mfa_factors where id=$1', [f.id]); await pool.query("update auth.sessions set aal='aal1', factor_id=null where factor_id=$1", [f.id]); return send(200, { id: f.id });
  }
  if (act === 'challenge') { const c = await one('insert into auth.mfa_challenges(factor_id) values($1) returning *', f.id); return send(200, { id: c.id, type: 'totp', expires_at: Math.floor(+c.created_at / 1000) + 300 }); }
  if (act === 'verify') {
    const c = await one("select * from auth.mfa_challenges where id::text=$1 and factor_id=$2 and created_at > now() - interval '5 minutes' and verified_at is null", String(body.challenge_id), f.id); if (!c) return no(422, 'mfa_challenge_expired', 'MFA challenge has expired, verify against another challenge or create a new challenge.');
    if (![-1, 0, 1].some((s) => totp(f.secret, s) === String(body.code))) return no(422, 'mfa_verification_failed', 'Invalid TOTP code entered');
    await pool.query('update auth.mfa_challenges set verified_at=now() where id=$1', [c.id]); await pool.query("update auth.mfa_factors set status='verified', updated_at=now() where id=$1", [f.id]);
    await pool.query("update auth.sessions set aal='aal2', factor_id=$2, updated_at=now() where id=$1", [auth.session_id, f.id]);
    await pool.query("delete from auth.sessions where user_id=$1 and coalesce(aal,'aal1')<>'aal2'", [user.id]); await pool.query("delete from auth.mfa_factors where user_id=$1 and status='unverified'", [user.id]);
    return send(200, await tokens(user, auth.session_id));
  }
  return no(405, 'validation_failed', 'not supported');
}

// ---------- PostgREST-ish rpc ----------
const sigs = new Map();
async function signature(name, keys) {
  if (!sigs.has(name)) {
    const { rows } = await pool.query(`select p.oid, p.proretset, p.pronargs, p.pronargdefaults, coalesce(p.proargnames,'{}') names, p.proargmodes modes,
        array(select format_type(t, null) from unnest(p.proargtypes) with ordinality u(t,i) order by i) types, format_type(p.prorettype,null) ret
      from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=$1`, [name]);
    sigs.set(name, rows);
  }
  return sigs.get(name).find((f) => { const inn = f.names.slice(0, f.pronargs); return keys.every((k) => inn.includes(k)) && inn.slice(0, f.pronargs - f.pronargdefaults).every((k) => keys.includes(k)); });
}
async function asUser(claims, role, fn) {
  const c = await pool.connect();
  try {
    await c.query('begin');
    await c.query("select set_config('request.jwt.claims',$1,true), set_config('request.jwt.claim.sub',$2,true), set_config('request.jwt.claim.role',$3,true)", [JSON.stringify(claims || {}), claims?.sub || '', role]);
    await c.query('set local role ' + role);
    const r = await fn(c); await c.query('commit'); return r;
  } catch (e) { try { await c.query('rollback'); } catch {} throw e; } finally { c.release(); }
}
export async function rpc(claims, role, name, args) {
  if (!/^[a-z_0-9]+$/.test(name)) throw Object.assign(new Error('bad name'), { code: 'PGRST202' });
  const keys = Object.keys(args || {}); const f = await signature(name, keys);
  if (!f) throw Object.assign(new Error(`Could not find the function public.${name}(${keys.join(', ')}) in the schema cache`), { code: 'PGRST202' });
  const call = keys.map((k) => {
    const t = f.types[f.names.indexOf(k)], q = `($1::jsonb)`;
    if (t === 'jsonb' || t === 'json') return `"${k}" => (case when ${q} -> '${k}' = 'null'::jsonb then null else ${q} -> '${k}' end)::${t}`;
    if (t.endsWith('[]')) return `"${k}" => (case when jsonb_typeof(${q} -> '${k}') = 'array' then array(select jsonb_array_elements_text(${q} -> '${k}')) end)::${t}`;
    return `"${k}" => (${q} ->> '${k}')::${t}`;
  }).join(', ');
  const sql = f.proretset ? `select coalesce(jsonb_agg(to_jsonb(t)),'[]') v, $1::jsonb is null x from public.${name}(${call}) t` : f.ret === 'void' ? `select null::jsonb v, $1::jsonb is null x from (select public.${name}(${call})) t` : `select to_jsonb(public.${name}(${call})) v, $1::jsonb is null x`;
  return asUser(claims, role, async (c) => (await c.query(sql, [JSON.stringify(args || {})])).rows[0].v);
}
const status = (code) => code === 'PGRST202' || code === '42883' ? 404 : code === '42501' ? 403 : code === '57014' ? 500 : 400;

// Minimal table reads (select/eq/in/order/limit). Enough for the few GET calls in the app.
async function table(claims, role, name, url) {
  const w = [], v = [], q = url.searchParams; let order = '', limit = '';
  for (const [k, raw] of q) {
    if (k === 'select') continue;
    if (k === 'order') { order = ' order by ' + raw.split(',').map((x) => { const [c, d] = x.split('.'); return '"' + c.replace(/"/g, '') + '"' + (d === 'desc' ? ' desc' : ''); }).join(','); continue; }
    if (k === 'limit') { limit = ' limit ' + Number(raw); continue; }
    if (k === 'offset') continue;
    const m = /^(not\.)?(eq|neq|gt|gte|lt|lte|is|in|like|ilike)\.(.*)$/.exec(raw); if (!m) continue;
    const op = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=', like: 'like', ilike: 'ilike' }[m[2]];
    if (m[2] === 'is') w.push(`"${k}" is ${m[1] ? 'not ' : ''}${/^(null|true|false)$/.test(m[3]) ? m[3] : 'null'}`);
    else if (m[2] === 'in') { v.push(m[3].replace(/^\(|\)$/g, '').split(',')); w.push(`"${k}"::text = any($${v.length})`); }
    else { v.push(m[3]); w.push(`"${k}"::text ${op} $${v.length}`); }
  }
  const cols = (q.get('select') || '*').split(',').map((c) => c === '*' ? '*' : /^[a-z_0-9]+$/.test(c) ? '"' + c + '"' : null).filter(Boolean).join(',') || '*';
  return asUser(claims, role, async (c) => (await c.query(`select ${cols} from public."${name.replace(/"/g, '')}"` + (w.length ? ' where ' + w.join(' and ') : '') + order + limit, v)).rows);
}

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'Access-Control-Expose-Headers': '*' };
const read = (req) => new Promise((ok) => { const b = []; req.on('data', (d) => b.push(d)); req.on('end', () => ok(Buffer.concat(b))); });
let functions = {};
// 假的 Edge Function：export default { llm: async ({ path, body, auth, send, rpc, pool }) => … }。檔案存檔就生效
const FN = process.env.LOCAL_FUNCTIONS || join(process.cwd(), 'functions.mjs');
export const calls = [];
const api = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1:' + API), path = url.pathname;
  const send = (code, body, head) => { res.writeHead(code, { ...cors, 'Content-Type': 'application/json; charset=utf-8', ...head }); res.end(body === undefined ? '' : typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
  if (req.method === 'OPTIONS') return send(204);
  try {
    const raw = await read(req), auth = verify((req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
    const role = auth ? 'authenticated' : 'anon'; let body = null; try { body = raw.length ? JSON.parse(raw) : {}; } catch { body = null; }
    if (path.startsWith('/auth/v1/')) {
      const op = path.slice(9), ua = req.headers['user-agent'];
      const byEmail = async (e) => (await pool.query('select * from auth.users where email=$1', [String(e || '').toLowerCase()])).rows[0];
      if (op === 'signup') {
        if (await byEmail(body.email)) return send(422, { code: 422, error_code: 'user_already_exists', msg: 'User already registered' });
        const { rows: [u] } = await pool.query('insert into auth.users(email,encrypted_password,raw_user_meta_data,last_sign_in_at) values($1,$2,$3,now()) returning *', [body.email.toLowerCase(), hashPw(body.password), JSON.stringify(body.data || {})]);
        return send(200, await newSession(u, ua));
      }
      if (op === 'token') {
        if (url.searchParams.get('grant_type') === 'password') {
          const u = await byEmail(body.email); if (!u || !okPw(body.password, u.encrypted_password)) return send(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
          return send(200, await newSession(u, ua));
        }
        const { rows: [t] } = await pool.query('select * from auth.refresh_tokens where token=$1', [body.refresh_token]);
        if (!t) return send(400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' });
        const { rows: [u] } = await pool.query('select * from auth.users where id=$1', [t.user_id]);
        await pool.query('update auth.sessions set refreshed_at=now(),updated_at=now() where id=$1', [t.session_id]);
        return send(200, await tokens(u, t.session_id));
      }
      if (!auth) return send(401, { code: 401, error_code: 'no_authorization', msg: 'This endpoint requires a Bearer token' });
      const { rows: [live] } = await pool.query('select 1 from auth.sessions where id=$1', [auth.session_id]);
      if (!live) return send(403, { code: 403, error_code: 'session_not_found', msg: 'Session from session_id claim in JWT does not exist' });
      if (op === 'user') {
        if (req.method === 'PUT' && body?.data) await pool.query('update auth.users set raw_user_meta_data=raw_user_meta_data||$2 where id=$1', [auth.sub, JSON.stringify(body.data)]);
        return send(200, userJson(await withFactors((await pool.query('select * from auth.users where id=$1', [auth.sub])).rows[0])));
      }
      if (op.startsWith('logout')) {
        const sc = url.searchParams.get('scope') || 'global';
        await pool.query(sc === 'local' ? 'delete from auth.sessions where id=$1' : sc === 'others' ? 'delete from auth.sessions where user_id=(select user_id from auth.sessions where id=$1) and id<>$1' : 'delete from auth.sessions where user_id=(select user_id from auth.sessions where id=$1)', [auth.session_id]);
        return send(204);
      }
      if (op === 'reauthenticate') return send(200, {});
      if (/^factors(\/|$)/.test(op)) return mfa(op.split('/').slice(1), req.method, body || {}, auth, send);
      return send(404, { msg: 'not implemented locally: ' + op });
    }
    if (path.startsWith('/rest/v1/rpc/')) {
      const name = path.slice(13);
      calls.push([Date.now(), auth?.sub, name]); if (calls.length > 5000) calls.splice(0, 2000);
      try { const v = await rpc(auth, role, name, req.method === 'GET' ? Object.fromEntries(url.searchParams) : body); log('rpc', name, 'ok'); return send(200, JSON.stringify(v ?? null)); }
      catch (e) { log('rpc', name, e.code, e.message); if (process.env.TRACE) console.log(name, e.code, e.message, e.where || ''); return send(status(e.code), { code: e.code, message: e.message, details: e.detail || null, hint: e.hint || null }); }
    }
    if (path.startsWith('/rest/v1/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, { message: 'read only locally' });
      try { return send(200, await table(auth, role, path.slice(9), url)); } catch (e) { return send(status(e.code), { code: e.code, message: e.message }); }
    }
    if (path.startsWith('/functions/v1/')) {
      if (existsSync(FN)) { const m = await import(FN + '?v=' + statSync(FN).mtimeMs); functions = m.default; }
      const name = path.slice(14).split('/')[0], f = functions[name];
      if (!f) return send(404, { error: 'function not available locally' });
      return await f({ req, res, url, path: path.slice(14 + name.length), body, raw, auth, send, rpc, pool, cors });
    }
    if (path === '/__calls') return send(200, calls.slice(-Number(url.searchParams.get('n') || 100)));
    if (path === '/__reload') { sigs.clear(); return send(200, 'ok'); }
    send(404, { message: 'no route' });
  } catch (e) { console.error('api error', path, e.message); try { send(500, { message: e.message }); } catch {} }
});
api.listen(API, '127.0.0.1');

// ---------- realtime (Phoenix) ----------
const wss = new WebSocketServer({ server: api });
const socks = new Set();
wss.on('connection', (ws, req) => {
  const u = new URL(req.url, 'http://x'), v2 = u.searchParams.get('vsn') !== '1.0.0';
  const s = { ws, chans: new Map(), pid: null, uid: null };
  s.push = (join, ref, topic, event, payload) => { if (ws.readyState === 1) ws.send(JSON.stringify(v2 ? [join, ref, topic, event, payload] : { join_ref: join, ref, topic, event, payload })); };
  socks.add(s); ws.on('close', () => socks.delete(s)); ws.on('error', () => {});
  ws.on('message', async (data, binary) => {
    if (binary) return; let m; try { m = JSON.parse(data); } catch { return; }
    const [join, ref, topic, event, payload] = v2 ? m : [m.join_ref, m.ref, m.topic, m.event, m.payload];
    if (event === 'heartbeat') return s.push(null, ref, 'phoenix', 'phx_reply', { status: 'ok', response: {} });
    if (event === 'phx_join') {
      const claims = verify(payload?.access_token); s.uid = claims?.sub || s.uid;
      const subs = (payload?.config?.postgres_changes || []).map((c, i) => ({ id: i + 1000, ...c }));
      s.chans.set(topic, { join, subs, bc: payload?.config?.broadcast || {} });
      s.push(join, ref, topic, 'phx_reply', { status: 'ok', response: { postgres_changes: subs } });
      s.push(join, null, topic, 'presence_state', {});
      if (subs.length) setTimeout(() => s.push(join, null, topic, 'system', { channel: topic.replace('realtime:', ''), extension: 'postgres_changes', message: 'Subscribed to PostgreSQL', status: 'ok' }), 60);
      return;
    }
    if (event === 'phx_leave') { s.chans.delete(topic); return s.push(join, ref, topic, 'phx_reply', { status: 'ok', response: {} }); }
    if (event === 'access_token') { const c = verify(payload?.access_token); if (c) s.uid = c.sub; return; }
    if (event === 'broadcast') for (const o of socks) { const c = o.chans.get(topic); if (c && (o !== s || c.bc.self)) o.push(c.join, null, topic, 'broadcast', payload); }
  });
});
async function pulse() {
  const c = new pg.Client(conn); await c.connect();
  await c.query(`create or replace function public.dev_pulse() returns trigger language plpgsql security definer as $$ begin
      perform pg_notify('dev_pulse', json_build_object('user_id',(select user_id from public.warmth_link_profiles where id=new.pid),'row',to_jsonb(new))::text); return null; end $$;
    drop trigger if exists dev_pulse on public.warmth_friend_pulse;
    create trigger dev_pulse after update on public.warmth_friend_pulse for each row execute function public.dev_pulse();`);
  await c.query('listen dev_pulse');
  c.on('notification', (n) => {
    const { user_id, row } = JSON.parse(n.payload);
    for (const s of socks) if (s.uid === user_id) for (const [topic, ch] of s.chans) for (const sub of ch.subs) if (sub.table === 'warmth_friend_pulse')
      s.push(ch.join, null, topic, 'postgres_changes', { ids: [sub.id], data: { schema: 'public', table: 'warmth_friend_pulse', type: 'UPDATE', commit_timestamp: new Date().toISOString(), columns: Object.keys(row).map((name) => ({ name, type: name === 'rev' ? 'int8' : 'text' })), record: row, old_record: {}, errors: null } });
  });
}
await pulse();
console.log(`WARMTH dev stack: web http://127.0.0.1:${WEB} · api http://127.0.0.1:${API} · db ${DB}`);
