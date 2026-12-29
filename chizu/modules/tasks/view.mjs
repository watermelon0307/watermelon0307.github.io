// 待辦：上面選看哪一批，再選怎麼看，下面就是要做的事；右邊是一件事的細節。
// 網址的寫法在 scope.mjs；#/tasks/<id> 打開那一件，清單留在原地
import { html, useState, useRef, useLayoutEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane, link } from '../../core/router.mjs';
import { today, fmtRelDay } from '../../core/time.mjs';
import { isTaskOpen } from '../../core/agenda.mjs';
import { usePlace } from '../../ai/place.mjs';
import { Page, Cols, Seg, IconBtn, Icon, cx, menu, toast, copyText, useDrop } from '../../core/ui.mjs';
import { AddLine, dateItems } from './parts.mjs';
import { TaskPane } from './detail.mjs';
import { Plan135 } from './plan.mjs';
import { SCOPES, LOOKS, SORTS, readQuery, toQuery, counts, defaultsIn, filters, groupsOf } from './scope.mjs';
import { ListBody, Bulk, toDay } from './list.mjs';
import { Looks, DoneBody } from './looks.mjs';

export default function Tasks({ path, query }) {
  const pane = usePane(), id = path[0], keep = useRef(null), own = query.view || query.as || query.project || query.tag, s = own || !id || !keep.current ? readQuery(query) : keep.current; keep.current = s;
  const narrow = pane.size === 'narrow', to = (p) => { const n = { ...s, ...p }; if (p.look) settings.set('tasks.look', p.look); pane.go(link('tasks', [], toQuery(n))); };
  const open = (t) => pane.go(link('tasks', [t.id], toQuery(s)), { replace: !!id }), shut = () => pane.go(link('tasks', [], toQuery(s)), { replace: true }), back = () => (narrow && history.length > 1 ? pane.back() : shut());
  const now = id && store.get(id); usePlace({ title: now ? `待辦「${titleOf(now)}」` : '待辦', ids: now ? [id] : [] });
  const detail = id && html`<${TaskPane} key=${id} id=${id} close=${narrow ? null : shut} back=${narrow ? back : null} open=${open} />`;
  return html`<${Cols} id="tasks" detail=${detail}>${() => html`<${Main} s=${s} id=${id} to=${to} open=${open} end=${!detail || narrow} />`}</${Cols}>`;
}

function Main({ s, id, to, open, end }) {
  const pane = usePane(), root = useRef(), add = useRef(), [sel, setSel] = useState(null), [fresh, setFresh] = useState(null), done = s.scope === 'done', look = done ? 'done' : s.look, list = look === 'list', sort = settings.get('tasks.sort', 'smart'), showDone = settings.get('tasks.done', true), project = s.project && store.get(s.project), T = today();
  const added = (o) => {
    if (!o) return; setFresh(o.id); setTimeout(() => setFresh(null), 1600); if (o.kind === 'event') return toast('放進日程了', { undo: true });
    if (!groupsOf(s, { sort, done: false }).some((g) => !g.fold && g.items.some((t) => t.id === o.id))) toast(o.due ? `加到${fmtRelDay(o.due)}了` : '加到未排期了', { undo: true, icon: 'check-circle' });
  };
  const text = async () => { const l = groupsOf(s, { sort, done: showDone }).filter((g) => g.items.length); if (await copyText(l.map((g) => `${g.name ? g.name + '\n' : ''}${g.items.map((t) => `- [${isTaskOpen(t) ? ' ' : 'x'}] ${titleOf(t)}${t.due && !g.day && !g.now ? `（${fmtRelDay(t.due)}）` : ''}`).join('\n')}`).join('\n\n'))) toast('已複製，貼到哪裡都可以'); };
  const more = () => [list && { label: '排列', icon: 'arrow-up-down', sub: SORTS.map(([v, label]) => ({ label, checked: v === sort, run: () => settings.set('tasks.sort', v) })) }, list && { label: '顯示做完的', icon: 'checks', checked: showDone, run: () => settings.set('tasks.done', !showDone) }, list && { label: '選取多個', icon: 'square-check', run: () => setSel(new Set()) }, list && { label: '複製成文字清單', icon: 'copy', run: text }, project && { label: '打開專案', icon: 'kanban', run: () => pane.go('#/projects/' + project.id) }, (list || project) && '-', done ? { label: '回到待辦', icon: 'list', run: () => to({ scope: 'today' }) } : { label: '完成的紀錄', icon: 'checks', run: () => to({ scope: 'done' }) }, { label: '待辦設定', icon: 'sliders-horizontal', run: () => pane.go('#/settings/tasks') }].filter(Boolean);
  return html`<${Page} class=${cx('ts', 'as-' + look)} wide=${/matrix|board|more/.test(look)} title="待辦" end=${end} more=${more} tabs=${html`<${Scopes} s=${s} to=${to} />`} foot=${list && sel && html`<${Bulk} sel=${sel} done=${() => setSel(null)} />`}>
    <div ref=${root} class="ts-body">
      ${!done && html`<div class="ts-top"><${AddLine} inputRef=${add} defaults=${defaultsIn(s, T)} onAdded=${added} placeholder=${project ? `在「${titleOf(project)}」新增一件事…` : '新增一件事…'} />
        <div class="ts-bar"><${Seg} size="s" label="怎麼看" value=${look} onChange=${(v) => to({ look: v })} options=${LOOKS.map(([v, label]) => ({ v, label }))} /><${IconBtn} n="table" size="s" on=${look === 'more'} label="表格、月曆、甘特圖" onClick=${() => to({ look: look === 'more' ? 'list' : 'more' })} /></div></div>`}
      ${done ? html`<${DoneBody} s=${s} id=${id} open=${open} />` : list ? html`<${ListBody} s=${s} id=${id} open=${open} fresh=${fresh} sel=${sel} setSel=${setSel} add=${add} root=${root} />` : look === '135' ? html`<${Plan135} s=${s} id=${id} open=${open} />` : html`<${Looks} s=${s} open=${open} />`}
    </div>
  </${Page}>`;
}

