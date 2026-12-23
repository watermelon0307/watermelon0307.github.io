// 三張小表單：放東西、挑一個地方、加一個地方。挑地方時最近用過的在最前面，沒有的打字就能新增。
import { html, useState } from '../../core/lib.mjs';
import { has } from '../../core/find.mjs';
import { Btn, Icon, Input, cx, sheet, toast, loadCSS } from '../../core/ui.mjs';
import { attempt } from '../home/life/kit.mjs';
import { openForm } from '../home/life/form.mjs';
import { LEVELS, addPlace, allPlaces, chain, ensurePlace, pathText, placeIcon, places, putText, recentPlaces, savePlace } from './data.mjs';
import { ROOM_NAMES, pathOf, readThings } from './words.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
/** 選一格。回傳編號；按掉回 undefined */
export const pickPlace = ({ title = '放在哪裡', not = [] } = {}) => sheet(({ close }) => html`<${Picker} close=${close} not=${not} />`, { title, size: 's' }).done;
function Picker({ close, not }) {
  const [q, setQ] = useState(''), all = allPlaces().filter((p) => !not.includes(p.id)), recent = recentPlaces().filter((p) => !not.includes(p.id)), list = q.trim() ? all.filter((p) => has(pathText(p.id), q)) : all, names = pathOf(q), same = all.some((p) => p.title === q.trim() || pathText(p.id) === names.join(' › '));
  const make = () => attempt(() => ensurePlace(q), null).then((p) => p && close(p.id));
  const line = (p, deep) => html`<button type="button" key=${(deep ? 'a' : 'r') + p.id} style=${{ paddingLeft: 12 + (deep && !q ? p.depth * 22 : 0) + 'px' }} onClick=${() => close(p.id)}><${Icon} n=${placeIcon(p)} /><span><b>${p.title}</b>${(!deep || q) && chain(p.id).length > 1 && html`<small>${chain(p.id).slice(0, -1).map((x) => x.title).join(' › ')}</small>`}</span></button>`;
  return html`<div class="bx-pick"><${Input} value=${q} auto=${all.length > 8} icon="search" placeholder="找地方，或打新的：書房 抽屜" aria-label="找地方" onInput=${setQ} onEnter=${() => (list.length && same ? close(list[0].id) : q.trim() && make())} />
    ${q.trim() && !same && html`<button type="button" class="is-new" onClick=${make}><${Icon} n="plus" /><span><b>新增「${names.join(' › ')}」</b></span></button>`}
    ${!q && recent.length > 1 && all.length > 6 && html`<h3>最近放過</h3>${recent.map((p) => line(p))}<h3>全部</h3>`}${list.map((p) => line(p, true))}
    ${!all.length && !q && html`<p class="lf-note">家裡有哪些地方？點一下就建好。</p><div class="cz-chips">${ROOM_NAMES.map((n) => html`<${Btn} key=${n} size="s" onClick=${() => close(addPlace({ title: n }).id)}>${n}</${Btn}>`)}</div>`}</div>`;
}
/** 表單裡的「放在哪」：一顆看得到完整路徑的按鈕 */
export function PlaceField({ value, onChange, placeholder = '選一個地方', clear = true }) {
  const p = value && places.get(value);
  return html`<button type="button" class=${cx('cz-sel bx-where', !p && 'is-empty')} onClick=${async () => { const id = await pickPlace(); if (id) onChange(id); }}><${Icon} n="map-pin" /><span>${p ? pathText(p.id) : placeholder}</span>${p && clear ? html`<i role="button" tabindex="0" aria-label="拿掉位置" onClick=${(e) => { e.stopPropagation(); onChange(null); }}><${Icon} n="x" /></i>` : html`<${Icon} n="chevron-down" />`}</button>`;
}

/** 放東西：一次可以寫很多樣，下面看得到讀成幾樣 */
export const openPut = ({ text = '', placeId = recentPlaces()[0]?.id || null } = {}) => openForm({
  title: '放東西', value: { text, placeId }, ok: '收好了', size: 's', fields: [
    { id: 'text', label: '有哪些', type: 'area', rows: 3, required: '寫個名稱就好，例如「捲尺、電池 3 顆」', placeholder: '捲尺、電池 3 顆、延長線' },
    { id: 'read', type: 'node', render: ({ d }) => { const l = readThings(d.text || ''); return l.length > 1 ? html`<p class="bx-read">${l.length} 樣：${l.map((x) => x.name + (x.qty > 1 || x.unit ? ` ${x.qty}${x.unit}` : '')).join('、')}</p>` : null; } },
    { id: 'placeId', label: '放在哪', type: 'node', render: ({ value, put }) => html`<${PlaceField} value=${value} onChange=${put} />` }],
  save: ({ text: t, placeId: at }) => putText(t, at)
}).then((rows) => { if (rows?.length) toast(rows.length === 1 ? `「${rows[0].title}」${rows[0].where ? '在' + rows[0].where : '記下來了'}` : `${rows.length} 樣記好了`, { undo: true }); return rows; });

/** 加一個地方，或改名、換顏色、換到別的地方 */
export const openPlace = ({ id, inside = null } = {}) => {
  const p = id && places.peek(id), up = inside && places.peek(inside);
  return openForm({
    title: p ? `修改「${p.title}」` : up ? `在${up.title}裡加一格` : '加一個地方', value: p || { inside, level: !up ? 'room' : up.level === 'room' ? 'spot' : 'box' }, size: 's', ok: p ? '儲存' : '加進來', fields: [
      { id: 'level', label: '這是', type: 'opts', options: LEVELS }, { id: 'title', label: '名稱', required: '幫它取個名字', placeholder: (up ? { room: '小房間', spot: '電視櫃', box: '透明盒 1' } : { room: '客廳', spot: '電視櫃', box: '透明盒 1' }).spot },
      { id: 'inside', label: '在哪裡面', type: 'node', when: (d) => d.level !== 'room', render: ({ value, put }) => html`<${PlaceField} value=${value} onChange=${put} placeholder="不在任何地方裡面" />` },
      { id: 'color', label: '膠帶顏色', type: 'dots', hint: '盒子一多，看顏色比較快', when: (d) => d.level !== 'room' }, { id: 'photo', label: '拍一張裡面的樣子', type: 'photo', when: (d) => d.level !== 'room' }, { id: 'note', label: '備註', type: 'area', rows: 1, more: true, placeholder: '鑰匙在玄關' }],
    save: ({ title, level, inside: at, color, photo, note }) => { const d = { title, level, inside: level === 'room' ? null : at || null, color: color || null, photo: photo || [], note: note || '' }; return p ? savePlace(p.id, d) : addPlace(d); }
  }).then((r) => { if (r?.id && !p) toast(`「${r.title}」加好了`, { undo: true }); return r; });
};
