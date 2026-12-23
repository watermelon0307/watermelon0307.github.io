// 安裝、更新前的那一張：用白話說它可以做什麼、會連去哪裡、從哪裡來。沒有按「安裝」之前什麼都不會跑。
import { html, useState } from '../../core/lib.mjs';
import { kindInfo, tools } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { Btn, Icon, Field, Input, Select, Toggle, Note, Tile, sheet, toast, pickFiles, useFileDrop, loadCSS } from '../../core/ui.mjs';
import { inspect, install, extOf } from '../../ext/installed.mjs';
import { download, subscribe, tidyURL } from '../../ext/feeds.mjs';
import { sayPerm } from '../../ext/perms.mjs';
import { kindsIn, kindOf, needsCode } from '../../ext/kinds.mjs';
import { note } from '../../ext/log.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const kindNames = (kinds) => kinds.map((k) => kindOf(k)?.name || k).join('、');
const hostOf = (u) => { try { return new URL(u).hostname; } catch { return ''; } };
/** 說權限時要用的名字：物件種類、工具、使用者填的網址 */
export const namesFor = (config = {}) => ({ kind: (k) => (k === 'any' ? '內容' : kindInfo(k).name), tool: (t) => tools.get(t)?.title, host: (h) => hostOf(config[h.slice(1)]) });
export const fromText = (from) => (from?.type === 'chizu' ? '芝芝做的' : from?.type === 'feed' ? `訂閱的目錄（${hostOf(from.url)}）` : from?.type === 'url' ? hostOf(from.url) : '你選的檔案');

export function PermList({ manifest, config, only, children }) {
  const list = (only || manifest.permissions).map((p) => ({ p, say: sayPerm(p, namesFor(config)) }));
  if (!list.length) return html`<p class="xs-none"><${Icon} n="shield-check" size=${20} /><span>什麼權限都不用。它看不到你的內容，也不會連到網路。</span></p>`;
  return html`<ul class="xs-perms">${list.map(({ p, say }) => html`<li key=${p.id} class=${say.level === 'high' ? 'is-high' : ''}><${Icon} n=${say.icon} size=${20} /><span><b>${say.title}</b><small>${p.why || say.note}</small></span>${children?.(p)}</li>`)}</ul>`;
}
const DEFAULTS = (m, config) => Object.fromEntries((m.config || []).filter((c) => c.type !== 'secret').map((c) => [c.id, config?.[c.id] ?? c.default ?? '']));
export function ConfigField({ f, value, onChange, has }) {
  const input = f.type === 'toggle' ? html`<${Toggle} on=${!!value} label=${f.label} onChange=${onChange} />` : f.type === 'select' ? html`<${Select} label=${f.label} value=${value} options=${f.options} onChange=${onChange} />` : f.type === 'secret' ? html`<${Input} type="password" autocomplete="off" value="" placeholder=${has ? '已經填好了，要換再打新的' : '貼上金鑰'} onChange=${(v) => v.trim() && onChange(v.trim())} />` : html`<${Input} type=${f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : f.type === 'url' ? 'url' : 'text'} inputmode=${f.type === 'url' ? 'url' : undefined} value=${value ?? ''} placeholder=${f.type === 'url' ? 'https://' : ''} onInput=${(v) => onChange(f.type === 'number' ? (v === '' ? null : +v) : v)} />`;
  return html`<${Field} label=${f.label} hint=${f.hint} row=${f.type === 'toggle'}>${input}</${Field}>`;
}

function InstallSheet({ look, from, close }) {
  const { pack, now, change, added } = look, m = pack.manifest, outside = from.type !== 'chizu', must = (m.config || []).filter((c) => c.required && c.type !== 'secret' && !now), [conf, setConf] = useState(DEFAULTS(m, now?.config)), [busy, setBusy] = useState(false), [bad, setBad] = useState(''), up = change === 'update' || change === 'same';
  const run = async () => { const miss = must.find((c) => !String(conf[c.id] ?? '').trim()); if (miss) return setBad(`先填「${miss.label}」`); setBusy(true); try { const rec = await install(pack, { from, config: now ? undefined : conf }); note({ ext: rec.extId, name: rec.title, op: 'install', what: now ? `從 ${now.version} 換成 ${m.version}` : `安裝 ${m.version}`, ok: true }); close(rec); } catch (e) { setBad(e.message); setBusy(false); } };
  return html`<div class="xs-in"><header><${Tile} n=${m.icon} tone="caramel" size=${56} /><div><b>${m.name}</b><small>${m.author}・${m.version}${now ? `（現在是 ${now.version}）` : ''}・${kindNames(kindsIn(m))}</small></div></header>
    ${look.why ? html`<${Note} tone="bad">${look.why}。等芝芝更新後再裝，或跟作者要合用的版本。</${Note}>` : html`
    ${change === 'older' && html`<${Note} tone="warn">這是比較舊的版本，裝了會退回 ${m.version}。</${Note}>`}${change === 'same' && html`<${Note}>這一版已經裝好了，按下去會重新安裝。</${Note}>`}
    <section><h3>${now && added.length ? `這一版多要 ${added.length} 項` : now ? '權限和原來一樣' : '裝了之後它可以'}</h3><${PermList} manifest=${m} config=${conf} only=${now && added.length ? added : undefined} />${m.permissions.length > 0 && html`<p class="xs-small">沒寫在這裡的都不行。裝好後可以一項一項關。</p>`}</section>
    ${must.length > 0 && html`<section class="xs-conf">${must.map((f) => html`<${ConfigField} key=${f.id} f=${f} value=${conf[f.id]} onChange=${(v) => { setBad(''); setConf({ ...conf, [f.id]: v }); }} />`)}</section>`}
    ${outside && html`<${Note} tone="warn">${from?.type === 'feed' ? `這是從訂閱的目錄 ${hostOf(from.url)} 來的` : from?.type === 'url' ? `這是從 ${hostOf(from.url)} 下載的` : '這不是芝芝做的'}，芝芝沒有檢查過它好不好用。${needsCode(m) ? '程式會關在隔離的地方跑，碰不到你的密碼和沒有允許的東西。' : '它只有資料，沒有程式。'}</${Note}>`}`}
    ${bad && html`<${Note} tone="bad">${bad}</${Note}>`}<footer class="cz-btns"><${Btn} onClick=${() => close(null)}>取消</${Btn}>${!look.why && html`<${Btn} kind="primary" busy=${busy} onClick=${run}>${change === 'same' ? '重新安裝' : up ? '更新' : '安裝'}</${Btn}>`}</footer></div>`;
}
/** 問過才裝。回傳安裝好的那一筆，或 null */
export const askInstall = (look, from) => sheet(({ close }) => html`<${InstallSheet} look=${look} from=${from} close=${close} />`, { title: look.now ? '更新外掛' : '安裝外掛', size: 's', center: true }).done.then((r) => r || null);

