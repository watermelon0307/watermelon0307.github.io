// 素材箱：架子在左，點一個在右邊看清楚；手機上點進去是一整頁。
import { html, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';
import { Btn, Chip, Icon, IconBtn, Page, copyText, download, menu, pickFiles, removeObject, toast, useAsync } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Gone, money, shortDate } from '../home/life/kit.mjs';
import { keep } from '../home/life/photo.mjs';
import { sizeText } from '../files/types.mjs';
import { Viewer, tempRow } from '../files/viewers.mjs';
import { Scene, isPicture } from '../files/see-view.mjs';
import { typeOf } from '../files/types.mjs';
import { workOf, workUrl } from '../creator/data.mjs';
import { assets, extOf, fileOf, kindOf } from './data.mjs';
import { creditLine, lacking, rightsOf } from './licenses.mjs';
import { AssetThumb, useFont } from './thumb.mjs';
import { editAsset, askRights } from './add.mjs';
import { Shelf, addMenu, matches, openCredits } from './shelf.mjs';

loadCSS(new URL('../files/style.css', import.meta.url).href);
export default function Assets({ path = [], query = {} }) {
  const pane = usePane(), all = assets.all(), a = path[0] ? assets.get(path[0]) : null, start = { work: query.work || '', right: query.right || '', kind: query.kind || '', ext: (query.format || '').toLowerCase(), q: query.q || '' }; if (path[0] && !a) return html`<${Gone} what="這個素材" home="#/assets" />`;
  usePlace(a ? { title: `素材「${a.title}」`, ids: [a.id], text: () => `${kindOf(a.kind).name}　${creditLine(a)}　${rightsOf(a).license?.name || '沒寫授權'}　${a.note || ''}` } : { title: '素材箱', ids: [], text: () => all.slice(0, 60).map((x) => `${x.title}（${kindOf(x.kind).name}，${rightsOf(x).license?.name || '沒寫授權'}）`).join('、') });
  if (a && pane.size !== 'wide') return html`<${Page} title=${a.title} back=${() => pane.go('#/assets', { replace: true })} more=${() => menuOf(a, pane)} actions=${html`<${IconBtn} n="pencil-line" label="編輯" onClick=${() => editAsset(a)} />`} class="az-page"><${Detail} a=${a} /></${Page}>`;
  const shown = all.filter((x) => matches(x, start));
  return html`<${Page} wide title="素材箱" actions=${all.length > 0 && html`<${Btn} icon="plus" onClick=${(e) => addMenu(e, { done: (l) => l?.length === 1 && pane.go('#/assets/' + l[0].id) })}>放素材</${Btn}>`} more=${() => [{ label: '標示名單', icon: 'quote', run: () => openCredits(shown, '素材') }, { label: '提示詞庫', icon: 'message-square-quote', run: () => pane.go('#/prompts') }, { label: '用表格看', icon: 'table', run: () => pane.go(assets.table()) }]}>
    <${Shelf} on=${a?.id} start=${start}>${a && html`<aside class="az-d" key=${a.id} aria-label=${a.title}><header><h2>${a.title}</h2><${IconBtn} n="pencil-line" label="編輯" onClick=${() => editAsset(a)} /><${IconBtn} n="ellipsis" label="更多" onClick=${(e) => menu(e.currentTarget, menuOf(a, pane))} /><${IconBtn} n="x" label="關掉" onClick=${() => pane.go('#/assets', { replace: true })} /></header><${Detail} a=${a} /></aside>`}</${Shelf}></${Page}>`;
}
const menuOf = (a, pane) => [fileOf(a)?.blobId && { label: '存到這台裝置', icon: 'download', run: async () => { const b = await blobs.blob(fileOf(a).blobId); if (b) download(b, fileOf(a).name); else toast('檔案不在這台裝置上，等同步完再試', { tone: 'warn' }); } }, { label: '來源與授權', icon: 'scale', run: () => askRights([a]) }, { label: '複製標示文字', icon: 'quote', run: async () => { await copyText(creditLine(a)); toast('複製好了'); } }, !fileOf(a) && { label: '補上檔案', icon: 'upload', run: async () => { const [f] = await pickFiles({}) || []; if (f) assets.save(a.id, { files: [await keep(f, f.name)] }, { label: '補上檔案' }); } }, '-', { label: '刪除', icon: 'trash-2', danger: true, run: () => { pane.go('#/assets', { replace: true }); removeObject(store.peek(a.id)); } }].filter(Boolean);