// 最上面那排：看哪一批。篩選只有在用的時候才多一顆
function Scopes({ s, to }) {
  const pills = useRef();
  useLayoutEffect(() => {
    const nav = pills.current, active = nav?.querySelector('[aria-current="page"]');
    if (!active) return;
    // 只捲動分頁列，保留清單所在的位置和鍵盤焦點。
    const reveal = () => {
      const box = nav.getBoundingClientRect(), tab = active.getBoundingClientRect();
      if (tab.right > box.right) nav.scrollLeft += Math.ceil(tab.right - box.right);
      else if (tab.left < box.left) nav.scrollLeft -= Math.ceil(box.left - tab.left);
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(nav);
    for (const pill of nav.children) observer.observe(pill);
    return () => observer.disconnect();
  }, [s.scope]);
  const n = counts(s), { projects, tags } = filters(), p = s.project && projects.find((x) => x.id === s.project), on = !!(s.project || s.tag);
  const pick = (e) => menu(e.currentTarget, [projects.length > 0 && { head: '專案' }, ...projects.map((x) => ({ label: x.name, color: `var(--${x.color})`, checked: x.id === s.project, run: () => to({ project: x.id === s.project ? null : x.id, scope: s.scope === 'today' && !s.project ? 'all' : s.scope }) })), tags.length > 0 && { head: '標籤' }, ...tags.slice(0, 20).map((x) => ({ label: '#' + x.name, checked: x.name === s.tag, run: () => to({ tag: x.name === s.tag ? null : x.name, scope: s.scope === 'today' && !s.tag ? 'all' : s.scope }) })), !projects.length && !tags.length && { label: '還沒有專案或標籤', disabled: true }, on && '-', on && { label: '清掉篩選', icon: 'x', run: () => to({ project: null, tag: null }) }], { title: '篩選' });
  return html`<div class="ts-scopes"><nav class="ts-pills" ref=${pills} aria-label="看哪一批">${SCOPES.map(([v, label]) => html`<${Pill} key=${v} v=${v} label=${label} n=${n[v]} on=${s.scope === v} pick=${() => to({ scope: v })} />`)}${s.scope === 'done' && html`<button type="button" class="is-on" aria-current="page">完成的</button>`}</nav>
    ${s.project && html`<button type="button" class="ts-filter" aria-label=${`不只看「${p?.name || '專案'}」`} onClick=${() => to({ project: null })}><i class=${'cz-dot t-' + (p?.color || 'caramel')} /><span>${p?.name || '專案'}</span><${Icon} n="x" /></button>`}${s.tag && html`<button type="button" class="ts-filter" aria-label=${`不只看 #${s.tag}`} onClick=${() => to({ tag: null })}><span>#${s.tag}</span><${Icon} n="x" /></button>`}
    <${IconBtn} n="funnel" label="篩選" on=${on} onClick=${pick} /></div>`;
}
// 待辦拖到「今天」「未排期」上就改過去；拖到「接下來」會問哪一天
function Pill({ v, label, n, on, pick }) {
  const r = useRef(); useDrop(r, { accept: (d) => v !== 'all' && d.type === 'object' && d.ids.every((i) => store.peek(i)?.kind === 'task'), onDrop: (d) => (v === 'next' ? menu(r.current, dateItems(d.ids, { anchor: r.current }), { title: '放到哪一天' }) : toDay(d.ids, v === 'today' ? today() : null)) });
  return html`<button type="button" ref=${r} class=${on ? 'is-on' : ''} aria-current=${on ? 'page' : undefined} onClick=${pick}>${label}${n > 0 && html`<small>${n}</small>`}</button>`;
}
