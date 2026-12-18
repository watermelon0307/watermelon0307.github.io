// 傳話遊戲聯機的本機測試伺服器：PostgREST 的替身，只為了在自己的機器上用真的 PostgreSQL 跑 tools/link-test/party.e2e.mjs。
// POST /rest/v1/rpc/<函式>，Authorization: Bearer <測試帳號的 uuid>（沒有真的 JWT，所以只綁 127.0.0.1，不要拿去對外）。
// 用法：PGHOST=<本機 socket 目錄> PGUSER=postgres NODE_PATH=<裝了 pg 的 node_modules> node tools/link-test/party-shim.mjs [port] [--fresh]
//   pg 套件不放進 repo：在暫存資料夾 npm i pg，再用 NODE_PATH 指過去。
//   --fresh：重建資料庫（預設 warmth_party_e2e，SHIM_DB 可改），套用 stub-auth 和整套聯機遷移（含好友、傳話遊戲）。
// 管理用（只給測試腳本）：POST /__admin/sql { sql, params }、/__admin/users { users:[{id,name,minor}] }、/__admin/stats、/__admin/reset-errs
import http from 'node:http';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { readdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const pg = require('pg');
const run = promisify(execFile);
const REPO = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const port = Number(process.argv[2]) || 8790;
const DB = process.env.SHIM_DB || 'warmth_party_e2e';
if (!/^[a-z_][a-z0-9_]{0,40}$/.test(DB)) throw new Error('SHIM_DB 只能用小寫英數和底線');
const fresh = process.argv.includes('--fresh');

async function psql(args, database) {
  return run('psql', ['-X', '-v', 'ON_ERROR_STOP=1', '-qAt', '-d', database, ...args], { timeout: 60000, maxBuffer: 2 ** 26 });
}
if (fresh) {
  await psql(['-c', `drop database if exists ${DB} with (force)`], 'postgres');
  await psql(['-c', `create database ${DB} encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0`], 'postgres');
  // 整套聯機遷移照編號套用（和正式環境同一個順序）
  const chain = readdirSync(REPO + '/supabase/migrations').filter(f => /^\d+_warmth_(link|friends)(_[a-z_]+)?\.sql$/.test(f)).sort();
  const files = [REPO + '/tools/link-test/stub-auth.sql', ...chain.map(f => REPO + '/supabase/migrations/' + f)];
  for (const f of files) await psql(['-f', f], DB);
  await psql(['-c', 'create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb not null default \'{}\')'], DB);
  console.log('fresh database', DB);
}
const pool = new pg.Pool({ host: process.env.PGHOST, user: process.env.PGUSER || 'postgres', database: DB, max: 12 });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sigCache = new Map();
async function sigOf(fn) {
  if (sigCache.has(fn)) return sigCache.get(fn);
  const { rows } = await pool.query(`select p.proargnames as names, (select array_agg(format_type(t, null) order by i) from unnest(p.proargtypes) with ordinality u(t, i)) as types
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1`, [fn]);
  const list = rows.map(r => ({ names: r.names || [], types: r.types || [] }));
  sigCache.set(fn, list);
  return list;
}
let calls = 0, slow = 0;
const log = [], errs = [];
function send(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, prefer, x-client-info', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS' });
  res.end(body == null ? '' : typeof body === 'string' ? body : JSON.stringify(body));
}
async function rpc(fn, args, uid) {
  const sigs = await sigOf(fn);
  const keys = Object.keys(args || {});
  const sig = sigs.find(s => keys.every(k => s.names.includes(k)));
  if (!sig) return { code: 404, body: { code: 'PGRST202', message: 'Could not find the function public.' + fn } };
  const parts = [], vals = [];
  keys.forEach(k => {
    const i = sig.names.indexOf(k), t = sig.types[i];
    let v = args[k];
    if (v != null && (t === 'jsonb' || t === 'json')) v = JSON.stringify(v);
    vals.push(v);
    parts.push(`${k} => $${vals.length}::${t}`);
  });
  const c = await pool.connect();
  const t0 = Date.now();
  try {
    await c.query('begin');
    await c.query('set local role authenticated');
    await c.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid]);
    const r = await c.query(`select to_jsonb(public.${fn}(${parts.join(', ')})) as result`, vals);
    await c.query('commit');
    return { code: 200, body: r.rows[0].result == null ? 'null' : JSON.stringify(r.rows[0].result) };
  } catch (e) {
    try { await c.query('rollback'); } catch { /* 略過 */ }
    return { code: 400, body: { code: e.code || 'P0001', message: e.message, details: e.detail || null, hint: e.hint || null } };
  } finally {
    c.release();
    const ms = Date.now() - t0; if (ms > 300) slow++;
  }
}
const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') { send(res, 204, null); return; }
  let raw = '';
  req.on('data', d => { raw += d; if (raw.length > 4e6) req.destroy(); });
  req.on('end', async () => {
    try {
      const url = new URL(req.url, 'http://x');
      const body = raw ? JSON.parse(raw) : {};
      if (url.pathname === '/__admin/sql') {
        const r = await pool.query(body.sql, body.params || []);
        send(res, 200, { rows: r.rows }); return;
      }
      if (url.pathname === '/__admin/users') {
        for (const u of body.users || []) {
          await pool.query('insert into auth.users(id, email) values ($1, $2) on conflict do nothing', [u.id, (u.name || 'u') + '@example.invalid']);
          if (u.minor) await pool.query(`insert into public.warmth_caps(user_id, caps) values ($1, '{"minor":true}') on conflict (user_id) do update set caps = excluded.caps`, [u.id]);
        }
        send(res, 200, { ok: true }); return;
      }
      if (url.pathname === '/__admin/stats') { send(res, 200, { calls, slow, log: log.slice(-200), errs }); return; }
      if (url.pathname === '/__admin/reset-errs') { errs.length = 0; send(res, 200, { ok: true }); return; }
      const m = /^\/rest\/v1\/rpc\/([a-z0-9_]+)$/.exec(url.pathname);
      if (!m || req.method !== 'POST') { send(res, 404, { code: 'PGRST202', message: 'not found' }); return; }
      const tok = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      if (!UUID.test(tok)) { send(res, 401, { code: 'PGRST301', message: 'JWT expired' }); return; }
      calls++;
      const r = await rpc(m[1], body, tok);
      log.push({ t: Date.now(), fn: m[1], uid: tok.slice(0, 8), code: r.code, err: r.code !== 200 ? (r.body && r.body.message) : undefined });
      if (r.code !== 200) errs.push({ t: Date.now(), fn: m[1], uid: tok.slice(0, 8), code: r.code, err: r.body && r.body.message, args: JSON.stringify(body).slice(0, 300) });
      if (log.length > 2000) log.splice(0, 1000);
      send(res, r.code, r.body);
    } catch (e) {
      send(res, 500, { code: 'XX000', message: String(e && e.message) });
    }
  });
});
server.listen(port, '127.0.0.1', () => console.log('shim on', port, 'db', DB));
