// 側欄與底部列放什麼、什麼順序。拖拉就是結果：這裡的樣子和實際的一樣。
import { html, useRef, useState } from './use.mjs';
import { settings } from '../../core/settings.mjs';
import { modules, moduleList, isOn, GROUPS, regSig } from '../../core/registry.mjs';
import { pins, barItems, togglePin } from '../../shell/nav.mjs';
import { Btn, Icon, IconBtn, Row, List, Search, Empty, sheet, useSort, moveIn, toast, cx, loadCSS } from '../../core/ui.mjs';
import { wide } from '../../shell/state.mjs';
import { Group, Switch } from './parts.mjs';
import { has } from '../../core/find.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
function Picker({ close, not }) {
  const [q, set] = useState(''), k = q.trim().toLowerCase(), all = moduleList().filter((m) => isOn(m.id) && !m.noNav && !not.includes(m.id) && (!k || has([m.name, m.en, m.desc, m.keywords], k)));
  const groups = GROUPS.map(([g, name]) => [name, all.filter((m) => m.group === g)]).filter(([, l]) => l.length);
  return html`<div class="st-zones"><${Search} value=${q} onInput=${set} placeholder="找一個功能" /><div class="st-nav">${groups.map(([name, l]) => html`<h2 key=${'h' + name}>${name}</h2>${l.map((m) => html`<${Row} key=${m.id} icon=${m.icon} title=${m.name} sub=${m.desc} onClick=${() => close(m.id)} />`)}`)}</div>${!all.length && html`<${Empty} small icon="magnifying-glass" title="沒有找到" text="它可能已經放上去了，或在應用中心是關著的。" />`}</div>`;
}
const pick = (title, not) => sheet(({ close }) => html`<${Picker} close=${close} not=${not} />`, { title, size: 's' }).done;
const savePins = (list) => settings.set('nav.pins', [...list, ...settings.peek('nav.pins', []).filter((i) => !list.includes(i) && !(modules.has(i) && isOn(i)))]);   // 關掉的功能留著位置，打開就回來

function Pins() {
  const list = pins(), box = useRef(); useSort(box, { onSort: ({ id, index }) => savePins(moveIn(pins(), id, index)), handle: '.st-grip' });
  const shift = (e, id, i) => { const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!d) return; e.preventDefault(); savePins(moveIn(list, id, Math.max(0, Math.min(list.length - 1, i + d)))); };
  const drop = (id) => { const old = pins(); togglePin(id); toast(`「${modules.get(id).name}」從側欄拿掉了`, { action: { label: '放回來', run: () => savePins(old) } }); };
  return html`<${Group} title="側欄" note=${wide.value ? '拖左邊的把手換順序' : '平板和電腦上看得到'} action=${html`<${Btn} size="s" icon="plus" onClick=${async () => { const id = await pick('放到側欄', list); if (id) togglePin(id); }}>加一個</${Btn}>`}>
    <div class="st-sort" ref=${box} data-list="st-pins" data-set="pins">${list.map((id, i) => { const m = modules.get(id); return html`<div class="st-it" key=${id} data-id=${id}><button type="button" class="st-grip" aria-label=${`移動「${m.name}」，用上下鍵`} onKeyDown=${(e) => shift(e, id, i)}><${Icon} n="dots-six-vertical" /></button><${Icon} n=${m.icon} /><b>${m.name}</b><${IconBtn} n="x" size="s" label=${`拿掉「${m.name}」`} onClick=${() => drop(id)} /></div>`; })}${!list.length && html`<p class="st-say">側欄現在是空的，所有功能在「全部功能」裡。</p>`}</div>
    ${wide.value && html`<${Switch} id="full" k="nav.full" def=${true} title="側欄顯示文字" sub="關掉就只留圖示，內容更寬" />`}</${Group}>`;
}
function Bar() {
  const list = barItems(), box = useRef(); useSort(box, { onSort: ({ id, index }) => settings.set('nav.bar', moveIn(barItems(), id, index)) });
  const swap = async (id, i) => { const n = await pick(`「${modules.get(id).name}」的位置換成`, list); if (n) settings.set('nav.bar', list.map((x, k) => (k === i ? n : x))); };
  const cell = (id, i) => { const m = modules.get(id); return html`<button type="button" key=${id} data-id=${id} class=${cx(!i && 'is-first')} aria-label=${`${m.name}，點一下換成別的`} onClick=${() => swap(id, i)} style=${{ order: i < 2 ? i : i + 1 }}><${Icon} n=${m.icon} /><span>${id === 'apps' ? '全部' : m.name}</span></button>`; };
  return html`<${Group} title="手機底部列" note="點一下換成別的，拖拉換順序"><div class="st-bar" ref=${box} data-list="st-bar" data-axis="x" data-set="bar">${list.map(cell)}<i style=${{ order: 2 }} aria-hidden="true"><${Icon} n="plus" /></i></div></${Group}>`;
}
export default function Nav() {
  regSig.value; const mine = settings.get('nav.pins') || settings.get('nav.bar'), reset = () => { const a = settings.peek('nav.pins'), b = settings.peek('nav.bar'); settings.set('nav.pins', undefined); settings.set('nav.bar', undefined); toast('換回預設的排法', { action: { label: '復原', run: () => { settings.set('nav.pins', a); settings.set('nav.bar', b); } } }); };
  const parts = wide.value ? html`<${Pins} /><${Bar} />` : html`<${Bar} /><${Pins} />`;
  return html`${parts}${mine && html`<div class="st-foot"><${Btn} size="s" kind="plain" onClick=${reset}>換回預設的排法</${Btn}></div>`}`;
}
