// 牆的上下兩條。下面那一條跟著情況換：平常是工具，選到紙就是那張紙能做的事，打字、畫畫、整理時各有自己的。
import { html, useRef, useState, useEffect } from '../../core/lib.mjs';
import { Icon, IconBtn, Btn, Seg, menu, popover, pickFiles, useDrag, useTalk, cx, headStart, headEnd } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, startOfWeek, weekday, fmtRelDay, WEEK } from '../../core/time.mjs';
import { tasksOn, occurrencesOn } from '../../core/agenda.mjs';
import { PAPERS, LOOKS } from './look.mjs';
import { setDone } from './data.mjs';
import { HOWS } from './organize.mjs';
import { wallMenu, noteMenu, ruleMenu } from './menus.mjs';
import { MiniLook } from './mini.mjs';

const Tool = ({ n, label, on, main, class: c, children, ...p }) => html`<button type="button" class=${cx('sw-tool', on && 'is-on', main && 'is-main', c)} aria-pressed=${on === undefined ? undefined : !!on} ...${p}>${children || html`<${Icon} n=${n} />`}<span>${label}</span></button>`;
const Bar = ({ label, children, class: c }) => html`<div class=${cx('sw-bar cv-ui', c)} data-cv-keep role="toolbar" aria-label=${label}>${children}</div>`;

// ── 上面 ──
export function TopBar({ s, wall, pane, small }) {
  const search = s.panel.value === 'search', back = small && pane.id === 'main';
  return html`<header class="sw-top cv-ui" data-cv-keep>${search ? html`<${Find} s=${s} />` : html`${headStart.value && html`<${headStart.value} />`}${back && html`<${IconBtn} n="chevron-left" label="返回" onClick=${() => pane.back()} />`}<button type="button" class="sw-name" onClick=${() => import('./walls.mjs').then((m) => m.pickWall(wall))} aria-label=${`「${titleOf(wall)}」，換一面牆`}><b>${titleOf(wall)}</b><${Icon} n="chevron-down" size=${18} /></button><span class="sp" /><${IconBtn} n="search" label="找便利貼" onClick=${() => { s.panel.value = 'search'; }} /><${IconBtn} n="ellipsis" label="更多" onClick=${(e) => menu(e.currentTarget, wallMenu(s, pane))} />${headEnd.value && html`<${headEnd.value} />`}`}</header>`;
}
/** 找：打字的同時不相符的變淡；Enter 一張一張走過去 */
function Find({ s }) {
  const [q, set] = useState(''), at = useRef(-1), hits = s.hits.value, close = () => { s.find(''); s.panel.value = null; }, next = (d) => { if (!hits?.length) return; at.current = (at.current + d + hits.length) % hits.length; s.show(hits[at.current], 1); }; useEffect(() => () => s.surface && s.find(''), []);
  return html`<div class="sw-find"><${Icon} n="search" size=${18} /><input value=${q} autofocus placeholder="找字、標籤、負責人" aria-label="找便利貼" onInput=${(e) => { set(e.target.value); at.current = -1; s.find(e.target.value); }} onKeyDown=${(e) => { if (e.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); next(e.shiftKey ? -1 : 1); } else if (e.key === 'Escape') close(); }} />${hits && html`<span class="sw-n" aria-live="polite">${hits.length ? `${hits.length} 張` : '沒有'}</span>`}${hits?.length > 1 && html`<${IconBtn} n="chevron-down" size="s" label="下一張" onClick=${() => next(1)} />`}<${IconBtn} n="x" size="s" label="關閉" onClick=${close} /></div>`;
}

