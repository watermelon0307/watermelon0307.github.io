// 所有板子：封面就是那塊板子縮小的樣子，一眼認得出來。照分組排。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { Page, Btn, IconBtn, Icon, Empty, menu, pickFiles, cx } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { dateOf, fmtRelDay, today } from '../../core/time.mjs';
import { unionBoxes } from '../../canvas/geom.mjs';
import { thumbOf } from '../sticky/paper.mjs';
import { boards, picsOf, kids, GROUPS } from './data.mjs';
import { BACKS } from './session.mjs';
import { cssOf } from './adjust.mjs';
import { renameBoard, groupMenu, removeBoard } from './menus.mjs';

const MOST = 36;                                              // 封面只畫最大的幾張，幾百張的板子也開得快

const pct = (v) => (v * 100).toFixed(2) + '%';
function Mini({ n, style }) {
  const [src, set] = useState(null), c = n.data.crop || { x: 0, y: 0, w: 1, h: 1 };
  useEffect(() => { let live = true; thumbOf(n.data.blobId, 320).then((u) => live && set(u), () => {}); return () => { live = false; }; }, [n.data.blobId]);
  const flip = `${style.transform} scale(${n.data.flipX ? -1 : 1}, ${n.data.flipY ? -1 : 1})`, filter = [cssOf({ ...n, data: { ...n.data, adj: { ...n.data.adj, blur: 0 } } }), n.data.gray && 'grayscale(1)'].filter(Boolean).join(' ');
  return html`<span style=${{ ...style, transform: flip, opacity: n.style.opacity ?? 1 }}>${src && html`<img src=${src} alt="" draggable=${false} style=${{ left: pct(-c.x / c.w), top: pct(-c.y / c.h), width: pct(1 / c.w), height: pct(1 / c.h), filter }} />`}</span>`;
}
/** 整塊板子縮進封面 */
export function Cover({ board }) {
  const nodes = kids(board.doc).nodes.filter((n) => ['image', 'swatch'].includes(n.type)), box = unionBoxes(nodes), back = { background: board.back || BACKS[0].v };
  if (!box) return html`<div class="rb-cover" style=${back}><${Icon} n="images" size=${26} /></div>`;
  const shown = [...nodes].sort((a, b) => b.w * b.h - a.w * a.h).slice(0, MOST).sort((a, b) => (a.z || 0) - (b.z || 0)), ratio = box.w / box.h;
  const place = (n) => ({ left: pct((n.x - box.x) / box.w), top: pct((n.y - box.y) / box.h), width: pct(n.w / box.w), height: pct(n.h / box.h), transform: `rotate(${n.rot || 0}deg)` });
  return html`<div class=${cx('rb-cover', board.gray && 'is-gray')} style=${back}>
    <div style=${{ aspectRatio: ratio, ...(ratio > 1.32 ? { width: '92%' } : { height: '89%' }) }}>${shown.map((n) => (n.type === 'swatch' ? html`<span key=${n.id} class="rb-strip" style=${place(n)}>${n.data.colors.map((c) => html`<i key=${c} style=${{ background: c }} />`)}</span>` : html`<${Mini} key=${n.id} n=${n} style=${place(n)} />`))}</div>
  </div>`;
}

/** 已經排了哪天整理這塊板子 */
export function nextPlan(id) {
  const mine = (o) => o.source?.kind === 'board' && o.source.id === id && !o.deletedAt, T = today();
  const days = [...store.all('event').filter(mine).map((e) => dateOf(e.startAt)), ...store.all('task').filter((t) => mine(t) && t.status !== 'done' && t.due).map((t) => t.due)];
  return days.filter((d) => d >= T).sort()[0] || null;
}
function Tile({ o, pane }) {
  const plan = nextPlan(o.id), more = (e) => menu(e.currentTarget, [
    { label: '改名', icon: 'pencil', run: () => renameBoard(o) },
    { label: '分組', icon: 'folder', sub: groupMenu(o) },
    { label: '排整理時間', icon: 'calendar-plus', run: () => import('./plan.mjs').then((m) => m.openPlan(o)) },
    { label: '再放一份', icon: 'copy-plus', run: () => store.create('board', { title: titleOf(o) + ' 2', group: o.group, gray: o.gray, back: o.back, doc: o.doc, count: o.count }, { label: '複製參考板' }) },
    '-', { label: '刪除', icon: 'trash-2', danger: true, run: () => removeBoard(o) }
  ]);
  return html`<article class="rb-tile">
    <a href=${'#/board/' + o.id} onClick=${(e) => { e.preventDefault(); pane.go('#/board/' + o.id); }}><${Cover} board=${o} /><b>${titleOf(o)}</b><small>${picsOf(o.doc).length} 張圖${plan ? `・${fmtRelDay(plan)}整理` : ''}</small></a>
    <${IconBtn} n="ellipsis" size="s" label=${`「${titleOf(o)}」的更多功能`} onClick=${more} />
  </article>`;
}

export function BoardList() {
  const pane = usePane(), all = boards(), [only, set] = useState(''), names = [...new Set(all.map((o) => o.group || ''))];
  const order = [...GROUPS, ...names.filter((g) => g && !GROUPS.includes(g))].filter((g) => names.includes(g)), pick = order.includes(only) ? only : '';
  const fresh = () => pane.go('#/board/new'), open = async () => { const [file] = await pickFiles({ accept: '.chizuref,.zip' }); if (file) (await import('./out.mjs')).openProject(file); };
  const sections = pick ? [pick] : [...order, ...(names.includes('') ? [''] : [])];
  if (!all.length) return html`<${Page} title="參考板"><${Empty} icon="images" title="還沒有板子" text="把參考圖攤開來看，畫畫的時候一直在旁邊。" action=${html`<${Btn} kind="primary" size="l" icon="plus" onClick=${fresh}>新的板子</${Btn}>`} /></${Page}>`;
  return html`<${Page} wide back=${() => pane.go('#/board')} title="參考板" more=${[{ label: '打開專案檔', icon: 'folder-open', run: open }]} actions=${html`<${Btn} kind="primary" icon="plus" onClick=${fresh}>新的板子</${Btn}>`}>
    ${names.length > 1 && html`<div class="rb-groups" role="tablist" aria-label="分組">${['', ...order].map((g) => html`<button type="button" role="tab" key=${g} aria-selected=${pick === g} class=${pick === g ? 'is-on' : ''} onClick=${() => set(g)}>${g || '全部'}</button>`)}</div>`}
    ${sections.map((g) => html`<section key=${g} class="rb-group">${order.length > 0 && !pick && html`<h2>${g || '還沒分組'}</h2>`}<div class="rb-tiles">${all.filter((o) => (o.group || '') === g).map((o) => html`<${Tile} key=${o.id} o=${o} pane=${pane} />`)}</div></section>`)}
  </${Page}>`;
}
