// 分割畫面：最多三格。格線可以拖，拖一格的標題列或右上角的把手到畫面邊緣就貼過去。
// 怎麼排是 core/tiles.mjs，每一格的網址與返回是 core/router.mjs，這裡只管畫出來和手勢。
import { html, signal, useEffect, useLayoutEffect, useRef } from '../core/lib.mjs';
import { modules, titleOf, iconOf } from '../core/registry.mjs';
import { store } from '../core/store.mjs';
import { panes, room, shown, paneNow, hashOf, focusPane, addPane, spotFor, arrange, closePane, onlyPane, settlePanes, parseHash, layers } from '../core/router.mjs';
import { leaves, fits, dock, swapped, place, drag, evened, gridOf, shapeOf, toward, SHAPES, MAX } from '../core/tiles.mjs';
import { Icon, IconBtn } from '../core/ui/base.mjs';
import { menu, toast, hasLayer } from '../core/ui/overlay.mjs';
import { dragPress } from '../core/ui/sort.mjs';
import { cx } from '../core/ui/hooks.mjs';
import { wide, mid } from './state.mjs';
import { Pane } from './pane.mjs';

/** 某個網址叫什麼、用什麼圖示：分頁列、選單、拖的時候都用它 */
export const pageInfo = (hash) => { const r = parseHash(hash), m = modules.get(r.id), o = r.path.map((p) => store.peek(p)).find(Boolean); return { icon: o ? iconOf(o) : m?.icon || 'cat', title: o ? titleOf(o) : m?.name || '芝芝' }; };
const nameOf = (k) => { const t = pageInfo(hashOf(k)).title; return t.length > 14 ? t.slice(0, 13) + '…' : t; };
const boxOf = () => { const { w, h } = room.peek(); return { w, h }; };
export const sizing = signal(null);                                                  // 正在拖格線：row 左右、col 上下
const snap = signal(null);                                                           // 正在拖一格：{ key, x, y, to, rect, note }
layers.say = (text) => toast(text, { tone: 'warn' });

// ---------- 選單 ----------
const open = (hash, side) => () => { const key = addPane(hash, side); if (key) focusPane(key); };
/** 分割的選單。k 是哪一格，不寫就是現在用的那一格 */
export function splitMenu(k = paneNow.peek()) {
  const at = shown.peek(), l = leaves(at), now = shapeOf(at), here = hashOf(k), box = room.peek(), row = at.dir === 'row';
  const more = (label, icon, side, why, keys) => { const ok = !!spotFor(side); return { label, icon, keys, disabled: !ok, hint: ok ? undefined : why, run: open(here, side) }; };
  if (l.length < 2) return [more('右邊再開一格', 'columns-2', 'right', '畫面不夠寬', 'mod+\\'), more('下面再開一格', 'rows-2', 'bottom', '畫面不夠高')];
  const ways = SHAPES.filter((s) => s.n === l.length).map((s) => ({ s, next: s.make(l) })).filter(({ s, next }) => s.id === now || s.n === 2 || fits(next, box)).map(({ s, next }) => { const ok = fits(next, box); return { label: s.name, icon: s.icon, checked: s.id === now, disabled: !ok, hint: ok ? undefined : '這個畫面放不下', run: () => arrange(next) }; });
  const swap = { label: '交換位置', icon: row ? 'arrow-left-right' : 'arrow-up-down', ...(l.length === 2 ? { run: () => arrange(swapped(at, ...l)) } : { sub: l.filter((x) => x !== k).map((x) => ({ label: `和「${nameOf(x)}」交換`, icon: pageInfo(hashOf(x)).icon, run: () => arrange(swapped(at, k, x)) })) }) };
  return [...ways, '-', l.length < MAX && more('再加一格', 'grid-2x2-plus', undefined, '這個畫面放不下三格'), swap, '-', { label: `只留「${nameOf(k)}」`, icon: 'maximize', keys: l.length === 2 ? 'mod+\\' : undefined, run: () => onlyPane(k) }, { label: `關掉「${nameOf(k)}」`, icon: 'x', run: () => closePane(k) }];
}

