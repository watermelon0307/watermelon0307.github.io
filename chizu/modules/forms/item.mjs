// 編輯畫面裡的一題：沒選到時就是填的人看到的樣子，點一下原地變成可以改。
import { html, useRef, useEffect, useLayoutEffect } from '../../core/lib.mjs';
import { Icon, IconBtn, Toggle, menu, pickFiles, toast, useSort, moveIn, cx } from '../../core/ui.mjs';
import { blobs } from '../../core/blobs.mjs';
import { Question } from './fill/controls.mjs';
import { isPick, isAsked } from './fill/logic.mjs';
import { GROUPS, TYPE, options } from './model.mjs';
import { Pic } from './mini.mjs';

/** 會自己長高、看起來就是文字的輸入框 */
export function Grow({ value, onInput, onEnter, focus, class: c, ...p }) {
  const box = useRef(), fit = () => { const el = box.current; if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } };
  useLayoutEffect(fit, [value]); useEffect(() => { const ro = new ResizeObserver(fit); ro.observe(box.current); document.fonts?.ready.then(fit); if (focus) { box.current.focus({ preventScroll: true }); box.current.select(); } return () => ro.disconnect(); }, []);
  return html`<textarea ref=${box} rows="1" class=${cx('fz-grow', c)} value=${value || ''} onInput=${(e) => onInput(e.currentTarget.value.replace(/\n/g, onEnter ? ' ' : '\n'))} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.isComposing && onEnter) { e.preventDefault(); onEnter(e); } }} ...${p}></textarea>`;
}
export const typeMenu = (anchor, run, { title, only } = {}) => menu(anchor, GROUPS.flatMap(([, l], i) => [i > 0 && '-', ...l.filter(([id]) => !only || only(id)).map(([id, label, icon]) => ({ label, icon, run: () => run(id) }))]).filter(Boolean), { title });
export const pickPhoto = async () => { const [f] = (await pickFiles({ accept: 'image/*' })) || []; if (!f) return null; if (f.size > 30 * 1048576) { toast('照片太大了，換一張 30 MB 以內的', { tone: 'warn' }); return null; } return blobs.put(f); };

