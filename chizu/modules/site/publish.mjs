// 放上網路：先看一遍會公開什麼，再下載或放到自己的 GitHub
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { asConnectError } from '../../connect/index.mjs';
import { zip } from '../../fmt/zip.mjs';
import { Btn, Field, Icon, List, Note, Options, Progress, Row, Select, confirm, copyText, download, sheet, toast, cx } from '../../core/ui.mjs';
import { trimSlash } from './build.mjs';
import { review } from './check.mjs';
import { buildFiles } from './export.mjs';
import { Text } from './fields.mjs';
import { lookAt, openPages, push, repoLinks, repoOf } from './github.mjs';

const mb = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
const goodBase = (u) => !u || /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(u);
export const openPublish = (id) => sheet(({ close }) => html`<${Publish} id=${id} close=${close} />`, { title: '放上網路', icon: 'globe' });

function Found({ list, open }) {
  const [all, setAll] = useState(false); if (!list.length) return html`<${Note} tone="ok">看過一遍，沒有要注意的</${Note}>`;
  return html`<div class="si-found">${list.slice(0, all ? 99 : 4).map((f, i) => html`<button type="button" key=${i} class=${cx(f.tone === 'bad' && 'is-bad')} onClick=${() => open(f)}><${Icon} n="alert-triangle" /><span>${f.text}</span><${Icon} n="chevron-right" /></button>`)}${list.length > 4 && !all && html`<${Btn} size="s" kind="ghost" onClick=${() => setAll(true)}>還有 ${list.length - 4} 項</${Btn}>`}</div>`;
}
// 送出前最後一眼：會放到哪、哪些頁面會公開
const Going = ({ built, place }) => html`<div class="si-going"><p>${place.repo}<small>${place.branch}${place.folder ? ` / ${place.folder}` : ''}・${built.files.size} 個檔案・${mb(built.size)}</small></p>${place.taken && html`<${Note} tone="warn">那裡已經有一個 index.html，會被蓋掉</${Note}>`}<ol>${built.pages.slice(0, 40).map((p) => html`<li key=${p.slug}>${p.title}</li>`)}${built.pages.length > 40 && html`<li>還有 ${built.pages.length - 40} 頁</li>`}</ol></div>`;

