// 健康各頁共用的小零件：頁框、出錯時的說明、換一天、一行一行的清單、附件。
import { html, useState } from '../../core/lib.mjs';

import { blobs, useBlobUrl } from '../../core/blobs.mjs';
import { addDays, fmtDate, today } from '../../core/time.mjs';
import { Btn, Icon, IconBtn, Input, Page, Row, List, cx, lightbox, pickDate, pickFiles, toast } from '../../core/ui.mjs';
import { shortId } from '../../core/id.mjs';
import { keepFiles } from './data.mjs';

export const solo = () => document.documentElement.dataset.solo === 'health';
export const say = (e) => toast(e.message || '沒有記成，再試一次', { tone: 'bad' });
// 做一件事：成功就給「復原」，填錯就用白話說哪裡要改
export function attempt(fn, text, opts) { try { const r = fn(); if (text) toast(typeof text === 'function' ? text(r) : text, { undo: true, ...opts }); return r ?? true; } catch (e) { say(e); return null; } }
export function Frame({ title, note, children, actions, more, foot, wide, class: c }) { return html`<${Page} title=${title} note=${note} actions=${actions} more=${more} foot=${foot} back=${true} class=${cx('hl', wide && 'hl-w', c)}>${children}</${Page}>`; }
export function DayNav({ date, onChange, max = today() }) {
  return html`<div class="hl-day"><${IconBtn} n="chevron-left" label="前一天" onClick=${() => onChange(addDays(date, -1))} /><button type="button" onClick=${async (e) => { const d = await pickDate(e.currentTarget, date, { clear: false, max }); if (d) onChange(d); }}>${date === today() ? '今天' : date === addDays(today(), -1) ? '昨天' : fmtDate(date)}</button><${IconBtn} n="chevron-right" label="後一天" disabled=${date >= max} onClick=${() => onChange(addDays(date, 1))} /></div>`;
}
// 一行一件的清單：打完按 Enter 換下一行；extra 是每一行右邊要多放的東西
export function Lines({ items, onChange, placeholder, make = (text) => ({ id: shortId(6), text }), extra, lead, add = '加一項', field = 'text' }) {
  const [draft, set] = useState(''), put = () => { const t = draft.trim(); if (!t) return; onChange([...items, make(t)]); set(''); }, edit = (id, patch) => onChange(items.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  return html`<div class="hl-lines">${items.map((x) => html`<div class="hl-line" key=${x.id}>${lead?.(x, (p) => edit(x.id, p))}<div><textarea rows="1" class="hl-line-t" aria-label=${placeholder} value=${x[field]} ref=${grow} onInput=${(e) => { grow(e.target); edit(x.id, { [field]: e.target.value }); }} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.target.blur(); } }} onBlur=${(e) => { if (!e.target.value.trim()) onChange(items.filter((y) => y.id !== x.id)); }} />${extra?.(x, (p) => edit(x.id, p))}</div><${IconBtn} n="x" size="s" label=${`拿掉「${String(x[field]).slice(0, 12)}」`} onClick=${() => onChange(items.filter((y) => y.id !== x.id))} /></div>`)}
    <div class="hl-line is-new"><${Input} value=${draft} placeholder=${placeholder} onInput=${set} onEnter=${put} end=${html`<${IconBtn} n="plus" size="s" label=${add} disabled=${!draft.trim()} onClick=${put} />`} /></div></div>`;
}
function grow(el) { if (!el) return; el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }
const size = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
function FileRow({ f, onDrop }) { const u = useBlobUrl(f.id), pic = /^image\//.test(f.mime || ''); return html`<${Row} icon=${pic ? 'image' : 'file-text'} title=${f.name} sub=${size(f.size)} ...${pic ? { onClick: () => lightbox([{ blobId: f.id, caption: f.name }]) } : { href: u || undefined, target: '_blank' }} end=${html`<${IconBtn} n="x" size="s" label=${`拿掉「${f.name}」`} onClick=${onDrop} />`} />`; }
export function Files({ files, onChange }) {
  const [busy, set] = useState(false), pick = async () => { const l = await pickFiles({ accept: 'image/*,application/pdf,.doc,.docx,.txt', multiple: true }); if (!l.length) return; set(true); try { onChange([...files, ...(await keepFiles(l))]); } catch (e) { say(e); } finally { set(false); } };
  return html`<div class="hl-files">${files.length > 0 && html`<${List}>${files.map((f) => html`<${FileRow} key=${f.id} f=${f} onDrop=${() => { onChange(files.filter((x) => x.id !== f.id)); }} />`)}</${List}>`}<${Btn} icon="paperclip" busy=${busy} onClick=${pick}>${files.length ? '再加檔案' : '加照片或檔案'}</${Btn}></div>`;
}
export const Legend = ({ items }) => html`<ul class="hl-lg">${items.map(([c, t]) => html`<li key=${c}><i class=${c} />${t}</li>`)}</ul>`;
export { Icon, blobs };
