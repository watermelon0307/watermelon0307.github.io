// 空間：一排房間；打開一間，看裡面有什麼、進去，或改它的樣子。
import { html, useState, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane, link } from '../../core/router.mjs';
import { kindInfo, titleOf, moduleList, isOn, routeOf } from '../../core/registry.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { isTaskOpen, byUrgency } from '../../core/agenda.mjs';
import { Page, Btn, IconBtn, Icon, Chip, List, ObjRow, cx, menu, sheet, pickObject, usePress, useSort, moveIn, useMore } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { TaskRow, AddLine } from '../tasks/parts.mjs';
import { ICON, TYPES, rooms, here, build, enter, leave, inside, lenOf, putIn, pageInfo, typeOf } from './data.mjs';
import { Room } from './art.mjs';
import { ArtPick, editRoom } from './edit.mjs';

export default function Spaces({ path }) { const id = path[0], r = id && store.get(id); return r && !r.deletedAt ? html`<${One} key=${id} r=${r} />` : html`<${All} />`; }
const press = (r, go) => (at) => menu(at, [here()?.id === r.id ? { label: '離開', icon: 'log-out', run: () => leave() } : { label: '進去', icon: ICON[r.art] || 'door-open', run: () => enter(r.id) }, { label: '看裡面有什麼', icon: 'eye', run: () => go(link('spaces', [r.id])) }, { label: '改這間房', icon: 'sliders-horizontal', run: () => editRoom(r.id) }], { title: r.title });
const newRoom = (go) => sheet(({ close }) => html`<div class="sp-new"><${ArtPick} onPick=${(t) => { const r = build(t.id); close(); go(link('spaces', [r.id])); }} /></div>`, { title: '開哪一種房間', center: true, size: 'm' });

function All() {
  const pane = usePane(), l = rooms(), now = here(), list = useRef(); useSort(list, { onSort: ({ id, index }) => store.tx('排房間', () => moveIn(rooms().map((r) => r.id), id, index).forEach((x, i) => store.update(x, { order: i + 1 }, { keepTime: true }))) });
  usePlace({ title: '空間', ids: l.map((r) => r.id) });
  if (!l.length) return html`<${Page} title="空間"><p class="sp-lead">把一件事要用的東西放進同一間房。進去時回到上次的畫面，出來時外面原封不動。</p><div class="sp-grid">${TYPES.slice(0, 6).map((t) => html`<button type="button" key=${t.id} class="sp-card is-new" onClick=${() => pane.go(link('spaces', [build(t.id).id]))}><${Room} art=${t.id} color=${t.color} cat /><span class="sp-tx"><b>${t.name}</b><small>${t.desc}</small></span><span class="sp-go"><${Icon} n="plus" />開這間</span></button>`)}</div></${Page}>`;
  return html`<${Page} title="空間" actions=${html`<${Btn} icon="plus" onClick=${() => newRoom(pane.go)}>開一間房</${Btn}>`}><div class="sp-grid" ref=${list} data-list="rooms" data-axis="xy">${l.map((r) => html`<${Card} key=${r.id} r=${r} on=${now?.id === r.id} />`)}</div></${Page}>`;
}
function Card({ r, on }) {
  const pane = usePane(), p = usePress(press(r, pane.go), () => pane.go(link('spaces', [r.id]))), n = lenOf(r.id);
  return html`<article class=${cx('sp-card', on && 'is-on')} data-id=${r.id} ...${p}><${Room} art=${r.art} color=${r.color} cat=${on} /><a class="sp-tx" href=${link('spaces', [r.id])} onClick=${(e) => e.preventDefault()}><b>${r.title}</b><small>${on ? '你在這裡' : [n ? `${n} 樣東西` : r.desc || '還是空的', r.last?.at && `${fmtAgo(r.last.at)}來過`].filter(Boolean).join('・')}</small></a><${Btn} size="s" class="sp-go" onClick=${(e) => { e.stopPropagation(); on ? leave() : enter(r.id); }}>${on ? '離開' : '進去'}</${Btn}></article>`;
}

