// 餘溫帳號與外殼：芝芝是獨立的 App，但和《餘溫》共用登入、虹幣與官方 AI。
// 沒登入也能完整使用本機功能；登入只影響官方 AI 與虹幣。
import { signal } from './lib.mjs';
import { loadScript } from './ui/hooks.mjs';

const ROOT = new URL('../../', import.meta.url);                                   // 網站根目錄（餘溫主程式）
const KEY = 'yowen_supabase_auth_v1';
let cfg = null, provider = null;

// 在餘溫的主畫面裡打開時，往上找外殼（可能隔一層 iframe）；直接打開 /chizu/ 時是 null
export function shell() { try { for (let w = window; w !== w.parent; w = w.parent) if (w.parent.WarmthOS) return w.parent; } catch { /* 跨網域嵌入 */ } return null; }
export const inShell = () => !!shell();
// 收起芝芝、回到餘溫。外殼按返回時會先問 handleBack，這裡說好「這次是真的要走」
let bye = 0;
export const leaving = () => Date.now() - bye < 900;
export function leave() { const up = shell(); if (!up) return; bye = Date.now(); up.WarmthOS.back(); }

function stored() { try { const r = JSON.parse(localStorage.getItem(KEY) || 'null'), s = r?.currentSession || r; return s?.access_token ? s : null; } catch { return null; } }
const view = (s) => ({ signedIn: !!s, id: s?.user?.id || '', name: s?.user?.user_metadata?.name || s?.user?.user_metadata?.full_name || s?.user?.email?.split('@')[0] || '' });
export const me = signal(view(stored()));
const sync = () => { const n = view(stored()); if (n.id !== me.peek().id || n.signedIn !== me.peek().signedIn) me.value = n; };
if (typeof addEventListener === 'function') { addEventListener('storage', (e) => { if (e.key === KEY || !e.key) sync(); }); addEventListener('focus', sync); }

export async function config() { if (!cfg) { if (!window.YOWEN_AUTH_CONFIG) await loadScript(new URL('yowen-auth-config.js', ROOT).href); const c = window.YOWEN_AUTH_CONFIG || {}; cfg = { url: String(c.supabaseUrl || '').replace(/\/+$/, ''), key: String(c.supabasePublishableKey || c.supabaseAnonKey || '') }; cfg.ai = cfg.url ? cfg.url + '/functions/v1/llm' : ''; } return cfg; }
const expired = (t) => { try { const p = JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); return p.exp * 1000 < Date.now() + 60000; } catch { return true; } };
// 拿登入憑證；快過期就先換新的。沒登入回空字串
export async function token({ fresh } = {}) {
  const s = stored(); if (!s) { sync(); return ''; }
  if (!fresh && !expired(s.access_token)) return s.access_token;
  const up = shell(); if (up?.YowenID?.provider) { try { const p = await up.YowenID.provider(), r = await p.refreshSessionResult(); if (r?.token) return r.token; } catch { /* 改用自己換 */ } }
  await config(); if (!window.YowenSupabaseAuth) await loadScript(new URL('yowen-supabase.js', ROOT).href);
  provider ||= window.YowenSupabaseAuth?.create?.(); const r = await provider?.refreshSessionResult?.(); sync(); return r?.token || '';
}
export async function api(path, init = {}) {
  const c = await config(); if (!c.ai) throw new Error('官方服務沒有設定');
  const send = async (fresh) => { const t = await token({ fresh }); if (!t) { const e = new Error('要先登入餘溫帳號'); e.code = 'login'; throw e; } return fetch(c.ai + path, { ...init, headers: { ...init.headers, apikey: c.key, Authorization: 'Bearer ' + t } }); };
  let r = await send(false); if (r.status === 401) r = await send(true); return r;
}
export async function quota() { const r = await api('/quota'); if (!r.ok) throw new Error('目前讀不到額度'); return r.json(); }
export const coins = signal(null);                                                 // 最近一次官方回應帶回來的虹幣餘額
export async function readCoins() { const r = await api('/wallet'); if (!r.ok) return null; const j = await r.json(); if (Number.isFinite(j.coins)) coins.value = j.coins; return coins.peek(); }
// 去登入、去商城：在外殼裡就開外殼的頁面，獨立開啟就開新分頁
export function openWarmth(page = '', hash = '') { const up = shell(); if (up && page) { up.WarmthOS.nav(page + hash); return true; } window.open(new URL(page ? 'os/' + page + hash : '', ROOT).href, '_blank', 'noopener'); return true; }
