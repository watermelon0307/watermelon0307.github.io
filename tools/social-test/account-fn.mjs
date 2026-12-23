// 本機跑真的 account 函式（supabase/functions/account）：登入、資料庫、儲存空間都接到這台的假 Supabase。
import { makeHandler } from '../../supabase/functions/account/index.ts';
import { factors } from './auth2.mjs';
const env = { SUPABASE_URL: 'http://local', SUPABASE_ANON_KEY: 'local-public', SUPABASE_SERVICE_ROLE_KEY: 'local-service', WARMTH_ORIGINS: process.env.LOCAL_WEB_URL || '' };
const claims = (h) => { try { return JSON.parse(Buffer.from(String(h || '').split('.')[1], 'base64url')); } catch { return null; } };
let handler = null, ctx = null;
const out = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
async function fx(url, init = {}) {
  const path = url.replace('http://local', ''), { pool, rpc } = ctx, body = init.body ? JSON.parse(init.body) : {};
  if (path === '/auth/v1/user') { const c = claims(init.headers.Authorization), u = (await pool.query('select * from auth.users where id=$1', [c?.sub])).rows[0]; return u ? out(200, { id: u.id, email: u.email, phone: u.phone, factors: await factors(pool, u.id) }) : out(403, { error_code: 'user_not_found' }); }
  const adm = /^\/auth\/v1\/admin\/users\/([0-9a-f-]{36})$/.exec(path);
  if (adm && init.method === 'DELETE') { await pool.query('delete from auth.users where id=$1', [adm[1]]); return out(200, {}); }
  if (adm) { const u = (await pool.query('select id,email,phone from auth.users where id=$1', [adm[1]])).rows[0]; return u ? out(200, u) : out(404, {}); }
  if (path.startsWith('/storage/v1/')) return out(200, []);
  try { return out(200, await rpc({ role: 'service_role' }, 'service_role', path.replace('/rest/v1/rpc/', ''), body)); } catch (e) { return out(e.code === 'PGRST202' || e.code === '42883' ? 404 : 400, { code: e.code, message: e.message }); }
}
export async function account(c) {
  ctx = c; handler ||= makeHandler({ get: (k) => env[k] }, fx);
  const { req, res, raw, url, cors } = c, r = await handler(new Request('http://local' + url.pathname + url.search, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) || !raw.length ? undefined : raw }));
  res.writeHead(r.status, { ...cors, 'Content-Type': 'application/json; charset=utf-8' }); res.end(Buffer.from(await r.arrayBuffer()));
}
