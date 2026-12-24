// 編輯網站的三塊：內容、設計、資料
import { html, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { shortId } from '../../core/id.mjs';
import { useSort } from '../../core/ui/sort.mjs';
import { Btn, Empty, Field, Icon, IconBtn, Img, Row, Section, Seg, Toggle, List, menu, sheet, toast, useMore, cx } from '../../core/ui.mjs';
import { pickPhoto, pickPhotos } from '../countdown/photo.mjs';
import { colorsFor } from './build.mjs';
import { addLink, addNotes, addWorks, dropItem, entryOf, moveItem, patchItem } from './data.mjs';
import { DESIGNS, designOf, FONTS } from './design/index.mjs';
import { thumbSVG } from './design/thumb.mjs';
import { Text } from './fields.mjs';
import { pickNotes } from './pick.mjs';

const TYPE = { note: ['file-text', '筆記'], work: ['image', '作品'], link: ['link', '連結'] };
export const putSite = (site, patch, label = '改網站') => store.update(site.id, patch, { label });
/** 一次放好幾張照片時，問是同一件作品還是分開的 */
const askSplit = (n) => sheet(({ close }) => html`<${List}><${Row} icon="layers" title="同一件作品" sub=${`${n} 張圖放在一起`} onClick=${() => close('one')} /><${Row} icon="layout-grid" title=${`分成 ${n} 件`} sub="一張一件" onClick=${() => close('each')} /></${List}>`, { title: '這幾張是', size: 's' }).done;
async function addPhotos(site, pane, at) {
  let got; try { got = await pickPhotos({ max: 2400, multiple: true, at }); } catch (e) { return toast(e.message, { tone: 'bad' }); } if (!got.length) return;
  const how = got.length > 1 ? await askSplit(got.length) : 'one'; if (!how) return; const now = store.peek(site.id), pic = (blob) => ({ blob, alt: '' });
  const made = addWorks(now, how === 'one' ? [{ images: got.map(pic) }] : got.map((b) => ({ images: [pic(b)] }))); if (made.length === 1) pane.go(`#/site/${site.id}/${made[0].id}`); else toast(`放進 ${made.length} 件作品`, { undo: true });
}
async function addPages(site) { const ids = await pickNotes(site); if (ids?.length) { const n = addNotes(store.peek(site.id), ids); toast(`放進 ${n} 則筆記`, { undo: true, tone: 'ok' }); } }

export function Items({ site, onLook }) {
  const pane = usePane(), box = useRef(null), list = site.items, [show, more] = useMore(list.length, 80); useSort(box, { handle: '.si-grip', onSort: ({ id, index }) => moveItem(store.peek(site.id), id, index) });
  const link = () => { const x = addLink(site, { title: '', url: '' }); pane.go(`#/site/${site.id}/${x.id}`); };
  const add = html`<div class="si-add"><${Btn} icon="file-text" onClick=${() => addPages(site)}>筆記</${Btn}><${Btn} icon="image" onClick=${(e) => addPhotos(site, pane, e.currentTarget)}>作品</${Btn}><${Btn} icon="link" onClick=${link}>連結</${Btn}></div>`;
  if (!list.length) return html`<div class="si-none"><${Empty} icon="layout-template" title="放點東西進來" text="挑幾則筆記，或放幾張作品的照片" action=${add} /></div>`;
  const acts = (x, i) => [...(i ? [{ label: '移到最前面', icon: 'arrow-up-to-line', run: () => moveItem(site, x.id, 0) }, { label: '往上移', icon: 'arrow-up', run: () => moveItem(site, x.id, i - 1) }] : []), ...(i < list.length - 1 ? [{ label: '往下移', icon: 'arrow-down', run: () => moveItem(site, x.id, i + 1) }] : []), '-', { label: x.hide ? '放回去' : '先不要放上去', icon: x.hide ? 'eye' : 'eye-off', run: () => patchItem(site, x.id, { hide: !x.hide }, x.hide ? '放回去' : '先不放') }, { label: '從網站拿掉', icon: 'trash-2', danger: true, run: () => { dropItem(site, x.id); toast('從網站拿掉了', { undo: true }); } }];
  return html`${add}<div class="si-list" ref=${box} data-list="items">${list.slice(0, show).map((x, i) => { const e = entryOf(x), [icon, name] = TYPE[x.type]; return html`<div class=${cx('si-row', (x.hide || !e.ok) && 'is-off')} key=${x.id} data-id=${x.id}><span class="si-grip" aria-hidden="true"><${Icon} n="grip-vertical" /></span>
    <a href=${`#/site/${site.id}/${x.id}`} onClick=${() => onLook?.(x)}><i>${e.coverId ? html`<${Img} id=${e.coverId} alt="" />` : html`<${Icon} n=${icon} />`}</i><span><b>${e.title || '還沒有標題'}</b><small>${!e.ok ? e.why : x.hide ? '先不放' : [name, e.date?.slice(0, 10).replaceAll('-', '.')].filter(Boolean).join('・')}</small></span></a><${IconBtn} n="dots-three" label=${`「${e.title}」的更多`} onClick=${(ev) => menu(ev.currentTarget, acts(x, i))} /></div>`; })}${more}</div>`;
}
/** 八種設計的小圖。新的網站也用它來選 */
export const Designs = ({ site, value, onChange }) => html`<div class="si-ds" role="radiogroup" aria-label="設計">${DESIGNS.map((d) => html`<button type="button" role="radio" key=${d.id} aria-checked=${value === d.id} class=${cx(value === d.id && 'is-on')} onClick=${() => onChange(d.id)}><span dangerouslySetInnerHTML=${{ __html: thumbSVG(d.id, colorsFor({ design: d.id, ...(site && value === d.id && { palette: site.palette, accent: site.accent }) })) }}></span><b>${d.name}</b><small>${d.desc}</small></button>`)}</div>`;
export function Look({ site }) {
  const d = designOf(site.design), p = colorsFor(site);
  return html`<div class="si-look"><${Designs} site=${site} value=${d.id} onChange=${(design) => design !== site.design && putSite(site, { design, palette: null, accent: null, font: null }, '換設計')} />
    <${Section} title="顏色"><div class="si-ps" role="radiogroup" aria-label="配色">${d.palettes.map((c) => { const on = p.id === c.id; return html`<button type="button" role="radio" key=${c.id} aria-checked=${on} class=${cx(on && 'is-on')} onClick=${() => putSite(site, { palette: c.id, accent: null }, '換配色')}><i style=${{ background: `linear-gradient(135deg, ${c.bg} 0 50%, ${on ? p.acc : c.acc} 50%)` }}></i>${c.name}</button>`; })}</div>
      <label class="si-acc"><span>重點色</span><input type="color" value=${p.acc} onChange=${(e) => putSite(site, { accent: e.currentTarget.value }, '換重點色')} />${site.accent && html`<${Btn} size="s" kind="ghost" onClick=${() => putSite(site, { accent: null }, '用原本的顏色')}>用原本的</${Btn}>`}</label></${Section}>
    <${Section} title="字體"><${Seg} block label="字體" value=${site.font || d.font} options=${FONTS.map(({ v, label }) => ({ v, label }))} onChange=${(font) => putSite(site, { font }, '換字體')} /></${Section}></div>`;
}
function Links({ site }) {
  const list = site.links || [], put = (links) => putSite(site, { links }, '改連結'), at = (l, patch) => put(store.peek(site.id).links.map((o) => (o.id === l.id ? { ...o, ...patch } : o)));
  return html`<div class="si-links">${list.map((l) => html`<div key=${l.id}><${Text} value=${l.label} onSave=${(label) => at(l, { label })} placeholder="名稱" aria-label="連結名稱" /><${Text} type="url" value=${l.url} clean=${(v) => { const u = v.trim(); return !u || /^(https?:|mailto:)/i.test(u) ? u : 'https://' + u; }} onSave=${(url) => at(l, { url })} placeholder="網址" aria-label="連結網址" /><${IconBtn} n="x" size="s" label="拿掉這個連結" onClick=${() => put(list.filter((o) => o !== l))} /></div>`)}<${Btn} size="s" icon="plus" onClick=${() => put([...list, { id: shortId(6), label: '', url: '' }])}>加連結</${Btn}></div>`;
}
export function Info({ site }) {
  const set = (k) => (v) => putSite(site, { [k]: v }), face = async (e) => { try { const b = await pickPhoto({ max: 800, at: e.currentTarget }); if (b) putSite(site, { avatar: b }, '換照片'); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  return html`<div class="cz-form si-form"><${Field} label="網站名稱"><${Text} value=${site.title} onSave=${set('title')} maxlength="60" /></${Field}><${Field} label="一句介紹"><${Text} value=${site.tagline} onSave=${set('tagline')} placeholder="拍照、寫字，把走過的地方留下來" maxlength="120" /></${Field}>
    <${Field} label="名字"><${Text} value=${site.author} onSave=${set('author')} placeholder="你想用的名字" /></${Field}>
    <${Field} label="你的照片"><div class="si-face">${site.avatar ? html`<${Img} id=${site.avatar} alt="你的照片" /><${Btn} size="s" onClick=${face}>換一張</${Btn}><${Btn} size="s" kind="ghost" onClick=${() => putSite(site, { avatar: null }, '拿掉照片')}>拿掉</${Btn}>` : html`<${Btn} icon="image" onClick=${face}>放照片</${Btn}>`}</div></${Field}>
    <${Field} label="關於"><${Text} area rows=${5} value=${site.about} onSave=${set('about')} placeholder="你是誰、在做什麼、怎麼找到你" /></${Field}><${Field} label="電子郵件"><${Text} type="email" value=${site.email} onSave=${set('email')} clean=${(v) => v.trim()} placeholder="會公開在網站上" /></${Field}>
    <${Field} label="連結"><${Links} site=${site} /></${Field}><${Field} label="網站的網址" hint="有填，貼連結時才會出現分享圖"><${Text} type="url" value=${site.baseUrl} onSave=${set('baseUrl')} clean=${(v) => v.trim()} placeholder="https://" /></${Field}>
    <${Field} row label="不要讓搜尋引擎找到"><${Toggle} label="不要讓搜尋引擎找到" on=${!!site.noindex} onChange=${set('noindex')} /></${Field}></div>`;
}
