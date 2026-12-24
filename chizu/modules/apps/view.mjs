import { html, useState, useRef } from '../../core/lib.mjs';
import { modules, moduleList, isOn, setOn, GROUPS, regSig } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { has } from '../../core/find.mjs';
import { usePane, link, openSplit, go } from '../../core/router.mjs';
import { Page, Search, Icon, Btn, IconBtn, Toggle, Empty, menu, toast, cx, usePress } from '../../core/ui.mjs';
import { isPinned, togglePin } from '../../shell/nav.mjs';
import { Slot } from '../../shell/slot.mjs';
import { phone } from '../../shell/state.mjs';
import { recents, isSimple, simple } from './module.mjs';

const tint = (m) => (m.tint ? { '--mt': `var(--${m.tint})`, '--mts': `var(--${m.tint}-soft)` } : undefined);
const hit = (m, q) => has([m.name, m.en, m.desc, m.keywords, ...(m.alias || []), ...(m.also || [])], q);
function Tile({ m, small }) {
  const pane = usePane(), press = usePress((at) => menu(at, [{ label: '在右邊並排打開', icon: 'square-split-horizontal', run: () => openSplit(link(m.id)) }, { label: '在新分頁打開', icon: 'tabs', run: () => go(link(m.id), { tab: true }) }, '-', { label: isPinned(m.id) ? '從側欄移除' : '釘在側欄', icon: 'push-pin', run: () => togglePin(m.id) }, ...(m.required ? [] : [{ label: '收起來', icon: 'eye-slash', run: () => { setOn(m.id, false); toast(`已收起「${m.name}」，資料還在`, { action: { label: '復原', run: () => setOn(m.id, true) } }); } }])], { title: m.name }));
  return html`<a class=${cx('ap-t', small && 'is-small')} href=${link(m.id)} style=${tint(m)} ...${press} onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; press.onClick(e); if (e.defaultPrevented) return; e.preventDefault(); pane.go(link(m.id)); }}><i><${Icon} n=${m.icon} /></i><b>${m.name}</b>${!small && m.desc ? html`<span>${m.desc}</span>` : null}</a>`;
}
function Manage({ m }) {
  const on = isOn(m.id);
  return html`<li class=${cx('ap-m', !on && 'is-off')} style=${tint(m)}><i><${Icon} n=${m.icon} /></i><div><b>${m.name}</b><span>${m.desc}</span></div><${IconBtn} n="push-pin" label=${isPinned(m.id) ? '從側欄移除' : '釘在側欄'} on=${isPinned(m.id)} disabled=${!on} onClick=${() => togglePin(m.id)} />${m.required ? html`<small class="cz-dim">一定要有</small>` : html`<${Toggle} label=${m.name} on=${on} onChange=${(v) => setOn(m.id, v)} />`}</li>`;
}
export default function Apps({ path }) {
  regSig.value; const pane = usePane(), [q, setQ] = useState(''), k = q.trim().toLowerCase(), manage = path[0] === 'manage', all = moduleList().filter((m) => m.id !== 'apps'), live = all.filter((m) => isOn(m.id)), box = useRef();
  const groups = GROUPS.map(([g, name]) => [g, name, all.filter((m) => m.group === g && (manage || isOn(m.id)) && hit(m, k))]).filter((x) => x[2].length), rec = recents().slice(0, pane.size === 'narrow' ? 4 : 6), off = all.filter((m) => !isOn(m.id) && hit(m, k)), lean = isSimple();
  return html`<${Page} title=${manage ? '整理功能' : '全部功能'} back=${manage} wide sub=${manage ? `打開了 ${live.length}／${all.length} 個。收起來的功能只是不顯示，資料都還在。` : null} actions=${manage ? html`<${Btn} size="s" icon=${lean ? 'arrow-counter-clockwise' : 'minus-circle'} onClick=${() => { simple(!lean); toast(lean ? '已回到原本的樣子' : '只留下每天會用的功能', { action: { label: '復原', run: () => simple(lean) } }); }}>${lean ? '離開精簡模式' : '精簡模式'}</${Btn}>` : html`<${Btn} size="s" icon="sliders-horizontal" onClick=${() => pane.go('#/apps/manage')}>整理</${Btn}>`}>
    <div class="ap" ref=${box}>
      ${phone.value && !manage && !k && html`<${Slot} at="nav" full />`}
      <${Search} value=${q} onInput=${setQ} placeholder="找功能" onEnter=${() => { const m = groups[0]?.[2][0]; if (m && !manage) pane.go(link(m.id)); }} />
      ${!k && !manage && rec.length > 2 ? html`<section class="ap-g is-rec"><h2>最近用過</h2><div class="ap-rec">${rec.map((id) => html`<${Tile} key=${id} m=${modules.get(id)} small />`)}</div></section>` : null}
      ${groups.map(([g, name, l]) => html`<section class="ap-g" key=${g}><h2>${name}${manage ? html`<small>${l.filter((m) => isOn(m.id)).length}／${l.length}</small>` : null}</h2>${manage ? html`<ul class="ap-ml">${l.map((m) => html`<${Manage} key=${m.id} m=${m} />`)}</ul>` : html`<div class="ap-grid">${l.map((m) => html`<${Tile} key=${m.id} m=${m} />`)}</div>`}</section>`)}
      ${!groups.length ? html`<${Empty} icon="magnifying-glass" small title=${off.length ? '有找到，但目前收起來了' : `沒有「${q}」這個功能`} text=${off.length ? off.map((m) => m.name).join('、') : '換個說法試試，或直接問芝芝。'} action=${off.length ? html`<${Btn} onClick=${() => { off.forEach((m) => setOn(m.id, true)); }}>打開${off.length > 1 ? '它們' : `「${off[0].name}」`}</${Btn}>` : null} />` : !manage && !k && all.length > live.length ? html`<p class="ap-off cz-dim">還有 ${all.length - live.length} 個功能收起來了，<button type="button" class="cz-link" onClick=${() => pane.go('#/apps/manage')}>整理功能</button></p>` : null}
    </div></${Page}>`;
}