// ---------- 把一格拖到邊緣 ----------
const LIVE = 'button,a,input,textarea,select,label,[contenteditable],[role=tab],[role=button],[role=slider],[role=separator],[draggable=true]';
const EDGES = ['left', 'right', 'top', 'bottom'];
// 指標在這裡放開會怎麼樣：靠近邊緣是貼過去，在別格上面是交換
function landing(k, px, py) {
  const { w, h } = boxOf(), at = shown.peek(), gap = { left: px, right: w - px, top: py, bottom: h - py }, near = { left: Math.min(110, w * 0.2), right: Math.min(110, w * 0.2), top: Math.min(84, h * 0.2), bottom: Math.min(84, h * 0.2) };
  const side = EDGES.filter((s) => gap[s] < near[s]).sort((a, b) => gap[a] / near[a] - gap[b] / near[b])[0];
  if (side) { const next = dock(at, k, side); return fits(next, room.peek()) ? { to: next, rect: place(next, { w, h }).cells[k] } : { note: side === 'left' || side === 'right' ? '不夠寬，放不下' : '不夠高，放不下' }; }
  const { cells } = place(at, { w, h }), over = Object.keys(cells).find((x) => x !== k && px >= cells[x].x && px <= cells[x].x + cells[x].w && py >= cells[x].y && py <= cells[x].y + cells[x].h);
  return over ? { to: swapped(at, k, over), rect: cells[over], note: '交換' } : {};
}
function grab(el, k) {
  const area = el.closest('.sh-panes'), read = (e) => { const b = area.getBoundingClientRect(); snap.value = { key: k, x: e.clientX, y: e.clientY, ...landing(k, e.clientX - b.left, e.clientY - b.top) }; };
  const act = { move: read, end: (e, s, cancel) => { const to = snap.peek()?.to; snap.value = null; if (!cancel && to) { arrange(to); focusPane(k); } } };
  const byGrip = dragPress(el, { ...act, handle: '.sh-grip', begin: (e) => { read(e); return true; } });
  // 標題列：滑鼠直接拖，手指先按住一下；上面的按鈕、輸入框照常用
  const byHead = dragPress(el, { ...act, skip: LIVE, begin: (e, s) => { if (!s.el.closest?.('.cz-ph')) return false; read(e); return true; } });
  return () => { byGrip(); byHead(); };
}
function Snap() {
  const s = snap.value; if (!s) return null; const { icon, title } = pageInfo(hashOf(s.key)), r = s.rect;
  return html`${r && html`<div class="sh-snap" style=${{ left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' }} />`}<div class="cz-drag" style=${{ transform: `translate(${s.x + 12}px,${s.y + 10}px)` }}><${Icon} n=${icon} /><span>${title}</span>${s.note && html`<small>${s.note}</small>`}</div>`;
}

// ---------- 格線 ----------
function Bar({ b, at }) {
  const g = useRef(null), row = b.dir === 'row', { cells } = place(at, boxOf()), l = leaves(b.path.reduce((t, i) => t.kids[i], at).kids[b.i]), all = leaves(b.path.reduce((t, i) => t.kids[i], at));
  const span = (keys) => { const c = keys.map((k) => cells[k]); return row ? Math.max(...c.map((x) => x.x + x.w)) - Math.min(...c.map((x) => x.x)) : Math.max(...c.map((x) => x.y + x.h)) - Math.min(...c.map((x) => x.y)); }, part = Math.round((span(l) / span(all)) * 100);
  const down = (e) => { if (e.button) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.focus({ preventScroll: true }); g.current = { p: row ? e.clientX : e.clientY, at: shown.peek(), next: null }; sizing.value = b.dir; };
  // 拖的時候只改格子的寬高，放開才存：不用每動一下就整個重畫
  const move = (e) => { const o = g.current; if (!o) return; o.next = drag(o.at, b.path, b.i, (row ? e.clientX : e.clientY) - o.p, boxOf()); const grid = gridOf(o.next), s = e.currentTarget.parentElement.style; s.gridTemplateColumns = grid.cols; s.gridTemplateRows = grid.rows; };
  const up = () => { const o = g.current; g.current = null; sizing.value = null; if (o?.next) arrange(o.next); };
  const key = (e) => { const d = (row ? { ArrowLeft: -24, ArrowRight: 24 } : { ArrowUp: -24, ArrowDown: 24 })[e.key]; if (d && !e.ctrlKey && !e.altKey) { e.preventDefault(); arrange(drag(shown.peek(), b.path, b.i, d, boxOf())); } else if (e.key === 'Enter') { e.preventDefault(); arrange(evened(shown.peek(), b.path)); } };
  return html`<div class=${cx('sh-sz', !row && 'is-h')} style=${{ gridArea: b.area }} role="separator" tabindex="0" aria-orientation=${row ? 'vertical' : 'horizontal'} aria-label=${row ? '調整左右寬度' : '調整上下高度'} aria-valuemin=${0} aria-valuemax=${100} aria-valuenow=${part} title="拖動調整，按兩下一樣大" onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onDblClick=${() => arrange(evened(shown.peek(), b.path))} onKeyDown=${key} />`;
}

// ---------- 每一格 ----------
const spots = new Map();                                                             // 每一格最後停在哪裡：用鍵盤切回來時，游標還在原處
const markSpot = (k, e) => { const el = e.target, s = getSelection(); spots.set(k, { el, range: el.isContentEditable && s.rangeCount && el.contains(s.anchorNode) ? s.getRangeAt(0).cloneRange() : null }); };
function Cell({ k, area, edge, many, main }) {
  const el = useRef(), on = many && paneNow.value === k; useEffect(() => (many ? grab(el.current, k) : undefined), [many, k]);
  const pad = !many ? null : { ...(!edge.top && { '--safe-t': '0px' }), ...(!edge.bottom && { '--safe-b': '0px', '--dock-h': '0px' }) };   // 沒有碰到畫面邊緣的那幾邊，不用讓安全區和底部列
  // sh-second：旁邊有別格時的樣子，右上角留位置給把手和關閉（模組的樣式認得這個名字）
  // data-pane：這一層包在每一頁外面，名字不能和模組自己往上找（closest）的屬性一樣，不然點什麼都會被當成點到格子
  return html`<div ref=${el} class=${cx('sh-cell', many && 'sh-second', on && 'is-now', snap.value?.key === k && 'sh-moving')} data-pane=${k} style=${{ gridArea: area, ...pad }} onPointerDownCapture=${() => focusPane(k)} onFocusCapture=${() => focusPane(k)} onBlurCapture=${(e) => markSpot(k, e)}>
    <${Pane} k=${k} id=${main ? 'main' : k} hash=${hashOf(k)} split=${many} />
    ${many && html`<div class="sh-second-a"><button type="button" class="cz-ib sz-s sh-grip" aria-label="這一格的位置" aria-haspopup="menu" title="拖到邊緣換位置，按一下看更多" onClick=${(e) => { focusPane(k); menu(e.currentTarget, splitMenu(k), { title: '分割畫面' }); }}><${Icon} n="grip-horizontal" /></button><${IconBtn} n="x" size="s" label="關閉這一格" onClick=${() => closePane(k)} /></div>`}</div>`;
}
export function Panes({ solo }) {
  const box = useRef(), at = shown.value, { main, at: all } = panes.value, l = leaves(at), many = l.length > 1, grid = gridOf(at), one = !mid.value || !!solo, big = wide.value, away = leaves(all).filter((k) => !l.includes(k)), last = useRef(null), known = room.value.w !== Infinity;
  useLayoutEffect(() => {
    const el = box.current, read = () => {
      const nav = big && document.querySelector('.sh-nav'), o = room.peek(), slim = nav && nav.classList.contains('is-studio') ? 64 : 76, n = { w: el.clientWidth, h: el.clientHeight, one, spare: nav ? Math.max(0, nav.offsetWidth - slim) : 0 };   // 側欄還能收窄，多出來的寬度先算進去
      if (Object.keys(n).some((x) => n[x] !== o[x])) room.value = n;
    };
    read(); const ro = new ResizeObserver(read); ro.observe(el); return () => ro.disconnect();
  }, [one, big]);
  // 放不下時收起幾格，說一聲；剛打開時不說
  useEffect(() => {
    if (!known) return; settlePanes(); const o = last.current, sum = leaves(all).join(); last.current = { sum, away }; const lost = o?.sum === sum ? away.filter((k) => !o.away.includes(k)) : [];
    if (lost.length) toast(`畫面不夠${one || room.peek().w < 729 || at.dir !== 'col' ? '寬' : '高'}，先收起${lost.map((k) => `「${nameOf(k)}」`).join('')}。放得下時會自己回來。`, { icon: 'columns-2', ms: 4200 });
  }, [l.join(), leaves(all).join(), known]);
  // 照代號的順序畫，搬位置只改格子：節點不動，影片、游標、捲到哪裡都不會跳掉
  return html`<div class=${cx('sh-panes', many && 'is-split')} ref=${box} style=${{ gridTemplateColumns: grid.cols, gridTemplateRows: grid.rows }}>${[...l].sort().map((k) => html`<${Cell} key=${k} k=${k} area=${grid.area[k]} edge=${grid.edge[k]} many=${many} main=${k === main} />`)}${grid.bars.map((b) => html`<${Bar} key=${'bar' + b.path.join('') + b.i} b=${b} at=${at} />`)}<${Snap} /></div>`;
}

// ---------- 鍵盤 ----------
const WAYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
/** 換到另一格：游標回到那一格上次停的地方 */
export function jumpTo(k) {
  const cell = document.querySelector(`.sh-cell[data-pane="${k}"]`), s = spots.get(k); if (!cell) return; focusPane(k); const old = s?.el.isConnected && cell.contains(s.el), el = old ? s.el : cell.querySelector('.sh-pane'); if (!old) el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true });
  if (old && s.range) try { const sel = getSelection(); sel.removeAllRanges(); sel.addRange(s.range); } catch { /* 內容已經換了 */ }
}
export const paneToward = (way) => (typeof shown.peek() === 'string' ? null : toward(shown.peek(), paneNow.peek(), way, boxOf()));
// 要搶在頁面自己的方向鍵之前（日曆的 Alt＋方向鍵是搬行程），所以用捕捉階段聽
export function onPaneKey(e) { const way = e.ctrlKey && e.altKey && !e.shiftKey && !e.metaKey && WAYS[e.key]; if (!way || e.isComposing || typeof shown.peek() === 'string' || hasLayer()) return; e.preventDefault(); e.stopPropagation(); const k = paneToward(way); if (k) jumpTo(k); }
/** Ctrl＋\：沒有分割就在旁邊開一格，已經分割就只留現在這一格 */
export function toggleSplit() { if (typeof shown.peek() !== 'string') return onlyPane(paneNow.peek()); const k = addPane(hashOf(paneNow.peek())); if (k) focusPane(k); else if (!room.peek().one) toast('畫面不夠大，放不下兩格', { tone: 'warn' }); else toast('手機的畫面小，一次看一頁比較清楚'); }
