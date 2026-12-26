// 開關功能：收起來的只是不顯示，資料都還在。
import { html } from '../../core/lib.mjs';
import { moduleList, isOn, setOn, GROUPS, regSig } from '../../core/registry.mjs';
import { inNav, toggleNav } from '../../core/entries.mjs';
import { Page, Icon, IconBtn, Btn, Toggle, toast, cx } from '../../core/ui.mjs';
import { isSimple, simple } from './module.mjs';

const Line = ({ m }) => { const on = isOn(m.id); return html`<li class=${cx('ap-m', !on && 'is-off')} style=${m.tint ? { '--mts': `var(--${m.tint}-soft)`, '--mti': `var(--${m.tint}-ink)` } : undefined}><i class="ap-i"><${Icon} n=${m.icon} /></i><div><b>${m.name}</b><span>${m.desc}</span></div><${IconBtn} n="push-pin" label=${inNav(m.id) ? '從側邊欄移除' : '釘到側邊欄'} on=${inNav(m.id)} disabled=${!on} onClick=${() => toggleNav(m.id)} />${m.required ? html`<small class="cz-dim">不能關</small>` : html`<${Toggle} label=${m.name} on=${on} onChange=${(v) => setOn(m.id, v)} />`}</li>`; };
export function Manage() {
  regSig.value; const all = moduleList().filter((m) => m.id !== 'apps'), live = all.filter((m) => isOn(m.id)).length, lean = isSimple();
  return html`<${Page} title="開關功能" back wide sub=${`開啟 ${live}／${all.length}，收起後資料仍保留`} actions=${html`<${Btn} size="s" icon=${lean ? 'arrow-counter-clockwise' : 'minus-circle'} onClick=${() => { simple(!lean); toast(lean ? '已回到原本的樣子' : '只留下每天會用的功能', { action: { label: '復原', run: () => simple(lean) } }); }}>${lean ? '離開精簡模式' : '精簡模式'}</${Btn}>`}>
    <div class="ap">${GROUPS.map(([g, name]) => [g, name, all.filter((m) => m.group === g)]).filter((x) => x[2].length).map(([g, name, l]) => html`<section class="ap-s" key=${g}><h2>${name}</h2><ul class="ap-ml">${l.map((m) => html`<${Line} key=${m.id} m=${m} />`)}</ul></section>`)}</div></${Page}>`;
}