function Publish({ id, close }) {
  const site = store.get(id), links = repoLinks(), [way, setWay] = useState(site?.published?.connId ? 'github' : 'zip'), [conn, setConn] = useState(site?.published?.connId || site?.connId || links[0]?.id || null), [busy, setBusy] = useState(null), [err, setErr] = useState(null), [done, setDone] = useState(null), stop = useRef(null);
  useEffect(() => () => stop.current?.abort(), []); if (!site) return null;
  const found = review(site), blocked = found.some((f) => f.tone === 'bad'), badBase = goodBase(site.baseUrl) ? '' : '網址要用 https:// 開頭', link = links.find((c) => c.id === conn) || links[0];
  const open = (f) => { close(); go(f.item ? `#/site/${id}/${f.item}` : `#/site/${id}?tab=${f.panel}`); };
  const work = async (fn) => { setErr(null); stop.current = new AbortController(); try { await fn(stop.current.signal); } catch (e) { if (e?.name !== 'AbortError') setErr(asConnectError(e)); } finally { setBusy(null); } };
  const left = (built) => (built.skipped.length ? html`<${Note} tone="warn">沒有放進去：${built.skipped.slice(0, 5).join('、')}</${Note}>` : null);
  const save = () => work(async (signal) => { setBusy({ text: '正在整理圖片', v: 0 }); const built = await buildFiles(site, { base: trimSlash(site.baseUrl), signal, onProgress: (v) => setBusy({ text: '正在整理圖片', v }) }), bytes = await zip(Object.fromEntries(built.files)); download(new Blob([bytes], { type: 'application/zip' }), `${(site.title || '網站').replace(/[\\/:*?"<>|]/g, ' ').trim()}.zip`, 'application/zip'); setDone({ way: 'zip', built }); });
  const send = () => work(async (signal) => {
    if (navigator.onLine === false) throw new Error('現在沒有網路，可以先下載檔案'); if (!link) throw new Error('先連上你的 GitHub');
    setBusy({ text: '看看儲存庫', v: 0 }); const place = await lookAt(link.id, site), base = trimSlash(site.baseUrl) || trimSlash(place.url), built = await buildFiles(site, { base, signal, onProgress: (v) => setBusy({ text: '正在整理圖片', v: v * 0.3 }) }); setBusy(null);
    if (!(await confirm({ title: `這 ${built.pages.length + 1} 頁會公開`, icon: 'globe', ok: '公開', body: html`<${Going} built=${built} place=${place} />` }))) return;
    setBusy({ text: '正在放上去', v: 0.3 }); await push(site, place, built, { signal, onProgress: (v) => setBusy({ text: '正在放上去', v: 0.3 + v * 0.7 }) }); setDone({ way: 'github', built, place, url: base + '/' });
  });
  const turnOn = () => work(async () => { setBusy({ text: '正在開啟', v: 0.5 }); try { await openPages(done.place); setDone({ ...done, place: { ...done.place, pages: true } }); toast('開好了，第一次大約要等一兩分鐘', { tone: 'ok' }); } catch (e) { const x = asConnectError(e); throw Object.assign(x, { steps: [`到 github.com/${done.place.repo} 的 Settings → Pages`, `Source 選 Deploy from a branch`, `Branch 選 ${done.place.branch}，資料夾選 ${/^docs(\/|$)/.test(done.place.folder) ? '/docs' : '/ (root)'}，按 Save`] }); } });
  const wrong = err && html`<${Note} tone="bad"><b>${err.message}</b>${err.steps?.length ? html`<ul>${err.steps.map((s) => html`<li key=${s}>${s}</li>`)}</ul>` : null}</${Note}>`, bar = busy && html`<div class="si-busy" role="status"><${Progress} value=${busy.v} max=${1} label=${busy.text} /><span>${busy.text}</span></div>`;
  if (done) return html`<div class="si-pub">${done.way === 'zip' ? html`<div class="si-ok"><${Icon} n="circle-check" size=${34} /><b>下載好了</b><p>解壓縮後，把裡面的檔案整個放到網頁空間就能用，例如 GitHub Pages、Cloudflare Pages 或 Netlify。</p></div>` : html`<div class="si-ok"><${Icon} n="circle-check" size=${34} /><b>放上去了</b><p>${done.place.pages ? '網頁通常一兩分鐘後會更新。' : '檔案已經在你的儲存庫，再打開 GitHub Pages 就看得到。'}</p></div>${done.place.pages ? html`<${Row} icon="external-link" title=${done.url} href=${done.url} target="_blank" rel="noopener" /><div class="cz-line"><${Btn} icon="copy" onClick=${() => copyText(done.url, '網址複製好了')}>複製網址</${Btn}></div>` : html`<${Btn} kind="primary" block disabled=${!!busy} onClick=${turnOn}>打開 GitHub Pages</${Btn}>`}`}${left(done.built)}${wrong}${bar}</div>`;
  return html`<div class="si-pub"><${Found} list=${found} open=${open} /><${Options} label="怎麼放" cols=${2} value=${way} options=${[{ v: 'zip', label: '下載檔案', icon: 'download' }, { v: 'github', label: '放到 GitHub', icon: 'git-branch' }]} onChange=${(v) => { setWay(v); setErr(null); }} />
    ${way === 'github' && (link ? html`<${List}>${links.length > 1 ? html`<${Row} icon="git-branch" title="放到哪裡" end=${html`<${Select} label="連線" value=${link.id} options=${links.map((c) => ({ v: c.id, label: repoOf(c) || c.name }))} onChange=${setConn} />`} />` : html`<${Row} icon="git-branch" title=${repoOf(link) || link.name} sub=${[link.config.branch, link.config.folder].filter(Boolean).join(' / ') || '最外層'} />`}</${List}>` : html`<${Row} icon="plug" title="先連上你的 GitHub" sub="網站會放在你自己的儲存庫" onClick=${() => { close(); go('#/flow/connect'); }} />`)}
    <${Field} label="網站的網址" hint=${way === 'github' ? '不填就用 GitHub Pages 的' : '知道的話先填，分享圖和 RSS 才會有'} error=${badBase}><${Text} type="url" value=${site.baseUrl} onSave=${(baseUrl) => store.update(id, { baseUrl }, { undo: false })} clean=${(v) => v.trim()} placeholder="https://" /></${Field}>
    ${wrong}${bar || html`<${Btn} kind="primary" size="l" block disabled=${blocked || !!badBase || (way === 'github' && !link)} onClick=${way === 'zip' ? save : send}>${way === 'zip' ? '下載網站' : '看看會公開什麼'}</${Btn}>`}${bar && html`<${Btn} block onClick=${() => stop.current?.abort()}>停下來</${Btn}>`}</div>`;
}
