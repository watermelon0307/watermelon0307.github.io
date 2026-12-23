import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { addDays, today, fmtDate } from '../../core/time.mjs';
import { sheet, Field, Input, Options, Area, Btn, IconBtn, Img, Toggle, TagField, toast, pickObject, loadCSS } from '../../core/ui.mjs';
import { titleOf } from '../../core/registry.mjs';
import { pickPhoto } from '../countdown/photo.mjs';
import { add, setProps, TYPES } from './data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const HINT = { want: '例如：一台好的檯燈', go: '例如：去花蓮看海', do: '例如：學會煮滷肉', be: '例如：說話溫柔的人', gift: '例如：手沖咖啡壺' };
export function openEdit(id, init) { return sheet(({ close }) => html`<${Form} id=${id} init=${init} close=${close} />`, { title: id ? '修改願望' : '掛一個願望', icon: 'leaf' }).done; }
function Form({ id, init, close }) {
  const old = id && store.peek(id), [title, setTitle] = useState(old?.title || init?.title || ''), [p, setP] = useState({ type: 'want', why: '', ...init?.props, ...old?.props }), [err, setErr] = useState({}), [more, setMore] = useState(!!(p.url || p.tags?.length || p.by)), set = (x) => { setP((o) => ({ ...o, ...x })); setErr({}); }, gift = p.type === 'gift', cost = !['be'].includes(p.type), photo = p.photo?.[0]?.blobId;
  const save = () => {
    const bad = {}; if (!title.trim()) bad.title = '寫一下是什麼願望'; if (p.price !== undefined && p.price !== '' && !(+p.price >= 0)) bad.price = '價格只能是數字'; if (p.url && !/^https?:\/\/\S+$/.test(p.url)) bad.url = '網址要用 https:// 開頭'; if (Object.keys(bad).length) { if (bad.url) setMore(true); return setErr(bad); }
    const props = { ...p, price: p.price === '' || p.price == null ? null : +p.price, state: p.until ? 'wait' : p.state === 'wait' ? 'want' : p.state || 'want' }; let o;
    if (id) { o = store.tx('修改願望', () => { store.update(id, { title: title.trim() }); return setProps(id, props); }); toast('改好了', { undo: true }); } else { o = add({ title, ...props }); toast('掛上去了', { undo: true, tone: 'ok' }); } close(o);
  };
  return html`<form class="cz-form" onSubmit=${(e) => { e.preventDefault(); save(); }}>
    <${Options} label="種類" value=${p.type} options=${TYPES} onChange=${(type) => set({ type })} />
    <${Field} label=${gift ? '送什麼' : '願望'} error=${err.title}><${Input} value=${title} onInput=${(v) => { setTitle(v); setErr({}); }} placeholder=${HINT[p.type]} auto=${!id} maxlength="120" /></${Field}>
    ${gift && html`<div class="cz-form-2"><${Field} label="送給誰"><${Input} value=${p.forName || ''} onInput=${(forName) => set({ forName, person: null })} placeholder="名字" end=${html`<${IconBtn} n="contact" size="s" label="從人物裡挑" onClick=${async (e) => { const o = await pickObject(e.currentTarget, { kinds: ['person'], title: '送給誰' }); if (o) set({ forName: titleOf(o), person: o.id }); }} />`} /></${Field}><${Field} label="哪天之前"><${Input} type="date" value=${p.by || ''} onInput=${(by) => set({ by: by || null })} /></${Field}></div>`}
    ${cost && html`<${Field} label=${p.type === 'go' ? '大概要多少' : '價格'} error=${err.price}><${Input} type="number" inputmode="decimal" min="0" value=${p.price ?? ''} onInput=${(price) => set({ price })} placeholder="可以不填" end=${html`<span class="cz-dim">元</span>`} /></${Field}>`}
    ${!gift && html`<${Field} label="為什麼想要"><${Area} value=${p.why || ''} onInput=${(why) => set({ why })} rows=${2} placeholder="寫給以後猶豫的自己" /></${Field}>`}
    ${p.type === 'want' && !p.done && html`<${Field} row label="放三十天再決定" hint=${p.until ? `${fmtDate(p.until)}再問你一次` : '不急著買的時候用'}><${Toggle} label="放三十天再決定" on=${!!p.until} onChange=${(on) => set({ until: on ? addDays(today(), 30) : null })} /></${Field}>`}
    <div class="cz-line">${photo ? html`<span class="wi-th"><${Img} id=${photo} alt="" /><${IconBtn} n="x" size="s" kind="glass" label="拿掉照片" onClick=${() => set({ photo: [] })} /></span>` : html`<${Btn} size="s" icon="image" onClick=${async (e) => { try { const b = await pickPhoto({ at: e.currentTarget }); if (b) set({ photo: [{ blobId: b }] }); } catch (e) { toast(e.message, { tone: 'bad' }); } }}>放照片</${Btn}>`}${!more && html`<${Btn} size="s" kind="plain" icon="caret-down" onClick=${() => setMore(true)}>更多</${Btn}>`}</div>
    ${more && html`<${Field} label="連結" error=${err.url}><${Input} type="url" value=${p.url || ''} onInput=${(url) => set({ url: url.trim() })} placeholder="https://" /></${Field}><${Field} label="標籤"><${TagField} value=${p.tags || []} onChange=${(tags) => set({ tags })} /></${Field}>`}
    <${Btn} kind="primary" size="l" block type="submit">${id ? '儲存' : '掛到樹上'}</${Btn}></form>`;
}