// ---------- 選項 ----------
const lines = (e) => { const t = e.clipboardData?.getData('text/plain') || '', l = t.split(/\r?\n/).map((x) => x.replace(/^\s*(?:[-*•·○●□☐]|\(?[A-Ha-h\d]{1,2}[.)、．])\s*/, '').trim()).filter(Boolean); return l.length > 1 ? l : null; };
/** 一列一個名稱的清單：Enter 加下一個、空的按倒退鍵刪掉、貼上多行會變成好幾個 */
export function Names({ list, onChange, mark, add, blank, priced, min = 1, tail }) {
  const box = useRef(), want = useRef(null), save = (l, id) => { want.current = id; onChange(l); };
  useEffect(() => { if (!want.current) return; const el = box.current?.querySelector(`[data-id="${want.current}"] input`); want.current = null; el?.focus({ preventScroll: true }); el?.select(); }); useSort(box, { handle: '.fz-grip', onSort: ({ id, index }) => onChange(moveIn(list, id, index)) });
  const put = (id, p) => onChange(list.map((o) => (o.id === id ? { ...o, ...p } : o))), more = (i, names = ['']) => { const l = options(names); save([...list.slice(0, i + 1), ...l, ...list.slice(i + 1)], l.at(-1).id); }, drop = (i) => { if (list.length > min) save(list.filter((_, k) => k !== i), list[i - 1]?.id || list[i + 1]?.id); };
  return html`<div class="fz-names" ref=${box}><div data-list="names">${list.map((o, i) => html`<div class="fz-name" key=${o.id} data-id=${o.id}><span class="fz-grip" aria-hidden="true"><${Icon} n="grip-vertical" size=${16} /></span>${mark && html`<i class=${'is-' + mark}>${mark === 'rank' ? i + 1 : ''}</i>`}
      <input type="text" value=${o.name} placeholder=${`${blank || '選項'} ${i + 1}`} aria-label=${`${blank || '選項'} ${i + 1}`} maxlength="200" onInput=${(e) => put(o.id, { name: e.currentTarget.value })} onPaste=${(e) => { const l = lines(e); if (!l) return; e.preventDefault(); const made = options(l); save([...list.slice(0, i), ...(o.name ? [o] : []), ...made, ...list.slice(i + 1)], made.at(-1).id); }} onKeyDown=${(e) => { if (e.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); more(i); } else if (e.key === 'Backspace' && !o.name && list.length > min) { e.preventDefault(); drop(i); } else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); const to = i + (e.key === 'ArrowUp' ? -1 : 1); if (to >= 0 && to < list.length) save(moveIn(list, o.id, to), o.id); } }} />
      ${priced && html`<input class="is-n" type="number" step="any" inputmode="decimal" value=${o.n ?? ''} placeholder="0" aria-label=${`${o.name || '選項'}的數字`} onInput=${(e) => put(o.id, { n: e.currentTarget.value === '' ? undefined : +e.currentTarget.value })} />`}<button type="button" class="fz-x" aria-label=${`拿掉 ${o.name || '選項'}`} disabled=${list.length <= min} onClick=${() => drop(i)}><${Icon} n="x" size=${16} /></button></div>`)}</div>
    <div class="fz-adds"><button type="button" onClick=${() => more(list.length - 1)}><${Icon} n="plus" size=${16} />${add || '加選項'}</button>${tail}</div></div>`;
}
function Pictures({ q, put }) {
  const list = q.options || [], set = (id, p) => put({ options: list.map((o) => (o.id === id ? { ...o, ...p } : o)) });
  const add = async () => { const fs = await pickFiles({ accept: 'image/*', multiple: true }); if (!fs?.length) return; const made = []; for (const f of [...fs].slice(0, 24)) made.push({ ...options([''])[0], img: await blobs.put(f) }); const blank = list.filter((o) => o.img || o.name); put({ options: [...blank, ...made] }); };
  return html`<div class="fz-pics">${list.map((o, i) => html`<div key=${o.id}><button type="button" class="fz-pic" aria-label=${o.img ? `換第 ${i + 1} 張圖` : `放第 ${i + 1} 張圖`} onClick=${async () => { const img = await pickPhoto(); if (img) set(o.id, { img }); }}>${o.img ? html`<${Pic} id=${o.img} />` : html`<${Icon} n="image-plus" size=${26} />`}</button><input type="text" value=${o.name} placeholder="名稱（可以不寫）" aria-label=${`第 ${i + 1} 張圖的名稱`} maxlength="80" onInput=${(e) => set(o.id, { name: e.currentTarget.value })} />${list.length > 1 && html`<button type="button" class="fz-x" aria-label=${`拿掉第 ${i + 1} 張`} onClick=${() => put({ options: list.filter((x) => x.id !== o.id) })}><${Icon} n="x" size=${16} /></button>`}</div>`)}<button type="button" class="fz-pic is-add" onClick=${add}><${Icon} n="plus" size=${22} /><span>加圖片</span></button></div>`;
}
const Tail = ({ q, put }) => (q.other ? html`<span class="fz-other">有「<input type="text" value=${q.otherName || '其他'} aria-label="其他選項的名稱" maxlength="20" style=${`width:${Math.max(3, [...(q.otherName || '其他')].length + 1)}em`} onInput=${(e) => put({ otherName: e.currentTarget.value })} />」可以自己寫<button type="button" class="fz-x" aria-label="拿掉其他" onClick=${() => put({ other: undefined, otherName: undefined })}><${Icon} n="x" size=${16} /></button></span>` : html`<button type="button" onClick=${() => put({ other: true })}>加「其他」</button>`);
function Body({ q, put }) {
  if (q.type === 'picture') return html`<${Pictures} q=${q} put=${put} />`; if (q.type === 'rank') return html`<${Names} list=${q.options || []} onChange=${(options) => put({ options })} mark="rank" />`;
  if (isPick(q)) return html`<${Names} list=${q.options || []} onChange=${(options) => put({ options })} mark=${q.type === 'multi' ? 'box' : q.type === 'select' ? 'rank' : 'dot'} priced=${q.priced} tail=${html`<${Tail} q=${q} put=${put} />`} />`;
  if (q.type === 'matrix') return html`<div class="fz-two"><div><h4>每一列問什麼</h4><${Names} list=${q.rows || []} onChange=${(rows) => put({ rows })} add="加一列" blank="項目" /></div><div><h4>可以選的答案</h4><${Names} list=${q.cols || []} onChange=${(cols) => put({ cols })} mark=${q.many ? 'box' : 'dot'} add="加答案" blank="答案" /></div></div>`;
  if (q.type === 'text' || q.type === 'page') return html`<${Grow} class="fz-desc" value=${q.desc} onInput=${(desc) => put({ desc })} placeholder=${q.type === 'text' ? '寫一段說明，網址會自動變成連結' : '這一頁的說明（可以不寫）'} aria-label="說明" />`;
  return null;
}

