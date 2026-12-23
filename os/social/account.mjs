// 帳號那一邊的事：登入元件（yowen-supabase.js）、account 函式（註銷）。帳號安全、匯出、註銷三頁共用。
import { me } from './net.mjs';
const top = () => { try { return window.top.YowenID ? window.top : window; } catch { return window; } };
const oops = (code, message) => Object.assign(new Error(message), { code });
/** 使用者自己取消的不用提示 */
const quiet = (e) => { if (e?.kind === 'cancel') e.code = 'CANCEL'; throw e; };

export const ID = () => top().YowenID;
/** 登入元件；舊版快取還沒有新功能時丟 MISSING */
export async function auth(need) {
  const p = await ID()?.provider?.(); if (!p || (need && !p[need])) throw oops('MISSING', '這個版本還沒有這個功能'); return p;
}
/** const l = await call((p) => p.passkey.list(), 'passkey') */
export const call = (fn, need) => auth(need).then(fn).catch(quiet);

/** 呼叫 account 函式。錯誤的 .code 是函式給的（reauth、second、creator_balance、not_ready…） */
export async function account(path, body) {
  const base = String(top().YOWEN_AUTH_CONFIG?.supabaseUrl || '').replace(/\/+$/, ''), key = top().YOWEN_AUTH_CONFIG?.supabasePublishableKey || top().YOWEN_AUTH_CONFIG?.supabaseAnonKey || '', token = await ID()?.accessToken?.();
  if (!base || !token) throw oops('AUTH', '請先登入');
  let r, j; const t = AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined;
  try { r = await fetch(base + '/functions/v1/account' + path, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + token, apikey: key, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: t }); j = await r.json().catch(() => null); } catch { throw oops('NET', ''); }
  if (r.ok && j?.ok) return j;
  throw oops(j?.error === 'not_ready' || r.status === 404 ? 'MISSING' : j?.error === 'auth' ? 'AUTH' : j?.error || 'server', j?.message || '沒有成功，請稍後再試');
}

/** 帳號那一組的資料庫函式（warmth_account_…） */
export async function ask(name) {
  const c = top().YOWEN_AUTH_CONFIG || {}, token = await ID()?.accessToken?.(); if (!c.supabaseUrl || !token) throw oops('AUTH', '請先登入');
  let r, j; try { r = await fetch(c.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/rpc/warmth_account_' + name, { method: 'POST', headers: { Authorization: 'Bearer ' + token, apikey: c.supabasePublishableKey || c.supabaseAnonKey || '', 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout?.(30000) }); j = await r.json().catch(() => null); } catch { throw oops('NET', '連不上，請檢查網路'); }
  if (r.ok) return j; throw oops(r.status === 404 ? 'MISSING' : r.status === 401 ? 'AUTH' : 'server', '沒有成功，請稍後再試');
}

// ---------- 這台是什麼裝置 ----------
/** User-Agent → { name:'iPhone', app:'Safari', icon } */
export function device(ua = '') {
  const at = (re, v) => (re.test(ua) ? v : null);
  const pad = /iPad/.test(ua) || (/Macintosh/.test(ua) && /Mobile\//.test(ua)), phone = /iPhone|Android.*Mobile/.test(ua);
  const name = pad ? 'iPad' : at(/iPhone/, 'iPhone') || at(/Android.*Mobile/, 'Android 手機') || at(/Android/, 'Android 平板') || at(/Windows/, 'Windows') || at(/Macintosh/, 'Mac') || at(/CrOS/, 'Chromebook') || at(/Linux/, 'Linux') || '未知裝置';
  const app = at(/; wv\)|Capacitor/, 'App') || at(/Edg(e|A|iOS)?\//, 'Edge') || at(/OPR\/|Opera/, 'Opera') || at(/SamsungBrowser/, 'Samsung 瀏覽器') || at(/MicroMessenger/, '微信') || at(/Firefox|FxiOS/, 'Firefox') || at(/CriOS|Chrome\//, 'Chrome') || at(/Safari\//, 'Safari') || '';
  return { name, app, icon: phone ? 'smartphone' : pad || /Android/.test(ua) ? 'tablet' : 'laptop' };
}
export const inApp = () => !!top().Capacitor?.isNativePlatform?.();

// ---------- 註銷中 ----------
/** 正在等 10 天：{ asked, due }；沒有、伺服器還沒更新都是 null */
export const closing = async () => { try { return (await account('/closing')).closing; } catch (e) { if (e.code === 'MISSING') return null; throw e; } };
export const day = (t) => { const d = new Date(t); return d.getMonth() + 1 + ' 月 ' + d.getDate() + ' 日'; };
export const leftDays = (t) => Math.max(0, Math.ceil((new Date(t) - Date.now()) / 864e5));
export const mine = () => me() || {};
