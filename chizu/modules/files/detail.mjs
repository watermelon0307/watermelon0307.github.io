// 一個檔案：內容放最大，下面是它的資訊、在哪裡用、資料夾、標籤、備註。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, routeOf, kindInfo, iconOf } from '../../core/registry.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Btn, IconBtn, Icon, Chip, Field, Area, TagField, menu, toast, useDebounced } from '../../core/ui.mjs';
import { fmtDate } from '../../core/time.mjs';
import { Viewer } from './viewers.mjs';
import { typeInfo, sizeText, secondsText } from './types.mjs';
import { change, setStar, setMark, setLabel, addTags, takeFrom, allFileTags } from './data.mjs';
import { LABELS } from './labels.mjs';
import { LabelField } from './labels-view.mjs';
import { sceneText, textOf } from './about.mjs';
import { Scene, isPicture } from './see-view.mjs';
import { fileMenu, nextFor, chooseBox, renameOne, saveOut, markDots } from './acts.mjs';

const IDEAS = ['草稿', '待確認', '已交稿'];                          // 還沒有標籤時給幾個起頭
const day = (iso) => (iso ? fmtDate(iso.slice(0, 10), { week: false }) : '');
export const facts = (r) => [r.ext ? `${r.ext.toUpperCase()} ${typeInfo(r.type).name}`.replace(/^(.+) \1$/, '$1') : typeInfo(r.type).name, sizeText(r.size), r.w && r.h ? `${r.w} × ${r.h}` : '', r.secs ? secondsText(r.secs) : '', r.taken ? `${day(r.taken)} 拍` : r.at ? `${day(r.at)} 加入` : ''].filter(Boolean);

// 備註停下來才存，不會一個字一步復原；切到別的檔案時把還沒存的補存
function NoteField({ r }) {
  const [v, setV] = useState(r.note), now = useRef(r.note), saved = useRef(r.note), put = () => { if (now.current !== saved.current) { saved.current = now.current; change([r.id], () => ({ note: now.current }), '改備註'); } }, late = useDebounced(put, 700); useEffect(() => put, []);
  return html`<${Area} value=${v} rows=${2} placeholder="這是什麼、為什麼留著" onInput=${(t) => { setV(t); now.current = t; late(); }} aria-label="備註" />`;
}
const Owner = ({ id }) => { const o = store.get(id); if (!o) return null; const to = !o.secret && routeOf(o); return html`<${to ? 'a' : 'span'} class="fx-own" href=${to || undefined}><${Icon} n=${o.secret ? 'lock' : iconOf(o)} /><span>${o.secret ? '鎖起來的內容' : titleOf(o)}</span><small>${kindInfo(o.kind).name}</small></${to ? 'a' : 'span'}>`; };

export function Detail({ r, full, onClose, onFull }) {
  usePlace({ title: `檔案「${r.name}」`, ids: r.obj ? [r.obj.id] : [], text: [sceneText(r), textOf(r.id)].filter(Boolean).join('\n').slice(0, 4000) }); const next = nextFor(r), tags = allFileTags().map(([t]) => t), boxes = r.boxes.map((b) => store.get(b)).filter((b) => b && !b.deletedAt);
  return html`<section class=${'fx-d' + (full ? ' is-full' : '')} aria-label=${r.name}>
    <header><${IconBtn} n=${full ? 'caret-left' : 'x'} label=${full ? '返回' : '關掉預覽'} onClick=${onClose} /><button type="button" class="fx-d-n" title="改名" onClick=${() => renameOne(r)}>${r.name}</button><${IconBtn} n="star" label=${r.star ? '拿掉星號' : '加星號'} on=${r.star} onClick=${() => setStar([r.id], !r.star)} />${!full && html`<${IconBtn} n="maximize-2" label="整頁打開" onClick=${onFull} />`}<${IconBtn} n="dots-three" label="更多" onClick=${(e) => menu(e.currentTarget, fileMenu(r, { open: full ? null : onFull }), { title: r.name })} /></header>
    <div class="fx-d-b"><div class="fx-d-v"><${Viewer} r=${r} /></div>
      <div class="fx-d-i"><p class="fx-facts">${facts(r).join('・')}</p><div class="fx-acts"><${Btn} size="s" icon="download" onClick=${() => saveOut([r])}>下載</${Btn}>${next.slice(0, 3).map((a) => html`<${Btn} key=${a.label} size="s" icon=${a.icon} onClick=${a.run}>${a.label}</${Btn}>`)}</div>
        ${isPicture(r) && !r.temp && html`<${Field} label="圖片描述"><${Scene} key=${r.id} id=${r.id} /></${Field}>`}
        <${Field} label="在哪裡用">${r.owners.length ? html`<div class="fx-owns">${r.owners.slice(0, 12).map((o) => html`<${Owner} key=${o.id} id=${o.id} />`)}</div>` : html`<p class="fx-quiet">${r.old ? '垃圾桶裡的內容還有用到' : '還沒有內容用到它'}</p>`}</${Field}>
        <${Field} label="資料夾"><div class="cz-chips">${boxes.map((b) => html`<${Chip} key=${b.id} icon="folder" onRemove=${() => { takeFrom([r.id], b.id); toast(`從「${b.title}」拿出來了`, { undo: true }); }}>${b.title}</${Chip}>`)}<button type="button" class="cz-chip is-ghost" onClick=${(e) => chooseBox(e.currentTarget, [r.id])}><${Icon} n="plus" /><span>放進資料夾</span></button></div></${Field}>
        ${Object.keys(LABELS).map((f) => html`<${LabelField} key=${f} f=${f} value=${r[f]} onPick=${(v) => setLabel([r.id], f, v)} />`)}
        <${Field} label="標籤"><${TagField} value=${r.tags} suggest=${tags.length ? tags : IDEAS} onChange=${(v) => addTags([r.id], v, r.tags.filter((t) => !v.includes(t)))} /></${Field}>
        <${Field} label="顏色">${markDots(r.mark, (k) => setMark([r.id], k))}</${Field}>
        <${Field} label="備註"><${NoteField} key=${r.id} r=${r} /></${Field}></div></div></section>`;
}
