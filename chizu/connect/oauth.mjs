// 用使用者自己申請的 Client ID 登入 Google、Dropbox、OneDrive。芝芝沒有伺服器，所以全程在瀏覽器裡完成，也沒有任何共用的密鑰。
// 一般情況開小視窗，登入完由 oauth.html 把結果傳回來；小視窗被擋、或裝成 App 使用時，改成整頁過去再回來。
import { request } from './http.mjs';
import { ConnectError, fail } from './errors.mjs';
import { b64url, utf8 } from './http.mjs';

// Google 只給網頁一小時的短期權杖，沒有更新權杖；另外兩家用 PKCE，可以自動續期
export const PROVIDERS = {
  google: { name: 'Google', authorize: 'https://accounts.google.com/o/oauth2/v2/auth', flow: 'token', extra: { include_granted_scopes: 'true' } },
  dropbox: { name: 'Dropbox', authorize: 'https://www.dropbox.com/oauth2/authorize', token: 'https://api.dropboxapi.com/oauth2/token', flow: 'pkce', extra: { token_access_type: 'offline' } },
  microsoft: { name: 'Microsoft', authorize: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize', token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token', flow: 'pkce', extra: { response_mode: 'query' } }
};
export const redirectUri = () => new URL('../oauth.html', import.meta.url).href;
export const CHANNEL = 'chizu.oauth', WAITING = 'chizu.oauth.wait', BACK = 'chizu.oauth.back';
const random = (n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n)));
const asApp = () => globalThis.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

