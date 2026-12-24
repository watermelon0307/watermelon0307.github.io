// 上鎖：離開一段時間就把畫面蓋住，輸入密碼、圖形，或用裝置的指紋臉部才看得到。
// 只擋畫面，資料沒有另外加密（要加密的放密碼箱）。狀態只留在這台裝置：不放進設定，才不會跟著備份或還原點跑到別的地方。
//   localStorage chizu.lock  { on, kind:'pin'|'draw', len, after 分鐘, idle, bio, fails, until }；chizu.seen 最後一次在用的時間
//   IndexedDB kv 'lock'      { pass, rescue }，只有加鹽的雜湊
// 畫面還沒出來前由 shell/boot.js 先標 html[data-locked]，css/shell.css 把鎖以外的東西全部藏起來。
import { signal } from '../../core/lib.mjs';
import { db } from '../../core/db.mjs';
import { ready } from '../../core/store.mjs';
import { stopSpeak } from '../../core/speech.mjs';

const KEY = 'chizu.lock', SEEN = 'chizu.seen', root = globalThis.document?.documentElement;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } };
export const lockCfg = signal(read());
export const locked = signal(!!root && 'locked' in root.dataset);
export const setCfg = (p) => { lockCfg.value = { ...lockCfg.peek(), ...p }; try { localStorage.setItem(KEY, JSON.stringify(lockCfg.peek())); } catch { /* 存不進去就只在這次有效 */ } };
export const AFTER = [[0, '馬上'], [1, '1 分鐘'], [5, '5 分鐘'], [15, '15 分鐘'], [60, '1 小時']];
export const idleMinutes = () => lockCfg.value.after || 5;

// ---------- 雜湊 ----------
const ROUNDS = 210000;
async function digest(text, salt, rounds) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(text), 'PBKDF2', false, ['deriveBits']); return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, k, 256)); }
const seal = async (text) => { const salt = crypto.getRandomValues(new Uint8Array(16)); return { salt, rounds: ROUNDS, hash: await digest(text, salt, ROUNDS) }; };
const fits = async (text, box) => { const h = await digest(text, box.salt, box.rounds); return h.length === box.hash.length && h.reduce((d, x, i) => d | (x ^ box.hash[i]), 0) === 0; };

// ---------- 設定與改密碼 ----------
const SAFE = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';                                    // 拿掉 0 O 1 I L，抄在紙上才不會看錯
const newRescue = () => [...crypto.getRandomValues(new Uint8Array(12))].map((x, i) => (i && i % 4 === 0 ? '-' : '') + SAFE[x % SAFE.length]).join('');
export const cleanRescue = (s) => String(s).toUpperCase().replace(/[^0-9A-Z]/g, '');
// 回傳救援碼；它只在這裡出現一次，之後查不到
export async function setLock({ kind, code }) {
  const rescue = newRescue(); await db.kvSet('lock', { pass: await seal(code), rescue: await seal(cleanRescue(rescue)) });
  setCfg({ on: true, kind, len: code.length, after: lockCfg.peek().after ?? 5, fails: 0, until: 0 }); touch(); return rescue;
}
export async function dropLock() { await db.kvDel('lock'); setCfg({ on: false, bio: null, fails: 0, until: 0 }); open(); }

// ---------- 打開 ----------
const waitFor = (n) => (n < 5 ? 0 : [30, 60, 300, 900][Math.min(n - 5, 3)] * 1000);
export const waitLeft = () => Math.min(900000, Math.max(0, (lockCfg.value.until || 0) - Date.now()));
// way：'pass' 平常的密碼、'rescue' 救援碼。連續錯五次以後要等一下，重新整理也不會重算
export async function check(code, way = 'pass') {
  if (waitLeft()) return { ok: false, wait: waitLeft() };
  const box = (await db.kvGet('lock'))?.[way]; if (!box) return { ok: false, gone: true };
  if (await fits(way === 'rescue' ? cleanRescue(code) : code, box)) { setCfg({ fails: 0, until: 0 }); return { ok: true }; }
  const fails = (lockCfg.peek().fails || 0) + 1, wait = waitFor(fails); setCfg({ fails, until: wait ? Date.now() + wait : 0 }); return { ok: false, fails, wait };
}
let back = null, chan = null;
export function open(tell = true) { if (root) delete root.dataset.locked; locked.value = false; touch(); if (back?.isConnected) back.focus?.({ preventScroll: true }); back = null; if (tell) chan?.postMessage('open'); }
export function lockNow(tell) {
  if (!lockCfg.peek().on || locked.peek()) return false;
  try { localStorage.setItem(SEEN, '0'); } catch { /* 空間滿了 */ }                      // 不清掉的話，重新整理會被當成「剛剛還在用」而直接打開
  back = document.activeElement; root.dataset.locked = ''; locked.value = true; back?.blur?.(); stopSpeak(); try { globalThis.documentPictureInPicture?.window?.close(); } catch { /* 沒有開著的浮窗 */ } if (tell) chan?.postMessage('lock'); return true;
}

