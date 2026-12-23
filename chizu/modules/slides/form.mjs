// 用表單改一張投影片。手機一直是這個；大畫面在右邊的「內容」。欄位跟著版型走，沒用到的不出現。
import { html, useState, useRef } from '../../core/lib.mjs';
import { Field, Btn, IconBtn, Input, Area, menu, useSort } from '../../core/ui.mjs';
import { BlockEditor, RichText } from '../../editor/index.mjs';
import { norm, slim, layoutOf, item, itemsToBlocks, blocksToItems } from './model.mjs';
import { putItems, cropPicture } from './stage.mjs';
import { TableForm } from './grid.mjs';
import { pickPictures, replacePicture } from './pics.mjs';
import { urlNow } from './page.mjs';

const Text = ({ ed, path, value, placeholder, multi }) => html`<div class="sl-box" data-f=${path}><${RichText} value=${value} onChange=${(v) => ed.set(path, v)} singleLine=${!multi} placeholder=${placeholder} toolbar="float" /></div>`;
/** 條列：和筆記一樣打字，Enter 下一點、Tab 往裡縮 */
function Points({ ed, path, items, placeholder = '寫重點，Enter 換下一點', own }) {
  const [blocks, set] = useState(() => itemsToBlocks(items)), save = (b) => { set(b); const next = blocksToItems(b); ed.change((s) => putItems(s, path, own, next), { label: '改重點', merge: `slides:${ed.slide.id}:${path}` }); };
  return html`<div class="sl-box is-list" data-f=${own ? 'el:' + own.id : 'items'}><${BlockEditor} blocks=${blocks} onChange=${save} toolbar="none" tail=${0} placeholder=${placeholder} label="重點" /></div>`;
}
const RICH = { quote: { t: '一句話', d: '誰說的', one: true }, big: { t: '數字', d: '這個數字代表什麼', add: '加一個數字' }, timeline: { w: '時間', t: '發生什麼', d: '說明（可以不寫）', add: '加一個時間點' }, steps: { t: '步驟', d: '做什麼（可以不寫）', add: '加一步' } };
/** 時間軸、流程、大數字、引言：一格一格填 */
function Cards({ ed, s }) {
  const R = RICH[s.lay], max = layoutOf(s.lay).max || 8, ref = useRef(), list = (s.items.length ? s.items : [{ id: 'i_first', t: '' }]).slice(0, R.one ? 1 : 99), put = (items, label, merge) => ed.change((q) => slim({ ...norm(q), items }), { label, merge: merge && `slides:${s.id}:${merge}` }), all = s.items.length ? s.items : list, set = (id, k, v) => put(all.map((x) => (x.id === id ? { ...x, [k]: v } : x)), '改文字', id + k);
  useSort(ref, { handle: '.sl-grip', onSort: ({ id, index }) => { const rest = all.filter((x) => x.id !== id); rest.splice(index, 0, all.find((x) => x.id === id)); put(rest, '換順序'); } });
  return html`<div ref=${ref}><div class="sl-cards" data-list="cards">${list.map((x, i) => html`<div class="sl-card" key=${x.id} data-id=${x.id}>${!R.one && html`<button type="button" class="sl-grip" aria-label="拖曳換順序">${i + 1}</button>`}<div>${R.w && html`<div data-f=${`item:${x.id}:w`}><${Input} value=${x.w || ''} placeholder=${R.w} onInput=${(v) => set(x.id, 'w', v)} /></div>`}<div data-f=${`item:${x.id}:t`}><${Area} rows=${1} value=${x.t || ''} placeholder=${R.t} onInput=${(v) => set(x.id, 't', v)} /></div><div data-f=${`item:${x.id}:d`}><${Area} rows=${1} value=${x.d || ''} placeholder=${R.d} onInput=${(v) => set(x.id, 'd', v)} /></div></div>${!R.one && list.length > 1 && html`<${IconBtn} n="x" size="s" label="刪除這一格" onClick=${() => put(all.filter((y) => y.id !== x.id), '刪一格')} />`}</div>`)}</div>${R.add && html`<${Btn} icon="plus" disabled=${list.length >= max} onClick=${() => put([...all, item('')], R.add)}>${list.length >= max ? `最多 ${max} 個` : R.add}</${Btn}>`}</div>`;
}
function Pictures({ ed, s, max }) {
  const cur = s.pics.slice(0, max), more = (p) => (e) => menu(e.currentTarget, [{ label: '換一張', icon: 'image', run: () => replacePicture(ed, p) }, { label: '調整裁切', icon: 'crop', run: () => cropPicture(ed, p) }, '-', { label: '拿掉', icon: 'trash', danger: true, run: () => ed.change((q) => slim({ ...q, pics: q.pics.filter((x) => x.id !== p.id) }), { label: '拿掉圖' }) }]);
  return html`<div class="sl-pics" data-f="pic:0">${cur.map((p) => html`<figure key=${p.id}><button type="button" aria-label="這張圖的選項" onClick=${more(p)}><img src=${urlNow(p.src)} alt=${p.cap || ''} /></button>${['gallery', 'image'].includes(s.lay) && html`<input class="cz-in" value=${p.cap || ''} placeholder="圖說" aria-label="圖說" onInput=${(e) => ed.set('cap:' + p.id, e.target.value)} />`}</figure>`)}${cur.length < max && html`<${Btn} icon="image" onClick=${() => pickPictures(ed)}>${cur.length ? '再加一張' : '放圖片'}</${Btn}>`}</div>`;
}
export function SlideForm({ ed }) {
  const s = norm(ed.slide), L = layoutOf(s.lay), has = (f) => L.uses.includes(f), split = s.lay === 'two' || s.lay === 'compare', col = (c) => s.items.filter((x) => (x.c || 0) === c), T = (path, value, ph, multi) => html`<${Text} ed=${ed} path=${path} value=${value} placeholder=${ph} multi=${multi} />`;
  if (s.lay === 'free') { const texts = s.els.filter((e) => e.k === 'text' || (e.k === 'shape' && e.t)); return texts.length ? texts.map((e, n) => html`<${Field} key=${e.id} label=${n ? '' : '文字'}>${e.items ? html`<${Points} ed=${ed} path=${'el:' + e.id} items=${e.items} own=${e} />` : T(`el:${e.id}:t`, e.t || '', '文字', true)}</${Field}>`) : html`<p class="sl-hint">這一張還沒有文字。按「加東西」放文字、圖片或形狀。</p>`; }
  return html`${!(s.lay === 'quote' && !s.title) && html`<${Field} label="標題">${T('title', s.title, s.lay === 'cover' ? '簡報標題' : '這一張要說什麼')}</${Field}>`}
    ${has('sub') && s.lay !== 'chart' && html`<${Field} label=${s.lay === 'photo' ? '說明' : '副標題'}>${T('sub', s.sub, '可以不寫', true)}</${Field}>`}${has('by') && html`<${Field} label="名字、日期">${T('by', s.by, '一行一個', true)}</${Field}>`}
    ${split ? [0, 1].map((c) => html`<${Field} key=${c} label=${c ? '右邊' : '左邊'}><div class="sl-half">${T('head:' + c, s.heads[c], '小標題')}<${Points} ed=${ed} path=${'items:' + c} items=${col(c)} /></div></${Field}>`) : L.rich ? html`<${Field} label=${{ quote: '引言', big: '數字', timeline: '時間點', steps: '步驟' }[s.lay]}><${Cards} ed=${ed} s=${s} /></${Field}>` : has('items') && html`<${Field} label=${s.lay === 'thanks' ? '聯絡方式' : '重點'}><${Points} ed=${ed} path="items" items=${s.items} /></${Field}>`}
    ${has('table') && html`<div data-f="table"><${TableForm} slide=${ed.slide} change=${ed.change} /></div>`}${s.lay === 'chart' && html`<${Field} label="圖下面的一句話">${T('sub', s.sub, '這張圖要看哪裡')}</${Field}>`}${has('pics') && html`<${Field} label="圖片"><${Pictures} ed=${ed} s=${s} max=${L.pics || 1} /></${Field}>`}`;
}