// ── 下面 ──
export function BottomBar({ s, small }) {
  const sel = s.sel.value, editing = s.editing.value, tool = s.tool.value.name, trial = s.trial.value; s.rev.value; const zone = !editing && sel.ids.length === 1 && s.surface.node(sel.ids[0])?.type === 'zone';
  const now = trial ? html`<${TrialBar} s=${s} trial=${trial} />` : editing ? html`<${WriteBar} s=${s} id=${editing} />` : tool === 'pen' || tool === 'eraser' ? html`<${PenBar} s=${s} />` : tool === 'connect' || tool === 'shape' ? html`<${DoingBar} s=${s} tool=${tool} />` : zone ? html`<${ZoneBar} s=${s} id=${sel.ids[0]} />` : sel.ids.length ? html`<${NoteBar} s=${s} small=${small} />` : sel.edges.length ? html`<${LineBar} s=${s} />` : html`<${ToolBar} s=${s} small=${small} />`;
  return html`<div class=${cx('sw-bottom', editing && 'is-typing')}>${s.panel.value === 'days' && !editing && !trial && html`<${Days} s=${s} small=${small} />`}${now}</div>`;
}
function ToolBar({ s, small }) {
  const f = s.surface, days = s.panel.value === 'days', zone = () => f.setTool('shape', { node: { type: 'zone', edit: true, data: { title: '' } } });
  const look = html`<${Tool} n="swatch-book" label="風格" onClick=${(e) => openLooks(e.currentTarget, s)} />`, pen = html`<${Tool} n="pen" label="手寫" onClick=${() => usePen(s)} />`, cal = html`<${Tool} n="calendar-days" label="排日期" on=${days} onClick=${() => { s.panel.value = days ? null : 'days'; }} />`, sort = html`<${Tool} n="sparkles" label="整理" onClick=${() => s.organize(settings.peek('sticky.how', 'date'))} />`, plus = html`<${Tool} main n="plus" label="寫一張" onClick=${() => s.write()} />`;
  return html`<${Bar} label="工具">${small ? html`${look}${pen}${plus}${cal}${sort}` : html`${plus}<i class="sw-gap" /><${Tool} n="square-dashed" label="區域" onClick=${zone} />${pen}<${Tool} n="spline" label="連線" onClick=${() => f.setTool('connect')} /><i class="sw-gap" />${cal}${sort}${look}`}</${Bar}>`;
}
function DoingBar({ s, tool }) { return html`<${Bar} label=${tool === 'connect' ? '連線' : '畫區域'} class="is-say"><p>${tool === 'connect' ? '從一張拖到另一張' : '在牆上拖出一塊'}</p><${Btn} size="s" onClick=${() => s.surface.setTool('select')}>取消</${Btn}></${Bar}>`; }

