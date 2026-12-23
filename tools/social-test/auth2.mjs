// 假 Supabase Auth 的第二部分：信箱驗證碼（永遠是 123456）、兩步驟驗證（真的 TOTP）、通行密鑰（用瀏覽器的虛擬驗證器，不驗簽章）。
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
const A32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const b32 = (buf) => { let bits = '', out = ''; for (const x of buf) bits += x.toString(2).padStart(8, '0'); for (let i = 0; i + 5 <= bits.length; i += 5) out += A32[parseInt(bits.slice(i, i + 5), 2)]; return out; };
/** 目前的 6 位數；off＝往前往後幾個 30 秒 */
export function totp(secret, off = 0) {
  let bits = ''; for (const c of secret) bits += A32.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from((bits.match(/.{8}/g) || []).map((x) => parseInt(x, 2))), t = Buffer.alloc(8); t.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + off));
  const h = createHmac('sha1', key).update(t).digest(), o = h[19] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}
const no = (send, status, error_code, msg) => (send(status, { code: status, error_code, msg }), true);
const challenges = new Map();
export async function open({ op, req, body, send, pool, url, newSession, ua }) {
  const by = (c, v) => pool.query(`select * from auth.users where ${c}=$1`, [v]).then((r) => r.rows[0]);
  if (op === 'otp' || op === 'recover' || op === 'resend') {
    const u = body.phone ? await by('phone', String(body.phone).replace(/^\+/, '')) : await by('email', String(body.email).toLowerCase());
    if (!u && op === 'otp' && body.create_user === false) return no(send, 422, 'otp_disabled', 'Signups not allowed for otp');
    if (!u && op === 'otp') await pool.query('insert into auth.users(email,raw_user_meta_data) values($1,$2)', [String(body.email).toLowerCase(), '{}']);
    return send(200, {}), true;
  }
  if (op === 'verify' && req.method === 'POST') {
    const u = body.phone ? await by('phone', String(body.phone).replace(/^\+/, '')) : await by('email', String(body.email || '').toLowerCase());
    if (!u || body.token !== '123456') return no(send, 403, 'otp_expired', 'Token has expired or is invalid');
    return send(200, await newSession(u, ua, body.type === 'recovery' ? 'recovery' : 'otp')), true;
  }
  if (op === 'passkeys/authentication/options') {
    const id = randomUUID(); challenges.set(id, 1);
    return send(200, { challenge_id: id, options: { challenge: randomBytes(32).toString('base64url'), timeout: 60000, rpId: 'localhost', allowCredentials: [], userVerification: 'preferred' }, expires_at: Math.floor(Date.now() / 1000) + 300 }), true;
  }
  if (op === 'passkeys/authentication/verify') {
    if (!challenges.delete(body.challenge_id)) return no(send, 400, 'webauthn_challenge_not_found', 'Challenge not found');
    const { rows: [k] } = await pool.query('update auth.webauthn_credentials set last_used_at=now() where credential_id=$1 returning user_id', [body.credential?.id]);
    if (!k) return no(send, 400, 'webauthn_verification_failed', 'Credential verification failed');
    return send(200, await newSession(await by('id', k.user_id), ua, 'passkey')), true;
  }
  return false;
}
export async function mine({ op, req, body, send, pool, auth, tokens }) {
  const u = (await pool.query('select * from auth.users where id=$1', [auth.sub])).rows[0], q = (s, v) => pool.query(s, v).then((r) => r.rows);
  const has = (await q("select 1 from auth.mfa_factors where user_id=$1 and status='verified'", [u.id])).length > 0, low = has && auth.aal !== 'aal2';
  const aal = () => no(send, 403, 'insufficient_aal', 'AAL2 required');
  if (op === 'reauthenticate') return send(200, {}), true;
  if (op === 'factors' && req.method === 'POST') {
    if (low) return aal();
    if ((await q('select 1 from auth.mfa_factors where user_id=$1 and friendly_name=$2', [u.id, body.friendly_name || ''])).length) return no(send, 422, 'mfa_factor_name_conflict', 'A factor with that name already exists');
    const secret = b32(randomBytes(20)), [f] = await q("insert into auth.mfa_factors(user_id,friendly_name,factor_type,status,secret) values($1,$2,'totp','unverified',$3) returning id", [u.id, body.friendly_name || '', secret]);
    return send(200, { id: f.id, type: 'totp', friendly_name: body.friendly_name, totp: { qr_code: '<svg xmlns="http://www.w3.org/2000/svg"/>', secret, uri: `otpauth://totp/${encodeURIComponent((body.issuer || 'x') + ':' + u.email)}?algorithm=SHA1&digits=6&issuer=${encodeURIComponent(body.issuer || 'x')}&period=30&secret=${secret}` } }), true;
  }
  const f = /^factors\/([0-9a-f-]{36})(\/challenge|\/verify)?$/.exec(op);
  if (f) {
    const [row] = await q('select * from auth.mfa_factors where id=$1 and user_id=$2', [f[1], u.id]);
    if (!row) return no(send, 404, 'mfa_factor_not_found', 'Factor not found');
    if (f[2] === '/challenge') return send(200, { id: randomUUID(), type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 300 }), true;
    if (f[2] === '/verify') {
      if (![-1, 0, 1].some((o) => totp(row.secret, o) === String(body.code))) return no(send, 422, 'mfa_verification_failed', 'Invalid TOTP code entered');
      await pool.query("update auth.mfa_factors set status='verified' where id=$1", [row.id]);
      await pool.query("update auth.sessions set aal='aal2',factor_id=$2,updated_at=now() where id=$1", [auth.session_id, row.id]);
      await pool.query("delete from auth.sessions where user_id=$1 and coalesce(aal,'aal1')='aal1'", [u.id]);   // 跟正式的一樣：其他只過第一步的登入會被登出
      return send(200, await tokens(u, auth.session_id)), true;
    }
    if (req.method === 'DELETE') {
      if (row.status === 'verified' && auth.aal !== 'aal2') return aal();
      await pool.query('delete from auth.mfa_factors where id=$1', [row.id]); if (row.status === 'verified') await pool.query("update auth.sessions set aal='aal1',factor_id=null where factor_id=$1", [row.id]);
      return send(200, { id: row.id }), true;
    }
  }
  if (op === 'passkeys' && req.method === 'GET') return send(200, await q('select id,friendly_name,created_at,last_used_at from auth.webauthn_credentials where user_id=$1 order by created_at', [u.id])), true;
  if (op === 'passkeys/registration/options') {
    if (process.env.NO_PASSKEY || low) return low ? aal() : no(send, 404, 'passkey_disabled', 'Passkey authentication is disabled');
    const id = randomUUID(); challenges.set(id, 1);
    return send(200, { challenge_id: id, options: { challenge: randomBytes(32).toString('base64url'), rp: { id: 'localhost', name: 'WARMTH' }, user: { id: Buffer.from(u.id).toString('base64url'), name: u.email, displayName: u.email }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], timeout: 60000, excludeCredentials: [], authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' }, attestation: 'none' }, expires_at: 0 }), true;
  }
  if (op === 'passkeys/registration/verify') {
    if (!challenges.delete(body.challenge_id)) return no(send, 400, 'webauthn_challenge_not_found', 'Challenge not found');
    const [k] = await q('insert into auth.webauthn_credentials(user_id,credential_id,friendly_name) values($1,$2,$3) returning id,friendly_name,created_at', [u.id, body.credential.id, '']); return send(200, k), true;
  }
  const k = /^passkeys\/([0-9a-f-]{36})$/.exec(op);
  if (k) {
    if (low) return aal();
    if (req.method === 'DELETE') await pool.query('delete from auth.webauthn_credentials where id=$1 and user_id=$2', [k[1], u.id]);
    else await pool.query('update auth.webauthn_credentials set friendly_name=$3 where id=$1 and user_id=$2', [k[1], u.id, body.friendly_name]);
    return send(200, { id: k[1], friendly_name: body?.friendly_name, created_at: new Date().toISOString() }), true;
  }
  return false;
}
export const factors = (pool, uid) => pool.query('select id,friendly_name,factor_type,status,created_at,updated_at from auth.mfa_factors where user_id=$1 order by created_at', [uid]).then((r) => r.rows, () => []);
