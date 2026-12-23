// 「自己的轉接」：有些服務（堅果雲、Notion、很多部落格）不讓網頁直接連，也沒有地方可以改設定。
// 使用者可以把 relay-worker.mjs 部署到自己的免費 Cloudflare 帳號，請求就從那裡轉過去。
// 芝芝沒有代管任何轉接；網址存在設定，通關密語放 Secret Manager，而且只會送到那一台。
import { settings } from '../core/settings.mjs';
import { secrets } from '../core/secrets.mjs';
import { fail } from './errors.mjs';

const KEY = 'connect.relay', SECRET = 'connect.relay.key';
export const relayUrl = () => settings.get(KEY, '');
export const relayHost = () => { try { return new URL(settings.peek(KEY, '')).hostname; } catch { return ''; } };

export async function setRelay(url, key) {
  if (!url) { settings.set(KEY, undefined); await secrets.remove(SECRET); return; }
  const u = new URL(url);
  if (key) await secrets.set(SECRET, key, { hosts: [u.hostname], note: '自己的轉接的通關密語' });
  settings.set(KEY, u.origin + u.pathname.replace(/\/$/, ''));
}
// 原本的目的地放在網址參數，其他照舊；通關密語不能用原本的 Authorization，那個要留給對方
export async function viaRelay(target, headers) {
  const base = settings.peek(KEY, '');
  if (!base) throw fail('setup', '還沒設定自己的轉接', { steps: ['到第三方連接最下面的「自己的轉接」設定'], open: 'relay' });
  const u = new URL(base); u.searchParams.set('to', String(target));
  return { url: u, headers: { ...headers, 'X-Relay-Key': await secrets.use(SECRET, u.hostname) } };
}
