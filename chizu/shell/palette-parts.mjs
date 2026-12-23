// 搜尋列的零件：條件膠囊、一列結果、右邊的預覽。
import { html, useEffect, useState, useMemo } from '../core/lib.mjs';
import { kindInfo, titleOf, iconOf } from '../core/registry.mjs';
import { fmtAgo } from '../core/time.mjs';
import { kindLabel } from './palette-groups.mjs';
import { Icon, Kbd } from '../core/ui/base.mjs';
import { cx, isPhone, showKey, useAsync } from '../core/ui/hooks.mjs';
import { useBlobUrl } from '../core/blobs.mjs';
import { thumbOf } from '../modules/files/about.mjs';

const TINT = { yellow: 'cheese', gold: 'cheese', orange: 'caramel', brown: 'cocoa', purple: 'taro', green: 'matcha', pink: 'strawberry', red: 'strawberry', blue: 'sea', cyan: 'sea', black: 'ink', gray: 'ink-3', white: 'surface', cream: 'bg' };
const ICON = { time: 'clock', kind: 'shapes', has: 'paperclip', state: 'circle-check', who: 'user' };

/** 這句話被看成什麼：每一個都能單獨拿掉，拿掉的留一個淡的可以加回來 */
export function Chips({ chips, off, onToggle }) {
  return html`${chips.map((c) => html`<button type="button" key=${c.id} class="sf-chip" aria-label=${`條件：${c.label}。按一下拿掉`} onClick=${() => onToggle(c)}>${c.type === 'color' ? html`<i class="sf-tint" style=${{ background: `var(--${TINT[c.value] || 'ink-3'})` }} />` : html`<${Icon} n=${ICON[c.type] || 'filter'} size=${14} />`}${c.label}${c.hint && c.hint !== c.label && html`<small>${c.hint}</small>`}<${Icon} n="x" size=${13} /></button>`)}
    ${off.map((c) => html`<button type="button" key=${'-' + c.id} class="sf-chip is-off" aria-label=${`加回條件：${c.label}`} onClick=${() => onToggle(c)}><${Icon} n="plus" size=${13} />${c.label}</button>`)}`;
}

const Lit = ({ parts }) => parts.map((p, i) => (p.on ? html`<mark key=${i}>${p.t}</mark>` : p.t));
function Pic({ id, icon }) {
  const [small] = useAsync(() => thumbOf(id).then((b) => b || null, () => null), [id]), [url, setUrl] = useState('');
  useEffect(() => { if (!(small instanceof Blob)) return; const u = URL.createObjectURL(small); setUrl(u); return () => URL.revokeObjectURL(u); }, [small]);
  return url ? html`<img class="sf-pic" src=${url} alt="" />` : small === undefined ? html`<span class="sf-pic" />` : html`<${Big} id=${id} icon=${icon} class="sf-pic" />`;
}
const Big = ({ id, icon, class: c }) => { const u = useBlobUrl(id); return u ? html`<img class=${c} src=${u} alt="" loading="lazy" decoding="async" />` : html`<span class=${c}><${Icon} n=${icon} /></span>`; };

export function ResultRow({ it, i, on, onHover, onFire, tools }) {
  const parts = (text, marks) => (tools ? (marks ? tools.slices(text, marks) : tools.lit(text, tools.terms)) : [{ t: text }]);
  return html`<button type="button" role="option" id=${'sf-' + i} aria-selected=${on} class=${cx(on && 'is-on')} onMouseMove=${onHover} onClick=${onFire}>
    ${it.pic ? html`<${Pic} id=${it.pic} icon=${it.icon} />` : html`<span class=${cx('sf-ic', it.tone && 't-' + it.tone)}><${Icon} n=${it.icon} /></span>`}
    <span class="sf-tx"><b><${Lit} parts=${parts(it.title)} /></b>${(it.sub || it.place) && html`<small>${it.place && html`<i class="sf-at">${it.place}</i>`}${it.sub && html`<${Lit} parts=${parts(it.sub, it.marks)} />`}</small>`}</span>
    ${it.meta && html`<span class="sf-meta">${it.meta}</span>`}${it.keys && !isPhone.value && html`<${Kbd}>${showKey(it.keys)}</${Kbd}>`}${it.more && html`<${Icon} n="chevron-right" size=${16} />`}</button>`;
}

/** 右邊的預覽：命中的那幾段，點了直接到那裡 */
export function Preview({ it, tools, words, onOpen }) {
  const o = it?.object, list = useMemo(() => { if (!o || !tools) return []; const hit = words ? tools.places(o, words) : []; return hit.length ? hit : tools.opening(o); }, [o, tools, words]);
  if (!it) return null;
  if (!o) return html`<div class="sf-view"><span class=${cx('sf-view-ic', it.tone && 't-' + it.tone)}><${Icon} n=${it.icon} size=${28} /></span><h3>${it.title}</h3>${it.about && html`<p>${it.about}</p>`}${it.keys && html`<p><${Kbd}>${showKey(it.keys)}</${Kbd}></p>`}</div>`;
  const image = o.mediaType === 'image' && o.blobId, extra = kindInfo(o.kind).sub?.(o);
  return html`<div class="sf-view">${image && html`<${Big} id=${o.blobId} icon="image" class="sf-view-pic" />`}
    <h3>${titleOf(o)}</h3><p class="sf-view-by"><${Icon} n=${iconOf(o)} size=${15} />${kindLabel(o)}・${fmtAgo(o.updatedAt)}${it.miss?.length > 0 && html`<em>${it.miss.join('、')}</em>`}</p>
    ${o.tags?.length > 0 && html`<p class="sf-view-tags">${o.tags.slice(0, 6).map((t) => html`<span key=${t}>#${t}</span>`)}</p>`}
    ${list.length > 0 ? html`<div class="sf-view-at">${list.map((p, i) => html`<button type="button" key=${i} tabindex="-1" onClick=${() => onOpen(p.hash)}>${p.place && html`<i class="sf-at">${p.place}</i>`}<span><${Lit} parts=${tools.slices(p.snippet, p.marks)} /></span></button>`)}</div>` : extra && html`<p>${extra}</p>`}</div>`;
}