async function authorizeUrl(p, { clientId, scopes, state, verifier, loginHint, quiet, once }) {
  const u = new URL(p.authorize), q = { client_id: clientId, redirect_uri: redirectUri(), response_type: p.flow === 'pkce' ? 'code' : 'token', scope: scopes.join(' '), state, ...p.extra };
  if (once) {
    delete q.include_granted_scopes; delete q.token_access_type;
    if(p.name==='Google')q.prompt='select_account';
  }
  if (verifier) Object.assign(q, { code_challenge: b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', utf8(verifier)))), code_challenge_method: 'S256' });
  if (loginHint) q.login_hint = loginHint;
  if (quiet) q.prompt = 'none';
  for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v);
  return u.href;
}
function popup(name) {
  const w = 520, h = 680, x = Math.max(0, (screen.availWidth - w) / 2), y = Math.max(0, (screen.availHeight - h) / 2);
  try { return window.open('about:blank', name, `popup,width=${w},height=${h},left=${x},top=${y}`); } catch { return null; }
}

/**
 * 登入並取得授權 → { access, refresh, expiresAt, scope }。一定要在使用者按下按鈕的當下呼叫，不然小視窗會被擋。
 * resume：整頁離開時要記住的東西（回來後由 takeReturn 交還）；onAway(true) 表示即將離開這一頁
 */
export async function signIn(providerId, { clientId, scopes, loginHint = '', signal, resume = null, onAway, once = false } = {}) {
  const p = PROVIDERS[providerId];
  if (!p || signal?.aborted) throw fail('stopped', '無法開始授權');
  const state = random(16), w = !once && asApp() ? null : popup('chizu-oauth-'+state), verifier = p.flow === 'pkce' ? random(48) : '';   // 視窗要在任何 await 之前開
  if (!w && once) throw fail('unsupported', '無法開啟授權視窗。請使用能開啟彈出視窗的瀏覽器，或直接匯入檔案。');
  try {
    const url = await authorizeUrl(p, { clientId, scopes, state, verifier, loginHint, once });
    if(signal?.aborted)throw fail('stopped','已取消授權');
    if (!w) {
      sessionStorage.setItem(WAITING, JSON.stringify({ providerId, clientId, state, verifier, resume, hash: location.hash }));
      onAway?.(true); location.assign(url);
      return new Promise(() => {});                                                  // 這一頁要離開了
    }
    w.location.href = url;
    const back = await answer(state, { signal, seconds: 600 });
    if(signal?.aborted)throw fail('stopped','已取消授權');
    return await settle(p, back, { clientId, verifier, signal });
  } finally { try { w?.close(); } catch { /* 對方網站切斷了關聯，使用者自己關 */ } }
}
// 等 oauth.html 把網址上的結果傳回來。state 不對的一律不理，避免別的網頁冒充
function answer(state, { signal, seconds }) {
  return new Promise((ok, no) => {
    const ch = new BroadcastChannel(CHANNEL+'.'+state), end = (fn, v) => { clearTimeout(t); ch.close(); removeEventListener('message', onPost); signal?.removeEventListener('abort', onStop); fn(v); };
    const take = (d) => { if (d?.type !== 'back' || d.params?.state !== state) return; ch.postMessage({ type: 'got', state }); end(ok, d.params); };
    const onPost = (e) => { if (e.origin === location.origin) take(e.data); }, onStop = () => end(no, fail('stopped', '已經取消授權'));
    const t = setTimeout(() => end(no, fail('timeout', '等太久了，授權沒有完成', { steps: ['再按一次，在跳出的視窗登入並允許'] })), seconds * 1000);
    ch.onmessage = (e) => take(e.data); addEventListener('message', onPost); signal?.addEventListener('abort', onStop);
  });
}
// 對方說不行的原因 → 白話
function refusal(p, { error, error_description: why = '' }) {
  if (error === 'access_denied') return fail('stopped', '你在授權頁按了取消', { steps: ['要連接的話，再按一次並選「允許」', ...(p.name === 'Google' ? ['看到「這個應用程式未經驗證」是正常的：這是你自己建立的，選「進階」再繼續'] : [])], detail: why });
  if (/interaction_required|login_required|consent_required|immediate_failed/.test(error)) return fail('expired', `${p.name} 要你重新登入一次`, { steps: ['按「重新授權」'] });
  if (/unauthorized_client|invalid_client/.test(error)) return fail('auth', `${p.name} 不認得這組 Client ID`, { steps: ['重新複製一次 Client ID', '確認應用程式類型選的是「網頁」或「單頁應用程式」'], detail: why });
  return fail('auth', `${p.name} 沒有完成授權`, { steps: ['照設定步驟檢查權限範圍與回傳網址'], detail: why || error });
}
async function settle(p, back, { clientId, verifier, signal }) {
  if (back.error) throw refusal(p, back);
  if (!(p.flow==='token'?back.access_token:back.code))throw fail('auth','沒有取得授權，請重試。');
  if (p.flow === 'token') return { access: back.access_token, refresh: '', scope: back.scope || '', expiresAt: soon(back.expires_in) };
  return exchange(p, { grant_type: 'authorization_code', code: back.code, code_verifier: verifier, redirect_uri: redirectUri(), client_id: clientId },signal);
}
const soon = (seconds) => new Date(Date.now() + (+seconds || 3600) * 1000).toISOString();
async function exchange(p, form,signal) {
  const bad = (detail) => ({ code: /invalid_grant|expired/i.test(detail) ? 'expired' : 'auth', message: /invalid_grant|expired/i.test(detail) ? `${p.name} 的授權已經失效` : `${p.name} 沒有給權杖`, steps: ['按「重新授權」再登入一次', '第一次設定的話，確認應用程式類型和回傳網址都照步驟填'] });
  const { data } = await request(p.token, { method: 'POST', signal, redirect:'error', form, name: p.name, hints: { 400: bad, 401: bad }, cors: { message: `${p.name} 不讓這個網頁換取權杖`, steps: p.name === 'Microsoft' ? ['應用程式的平台要選「單頁應用程式（SPA）」，不是「Web」'] : ['確認回傳網址和設定步驟裡的一模一樣'], copy: null } });
  return { access: data.access_token, refresh: data.refresh_token || '', scope: data.scope || '', expiresAt: soon(data.expires_in) };
}

// 整頁離開再回來：oauth.html 把結果放在這個分頁的暫存區，讀到就馬上刪掉
export async function takeReturn() {
  let wait, back; try { wait = JSON.parse(sessionStorage.getItem(WAITING)); back = JSON.parse(sessionStorage.getItem(BACK)); } catch { /* 內容壞了就當沒有 */ }
  if (!wait || !back) return null;
  sessionStorage.removeItem(WAITING); sessionStorage.removeItem(BACK);
  if (back.state !== wait.state) return null;
  try { return { resume: wait.resume, tokens: await settle(PROVIDERS[wait.providerId], back, wait) }; } catch (error) { return { resume: wait.resume, error }; }
}

// ── 取用與續期 ──
const running = new Map();                                                         // 同一個連線同時很多請求時，只續期一次
export async function accessToken(conn, url) {
  const { expiresAt } = conn.config;
  if (conn.has('access') && Date.parse(expiresAt) - Date.now() > 60000) return conn.secret('access', url);
  if (!running.has(conn.id)) running.set(conn.id, renew(conn).finally(() => running.delete(conn.id)));
  await running.get(conn.id);
  return conn.secret('access', url);
}
async function renew(conn) {
  const o = conn.service.auth.oauth, p = PROVIDERS[o.provider], clientId = conn.config.clientId, again = { steps: [`到第三方連接的「${conn.name}」按「重新授權」`] };
  if (p.flow === 'token') { const t = await quietly(p, { clientId, scopes: o.scopes(conn.config), loginHint: conn.config.account }).catch(() => null); if (!t) throw fail('expired', `${conn.name} 的授權一小時到期了，要你再按一次`, again); return keepTokens(conn, t); }
  if (!conn.has('refresh')) throw fail('expired', `${conn.name} 的授權到期了`, again);
  try { return await keepTokens(conn, await exchange(p, { grant_type: 'refresh_token', refresh_token: await conn.secret('refresh', p.token), client_id: clientId, ...(o.provider === 'microsoft' ? { scope: o.scopes(conn.config).join(' ') } : {}) })); }
  catch (e) { throw e.code === 'expired' ? new ConnectError(e.message, { ...e, code: 'expired', steps: again.steps }) : e; }
}
export async function keepTokens(conn, t) {
  await conn.keep('access', t.access); if (t.refresh) await conn.keep('refresh', t.refresh);
  conn.set({ expiresAt: t.expiresAt });
}
// Google 沒有更新權杖：在看不見的框裡試著續一次。瀏覽器擋第三方 Cookie 時會失敗，就請使用者自己按
async function quietly(p, o) {
  if (typeof document === 'undefined') return null;
  const state = random(16), frame = document.createElement('iframe'); frame.hidden = true; frame.title = '更新授權';
  frame.src = await authorizeUrl(p, { ...o, state, quiet: true });
  document.body.append(frame);
  try { return await settle(p, await answer(state, { seconds: 8 }), o); } finally { frame.remove(); }
}
