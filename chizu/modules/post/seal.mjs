// 封信與拆信。內容用一把隨機的 AES-GCM 鑰匙加密；鑰匙再用「信的編號＋送達時間（＋通關密語）」推出來的鎖包起來，跟著信一起存。
// 這樣做的取捨：信不會因為換手機、還原備份就永遠打不開；擋得住偷看、搜尋和芝芝，擋不住懂程式的人刻意拆解。加了通關密語的，沒有那句話就真的解不開。
import { fromB64, toB64 } from './b64.mjs';

export const ROUNDS = 200000;
const enc = new TextEncoder(), dec = new TextDecoder(), rnd = (n) => crypto.getRandomValues(new Uint8Array(n));
export const lockText = ({ id, openAt, pass = '' }) => `chizu-letter|${id}|${openAt}|${pass.trim()}`;
async function lockOf(who, salt, rounds, use) {
  const base = await crypto.subtle.importKey('raw', enc.encode(lockText(who)), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, base, { name: 'AES-GCM', length: 256 }, false, use);
}
const tag = (who) => enc.encode(`${who.id}|${who.openAt}`);                         // 改了送達日期，整封就打不開
/** payload 是任何可以變成 JSON 的內容；who＝{ id, openAt, pass? } → 可以放心存起來的 sealed */
export async function seal(payload, who) {
  const raw = rnd(32), key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']), salt = rnd(16), iv = rnd(12), kiv = rnd(12), aad = tag(who);
  const box = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, enc.encode(JSON.stringify(payload)));
  const kbox = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: kiv, additionalData: aad }, await lockOf(who, salt, ROUNDS, ['encrypt']), raw);
  return { v: 1, rounds: ROUNDS, salt: toB64(salt), iv: toB64(iv), box: toB64(box), kiv: toB64(kiv), kbox: toB64(kbox), pass: !!who.pass?.trim() };
}
/** 還沒到時間、密語不對都會丟出白話的錯誤 */
export async function unseal(sealed, who, now = Date.now()) {
  if (now < Date.parse(who.openAt)) throw Object.assign(new Error('還沒到打開的日子'), { code: 'early' });
  const aad = tag(who), lock = await lockOf(who, fromB64(sealed.salt), sealed.rounds, ['decrypt']); let raw;
  try { raw = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(sealed.kiv), additionalData: aad }, lock, fromB64(sealed.kbox)); } catch { throw Object.assign(new Error(sealed.pass ? '通關密語不對' : '這封信的內容被改過，打不開了'), { code: sealed.pass ? 'pass' : 'broken' }); }
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(sealed.iv), additionalData: aad }, key, fromB64(sealed.box))));
}
// 有網路時跟網站對一下時間，免得把裝置的日期往後調就能偷看；連不上就用裝置的時間
export async function trueNow() {
  const mine = Date.now(); if (typeof navigator !== 'undefined' && navigator.onLine === false) return mine;
  try {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 2500), r = await fetch(new URL('../../manifest.webmanifest', import.meta.url), { method: 'HEAD', cache: 'no-store', signal: stop.signal }); clearTimeout(t);
    const site = Date.parse(r.headers.get('date')) + (+r.headers.get('age') || 0) * 1000; return site > 1.7e12 && mine - site > 15 * 60000 ? site : mine;   // 差一刻鐘以內當成一般的誤差
  } catch { return mine; }
}
