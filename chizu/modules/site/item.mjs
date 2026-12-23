// 改一件：筆記的標題與摘要、作品的圖和文字、連結
import { html, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { Btn, DateField, Field, IconBtn, Img, Note, Row, TagField, Toggle, toast } from '../../core/ui.mjs';
import { pickPhotos } from '../countdown/photo.mjs';
import { cleanSlug, dropItem, entryOf, patchItem } from './data.mjs';
import { Text } from './fields.mjs';

const goodURL = (u) => !u || /^(https?:\/\/|mailto:)\S+$/i.test(u);
function Pictures({ x, set }) {
  const list = x.images || [], put = (images) => set({ images }, '改圖片'), swap = (i, d) => { const l = [...list]; [l[i], l[i + d]] = [l[i + d], l[i]]; put(l); };
  const add = async (e) => { try { const got = await pickPhotos({ max: 2400, multiple: true, at: e.currentTarget }); if (got.length) put([...list, ...got.map((blob) => ({ blob, alt: '' }))]); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  return html`<div class="si-pics">${list.map((m, i) => html`<figure key=${m.blob}><${Img} id=${m.blob} alt=${m.alt || ''} /><div><${Text} value=${m.alt} onSave=${(alt) => put(list.map((o) => (o === m ? { ...o, alt } : o)))} placeholder="這張圖裡有什麼" aria-label=${`第 ${i + 1} 張圖的說明`} />
    <span>${i > 0 && html`<${IconBtn} n="arrow-up" size="s" label="往前" onClick=${() => swap(i, -1)} />`}${i < list.length - 1 && html`<${IconBtn} n="arrow-down" size="s" label="往後" onClick=${() => swap(i, 1)} />`}<${IconBtn} n="trash-2" size="s" label="拿掉這張" onClick=${() => put(list.filter((o) => o !== m))} /></span></div></figure>`)}
    <${Btn} icon="image-plus" onClick=${add}>${list.length ? '再加圖片' : '放圖片'}</${Btn}></div>`;
}
export function ItemForm({ site, id, onGone }) {
  const pane = usePane(), x = site.items.find((i) => i.id === id), [more, setMore] = useState(false), [bad, setBad] = useState(''); if (!x) return html`<${Note}>這一件已經不在了</${Note}>`;
  const e = entryOf(x), set = (patch, label) => patchItem(site, id, patch, label), text = (k) => (v) => set({ [k]: v }), url = (v) => { if (goodURL(v)) { setBad(''); set({ url: v }); } else setBad('網址要用 https:// 開頭'); };
  const slug = (v) => { const s = cleanSlug(v); if (s && !site.items.some((i) => i.id !== id && i.slug === s)) set({ slug: s }); };
  return html`<div class="cz-form si-form">
    ${x.type === 'note' && (e.ok ? html`<${Row} icon="file-text" title=${titleOf(e.note)} sub="打開筆記來改內文" onClick=${() => pane.go('#/notes/' + x.ref)} />` : html`<${Note} tone="warn">${e.why}，不會放進網站</${Note}>`)}
    ${x.type === 'work' && html`<${Pictures} x=${x} set=${set} />`}
    <${Field} label="標題"><${Text} value=${x.title} onSave=${text('title')} placeholder=${x.type === 'note' ? e.title : '這件作品叫什麼'} maxlength="120" /></${Field}>
    ${x.type === 'link' && html`<${Field} label="網址" error=${bad}><${Text} type="url" value=${x.url} onSave=${url} clean=${(v) => v.trim()} placeholder="https://" /></${Field}>`}
    <${Field} label="一句介紹"><${Text} area rows=${2} value=${x.summary} onSave=${text('summary')} placeholder=${x.type === 'note' ? e.summary : ''} /></${Field}>
    ${x.type === 'work' && html`<${Field} label="內容"><${Text} area rows=${6} value=${x.text} onSave=${text('text')} placeholder="怎麼開始的、做了什麼、最後變成什麼樣子" /></${Field}><div class="cz-form-2"><${Field} label="你負責什麼"><${Text} value=${x.role} onSave=${text('role')} placeholder="攝影、設計" /></${Field}><${Field} label="連結" error=${bad}><${Text} type="url" value=${x.url} onSave=${url} clean=${(v) => v.trim()} placeholder="https://" /></${Field}></div><${Field} label="標籤"><${TagField} value=${x.tags || []} onChange=${(tags) => set({ tags })} /></${Field}>`}
    ${x.type !== 'link' && html`<${Field} label="日期"><${DateField} value=${x.date || e.date} onChange=${(date) => set({ date: date || '' })} /></${Field}>`}
    ${more ? html`<${Field} label="放在哪一區" hint="履歷和知識庫會照這個分組"><${Text} value=${x.section} onSave=${text('section')} placeholder="經歷、學歷、作品" /></${Field}>${x.type !== 'link' && html`<${Field} label="這一頁的網址" hint="已經公開過的話，改了舊連結會失效"><${Text} value=${x.slug} onSave=${slug} /></${Field}>`}` : null}
    <${Field} row label="先不要放上去"><${Toggle} label="先不要放上去" on=${!!x.hide} onChange=${(hide) => set({ hide }, hide ? '先不放' : '放回去')} /></${Field}>
    <div class="cz-line">${!more && html`<${Btn} size="s" kind="ghost" icon="sliders-horizontal" onClick=${() => setMore(true)}>更多設定</${Btn}>`}<${Btn} size="s" kind="ghost" icon="trash-2" onClick=${() => { onGone(); dropItem(site, id); toast('從網站拿掉了', { undo: true }); }}>從網站拿掉</${Btn}></div></div>`;
}
