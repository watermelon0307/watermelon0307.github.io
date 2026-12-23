// 所有服務共用的送出請求：先檢查網址、逾時、可中途停止、大檔不會因為慢就被當成逾時，
// 失敗時分得出「網址錯、帳密錯、對方沒開放網頁連線」。
import { ConnectError, fail, fromStatus, detailOf, retryAfterOf } from './errors.mjs';
import { corsRecipes } from './cors.mjs';
import { viaRelay } from './relay.mjs';

const MB = 1024 * 1024;
export const isLoopback = (host) => /^(localhost|127(\.\d+){3}|\[::1\])$/.test(host);
const inPage = () => typeof document !== 'undefined';
const page = () => globalThis.location;

// 瀏覽器會直接擋掉的網址，先說清楚原因，不要等它丟一個看不懂的錯
export function checkUrl(raw, { schemes = /^https?:$/ } = {}) {
  const text = String(raw ?? '').trim();
  if (!text) throw fail('setup', '還沒填網址', { steps: ['把網址貼上再試'] });
  let u; try { u = new URL(text); } catch { throw fail('url', '網址的格式不對', { steps: ['整串複製貼上，要從 https:// 開始'] }); }
  if (!schemes.test(u.protocol)) throw fail('url', `不支援 ${u.protocol}// 開頭的網址`, { steps: ['改用 https:// 開頭的網址'] });
  if (u.username || u.password) throw fail('url', '網址裡不要放帳號密碼', { steps: ['把帳號和密碼填在各自的欄位，芝芝會加密保存'] });
  if (u.protocol === 'http:' && !isLoopback(u.hostname) && u.origin !== page()?.origin) throw fail('mixed', '網頁不能連沒有加密的 http 網址', { steps: ['把那台伺服器換成 https：Nextcloud、群暉、Caddy 都能自動申請免費憑證', '人在外面也要連的話，用 Cloudflare Tunnel 或 Tailscale 取得 https 網址', '服務就在這台電腦上時，網址用 http://localhost 開頭'] });
  return u;
}
export function withQuery(url, query) {
  const u = new URL(url);
  for (const [k, v] of Object.entries(query || {})) { if (v == null || v === '') continue; for (const x of Array.isArray(v) ? v : [v]) u.searchParams.append(k, x); }
  return u;
}

// 逾時算的是「多久沒有任何進展」：下載大檔時每收到一塊就重新計時
function stopwatch(seconds, outer) {
  const ac = new AbortController(); let why = '', t = 0;
  const end = (reason) => { if (!why) { why = reason; ac.abort(); } };
  const arm = () => { clearTimeout(t); t = setTimeout(() => end('timeout'), seconds * 1000); };
  const onStop = () => end('stopped');
  if (outer?.aborted) onStop(); else outer?.addEventListener('abort', onStop);
  arm();
  return { signal: ac.signal, arm, why: () => why, done: () => { clearTimeout(t); outer?.removeEventListener('abort', onStop); } };
}
const sizeOf = (body) => body?.size ?? body?.byteLength ?? body?.length ?? 0;
// 上傳看不到進度，只能照大小放寬：慢的網路抓每秒 50 KB
const patience = (timeout, body) => Math.max(timeout, sizeOf(body) / (50 * 1024));