function FontLook({ id }) { const name = useFont(id), [text, set] = useState('海退了，郵局開門了'); return html`<div class="az-font" style=${name ? { fontFamily: `'${name}', var(--f-ui)` } : undefined}><input value=${text} aria-label="試打幾個字" onInput=${(e) => set(e.target.value)} /><p>${text}</p><small>ABCDEFGHIJKLM abcdefghijklm 0123456789</small><small>，。！？「」⋯⋯——</small></div>`; }
const Swatches = ({ list }) => html`<div class="az-sw">${list.map((c, i) => html`<button type="button" key=${i} onClick=${async () => { await copyText(c.hex); toast(`${c.hex} 複製好了`); }}><i style=${{ background: c.hex }} /><b>${c.name || ''}</b><code>${c.hex}</code></button>`)}</div>`;
function Look({ a }) {
  const f = fileOf(a), [blob] = useAsync(async () => (f?.blobId ? (await blobs.blob(f.blobId)) || false : null), [f?.blobId]);
  if (a.colors?.length) return html`<${Swatches} list=${a.colors} />`; if (a.kind === 'font' && f?.blobId) return html`<${FontLook} id=${f.blobId} />`;
  if (!f) return a.photo?.length || a.kind === 'font' ? html`<div class="az-look is-still"><${AssetThumb} a=${a} /></div>` : html`<div class="az-look is-none"><${Icon} n=${kindOf(a.kind).icon} size=${30} /><small>檔案沒有放在這裡</small></div>`;
  return html`<div class="az-look">${blob ? html`<${Viewer} r=${{ ...tempRow(new File([blob], f.name, { type: f.mime || blob.type })), id: f.blobId }} />` : blob === false ? html`<div class="is-none"><${AssetThumb} a=${a} /><small>原檔在另一台裝置上</small></div>` : html`<${AssetThumb} a=${a} />`}</div>`;
}
const YES = (v, yes, no, dunno) => (v === true ? ['is-ok', 'check', yes] : v === false ? ['is-no', 'x', no] : ['', 'circle-help', dunno]);
export function Detail({ a }) {
  const r = rightsOf(a), l = r.license, f = fileOf(a), bad = lacking(a), used = (a.works || []).map((id) => workOf(id)).filter(Boolean), prompt = a.prompt && store.get(a.prompt), row = (k, v) => v && html`<div key=${k}><dt>${k}</dt><dd>${v}</dd></div>`;
  return html`<div class="az-db"><${Look} a=${a} />
    <section class="az-r"><header><h3>${l ? l.name : '還沒寫授權'}</h3>${bad.length > 0 && html`<${Btn} size="s" onClick=${() => askRights([a])}>補上</${Btn}>`}</header><p>${l ? l.say : '不知道能不能用的素材，公開作品前要先弄清楚。'}</p>
      ${l && html`<ul>${[YES(r.commercial, '可以商用', '不能商用', '商用要確認'), YES(l.edit, '可以修改', '不能修改', '修改要確認'), r.credit === true ? ['is-need', 'quote', '要標示作者'] : r.credit === false ? ['is-ok', 'check', '不用標示'] : ['', 'circle-help', '標示要確認']].map(([c, icon, text]) => html`<li key=${text} class=${c}><${Icon} n=${icon} />${text}</li>`)}</ul>`}${bad.length > 0 && l && html`<p class="az-bad">${bad.join('、')}</p>`}</section>
    <dl>${row('種類', kindOf(a.kind).name + (extOf(a) ? `・${extOf(a).toUpperCase()}` : ''))}${row('作者', a.author)}${row('來源', a.source && (/^https?:\/\//.test(a.source) ? html`<a href=${a.source} target="_blank" rel="noopener noreferrer">${a.source.replace(/^https?:\/\/(www\.)?/, '')}</a>` : a.source))}${row('授權說明', l?.url && html`<a href=${l.url} target="_blank" rel="noopener noreferrer">看 ${l.name} 的條款</a>`)}${row('用在', used.length > 0 && used.map((w) => html`<a key=${w.id} href=${workUrl(w.id, 'assets')}>${w.title}</a>`))}${row('提示詞', prompt && html`<a href=${'#/prompts/' + prompt.id}>${prompt.title}</a>`)}${row('檔案', f && `${f.name}　${sizeText(f.size)}`)}${row('買的', [a.price && money(a.price), a.bought && shortDate(a.bought)].filter(Boolean).join('・'))}</dl>
    ${f?.blobId && isPicture({ type: typeOf(f.name, f.mime), ext: extOf(a) }) && html`<section class="az-see"><h3>圖片描述</h3><${Scene} key=${f.blobId} id=${f.blobId} /></section>`}
    ${a.tags?.length > 0 && html`<p class="az-tags">${a.tags.map((t) => html`<${Chip} key=${t} size="s">${t}</${Chip}>`)}</p>`}${a.note && html`<p class="az-note">${a.note}</p>`}</div>`;
}
