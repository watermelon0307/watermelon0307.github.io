// 資料檢視：把待辦、日程或某個資料庫的一部分放在文章裡，可以直接改，兩邊是同一份資料。
import { html, signal, useLayoutEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { kinds, kindInfo, titleOf, iconOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { Icon, Btn } from '../../core/ui/base.mjs';
import { menu, popover } from '../../core/ui/overlay.mjs';
import { defineBlock } from '../registry.mjs';
import { Box, Tool, Trouble, Wait, Offline, useHeavy, useNear } from './kit.mjs';

const load = async () => { const [views, panels, host, kindList, build] = await Promise.all([import('../../views/index.mjs'), import('../../views/panels.mjs'), import('../../views/host.mjs'), import('../../views/kinds.mjs'), import('../../modules/database/build.mjs')]); return { ...views, ...panels, switchType: host.switchType, KINDS: kindList.KINDS, databases: build.databases }; };
const FIRST = 10;                                                              // 文章裡先放前幾筆，要看全部再展開
// 篩選、排序面板開著時，資料變了它們要跟著看到新的
const useLive = (v) => { const s = useRef(null); s.current ||= signal(v); useLayoutEffect(() => { s.current.value = v; }); return s.current; };
const pickSource = (el, V, done) => menu(el, [
  ...V.databases().map((c) => ({ label: titleOf(c), icon: iconOf(c), run: () => done({ collectionId: c.id }) })), ...(V.databases().length ? ['-'] : []),
  ...Object.keys(V.KINDS).filter((k) => kinds.has(k)).map((k) => ({ label: kindInfo(k).name, icon: kindInfo(k).icon, run: () => done({ kind: k }) }))
], { title: '放哪一份資料' });
const viewOf = (V, source, saved) => { const o = saved && typeof saved === 'object' ? saved : null, type = V.viewInfo(o?.type || saved).type; return o ? { ...V.defaultView(source, type), ...o } : V.defaultView(source, type); };

function Body({ V, block, update, readOnly, selected }) {
  const id = block.source.collectionId, pane = usePane(), all = store.all(id ? 'record' : block.source.kind), source = useMemo(() => (id ? V.collectionSource(id) : V.kindSource(block.source.kind)), [id, block.source.kind, all, id && store.get(id)]);
  const view = useMemo(() => viewOf(V, source, block.view), [source, block.view]), [full, setFull] = useState(false), now = useRef(); now.current = view;
  const patch = (p) => update({ view: { ...now.current, ...p } }, { label: '改檢視', merge: 'view' + block.id }), live = useLive({ source, view, patch }), rules = V.countRules(view.filter, source);
  const n = source.items.length, cut = !full && !view.limit && n > FIRST && !['board', 'calendar', 'timeline', 'gantt', 'canvas', 'map'].includes(view.type);
  const panel = (e, P, width) => popover(e.currentTarget, ({ close }) => html`<${P} live=${live} close=${close} />`, { width, cls: 'vw-pop is-panel' });
  const types = (e) => menu(e.currentTarget, V.viewList().filter((v) => !v.hidden).map((v) => ({ label: v.name, icon: v.icon, checked: v.type === view.type, run: () => update({ view: V.switchType(source, now.current, v.type) }, { label: '換檢視' }) })), { title: '怎麼顯示' });
  const place = id ? '#/database/' + id : null, info = V.viewInfo(view.type);
  return html`<header class="eb-dv-h"><button type="button" onClick=${() => place && pane.go(place)} disabled=${!place}><${Icon} n=${source.icon || (id ? iconOf(store.get(id)) : kindInfo(block.source.kind).icon)} /><b>${source.name}</b><small>${n}</small></button><i />
      ${!readOnly && html`<${Tool} n=${info.icon} text=${info.name} label="換成別的檢視" onClick=${types} /><${Tool} n="funnel" label="篩選" on=${rules > 0} onClick=${(e) => panel(e, V.FilterPanel, 460)} /><${Tool} n="arrow-up-down" label="排序" on=${view.sort?.length > 0} onClick=${(e) => panel(e, V.SortPanel, 420)} />
        <${Tool} n="ellipsis" label="更多" onClick=${(e) => { const el = e.currentTarget; menu(el, [{ label: '要顯示的欄位', icon: 'sliders-horizontal', run: () => panel({ currentTarget: el }, V.ShowPanel, 340) }, { label: '換一份資料', icon: 'database', run: () => pickSource(el, V, (s) => update({ source: s, view: 'table' }, { label: '換資料' })) }]); }} />`}</header>
    <${V.DataView} source=${source} view=${cut ? { ...view, limit: FIRST } : view} onView=${readOnly ? undefined : (p) => patch(p)} readonly=${readOnly} height=${/^(calendar|timeline|gantt|canvas|map|board)$/.test(view.type) ? 460 : 'auto'} />
    ${cut && html`<button type="button" class="eb-more" onClick=${() => setFull(true)}>看全部 ${n} 筆</button>`}`;
}
function DataBlock({ block, update, readOnly, selected }) {
  const box = useRef(), near = useNear(box), s = block.source || {}, has = !!(s.collectionId || s.kind), [V, err, again] = useHeavy('views', load, near), db = s.collectionId ? store.get(s.collectionId) : null, lost = s.collectionId ? !db || !!db.deletedAt : has && !kinds.has(s.kind);
  const choose = (e) => pickSource(e.currentTarget, V, (source) => update({ source, view: 'table' }, { label: '資料檢視' }));
  const body = err ? html`<${Offline} what="資料檢視" again=${again} />` : !V ? html`<${Wait} h=${has ? 180 : 56} />`
    : !has ? !readOnly && html`<div class="eb-fill"><div class="eb-fill-h"><${Icon} n="table-2" /><span><b>放一份資料</b><small>待辦、日程或自己的資料庫</small></span><div class="eb-fill-a"><${Btn} size="s" data-enter="" onClick=${choose}>選資料</${Btn}></div></div></div>`
      : lost ? html`<${Trouble} icon="database" text="這個資料庫刪掉了，或還沒同步到這台裝置">${!readOnly && html`<${Btn} size="s" onClick=${choose}>換一份資料</${Btn}>`}</${Trouble}>` : html`<${Body} ...${{ V, block, update, readOnly, selected }} />`;
  return html`<${Box} kind="data" ...${{ selected, readOnly }}><div ref=${box}>${body}</div></${Box}>`;
}
const nameOf = (s = {}) => (s.collectionId ? titleOf(store.peek(s.collectionId) || { kind: 'collection' }) : s.kind ? kindInfo(s.kind).name : '');
defineBlock({ type: 'dataview', name: '資料檢視', group: 'data', icon: 'table-2', keywords: 'database view board calendar 資料庫 看板 日曆 待辦清單', View: DataBlock, toText: (b) => nameOf(b.source) });
