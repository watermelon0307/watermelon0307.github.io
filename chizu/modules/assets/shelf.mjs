// 素材的架子：一格一格的小圖，左邊挑種類。作品裡的「素材」分頁和素材箱用同一份。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';
import { Btn, Chip, Empty, Icon, Search, copyText, cx, download, menu, sheet, toast, useFileDrop, Toggle } from '../../core/ui.mjs';
import { has } from '../../core/find.mjs';
import { store } from '../../core/store.mjs';
import { sceneText } from '../files/about.mjs';
import { works } from '../creator/data.mjs';
import { WorkPage } from '../creator/work.mjs';
import { KINDS, assets, fileOf, formatOf, formatsIn, kindOf } from './data.mjs';
import { credits, lacking, licenseOf, rightsOf } from './licenses.mjs';
import { AssetThumb } from './thumb.mjs';
import { addFiles, askRights, editAsset, paletteFrom } from './add.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const RIGHTS = [['lack', '授權還不清楚', (a) => lacking(a).length > 0], ['sell', '可以商用', (a) => rightsOf(a).commercial === true], ['credit', '要標示作者', (a) => rightsOf(a).credit === true], ['nosell', '不能商用', (a) => rightsOf(a).commercial === false]];
// 圖片描述寫在檔案櫃那一份上，用檔案編號對
const memo = new WeakMap(), scenes = () => { const l = store.all('media'); let m = memo.get(l); if (!m) memo.set(l, m = new Map(l.filter((o) => o.scene).map((o) => [o.blobId, sceneText(o)]))); return m; };
export const matches = (a, f) => (!f.kind || (a.kind || 'other') === f.kind) && (!f.ext || formatOf(a) === f.ext) && (!f.right || RIGHTS.find((r) => r[0] === f.right)[2](a)) && (!f.work || (a.works || []).includes(f.work)) && (!f.tag || (a.tags || []).includes(f.tag)) && (!f.q?.trim() || has([a.title, a.author, a.source, a.note, licenseOf(a.license)?.name, kindOf(a.kind).name, formatOf(a), fileOf(a)?.name, scenes().get(fileOf(a)?.id), ...(a.tags || [])].filter(Boolean).join(' '), f.q));