/** 選到便利貼。左邊的把手可以直接拖到旁邊開著的日曆 */
function NoteBar({ s, small }) {
  const ids = s.picked(), notes = ids.map((id) => s.note(id)).filter(Boolean), one = notes.length === 1 ? notes[0] : null, done = notes.length > 0 && notes.every((o) => o.done), grip = useRef(), f = s.surface;
  useDrag(grip, () => ({ type: 'object', ids: s.picked().filter((id) => store.peek(id)), title: one ? titleOf(one) : `${notes.length} 張便利貼`, icon: 'sticker' })); if (!notes.length) return html`<${LineBar} s=${s} />`;
  return html`<${Bar} label="選到的便利貼">${!small && html`<span class="sw-grip" ref=${grip} title="拖到日曆、筆記或別面牆" aria-hidden="true"><${Icon} n="grip-vertical" size=${18} /></span>`}<${Tool} label="顏色" onClick=${(e) => openPaint(e.currentTarget, s, ids, one?.color)}><i class="sw-dot" style=${{ '--c': one?.color || notes[0].color || PAPERS[0][0] }} /></${Tool}><${Tool} n="calendar-plus" label="日期" onClick=${() => import('./plan.mjs').then((m) => m.openPlan(ids))} /><${Tool} n=${done ? 'rotate-ccw' : 'check'} label=${done ? '還沒做' : '完成'} onClick=${() => setDone(ids, !done)} />${one ? html`<${Tool} n="spline" label="連線" onClick=${() => f.startConnect(one.id)} />` : html`<${Tool} n="group" label=${s.sel.value.ids.some((i) => f.node(i)?.type === 'group') ? '解散' : '群組'} onClick=${() => (s.sel.value.ids.some((i) => f.node(i)?.type === 'group') ? f.ungroup() : f.group())} />`}<${Tool} n="trash" label="刪除" onClick=${() => s.removeSelected()} /><${Tool} n="ellipsis" label="更多" onClick=${(e) => menu(e.currentTarget, noteMenu(s))} /></${Bar}>`;
}
function ZoneBar({ s, id }) { const n = s.surface.node(id); return html`<${Bar} label="選到的區域"><${Tool} label="顏色" onClick=${(e) => openPaint(e.currentTarget, s, [id], n.data.tint)}><i class="sw-dot" style=${{ '--c': n.data.tint || 'var(--fill-2)' }} /></${Tool}><${Tool} n="pencil" label="改名" onClick=${() => s.surface.edit(id)} /><${Tool} n="square-check" label="拖進來就" on=${!!n.data.rule} onClick=${(e) => menu(e.currentTarget, ruleMenu(s, id), { title: '便利貼拖進來時' })} /><${Tool} n="layout-grid" label="排整齊" onClick=${() => s.tidyZone(id)} /><${Tool} n="trash" label="拿掉" onClick=${() => s.removeSelected()} /></${Bar}>`; }
function LineBar({ s }) { const e = s.surface.edge(s.sel.value.edges[0]), set = (v, label) => s.surface.updateEdges(s.sel.value.edges, v, label); return e ? html`<${Bar} label="選到的連線"><${Tool} n="move-right" label="箭頭" on=${e.arrow === 'end'} onClick=${() => set({ arrow: e.arrow === 'end' ? 'none' : 'end' }, '改連線')} /><${Tool} n="ellipsis" label="虛線" on=${!!e.dash} onClick=${() => set({ dash: e.dash ? null : 'dash' }, '改連線')} /><${Tool} n="type" label="寫字" onClick=${() => s.surface.editLabel(e.id)} /><${Tool} n="trash" label="刪除" onClick=${() => s.removeSelected()} /></${Bar}>` : null; }
/** 正在打字：清單、圖片、用說的、顏色 */
function WriteBar({ s, id }) {
  const o = s.note(id), talk = useTalk({ value: s.typing?.text || '', set: (t) => s.typing?.el?.swPut(t, t.length), who: 'sticky' }); if (!o) return html`<${Bar} label="區域名稱" class="is-say"><p>幫這一塊取個名字</p><${Btn} size="s" kind="primary" onClick=${() => s.surface.endEdit(true)}>好了</${Btn}></${Bar}>`;
  const pic = async () => { const l = await pickFiles({ accept: 'image/*', multiple: true }); if (l.length) s.addPictures(l, null, id); };
  return html`<${Bar} label="打字中" class="is-write"><${IconBtn} n="list-checks" label="可以勾的清單" onClick=${() => s.listHere()} /><${IconBtn} n="image" label="放圖片" onClick=${pic} />${talk.can && html`<${IconBtn} n="mic" label=${talk.on ? '說完了' : '用說的'} on=${talk.on} onClick=${() => talk.toggle()} />`}<i class="sw-gap" /><${Colors} value=${o.color} onPick=${(c) => { s.paint([id], c); s.typing?.el?.focus({ preventScroll: true }); }} /><i class="sw-gap" /><${Btn} size="s" kind="primary" onClick=${() => s.surface.endEdit(true)}>好了</${Btn}></${Bar}>`;
}
const Colors = ({ value, onPick }) => html`<div class="sw-colors" role="radiogroup" aria-label="紙的顏色">${PAPERS.map(([c, n]) => html`<button type="button" role="radio" key=${c} aria-checked=${value === c} aria-label=${n} title=${n} class=${value === c ? 'is-on' : ''} style=${{ '--c': c }} onClick=${() => onPick(c)} />`)}</div>`;
const openPaint = (el, s, ids, value) => popover(el, ({ close }) => html`<div class="sw-pop"><${Colors} value=${value} onPick=${(c) => { s.paint(ids, c); close(); }} /></div>`, { width: 330 });

// ── 手寫 ──
const INKS = [['ink', '墨色'], ['#c4553f', '紅'], ['#3f6fa8', '藍'], ['#4f7d43', '綠']], SIZES = [[2.2, '細'], [4, '中'], [8, '粗']];
export function usePen(s, patch) { const p = { color: 'ink', size: 2.2, brush: 'pen', ...settings.peek('sticky.pen', {}), ...patch }; if (patch) settings.set('sticky.pen', p); s.surface.setTool('pen', { brush: p.brush, color: p.color, size: p.size, scale: 'world', fix: false }); }
function PenBar({ s }) {
  const p = { color: 'ink', size: 2.2, brush: 'pen', ...settings.get('sticky.pen', {}) }, rub = s.tool.value.name === 'eraser';
  return html`<${Bar} label="手寫"><div class="sw-inks">${INKS.map(([c, n]) => html`<button type="button" key=${c} aria-label=${n} title=${n} class=${!rub && p.color === c ? 'is-on' : ''} style=${{ '--c': c === 'ink' ? 'var(--ink)' : c }} onClick=${() => usePen(s, { color: c })} />`)}</div><i class="sw-gap" /><div class="sw-sizes">${SIZES.map(([v, n]) => html`<button type="button" key=${v} aria-label=${n + '筆'} title=${n} class=${!rub && p.size === v ? 'is-on' : ''} onClick=${() => usePen(s, { size: v })}><i style=${{ width: v + 4 + 'px', height: v + 4 + 'px' }} /></button>`)}</div><${IconBtn} n="eraser" label="擦掉牆上的線" on=${rub} onClick=${() => s.surface.setTool('eraser', { size: 22 })} /><${IconBtn} n="undo-2" label="復原" onClick=${() => store.undo()} /><${Btn} size="s" kind="primary" onClick=${() => s.surface.setTool('select')}>好了</${Btn}></${Bar}>`;
}