const KINDS = ['note', 'project', 'goal', 'event', 'habit'];
function One({ r }) {
  const pane = usePane(), on = here()?.id === r.id, all = inside(r.id), tasks = all.filter((o) => o.kind === 'task'), open = tasks.filter(isTaskOpen).sort(byUrgency), rest = all.filter((o) => o.kind !== 'task').sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updatedAt.localeCompare(a.updatedAt)), kinds = [...new Set(rest.map((o) => o.kind))], [k, setK] = useState(null), kind = kinds.includes(k) ? k : null, shown = kind ? rest.filter((o) => o.kind === kind) : rest, [n, more] = useMore(shown.length, 40), narrow = pane.size === 'narrow', at = r.last && pageInfo((r.last.tabs?.find((t) => t.id === r.last.tab) || r.last.tabs?.[0])?.hash || ''), tabs = r.last?.tabs?.length || 0, back = at && !at.hash.startsWith('#/spaces');
  usePlace({ title: r.title, ids: [r.id], text: () => all.slice(0, 40).map((o) => `${kindInfo(o.kind).name}：${titleOf(o)}`).join('\n') });
  const setPages = (pages) => store.update(r.id, { pages }, { label: '改常去的地方' }), addPage = (e) => { const el = e.currentTarget; return menu(el, [{ label: '某一篇筆記、某個專案…', icon: 'magnifying-glass', run: async () => { const o = await pickObject(null, { title: '放哪一個在門邊' }), h = o && routeOf(o); if (h && !r.pages.includes(h)) setPages([...r.pages, h]); } }, '-', ...moduleList().filter((m) => isOn(m.id) && !m.noNav && m.id !== 'spaces' && !(r.pages || []).includes('#/' + m.id)).slice(0, 60).map((m) => ({ label: m.name, icon: m.icon, run: () => setPages([...(r.pages || []), '#/' + m.id]) }))], { title: '放一個常去的地方' }); };
  const put = (e) => menu(e.currentTarget, [{ label: '寫一篇筆記', icon: 'note', run: () => { const o = store.create('note', { title: '', spaceId: r.id }); pane.go(routeOf(o)); } }, { label: '開一個專案', icon: 'kanban', run: () => { const o = store.create('project', { title: '新專案', spaceId: r.id }); pane.go(routeOf(o)); } }, { label: '從別的地方搬進來', icon: 'package', run: async () => { const o = await pickObject(null, { not: all.map((x) => x.id), title: `搬什麼進${r.title}` }); if (o) putIn([o.id], r); } }]);
  const go = html`<${Btn} kind=${on ? 'soft' : 'primary'} onClick=${() => (on ? leave() : enter(r.id))}>${on ? '離開' : back ? '回到上次' : '進去'}</${Btn}>`, line = on ? '你在這裡。新增的待辦和筆記會放進這間房。' : back ? `上次停在「${at.name}」${tabs > 1 ? `，還有 ${tabs - 1} 個分頁` : ''}` : r.desc || typeOf(r).desc;
  return html`<${Page} class="sp-one" title=${narrow ? r.title : ''} back=${() => pane.go('#/spaces')} actions=${html`<${IconBtn} n="sliders-horizontal" label="改這間房" onClick=${() => editRoom(r.id)} />`}>
    <header class="sp-hero"><${Room} art=${r.art} color=${r.color} cat=${on || !all.length} wide /><div>${!narrow && html`<h1>${r.title}</h1>`}<p>${on && r.catch === false ? '你在這裡。' : line}</p>${go}</div></header>
    <div class="sp-pages" aria-label="常去的地方">${(r.pages || []).map((h) => { const i = pageInfo(h); return i && html`<${Chip} key=${h} icon=${i.icon} onClick=${() => (on ? pane.go(h) : enter(r.id, { at: h }))} onRemove=${() => setPages(r.pages.filter((x) => x !== h))}>${i.name}</${Chip}>`; })}<${Chip} icon="plus" onClick=${addPage}>${r.pages?.length ? '加' : '放常去的地方'}</${Chip}></div>
    <section class="sp-sec"><h2>待辦</h2><${AddLine} defaults=${{ spaceId: r.id }} placeholder="加一件事到這間房" small /><div class="sp-tasks">${open.slice(0, 12).map((t) => html`<${TaskRow} key=${t.id} t=${t} drag=${false} onOpen=${() => pane.go(routeOf(t))} />`)}</div>${open.length > 12 && html`<p class="cz-dim">還有 ${open.length - 12} 件</p>`}</section>
    <section class="sp-sec"><header><h2>東西</h2>${kinds.length > 1 && html`<div class="cz-chips">${[null, ...kinds.sort((a, b) => (KINDS.indexOf(a) + 9) % 9 - (KINDS.indexOf(b) + 9) % 9)].map((x) => html`<${Chip} key=${x || 'all'} on=${kind === x} onClick=${() => setK(x)}>${x ? kindInfo(x).name : '全部'}</${Chip}>`)}</div>`}<span class="sp" /><${Btn} size="s" icon="plus" onClick=${put}>放東西</${Btn}></header>${shown.length ? html`<${List}>${shown.slice(0, n).map((o) => html`<${ObjRow} key=${o.id} id=${o.id} showKind=${!kind} />`)}</${List}>${more}` : html`<p class="sp-none">還沒有東西。筆記、專案、連結都可以搬進來。</p>`}</section>
  </${Page}>`;
}
