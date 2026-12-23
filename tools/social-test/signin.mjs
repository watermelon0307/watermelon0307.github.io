// 帳號與登入的測試共用：開一個知道密碼的帳號、同一個帳號再登入一次（＝另一台裝置）、加驗證器。直接跟本機的登入服務說話，不開瀏覽器。
import { randomUUID } from 'node:crypto';
import { API } from './kit.mjs';
import { totp } from './totp.mjs';
export { totp };
const headers = { apikey: 'local-public', 'Content-Type': 'application/json' };
const say = async (url, token, body, method, ua) => { const r = await fetch(API + url, { method: method || (body ? 'POST' : 'GET'), headers: { ...headers, ...(ua ? { 'User-Agent': ua } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => null) }; };
/** 登入服務：auth('user', 憑證)、auth('factors', 憑證, {…}) → { status, body } */
export const auth = (path, token, body, method, ua) => say('/auth/v1/' + path, token, body, method, ua);
/** 好友系統的 RPC → { status, body } */
export const link = (token, fn, args = {}) => say('/rest/v1/rpc/warmth_link_' + fn, token, args);
/** 跟 kit.mjs 的 account() 一樣，多了 cred（信箱與密碼） */
export async function person(nick, ua) {
  const cred = { email: randomUUID() + '@example.com', password: randomUUID() }, session = (await auth('signup', null, { ...cred, data: { nick } }, 'POST', ua)).body;
  const call = async (fn, args) => { const r = await say('/rest/v1/rpc/' + fn, session.access_token, args || {}); if (r.status !== 200) throw Object.assign(new Error(fn + ': ' + r.body?.message), { body: r.body }); return r.body; }, rpc = (n, a) => call('warmth_link_' + n, a);
  return { nick, cred, session, call, rpc, me: await rpc('hello', { p_nick: nick }) };
}
/** 同一個帳號在另一台裝置登入；ua＝那台的瀏覽器 */
export const login = async (a, ua) => (await auth('token?grant_type=password', null, a.cred, 'POST', ua)).body;
/** 加一個驗證器並輸入 6 位數 → { id, secret, session（輸入過 6 位數的登入） } */
export async function enrol(token, name) {
  const { body: f } = await auth('factors', token, { factor_type: 'totp', friendly_name: name, issuer: 'WARMTH' }), { body: c } = await auth(`factors/${f.id}/challenge`, token, {}), v = await auth(`factors/${f.id}/verify`, token, { challenge_id: c.id, code: totp(f.totp.secret) });
  if (v.status !== 200) throw new Error(JSON.stringify(v.body)); return { id: f.id, secret: f.totp.secret, session: v.body };
}
/** 這幾個驗證器現在都不會認的 6 位數 */
export const wrong = (...secrets) => { for (let n = 0; ; n++) { const t = String(n).padStart(6, '0'); if (!secrets.some((s) => [-1, 0, 1].some((k) => totp(s, k) === t))) return t; } };
