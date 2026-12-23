// 自己的轉接：給堅果雲、iCloud、Notion、很多部落格這類不讓網頁連的服務。程式放在使用者自己的 Cloudflare 帳號，芝芝不代管。
import { html, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, Input, Area, Field, Icon, useAsync, confirm, toast } from '../../core/ui.mjs';
import { setRelay, relayUrl, relayHost } from '../relay.mjs';
import { connections, asConnectError } from '../connections.mjs';
import { request, checkUrl } from '../http.mjs';
import { pageOrigin } from '../cors.mjs';
import { fail } from '../errors.mjs';
import { Copy, Trouble, Secret } from './parts.mjs';

const START = ['dav.jianguoyun.com', 'api.notion.com'];
const hostOf = (u) => { try { return new URL(/:\/\//.test(u) ? u : 'https://' + u).hostname; } catch { return ''; } };
// 已經連好、又不能直接連的，主機先幫忙填進去
const guess = () => [...new Set([...START, ...connections.peek().filter((c) => c.config.relay || c.service === 'rss').flatMap((c) => String(c.config.urls || c.config.url || '').split(/\s+/).map(hostOf)).filter(Boolean)])];
const makeKey = () => [...crypto.getRandomValues(new Uint8Array(24))].map((b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
const codeOf = (src, hosts) => src.replace(/const ORIGIN = '[^']*'/, `const ORIGIN = '${pageOrigin()}'`).replace(/const HOSTS = \[[^\]]*\]/, `const HOSTS = [${hosts.map((h) => `'${h}'`).join(', ')}]`);
// 沒有寫要轉到哪裡時，密語對的會回 400，不對的回 403：不用真的連到別家也能確認
async function check(url, key) {
  const { status, data } = await request(url, { headers: { 'X-Relay-Key': key }, accept: [400, 403], as: 'text', timeout: 15, name: '你的轉接', cors: { message: '轉接沒有放行這個網頁', steps: [`確認程式第一行的 ORIGIN 是 ${pageOrigin()}`, '改完要按 Deploy 重新部署'], copy: null } });
  if (status === 403) throw fail('auth', '通關密語不對', { steps: ['到 Worker 的 Settings → Variables and Secrets，確認有一個叫 KEY 的 Secret', '內容要和這裡填的一模一樣'] });
  if (status !== 400 || !/沒有寫要轉到哪裡/.test(data)) throw fail('url', '這個網址不是芝芝的轉接', { steps: ['確認貼的是 Worker 的網址，像 https://名稱.帳號.workers.dev', '確認程式已經貼上並部署'] });
}
export function RelayPage({ base }) {
  const pane = usePane(), now = relayUrl(), [src] = useAsync(() => fetch(new URL('../relay-worker.mjs', import.meta.url)).then((r) => r.text()), []);
  const [hosts, setHosts] = useState(() => guess().join('\n')), [url, setUrl] = useState(now), [key, setKey] = useState(() => (now ? '' : makeKey())), [busy, setBusy] = useState(false), [error, setError] = useState(null);
  const list = [...new Set(hosts.split(/[\s,，]+/).map(hostOf).filter(Boolean))], used = connections.value.filter((c) => c.config.relay);
  const save = async () => { setBusy(true); setError(null); try { const u = checkUrl(url.trim()).href; if (!key && u.replace(/\/$/, '') !== now.replace(/\/$/, '')) throw fail('setup', '換了網址，密語要重新貼一次'); if (key) await check(u, key.trim()); await setRelay(u, key.trim()); setKey(''); toast('轉接設定好了', { tone: 'ok' }); } catch (e) { setError(asConnectError(e)); } finally { setBusy(false); } };
  const drop = async () => { if (await confirm({ title: '拿掉自己的轉接？', text: used.length ? `${used.map((c) => `「${c.name}」`).join('')}會連不上。Cloudflare 上的程式要自己刪掉。` : 'Cloudflare 上的程式要自己刪掉。', ok: '拿掉', danger: true })) { await setRelay(''); setUrl(''); setKey(makeKey()); } };
  return html`<${Page} class="cn" back=${() => pane.go(base + '/connect')} title="自己的轉接" sub="給不讓網頁直接連的服務用。">
    <p class="cn-why"><span class="cn-tag t-cocoa"><${Icon} n="route" />走你自己的帳號</span>堅果雲、iCloud、Notion 和很多部落格不讓網頁直接連，也沒有地方可以改。你可以把一小段程式放到自己的 Cloudflare 帳號，請求就從那裡轉過去。免費額度一天十萬次，內容不會經過芝芝或別人。</p>
    ${now && html`<div class="cn-health t-ok"><${Icon} n="check-circle" /><span><b>已經設定好</b><small>${relayHost()}${used.length ? `・${used.length} 個連線在用` : ''}</small></span><${Btn} onClick=${drop}>拿掉</${Btn}></div>`}
    <ol class="cn-steps">
      <li><p>到 Cloudflare 建立一個 Worker，名稱隨意，先按 Deploy。</p><div class="cn-links"><a class="cz-btn is-soft sz-s" href="https://dash.cloudflare.com/?to=/:account/workers-and-pages/create" target="_blank" rel="noopener noreferrer"><span>打開 Cloudflare</span><${Icon} n="arrow-square-out" /></a></div></li>
      <li><h3>可以轉到哪些主機</h3><${Field} hint="一行一個。沒列在這裡的，轉接一律不轉，別人拿到網址也不能亂用。"><${Area} class="cn-mono" value=${hosts} rows=${3} onInput=${setHosts} aria-label="可以轉到哪些主機" spellcheck=${false} /></${Field}></li>
      <li><p>按 Worker 的「Edit code」，把原本的內容全部換成這一段，再按 Deploy。</p>${src && html`<${Copy} text=${codeOf(src, list)} />`}</li>
      <li><p>到 Worker 的 Settings → Variables and Secrets 新增一個 Secret，名稱填 KEY，內容貼上這組密語。</p>${key && !now ? html`<${Copy} label="密語" text=${key} />` : html`<${Field} label="密語" hint=${now ? '已經存好了，要換才填' : ''}><${Secret} label="密語" value=${key} onInput=${setKey} stored=${!!now} /></${Field}>`}</li>
      <li><h3>貼上 Worker 的網址</h3><${Field}><${Input} type="url" inputmode="url" aria-label="Worker 的網址" value=${url} onInput=${setUrl} placeholder="https://名稱.帳號.workers.dev" autocapitalize="off" spellcheck=${false} /></${Field}></li>
    </ol>
    <div class="cn-go">${error && html`<${Trouble} error=${error} base=${base} />`}<div class="cn-acts"><${Btn} kind="primary" size="l" busy=${busy} disabled=${!url.trim()} onClick=${save}>測試並儲存</${Btn}></div><p class="cn-dim">設定好之後，連接服務時在「更多設定」打開「經過自己的轉接」。</p></div>
  </${Page}>`;
}
