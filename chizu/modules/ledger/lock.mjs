// 收支的鎖：密碼或這台裝置的 Face ID／指紋。只擋住畫面和工具，資料本身沒有加密；密碼算過才存，只留在這台裝置，不同步也不匯出。
import { signal } from '../../core/lib.mjs';
import { db } from '../../core/db.mjs';
import { b64, unb64 } from '../sync/pack.mjs';

const K = 'ledger.lock', enc = new TextEncoder(), rnd = (n) => crypto.getRandomValues(new Uint8Array(n));
/** on 有沒有設鎖｜open 現在開著｜bio 能不能用 Face ID｜after 離開幾分鐘後再鎖 */
const HINT = 'cz.ledger.lock', hint = (() => { try { return localStorage.getItem(HINT) === '1'; } catch { return false; } })();   // 還沒從資料庫讀到之前先照這個，不會閃一下
export const lock = signal({ on: hint, open: !hint, bio: false, after: 1 });
export const shut = () => lock.value.on && !lock.value.open;
let box = null, left = 0; const booksOpen = signal(new Set());
const sync = (open) => { try { box ? localStorage.setItem(HINT, '1') : localStorage.removeItem(HINT); } catch { /* 沒有也只是晚一點鎖 */ } lock.value = { on: !!box, open: !box || open, bio: !!box?.bio, after: box?.after ?? 1 }; if (box && !open) booksOpen.value = new Set(); };
const write = async (v, open = true) => { box = v; if (v) await db.kvSet(K, v); else await db.kvDel(K); sync(open); };
const hash = async (pin, salt, iter) => b64(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']), 256)));

/** 開機時讀一次；有設鎖就從鎖著開始 */
export const ready = (async () => { try { box = (await db.kvGet(K)) || null; } catch { box = null; } sync(false); document.addEventListener('visibilitychange', () => { if (!box) return; if (document.hidden) left = Date.now(); else if (left && Date.now() - left >= (box.after ?? 1) * 6e4) sync(false); }); })();

export const weak = (v) => (!/^\d{4,8}$/.test(v) ? '要 4 到 8 個數字' : /^(\d)\1+$/.test(v) || '01234567890'.includes(v) || '09876543210'.includes(v) ? '太好猜了，換一個' : '');
export async function setPin(pin) { const w = weak(pin); if (w) throw new Error(w); const salt = rnd(16), iter = 300000; await write({ ...box, salt: b64(salt), iter, hash: await hash(pin, salt, iter), bad: 0, wait: 0 }); }
/** 錯五次要等，越錯越久。對了回 true */
export async function tryPin(pin) {
  if (!box) return true; const now = Date.now(); if (box.wait > now) throw new Error(`等 ${Math.ceil((box.wait - now) / 1000)} 秒再試`);
  if ((await hash(pin, unb64(box.salt), box.iter)) === box.hash) { await write({ ...box, bad: 0, wait: 0 }); return true; }
  const bad = (box.bad || 0) + 1, wait = bad >= 5 ? now + Math.min(300, 30 * 2 ** (bad - 5)) * 1000 : 0; box = { ...box, bad, wait }; await db.kvSet(K, box); return false;
}
export const close = () => box && sync(false);
export const drop = () => write(null);
export const setAfter = (after) => write({ ...box, after });

// ── Face ID／指紋 ── 交給系統驗證，芝芝只知道過了沒有
export async function canBio() { try { const P = window.PublicKeyCredential; return !!P && window.isSecureContext && !!(await P.isUserVerifyingPlatformAuthenticatorAvailable?.()); } catch { return false; } }
export async function addBio() { const c = await navigator.credentials.create({ publicKey: { rp: { name: '芝芝' }, user: { id: rnd(16), name: 'chizu-ledger', displayName: '芝芝收支' }, challenge: rnd(32), pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000, attestation: 'none' } }); if (!c) throw new Error('沒有設定成功'); await write({ ...box, bio: b64(new Uint8Array(c.rawId)) }); }
export const dropBio = () => { const { bio, ...x } = box; return write(x); };
export async function tryBio() { if (!box?.bio) return false; const a = await navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: 'public-key', id: unb64(box.bio) }], userVerification: 'required', timeout: 60000 } }), d = new Uint8Array(a?.response?.authenticatorData || 0), ok = d.length > 32 && (d[32] & 0x05) === 0x05; if (ok) await write({ ...box, bad: 0, wait: 0 }); return ok; }

// ── 單獨鎖一本共同帳本 ── 收支開著，那一本還是要再解一次
export const bookShut = (b) => !!b?.guard && lock.value.on && !booksOpen.value.has(b.id);
export const openBookLock = (id) => { booksOpen.value = new Set([...booksOpen.value, id]); };