export function Grid({ list, on, href = (a) => '#/assets/' + a.id }) { return html`<ul class="az-grid">${list.map((a) => { const bad = lacking(a); return html`<li key=${a.id}><a href=${href(a)} class=${on === a.id ? 'is-on' : ''} aria-current=${on === a.id ? 'true' : undefined}><${AssetThumb} a=${a} /><b>${a.title}</b><small>${bad.length ? html`<em title=${bad.join('、')}><${Icon} n="circle-alert" />${bad[0]}</em>` : licenseOf(a.license)?.name}</small></a></li>`; })}</ul>`; }
export const addMenu = (e, { workId, done } = {}) => menu(e.currentTarget, [{ label: '從裝置選檔案', icon: 'upload', hint: '可以一次很多個', run: async () => { const made = await addFiles({ workId }); done?.(made); } }, { label: '從圖片抓色票', icon: 'pipette', run: async () => { const a = await paletteFrom({ workId }); if (a) done?.([a]); } }, { label: '只記資料', icon: 'link', hint: '檔案放在別的地方', run: async () => { const a = await editAsset(null, { works: workId ? [workId] : [] }); if (a) done?.([a]); } }], { title: '放素材' });
/** 作品最後要列出來的名單 */
export function openCredits(list, title) {
  const Body = () => { const [all, setAll] = useState(false), text = credits(list, KINDS, { all }); return html`<div class="az-cred"><label><span>不用標示的也列出來</span><${Toggle} on=${all} onChange=${setAll} label="全部都列" /></label>${text ? html`<pre>${text}</pre><footer><${Btn} icon="download" onClick=${() => download(text, `${title} 標示名單.txt`, 'text/plain')}>存成文字檔</${Btn}><${Btn} kind="primary" icon="copy" onClick=${async () => { await copyText(text); toast('複製好了'); }}>複製</${Btn}></footer>` : html`<p class="az-say">這些素材都不用標示作者。</p>`}</div>`; };
  return sheet(() => html`<${Body} />`, { title: '標示名單', size: 'm' });
}
/** 篩選加格子。side：寬的時候篩選放左邊；children：右邊的詳細資料 */
export function Shelf({ workId, on, start = {}, children, side = true }) {
  const pane = usePane(), all = assets.all(), base = useMemo(() => (workId ? all.filter((a) => (a.works || []).includes(workId)) : all), [all, workId]), [f, setF] = useState({ kind: '', ext: '', right: '', work: '', tag: '', q: '', ...start }), box = useRef(), set = (p) => setF({ ...f, ...p }), given = [start.work, start.right, start.kind, start.ext, start.q];
  useEffect(() => { if (given.some(Boolean)) setF((o) => ({ ...o, tag: '', ...start })); }, given);          // 從別的地方帶條件連過來；打開單一素材時網址沒有條件，篩選要留著
  const kinds = KINDS.map((k) => [k, base.filter((a) => (a.kind || 'other') === k.id).length]).filter(([, n]) => n), lack = base.filter((a) => lacking(a).length).length, list = base.filter((a) => matches(a, f)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), tags = [...new Set(base.flatMap((a) => a.tags || []))].slice(0, 14), used = works().filter((w) => all.some((a) => (a.works || []).includes(w.id))), wide = side && pane.size === 'wide', forms = formatsIn(base.filter((a) => !f.kind || (a.kind || 'other') === f.kind)).slice(0, 12);
  useFileDrop(box, (d) => addFiles({ workId, files: [...(d.files || d)] })); const opt = (key, v, name, n, icon) => html`<button type="button" key=${v || 'all'} class=${cx(f[key] === v && 'is-on')} aria-pressed=${f[key] === v} onClick=${() => set({ [key]: f[key] === v ? '' : v })}>${icon && html`<${Icon} n=${icon} />`}<span>${name}</span>${n > 0 && html`<em>${n}</em>`}</button>`;
  const filter = (e) => menu(e.currentTarget, [forms.length > 1 && { label: f.ext ? `格式：${f.ext.toUpperCase()}` : '格式', icon: 'file', sub: [{ label: '全部', checked: !f.ext, run: () => set({ ext: '' }) }, ...forms.map(([x, n]) => ({ label: `${x.toUpperCase()}　${n}`, checked: f.ext === x, run: () => set({ ext: f.ext === x ? '' : x }) }))] }, forms.length > 1 && '-', ...RIGHTS.map(([v, label]) => ({ label, checked: f.right === v, run: () => set({ right: f.right === v ? '' : v }) })), ...(!workId && used.length ? ['-', ...used.map((w) => ({ label: w.title, icon: 'folder', checked: f.work === w.id, run: () => set({ work: f.work === w.id ? '' : w.id }) }))] : [])].filter(Boolean), { title: '只看' }), narrowed = f.right || f.work || f.tag || f.ext;
  if (!base.length) return html`<div ref=${box}><${Empty} icon="shapes" title=${workId ? '這個作品還沒有素材' : '把用過的素材收在一起'} text="圖、模型、音效、字體。放進來的時候順便記下作者和授權，要公開的時候就不用再找。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${(e) => addMenu(e, { workId })}>放素材</${Btn}>`} /></div>`;
  return html`<div class=${cx('az', wide && 'has-side', children && 'has-detail')} ref=${box}>
    ${wide && html`<nav class="az-side" aria-label="篩選">${opt('kind', '', '全部', base.length, 'layout-grid')}${kinds.map(([k, n]) => opt('kind', k.id, k.name, n, k.icon))}${forms.length > 1 && html`<h3>格式</h3>${forms.map(([x, n]) => opt('ext', x, x.toUpperCase(), n))}`}<h3>授權</h3>${RIGHTS.map(([v, name, test]) => opt('right', v, name, base.filter(test).length))}${!workId && used.length > 0 && html`<h3>作品</h3>${used.map((w) => opt('work', w.id, w.title, all.filter((a) => (a.works || []).includes(w.id)).length))}`}${tags.length > 0 && html`<h3>標籤</h3><p>${tags.map((t) => html`<${Chip} key=${t} size="s" on=${f.tag === t} onClick=${() => set({ tag: f.tag === t ? '' : t })}>${t}</${Chip}>`)}</p>`}</nav>`}
    <div class="az-main"><div class="az-top"><${Search} value=${f.q} onInput=${(q) => set({ q })} placeholder="找名稱、作者、標籤、格式" />${!wide && html`<${Btn} size="s" icon="list-filter" on=${!!narrowed} onClick=${filter}>${f.right ? RIGHTS.find((r) => r[0] === f.right)[1] : f.work ? works().find((w) => w.id === f.work)?.title : f.ext ? f.ext.toUpperCase() : '篩選'}</${Btn}>`}</div>
      ${!wide && kinds.length > 1 && html`<div class="az-kinds">${[[{ id: '', name: '全部' }, base.length], ...kinds].map(([k, n]) => html`<${Chip} key=${k.id || 'all'} on=${f.kind === k.id} onClick=${() => set({ kind: k.id, ext: '' })}>${k.name} ${n}</${Chip}>`)}</div>`}
      ${lack > 0 && f.right !== 'lack' && !f.q && html`<button type="button" class="az-lack" onClick=${() => set({ right: 'lack', kind: '' })}><${Icon} n="circle-alert" /><span>${lack} 個素材的授權還不清楚</span><${Icon} n="chevron-right" /></button>`}
      ${f.right === 'lack' && list.length > 1 && html`<div class="az-lack is-on"><span>缺授權、作者或來源的 ${list.length} 個</span><${Btn} size="s" onClick=${() => askRights(list)}>一起填</${Btn}></div>`}
      ${list.length ? html`<${Grid} list=${list} on=${on} href=${workId ? undefined : (a) => '#/assets/' + a.id} />` : html`<${Empty} small icon="search" title="沒有符合的素材" action=${html`<${Btn} onClick=${() => setF({ kind: '', ext: '', right: '', work: '', tag: '', q: '' })}>看全部</${Btn}>`} />`}</div>${children}</div>`;
}
/** 作品裡的「素材」分頁 */
export function WorkShelf({ w }) {
  const list = assets.all().filter((a) => (a.works || []).includes(w.id)), sell = w.work.type !== 'world' && list.filter((a) => rightsOf(a).commercial === false);
  return html`<${WorkPage} w=${w} tab="assets" actions=${list.length > 0 && html`<${Btn} icon="plus" onClick=${(e) => addMenu(e, { workId: w.id })}>放素材</${Btn}>`} more=${() => [{ label: '標示名單', icon: 'quote', run: () => openCredits(list, w.title) }, list.length > 1 && { label: `一起改這 ${list.length} 個`, icon: 'pencil-line', run: () => askRights(list) }, { label: '打開素材箱', icon: 'shapes', run: () => import('../../core/router.mjs').then((m) => m.go('#/assets')) }].filter(Boolean)}>${sell && sell.length > 0 && html`<p class="az-warn"><${Icon} n="circle-alert" /><span>如果要賣這個作品，有 ${sell.length} 個素材不能用：${sell.slice(0, 3).map((a) => a.title).join('、')}${sell.length > 3 ? '⋯' : ''}</span></p>`}<${Shelf} workId=${w.id} side=${false} /></${WorkPage}>`;
}