// ── 風格 ──
export function openLooks(el, s) { popover(el, () => html`<${Looks} s=${s} />`, { width: 372 }); }
function Looks({ s }) { const wall = store.get(s.id); return html`<div class="sw-looks" role="radiogroup" aria-label="牆的風格">${LOOKS.map((l) => html`<button type="button" role="radio" key=${l.id} aria-checked=${wall.look === l.id} class=${wall.look === l.id ? 'is-on' : ''} onClick=${() => s.setLook(l.id)}><${MiniLook} id=${l.id} night=${s.night.value} /><b>${l.name}</b></button>`)}</div>`; }

// ── 自動整理：牆上已經排給你看了，這裡決定要不要 ──
function TrialBar({ s, trial }) { const how = (v) => { settings.set('sticky.how', v); s.organize(v); }; return html`<div class="sw-bar sw-trial cv-ui" data-cv-keep><div class="sw-trial-t"><b>這樣排好嗎？</b><span>${trial.notes} 張分成 ${trial.groups} 堆</span></div><${Seg} value=${trial.how} onChange=${how} label="怎麼分" options=${HOWS.map(({ v, label }) => ({ v, label }))} /><div class="sw-trial-b"><${Btn} onClick=${() => s.endTrial(false)}>放回原樣</${Btn}><${Btn} kind="primary" onClick=${() => s.endTrial(true)}>就這樣</${Btn}></div></div>`; }

// ── 日期條：把紙拖上去；或先選紙再點日期 ──
function Days({ s, small }) {
  const n = small ? 7 : 14, [from, set] = useState(() => startOfWeek(today())), over = s.over.value, picked = s.picked().length, T = today(), days = Array.from({ length: n }, (_, i) => addDays(from, i)), as = settings.get('sticky.as', 'task'), load = (d) => { const t = tasksOn(d); return t.due.length + t.plan.length + occurrencesOn(d).length; };
  const tap = (d) => { const ids = s.picked(); if (ids.length) s.schedule(ids, d); else s.surface.mark(new Map(s.notes.filter((o) => (o.due || o.start) === d).map((o) => [o.id, {}])), { dimOthers: s.lit !== d }); s.lit = ids.length || s.lit === d ? null : d; if (!s.lit) s.surface.mark(null); }; useEffect(() => () => { s.lit = null; s.surface?.mark(null); }, []);
  return html`<section class="sw-days cv-ui" data-cv-keep aria-label="排日期"><header><p>${picked ? `點一天，排好這 ${picked} 張` : '把便利貼拖到日期上'}</p><${Seg} size="s" label="變成" value=${as} onChange=${(v) => settings.set('sticky.as', v)} options=${[{ v: 'task', label: '待辦' }, { v: 'event', label: '日程' }]} /><${IconBtn} n="x" size="s" label="收起來" onClick=${() => { s.panel.value = null; }} /></header><div class="sw-days-g" style=${{ '--n': n }}><${IconBtn} n="chevron-left" size="s" label="往前" onClick=${() => set(addDays(from, -n))} />${days.map((d) => { const k = load(d); return html`<button type="button" key=${d} data-sw-day=${d} class=${cx('sw-day-c', d === T && 'is-today', d < T && 'is-past', weekday(d) > 5 && 'is-off', over === d && 'is-over')} aria-label=${`${fmtRelDay(d)}，${k} 件事`} onClick=${() => tap(d)}><small>${d.slice(8) === '01' || d === days[0] ? +d.slice(5, 7) + ' 月' : WEEK[weekday(d) % 7]}</small><b>${+d.slice(8)}</b><i>${Array.from({ length: Math.min(3, k) }, (_, i) => html`<u key=${i} />`)}</i></button>`; })}<${IconBtn} n="chevron-right" size="s" label="往後" onClick=${() => set(addDays(from, n))} /></div></section>`;
}