/** 一題。on：正在編輯；act：{ select, put, swap, copy, remove, move, more } */
export function Item({ q, n, mark, on, fresh, cond, calc, act, ctx, first, last, roomy }) {
  const t = TYPE.get(q.type), put = act.put, show = html`<${Question} q=${q} n=${n} mark=${mark} calc=${calc} set=${() => {}} ctx=${ctx} />`;
  if (!on) return html`<div class=${cx('fz-item', q.type === 'page' && 'is-page')} data-id=${q.id}><button type="button" class="fz-hit" aria-label=${`編輯：${q.title || t.name}`} onClick=${act.select} /><span class="fz-grip is-out" aria-hidden="true"><${Icon} n="grip-vertical" size=${18} /></span>${q.type === 'page' ? html`<div class="fz-break"><span>下一頁</span>${q.title && html`<strong>${q.title}</strong>`}</div>` : html`<div class="fz-show" inert>${show}</div>`}${cond && html`<p class="fz-cond"><${Icon} n="git-branch" size=${14} />${cond}</p>`}</div>`;
  const own = isPick(q) || ['matrix', 'rank', 'text', 'page'].includes(q.type);
  return html`<div class="fz-item is-on" data-id=${q.id}><div class="fz-bar"><button type="button" class="fz-type" aria-haspopup="menu" onClick=${(e) => typeMenu(e, act.swap, { title: '換題型' })}><${Icon} n=${t.icon} size=${17} /><span>${t.name}</span><${Icon} n="caret-down" size=${14} /></button><span class="sp" />
      ${isAsked(q) && html`<label class="fz-must"><span>必填</span><${Toggle} size="s" on=${!!q.required} label="必填" onChange=${(required) => put({ required })} /></label>`}${roomy && html`<${IconBtn} size="s" n="arrow-up" label="往上移" disabled=${first} onClick=${() => act.move(-1)} /><${IconBtn} size="s" n="arrow-down" label="往下移" disabled=${last} onClick=${() => act.move(1)} />`}
      <${IconBtn} size="s" n="dots-three" label="這一題的更多動作" onClick=${(e) => menu(e, [!roomy && !first && { label: '往上移', icon: 'arrow-up', run: () => act.move(-1) }, !roomy && !last && { label: '往下移', icon: 'arrow-down', run: () => act.move(1) }, { label: '再來一題一樣的', icon: 'copy', run: act.copy }, isAsked(q) && { label: '加條件', icon: 'git-branch', run: act.rule }, '-', { label: '刪掉這一題', icon: 'trash-2', danger: true, run: act.remove }])} /></div>
    <section class=${'ff-q ff-q-' + q.type}><${Grow} class="fz-title" value=${q.title} focus=${fresh} onInput=${(title) => put({ title })} onEnter=${act.enter} placeholder=${q.type === 'page' ? '這一頁的標題（可以不寫）' : q.type === 'text' ? '標題（可以不寫）' : '想問什麼'} aria-label="題目" />
      ${!own && q.desc !== undefined && html`<${Grow} class="fz-desc" value=${q.desc} onInput=${(desc) => put({ desc })} placeholder="補充說明" aria-label="補充說明" />`}${q.img && html`<div class="ff-img fz-has"><${Pic} id=${q.img} /><${IconBtn} n="x" size="s" kind="soft" label="拿掉圖片" onClick=${() => put({ img: undefined })} /></div>`}
      <${Body} q=${q} put=${put} />${!own && html`<div class="fz-show" inert><${Question} q=${{ ...q, desc: undefined, img: undefined }} title=${html`<span />`} calc=${calc} set=${() => {}} ctx=${ctx} /></div>`}</section>
    ${cond && html`<button type="button" class="fz-cond" onClick=${act.rule}><${Icon} n="git-branch" size=${14} />${cond}</button>`}${act.more && html`<button type="button" class="fz-more" onClick=${act.more}>更多設定<${Icon} n="caret-right" size=${14} /></button>`}</div>`;
}
