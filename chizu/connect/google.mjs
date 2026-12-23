// Google 日曆、Gmail、雲端硬碟共用：同一組使用者自己的 Client ID、設定步驟、錯誤說法。
import { accessToken } from './oauth.mjs';
import { settings } from '../core/settings.mjs';

const SCOPE = 'https://www.googleapis.com/auth/';
// 申請過一次的 Client ID，另外兩個服務直接帶入
export const sharedClientId = () => settings.get('connect.google.client', '');
export const rememberClientId = (id) => { if (id) settings.set('connect.google.client', id); };

export async function google(conn, url, { headers = {}, ...o } = {}) {
  return conn.fetch(url, { ...o, headers: { ...headers, Authorization: `Bearer ${await accessToken(conn, url)}` } });
}
/** scopes(config)：這個服務要的權限；api：要在後台啟用哪一個 API */
export function googleAuth({ scopes, api, apiName, fields = [] }) {
  return {
    type: 'oauth', oauth: { provider: 'google', scopes: (c) => scopes(c).map((s) => (s.includes(':') || s === 'openid' || s === 'email' ? s : SCOPE + s)) },
    fields: [{ id: 'clientId', label: 'Client ID', type: 'text', required: true, placeholder: '….apps.googleusercontent.com', shared: sharedClientId }, ...fields],
    help: [
      { text: '在 Google Cloud 建立一個專案，名稱隨意。', link: { label: '建立專案', url: 'https://console.cloud.google.com/projectcreate' } },
      { text: `啟用「${apiName}」。`, link: { label: '啟用', url: `https://console.cloud.google.com/apis/library/${api}` } },
      { text: '到「Google 驗證平台」填應用程式名稱，目標對象選「外部」，再把自己的 Gmail 加進「測試使用者」。', link: { label: '打開驗證平台', url: 'https://console.cloud.google.com/auth/overview' } },
      { text: '建立「OAuth 用戶端」，類型選「網頁應用程式」，把這兩個網址貼進去。', link: { label: '建立用戶端', url: 'https://console.cloud.google.com/auth/clients/create' }, copies: [{ label: '已授權的 JavaScript 來源', value: 'origin' }, { label: '已授權的重新導向 URI', value: 'redirect' }] },
      { text: '複製 Client ID 貼到下面，再按「用 Google 登入」。看到「未經驗證」是正常的，那是你自己建立的應用程式。' }
    ]
  };
}
export const googleErrors = {
  401: { message: 'Google 的授權過期了', steps: ['按「重新授權」再登入一次'], code: 'expired' },
  403: (d) => (/has not been used|is disabled|accessNotConfigured/i.test(d) ? { message: '這個專案還沒啟用這項 API', steps: ['回到設定步驟的第 2 步按「啟用」', '啟用後等一兩分鐘再試'], code: 'setup' } : /rate|quota/i.test(d) ? { message: 'Google 說太頻繁了', steps: ['等一下再試'], code: 'rate' } : { message: '授權時沒有勾到這項權限', steps: ['按「重新授權」，在 Google 的畫面把每一項都勾起來'], code: 'forbidden' })
};
export const GOOGLE_WHY = 'Google 允許網頁直接連，但要用你自己申請的 Client ID，第一次大約十分鐘。Google 給網頁的授權一次一小時：芝芝會試著自動續期，瀏覽器不讓的時候，要請你再按一下。';
// 只能作廢這次的權杖；整個應用程式的授權要到 Google 帳戶頁移除
export async function googleRevoke(conn) { const url = 'https://oauth2.googleapis.com/revoke'; if (!conn.has('access')) return true; await fetch(url, { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ token: await conn.secret('access', url) }) }); return true; }
export const GOOGLE_HOSTS = ['googleapis.com'];