function bodyOf({ json, form, body }, headers) {
  const type = (t) => { if (!Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')) headers['Content-Type'] = t; };
  if (json !== undefined) { type('application/json'); return JSON.stringify(json); }
  if (form !== undefined) { type('application/x-www-form-urlencoded'); return new URLSearchParams(Object.entries(form).filter(([, v]) => v != null && v !== '').map(([k, v]) => [k, String(v)])).toString(); }
  return body;
}

/**
 * 送出一個請求，回 { status, headers, data, type, url }。失敗一律丟 ConnectError。
 * as：json｜text｜bytes｜blob｜none　timeout：秒，多久沒進展就放棄　accept：除了 2xx 還接受的狀態碼
 * name：服務名稱（寫進錯誤訊息）　hints：各狀態碼更準的說法　cors：{ message, steps, copy, kind } 被跨網域擋住時怎麼辦
 * relay：true 就走使用者自己的轉接（relay.mjs）
 */
export async function request(url, { method = 'GET', headers = {}, query, as = 'json', timeout = 30, accept = [], signal, name, hints, cors, relay = false, onProgress, redirect = 'follow', ...rest } = {}) {
  const target = checkUrl(withQuery(checkUrl(url), query)), who = name || target.hostname, sent = { ...headers }, body = bodyOf(rest, sent);
  const hop = relay ? await viaRelay(target, sent) : { url: target, headers: sent };
  checkHeaders(hop.headers);
  const clock = stopwatch(patience(timeout, body), signal);
  try {
    const res = await fetch(hop.url, { method, headers: hop.headers, body, redirect, signal: clock.signal, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' });
    if (!res.ok && !accept.includes(res.status)) throw await refused(res, { who, hints });
    const data = await readBody(res, as, { arm: clock.arm, onProgress, who });
    return { status: res.status, headers: res.headers, data, type: res.headers.get('content-type') || '', url: res.url };
  } catch (e) {
    if (e instanceof ConnectError) throw e;
    throw await explain(e, hop.url, { who, why: clock.why(), cors, timeout, relay });
  } finally { clock.done(); }
}
// 標頭只能放英數符號。混進中文或全形字時，瀏覽器只會說「連不上」，會讓人往錯的方向找
function checkHeaders(headers) {
  const [name] = Object.entries(headers).find(([, v]) => /[^\t\x20-\x7e]/.test(String(v))) || []; if (!name) return;
  if (/auth|key|token|secret/i.test(name)) throw fail('auth', '金鑰裡有不能用的字', { steps: ['多半是複製到別的文字，或混進了全形符號、換行', '回到原本的網站，重新複製一次'] });
  throw fail('bad', `標頭「${name}」裡有不能用的字`, { steps: ['標頭只能放英文、數字和半形符號', '中文要放在內容裡，或先轉成網址編碼'] });
}
async function refused(res, { who, hints }) {
  const text = await res.text().catch(() => '');
  return fromStatus(res.status, { name: who, hints, detail: detailOf(text), retryAfter: retryAfterOf(res.headers) ?? waitInBody(text) });
}
// Discord、Telegram 把要等多久寫在內容裡
function waitInBody(text) {
  const m = /"retry_after"\s*:\s*([\d.]+)/.exec(text); if (!m) return null;
  return Math.max(1, Math.ceil(+m[1]));
}

async function readBody(res, as, { arm, onProgress, who }) {
  if (as === 'none' || res.status === 204) { res.body?.cancel?.().catch(() => {}); return null; }
  const chunks = await readChunks(res, { arm, onProgress }), type = res.headers.get('content-type') || '';
  if (as === 'blob') return new Blob(chunks, { type });
  const bytes = joinBytes(chunks);
  if (as === 'bytes') return bytes;
  const text = new TextDecoder().decode(bytes);
  if (as === 'text' || !text.trim()) return as === 'text' ? text : null;
  try { return JSON.parse(text); } catch { throw fail('format', `${who} 回來的不是預期的資料`, { status: res.status, detail: detailOf(text), steps: /^\s*</.test(text) ? ['網址可能指到登入頁或首頁，不是服務的介面', '照設定步驟再對一次網址'] : ['照設定步驟再對一次網址'] }); }
}
async function readChunks(res, { arm, onProgress }) {
  if (!res.body?.getReader) return [new Uint8Array(await res.arrayBuffer())];
  const total = +res.headers.get('content-length') || 0, reader = res.body.getReader(), out = []; let got = 0;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    arm(); out.push(value); got += value.byteLength; onProgress?.(total ? Math.min(1, got / total) : 0, got);
  }
  return out;
}
export function joinBytes(chunks) {
  if (chunks.length === 1) return chunks[0];
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.byteLength, 0)); let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.byteLength; }
  return out;
}

