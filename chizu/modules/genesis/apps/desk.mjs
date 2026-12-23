// 我的應用：像手機桌面，點一下打開、長按（右鍵）看能做什麼。「整理」時變成清單，可以拖曳排順序。
import { html, useRef, useState } from '../../../core/lib.mjs';
import { usePane } from '../../../core/router.mjs';
import { foldText } from '../../../core/find.mjs';
import { fmtAgo } from '../../../core/time.mjs';
import { Page, Btn, IconBtn, Icon, Input, Empty, menu, moveIn, usePress, useSort } from '../../../core/ui.mjs';
import { Chizu } from '../../../mascot/index.mjs';
import { appTables } from '../../../genesis/install.mjs';
import { AppIcon } from '../home/icon.mjs';
import { myApps, setOrder, isPinned } from './list.mjs';
import { appMenu } from './menu.mjs';
import { versionOf } from './data.mjs';

const showMenu = async (at, a) => menu(at, await appMenu(a), { title: a.title });
function Tile({ a, pane }) {
  const to = '#/genesis/app/' + a.id, press = usePress((at) => showMenu(at, a), (e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); pane.go(to); });
  return html`<li><a href=${to} class="ge-app" ...${press} draggable=${false}><${AppIcon} icon=${a.icon} color=${a.color} size=${64} /><span>${a.title}</span></a></li>`;
}
function Line({ a, pane }) {
  const n = appTables(a).reduce((s, t) => s + t.count, 0);
  return html`<li data-id=${a.id}><span class="ge-grip" aria-hidden="true"><${Icon} n="grip-vertical" /></span><button type="button" onClick=${() => pane.go('#/genesis/apps/' + a.id)}><${AppIcon} icon=${a.icon} color=${a.color} size=${44} /><span><b>${a.title}</b><small>${[`V${versionOf(a)}`, n ? `${n} 筆` : '還沒有資料', a.openedAt ? fmtAgo(a.openedAt) + '打開' : '', isPinned(a.id) && '在側欄'].filter(Boolean).join('・')}</small></span></button><${IconBtn} n="dots-three" label=${`「${a.title}」能做什麼`} onClick=${(e) => showMenu(e.currentTarget, a)} /></li>`;
}
export default function Desk() {
  const pane = usePane(), all = myApps(), [tidy, setTidy] = useState(false), [q, setQ] = useState(''), box = useRef(), word = foldText(q.trim()), list = word ? all.filter((a) => foldText(a.title + a.desc).includes(word)) : all;
  useSort(box, { disabled: !tidy || !!word, onSort: ({ id, index }) => setOrder(moveIn(all.map((a) => a.id), id, index)) });
  const add = () => pane.go('#/genesis');
  return html`<${Page} class="ge-desk" title="我的應用" back=${() => pane.go('#/genesis')} actions=${all.length > 0 && html`<${Btn} kind="plain" icon=${tidy ? 'check' : 'list'} onClick=${() => setTidy(!tidy)}>${tidy ? '好了' : '整理'}</${Btn}>`} more=${[{ label: '匯入應用', icon: 'import', run: () => pane.go('#/genesis/import') }, { label: '看現成的骨架', icon: 'layout-template', run: () => pane.go('#/genesis/templates') }]}>
    ${all.length > 12 && html`<div class="ge-seek"><${Input} value=${q} onInput=${setQ} icon="search" clear placeholder="找應用" /></div>`}
    ${!all.length ? html`<${Empty} art=${html`<${Chizu} state="idle" size=${96} />`} title="這裡還沒有東西" text="說出想做的小軟體，做好就會放在這裡。" action=${html`<${Btn} kind="primary" icon="magic-wand" onClick=${add}>做第一個</${Btn}>`} />`
    : tidy ? html`<ul class="ge-lines" ref=${box} data-list="apps">${list.map((a) => html`<${Line} key=${a.id} a=${a} pane=${pane} />`)}</ul>`
    : html`<ul class="ge-icons">${list.map((a) => html`<${Tile} key=${a.id} a=${a} pane=${pane} />`)}${!word && html`<li><button type="button" class="ge-app is-new" onClick=${add}><span class="ge-ic" style=${{ '--sz': '64px' }}><${Icon} n="plus" /></span><span>做一個</span></button></li>`}</ul>`}
    ${word && !list.length && html`<p class="ge-hmm">沒有叫「${q.trim()}」的應用。</p>`}
  </${Page}>`;
}