// ---------- 指紋或臉部（裝置自己驗證，芝芝只知道有沒有通過） ----------
const bytes = (n) => crypto.getRandomValues(new Uint8Array(n)), b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))), un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const canBio = async () => { try { return !!(await globalThis.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable?.()); } catch { return false; } };
export async function addBio() {
  const c = await navigator.credentials.create({ publicKey: { challenge: bytes(32), rp: { name: '芝芝' }, user: { id: bytes(16), name: '芝芝', displayName: '芝芝的鎖' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000, attestation: 'none' } });
  setCfg({ bio: b64(c.rawId) });
}
export async function byBio() {
  const c = await navigator.credentials.get({ publicKey: { challenge: bytes(32), allowCredentials: [{ type: 'public-key', id: un64(lockCfg.peek().bio), transports: ['internal'] }], userVerification: 'required', timeout: 60000 } });
  if (!(new Uint8Array(c.response.authenticatorData)[32] & 4)) throw new Error('裝置沒有確認是你');
  setCfg({ fails: 0, until: 0 }); return true;
}

// ---------- 什麼時候鎖 ----------
const seen = () => +(localStorage.getItem(SEEN) || 0);
function touch() { try { if (!locked.peek() && lockCfg.peek().on) localStorage.setItem(SEEN, String(Date.now())); } catch { /* 空間滿了 */ } }
const away = () => Date.now() - seen() >= (lockCfg.peek().after || 0) * 60000;
export const lockKeys = { fn: null };                                               // 鎖的畫面登記：按鍵要怎麼處理
// 鎖著時按鍵不能傳到底下：快捷鍵、搜尋列、編輯器都不會收到
function guard(e) {
  if (!locked.peek()) return; e.stopImmediatePropagation(); const typing = e.target.closest?.('.lk input, .lk textarea');
  if (e.type === 'keydown' && !typing) lockKeys.fn?.(e); else if (e.type !== 'keydown' && !e.target.closest?.('.lk')) e.preventDefault();
}
let started = false;
export function startLock() {
  // 沒有畫面的地方（測試在 Node 載入模組、看一句話會選到哪個工具）沒有東西要鎖；不擋的話整個設定模組在那裡載不進來，它的工具也跟著不見
  if (started || typeof window === 'undefined') return; started = true;
  // 頻道跟著資料庫走：同時開著兩個帳號時，一邊打開不能連另一邊也打開。要等 store 開好，第一次打開時這個名字才剛寫進去
  if (typeof BroadcastChannel === 'function') ready.then(() => db.kvGet('channel')).catch(() => '').then((key) => { chan = new BroadcastChannel('chizu-lock:' + (key || '')); chan.onmessage = (e) => { if (e.data === 'lock') lockNow(); else if (e.data === 'open' && locked.peek()) open(false); else if (e.data === 'cfg') lockCfg.value = read(); else if (e.data === 'wipe') location.reload(); }; });
  for (const t of ['keydown', 'keypress', 'keyup', 'paste', 'beforeinput']) window.addEventListener(t, guard, true);
  // 資料庫被清掉、雜湊不見了：那就沒有東西可以比對，照實解開，不要把人永遠關在外面
  if (lockCfg.peek().on) db.kvGet('lock').then((k) => { if (!k?.pass) { setCfg({ on: false, bio: null }); open(); } }, () => {});
  let last = Date.now(), timer = 0; for (const t of ['pointerdown', 'keydown', 'wheel', 'touchmove']) window.addEventListener(t, () => { last = Date.now(); }, { capture: true, passive: true });
  const later = () => { clearTimeout(timer); if (!lockCfg.peek().on || locked.peek()) return; timer = setTimeout(() => { if (document.hidden) { if (away()) lockNow(); else later(); } }, Math.max(1000, (lockCfg.peek().after || 0) * 60000 - (Date.now() - seen()) + 300)); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { touch(); if (!lockCfg.peek().after) lockNow(); else later(); } else { clearTimeout(timer); if (lockCfg.peek().on && away()) lockNow(); last = Date.now(); } });
  window.addEventListener('pagehide', touch); touch();
  setInterval(() => { const c = lockCfg.peek(); if (!c.on || locked.peek() || document.hidden) return; if (c.idle && Date.now() - last >= (c.after || 5) * 60000) lockNow(); else touch(); }, 20000);
}
export const tellTabs = (what) => chan?.postMessage(what);