// ── 失敗的原因 ──
async function explain(e, url, { who, why, cors, timeout, relay }) {
  if (why === 'stopped') return fail('stopped', '已經停止');
  if (why === 'timeout') return fail('timeout', `${who} 超過 ${timeout} 秒沒有回應`, { steps: ['確認對方伺服器有開著', '網路慢的話，等一下再試'] });
  if (globalThis.navigator?.onLine === false) return fail('offline', '這台裝置現在沒有網路', { steps: ['連上網路後再試一次'] });
  const u = new URL(url);
  if (inPage() && await answers(u)) return blockedByCors(who, u, { cors, relay });
  return unreachable(who, u, e);
}
// 被跨網域擋住和連不到，瀏覽器給的錯誤一模一樣；改用「不看內容」的方式敲一下同一台主機，有回應就是被擋
async function answers(u) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 8000);
  try { await fetch(new URL('/', u), { mode: 'no-cors', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: ac.signal }); return true; } catch { return false; } finally { clearTimeout(t); }
}
function blockedByCors(who, u, { cors = {}, relay }) {
  if (relay) return fail('cors', '你的轉接沒有放行這個網頁', { steps: ['確認轉接程式裡的 ORIGIN 是「' + (page()?.origin || '') + '」', '改完要重新部署'] });
  const kind = cors.kind || 'web';
  return fail('cors', cors.message || `連得到 ${u.host}，但它沒有開放網頁連線`, {
    steps: cors.steps || ['在那台伺服器加上右邊這幾行，讓芝芝的網頁可以連', '已經加過的話，再檢查一次帳號密碼：有些伺服器在帳密錯的時候不會帶這些標頭', '改不了伺服器設定時，可以用「自己的轉接」'],
    copy: cors.copy === undefined ? corsRecipes(kind) : typeof cors.copy === 'function' ? cors.copy() : cors.copy
  });
}
function unreachable(who, u, e) {
  const cause = e?.cause?.code || '', local = isLoopback(u.hostname);
  if (cause === 'ENOTFOUND') return fail('url', `找不到 ${u.hostname} 這個主機`, { steps: ['檢查網址有沒有打錯字'], detail: cause });
  return fail('unreachable', local ? `這台裝置的 ${u.host} 沒有回應` : `連不到 ${u.host}`, {
    detail: cause,
    steps: local
      ? ['確認那個程式正在這台裝置上執行，埠號也一樣', '瀏覽器問「要不要允許存取區域網路」時，按允許', ...(u.protocol === 'https:' ? [`憑證是自己簽的：先在新分頁打開 ${u.origin}，選「繼續前往」一次`] : ['Safari 會擋掉 http://localhost，請改用 Chrome、Edge 或 Firefox'])]
      : ['檢查網址有沒有打錯，伺服器有沒有開著', '家裡的主機：確認現在的網路連得到它，憑證也還沒過期', '廣告或隱私外掛可能會擋，先對這個網站關掉再試']
  });
}

export const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
export const b64url = (bytes) => b64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64 = (s) => Uint8Array.from(atob(String(s).replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export const utf8 = (s) => new TextEncoder().encode(s);
// 帳號密碼可能有中文，btoa 直接吃會壞掉
export const basicAuth = (user, pass) => 'Basic ' + b64(utf8(`${user}:${pass}`));

// 各種檔案內容 → Blob／位元組
export const toBlob = (data, type = '') => (data instanceof Blob ? data : new Blob([data], { type: type || (typeof data === 'string' ? 'text/plain;charset=utf-8' : 'application/octet-stream') }));
export const toU8 = async (data) => (typeof data === 'string' ? utf8(data) : data instanceof Uint8Array ? data : data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(await data.arrayBuffer()));
export const fromBytes = (bytes, as, type = '') => (as === 'text' ? new TextDecoder().decode(bytes) : as === 'bytes' ? bytes : new Blob([bytes], { type }));

// 路徑一律相對於連線設定的資料夾，不能往上跳
export function cleanPath(path) {
  const parts = String(path ?? '').replace(/\\/g, '/').split('/').filter((p) => p && p !== '.');
  if (parts.includes('..')) throw fail('bad', '路徑不能往上一層跳');
  return parts.join('/');                                                          // 不改寫檔名的 Unicode 形式：對方存成什麼樣就用什麼樣去要
}
export const joinPath = (...parts) => parts.map(cleanPath).filter(Boolean).join('/');
export const encodePath = (path) => cleanPath(path).split('/').map(encodeURIComponent).join('/');
export const parentOf = (path) => cleanPath(path).split('/').slice(0, -1).join('/');
export const nameOf = (path) => cleanPath(path).split('/').pop();
export const PART = 8 * MB;
