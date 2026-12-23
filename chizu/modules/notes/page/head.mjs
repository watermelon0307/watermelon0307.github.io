// 筆記最上面：封面、圖示與標題、一行資料。
import { html, useEffect, useLayoutEffect, useRef } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { blobs } from '../../../core/blobs.mjs';
import { usePane } from '../../../core/router.mjs';
import { Icon, IconBtn, Img, TagField, DateField, Field, menu, popover, pickIcon, pickFiles, toast } from '../../../core/ui.mjs';
import { fmtDate, fmtAgo, dateOf, timeOf } from '../../../core/time.mjs';
import { typeOf, dayOf } from '../data.mjs';
import { renameLinks } from '../links.mjs';
import { askType } from '../acts.mjs';
import { followName, isLate, planOf, planText } from '../todo.mjs';

// ---------- 封面與圖示 ----------
export async function pickCover(save) {
  const [f] = await pickFiles({ accept: 'image/*' });
  if (f) try { save({ cover: await blobs.put(f, { name: f.name }) }, { label: '加上封面' }); } catch (e) { toast(e.message, { tone: 'bad' }); }
}
export async function chooseIcon(anchor, note, save) { const v = await pickIcon(anchor, note.icon); if (v !== undefined) save({ icon: v }, { label: '換圖示' }); }
export function Cover({ note, save, locked }) {
  if (!note.cover) return null;
  const more = (e) => menu(e.currentTarget, [
    { label: '換一張', icon: 'image', run: () => pickCover(save) },
    { label: '靠上', icon: 'align-vertical-justify-start', run: () => save({ coverY: 15 }) }, { label: '置中', icon: 'align-vertical-justify-center', run: () => save({ coverY: 50 }) }, { label: '靠下', icon: 'align-vertical-justify-end', run: () => save({ coverY: 85 }) }, '-',
    { label: '拿掉封面', icon: 'trash-2', run: () => save({ cover: null }, { label: '拿掉封面' }) }
  ]);
  return html`<div class="nt-cover" style=${{ '--cy': (note.coverY ?? 50) + '%' }}><${Img} id=${note.cover} alt="" />${!locked && html`<${IconBtn} n="ellipsis" size="s" label="封面" onClick=${more} />`}</div>`;
}

// ---------- 標題 ----------
export function Title({ note, save, readOnly, toBody }) {
  const ref = useRef(), from = useRef(note.title), id = note.id;
  const fit = () => { const el = ref.current; if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } };
  useLayoutEffect(fit, [note.title]);
  useEffect(() => { const ro = new ResizeObserver(fit); ro.observe(ref.current.parentNode); return () => ro.disconnect(); }, []);
  // 離開標題才改別則裡的 [[舊名字]]，不然打到一半的名字也會被寫進去
  const leave = () => {
    const was = from.current, is = store.peek(id)?.title; from.current = is;
    if (!was || !is || was === is || note.sealed) return;
    followName(id, was); const n = renameLinks(was, is); if (n) toast(`${n} 則筆記裡的連結也改好了`, { undo: true });
  };
  const key = (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter' || (e.key === 'ArrowDown' && e.target.selectionEnd === e.target.value.length)) { e.preventDefault(); toBody(); }
  };
  return html`<div class="nt-head">${note.icon && html`<button type="button" class="nt-icon" aria-label="換圖示" disabled=${readOnly} onClick=${(e) => chooseIcon(e.currentTarget, note, save)}><${Icon} n=${note.icon} /></button>`}
    <textarea ref=${ref} class="nt-title" rows="1" value=${note.title || ''} placeholder="標題" aria-label="標題" readOnly=${readOnly} enterkeyhint="next" spellcheck=${false} onFocus=${() => { from.current = note.title; }} onBlur=${leave} onKeyDown=${key} onInput=${(e) => save({ title: e.target.value.replace(/\n+/g, ' ') }, { merge: 'title:' + id, label: '修改標題' })} /></div>`;
}

// ---------- 一行資料：標籤、日期、類型，按了就能改 ----------
function When({ note, save }) {
  return html`<div class="cz-form cz-pad nt-when"><${Field} label="這則筆記的日期"><${DateField} value=${dayOf(note)} onChange=${(day) => save({ day }, { label: '改筆記日期' })} /></${Field}>${note.createdAt && html`<p class="cz-dim">${fmtDate(dateOf(note.createdAt), { year: true })} ${timeOf(note.createdAt)} 建立<br />${fmtAgo(note.updatedAt)}修改</p>`}</div>`;
}
const Tags = ({ id, note, save }) => { const n = store.get(id) || note; return html`<div class="cz-pad nt-tagpop"><${TagField} value=${n.tags || []} onChange=${(tags) => save({ tags }, { label: '修改標籤', merge: 'tag' + id })} /></div>`; };
export function MetaLine({ note, save, badge }) {
  const pane = usePane(), tags = note.tags || [], type = typeOf(note.type), day = dayOf(note), todo = planOf(note);
  const editTags = (e) => popover(e.currentTarget, () => html`<${Tags} id=${note.id} note=${note} save=${save} />`, { width: 320 });
  return html`<div class="nt-line">${note.pinned && html`<span class="is-pin" title="釘選"><${Icon} n="pin" /></span>`}
    ${type.id !== 'block_document' && !note.daily && html`<button type="button" onClick=${(e) => askType(e.currentTarget, [note.id])}><${Icon} n=${type.icon} />${type.name}</button>`}
    ${tags.map((t) => html`<button type="button" key=${t} class="is-tag" onClick=${() => pane.go('#/notes/tag/' + encodeURIComponent(t))}>#${t}</button>`)}
    <button type="button" class=${tags.length ? 'is-add' : ''} onClick=${editTags} aria-label=${tags.length ? '改標籤' : undefined}><${Icon} n=${tags.length ? 'plus' : 'tag'} />${tags.length ? '' : '加標籤'}</button>
    ${!note.daily && html`<button type="button" onClick=${(e) => popover(e.currentTarget, () => html`<${When} note=${store.peek(note.id) || note} save=${save} />`, { width: 300 })}><${Icon} n="calendar" />${day ? fmtDate(day, { week: false }) : '今天'}</button>`}
    ${todo && html`<button type="button" class=${isLate(todo) ? 'is-late' : ''} onClick=${() => import('../ai/plan.mjs').then((m) => m.openPlan(note.id))}><${Icon} n=${todo.status === 'done' ? 'circle-check-big' : 'circle-check'} />${planText(todo)}</button>`}
    ${note.sealed && html`<button type="button" onClick=${() => import('../lock.mjs').then((m) => m.closeNote(note.id))}><${Icon} n="lock-open" />鎖起來</button>`}
    ${badge && html`<span><${Icon} n=${badge.icon || 'share-2'} />${badge.label}</span>`}</div>`;
}