// ---------- 從檔案、從網址 ----------
/** 讀懂使用者給的檔案。芝芝的其他檔案（主題、模板、助手…）帶去對的地方 */
export async function openFile(file) {
  try { if (!file) return null; if (file.size > 12 << 20) throw new Error('這個檔案太大了，外掛最多 5 MB'); const bytes = new Uint8Array(await file.arrayBuffer()); let look; try { look = await inspect(bytes); } catch (e) { if (e.other) return elsewhere(e.other, file); throw e; } return done(await askInstall(look, { type: 'file', name: file.name })); } catch (e) { trouble(e); return null; }
}
const ELSE = { template: ['模板檔', '#/templates/import'], look: ['主題檔', '#/themes'], app: ['微應用檔', '#/genesis/import'], persona: ['助手檔', '#/agents'], pet: ['桌寵檔', '#/mascot'], flow: ['自動化檔', '#/flow'] };
async function elsewhere(kind, file) { const [name, to] = ELSE[kind] || ['別的檔案', '#/store']; if (kind === 'template') { const { bring } = await import('../templates/share.mjs'); go('#/templates'); return bring(file); } toast(`這是${name}，要從那一頁匯入`, { action: { label: '帶我去', run: () => go(to) } }); return null; }
export const pickFile = async () => openFile((await pickFiles({ accept: '.zip,.json,.js,application/zip,application/json,text/javascript' }))[0]);
function done(rec) { if (rec) { toast(`「${rec.title}」裝好了`, { tone: 'ok' }); go('#/store/ext/' + rec.extId); } return rec; }
export function trouble(e) { const list = e.list?.length > 1 ? e.list : null; if (!list) return toast(e.message, { tone: 'bad' }); sheet(({ close }) => html`<div class="xs-in"><p>${e.message}：</p><ul class="xs-bad">${list.map((x) => html`<li key=${x}>${x}</li>`)}</ul><${Btn} kind="primary" block onClick=${() => close()}>知道了</${Btn}></div>`, { title: '裝不起來', size: 's', center: true }); }

function URLForm({ close, feed }) {
  const [url, set] = useState(''), [busy, setBusy] = useState(false), [bad, setBad] = useState('');
  const run = async () => { setBad(''); setBusy(true); try { const u = tidyURL(url); if (feed) { const f = await subscribe(u); close(f); toast(`訂閱了「${f.name}」，裡面有 ${f.items.length} 個`, { tone: 'ok' }); return; } const look = await inspect(await download(u)); close(null); done(await askInstall(look, { type: 'url', url: u })); } catch (e) { setBad([e.message, ...(e.list || []).slice(0, 3)].filter((x, i, l) => l.indexOf(x) === i).join('\n')); setBusy(false); } };
  return html`<div class="xs-in"><${Field} label=${feed ? '目錄的網址' : '外掛檔的網址'} hint=${feed ? '一個 JSON 檔，放在 GitHub 或任何網站都可以。芝芝不會自動安裝裡面的東西。' : '結尾通常是 .zip、.json 或 .js。GitHub 的檔案頁也可以直接貼。'} error=${bad}><${Input} type="url" inputmode="url" auto value=${url} placeholder="https://" onInput=${(v) => { set(v); setBad(''); }} onEnter=${run} /></${Field}><footer class="cz-btns"><${Btn} onClick=${() => close(null)}>取消</${Btn}><${Btn} kind="primary" busy=${busy} disabled=${!url.trim()} onClick=${run}>${feed ? '訂閱' : '看看內容'}</${Btn}></footer></div>`;
}
export const fromURL = () => sheet(({ close }) => html`<${URLForm} close=${close} />`, { title: '從網址安裝', size: 's', center: true });
export const addFeed = () => sheet(({ close }) => html`<${URLForm} close=${close} feed />`, { title: '訂閱外掛目錄', size: 's', center: true });
export const useDropInstall = (ref) => useFileDrop(ref, ({ files }) => files?.[0] && openFile(files[0]));
export { extOf };
