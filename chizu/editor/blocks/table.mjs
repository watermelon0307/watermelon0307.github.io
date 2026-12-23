// 表格：每一格直接打字。Tab 換格、Enter 往下；滑到或點進去才出現欄與列的把手。
import { html, Component, useRef, useState, useEffect, useLayoutEffect } from '../../core/lib.mjs';
import { cx } from '../../core/ui/hooks.mjs';
import { Icon } from '../../core/ui/base.mjs';
import { menu, prompt, toast } from '../../core/ui/overlay.mjs';

import { looksLikeHeader } from '../../calc/table.mjs';
import { defineBlock, createBlock } from '../registry.mjs';
import { Inline } from '../inline-view.mjs';
import { RichText } from '../index.mjs';
import * as T from './table-ops.mjs';
import { Box, Tool, More, dragBy, clamp, copy, useNear } from './kit.mjs';

const MANY = 400;                                                              // 格子再多，就等手指或游標靠近那一列才變成可以打字的
// 一格一個編輯器：別格在打字時這一格不重畫
class Cell extends Component {
  shouldComponentUpdate(n) { const p = this.props; return ['v', 'r', 'c', 'live', 'al', 'head'].some((k) => n[k] !== p[k]); }
  render({ v, r, c, live, al, head, act }) {
    const go = (fn) => (...a) => act.current[fn](r, c, ...a), body = live
      ? html`<${RichText} value=${v} label=${`第 ${r + 1} 列第 ${c + 1} 欄`} onChange=${go('set')} onEnter=${go('enter')} onLeave=${go('leave')} onEscape=${go('escape')} />`
      : html`<${Inline} content=${v} />`;
    return head ? html`<th scope="col" class=${al && 'al-' + al} data-r=${r} data-c=${c}>${body}</th>` : html`<td class=${al && 'al-' + al} data-r=${r} data-c=${c}>${body}</td>`;
  }
}
const ALIGN = [['', '靠左', 'text-align-start'], ['center', '置中', 'text-align-center'], ['right', '靠右', 'text-align-end']], WIDE = [[0, '自動'], [90, '窄'], [160, '中'], [280, '寬']];

// 欄與列的把手、欄界：只跟著現在這一格走，不必每格都放
function Grips({ wrap, act, sig }) {
  const [hot, setHot] = useState(null), cell = useRef(null);
  const see = (td) => { cell.current = td; setHot(td ? { r: +td.dataset.r, c: +td.dataset.c, x: td.offsetLeft, w: td.offsetWidth, y: td.offsetTop, h: td.offsetHeight } : null); };
  useEffect(() => {
    const el = wrap.current, on = (e) => { if (e.type === 'pointerover' && e.pointerType !== 'mouse') return; const td = e.target.closest?.('[data-r]'); if (td && el.contains(td) && td !== cell.current) see(td); };
    const off = () => { if (!el.contains(document.activeElement)) see(null); else see(document.activeElement.closest('[data-r]') || cell.current); };
    el.addEventListener('pointerover', on); el.addEventListener('focusin', on); el.addEventListener('pointerleave', off);
    return () => { el.removeEventListener('pointerover', on); el.removeEventListener('focusin', on); el.removeEventListener('pointerleave', off); };
  }, []);
  useLayoutEffect(() => { if (cell.current) see(cell.current.isConnected ? cell.current : null); }, [sig]);
  if (!hot) return null;
  const line = (c, x) => c >= 0 && html`<i class="eb-tb-r" data-live="" style=${{ left: x + 'px' }} role="separator" aria-label="拖曳調欄寬" onPointerDown=${(e) => act.current.resize(e, c)} />`;
  return html`${line(hot.c - 1, hot.x)}${line(hot.c, hot.x + hot.w)}
    <button type="button" class="eb-tb-g is-c" style=${{ left: hot.x + hot.w / 2 + 'px' }} aria-label=${`第 ${hot.c + 1} 欄的選單`} onClick=${(e) => act.current.colMenu(e.currentTarget, hot.c)}><${Icon} n="ellipsis" /></button>
    <button type="button" class="eb-tb-g is-r" style=${{ top: hot.y + hot.h / 2 + 'px' }} aria-label=${`第 ${hot.r + 1} 列的選單`} onClick=${(e) => act.current.rowMenu(e.currentTarget, hot.r)}><${Icon} n="ellipsis-vertical" /></button>`;
}
// 游標在這一格的最前面或最後面嗎
function edge(el) {
  const s = getSelection(); if (!s.isCollapsed || !el.contains(s.anchorNode)) return {};
  const r = document.createRange(); r.selectNodeContents(el); r.setEnd(s.anchorNode, s.anchorOffset);
  const n = r.toString().replace(/\u200b/g, '').length; return { start: !n, end: n >= el.textContent.replace(/\u200b/g, '').length };
}

function TableBlock({ block, update, api, readOnly, selected }) {
  const wrap = useRef(), act = useRef({}), near = useNear(wrap), t = T.square(block), { rows, align, widths } = t, cols = rows[0].length, few = rows.length * cols <= MANY, [hot, setHot] = useState({}), fixed = widths.some((w) => w > 0);
  const now = () => api.block?.(block.id) || block, put = (patch, label) => update(patch, { label });
  const into = (r, c, where, tried) => { const el = wrap.current?.querySelector(`[data-r="${r}"][data-c="${c}"] .ed-body`); if (!el) { setHot((h) => ({ ...h, [r]: true })); if (!tried) requestAnimationFrame(() => requestAnimationFrame(() => into(r, c, where, true))); return; } el._surface?._api.focus(null, where); el.closest('[data-r]').scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
  const focus = (r, c, where = 'end') => requestAnimationFrame(() => into(r, c, where));          // 剛加了列或欄：等畫好再過去
  const step = (r, c, d) => { const n = r * cols + c + d; if (n < 0) return api.leave(block.id, 'up'); if (n >= rows.length * cols) { put(T.addRow(now(), rows.length), '加一列'); return focus(rows.length, 0); } return into(Math.floor(n / cols), n % cols, 'end'); };
  Object.assign(act.current, {
    set: (r, c, v, info) => { const b = T.square(now()); update({ rows: b.rows.map((row, i) => (i === r ? row.map((x, j) => (j === c ? v : x)) : row)) }, { label: info?.label || '改表格', merge: info?.merge ? `${block.id}:${r}:${c}` : undefined }); },
    enter: (r, c) => { if (r + 1 < rows.length) into(r + 1, c, 'end'); else { put(T.addRow(now(), r + 1), '加一列'); focus(r + 1, c); } return true; },
    leave: (r, c, dir) => { const to = r + (dir === 'up' ? -1 : 1); if (to < 0 || to >= rows.length) api.leave(block.id, dir); else into(to, c, 'end'); return true; },
    escape: () => api.selectBlocks([block.id]),
    colMenu: (el, c) => menu(el, [
      { label: '由小到大', icon: 'arrow-up-narrow-wide', run: () => put(T.sortRows(now(), c), '排序') }, { label: '由大到小', icon: 'arrow-down-wide-narrow', run: () => put(T.sortRows(now(), c, true), '排序') }, '-',
      { label: '左邊加一欄', icon: 'arrow-left-to-line', run: () => { put(T.addCol(now(), c), '加一欄'); focus(0, c); } }, { label: '右邊加一欄', icon: 'arrow-right-to-line', run: () => { put(T.addCol(now(), c + 1), '加一欄'); focus(0, c + 1); } },
      c > 0 && { label: '往左移', icon: 'arrow-left', run: () => put(T.moveCol(now(), c, -1), '搬欄') }, c < cols - 1 && { label: '往右移', icon: 'arrow-right', run: () => put(T.moveCol(now(), c, 1), '搬欄') }, '-',
      { label: '對齊', icon: 'text-align-start', sub: ALIGN.map(([v, label, icon]) => ({ label, icon, checked: (align[c] || '') === v, run: () => put(T.alignCol(now(), c, v), '對齊') })) },
      { label: '欄寬', icon: 'move-horizontal', sub: WIDE.map(([v, label]) => ({ label, checked: (widths[c] || 0) === v, run: () => put({ ...t, widths: v ? measure().map((w, i) => (i === c ? v : w)) : widths.map((w, i) => (i === c ? 0 : w)) }, '欄寬') })) }, '-',
      { label: '刪掉這一欄', icon: 'trash', danger: true, disabled: cols < 2, run: () => put(T.dropCol(now(), c), '刪一欄') }
    ]),
    rowMenu: (el, r) => menu(el, [
      { label: '上面加一列', icon: 'arrow-up-to-line', run: () => { put(T.addRow(now(), r), '加一列'); focus(r, 0); } }, { label: '下面加一列', icon: 'arrow-down-to-line', run: () => { put(T.addRow(now(), r + 1), '加一列'); focus(r + 1, 0); } },
      { label: '複製一列', icon: 'copy', run: () => put(T.copyRow(now(), r), '複製一列') }, r > 0 && { label: '往上移', icon: 'arrow-up', run: () => put(T.moveRow(now(), r, -1), '搬列') }, r < rows.length - 1 && { label: '往下移', icon: 'arrow-down', run: () => put(T.moveRow(now(), r, 1), '搬列') }, '-',
      { label: '第一列是標題', icon: 'table-properties', checked: !!block.header, run: () => put({ header: !block.header }, '標題列') }, { label: '刪掉這一列', icon: 'trash', danger: true, disabled: rows.length < 2, run: () => put(T.dropRow(now(), r), '刪一列') }
    ]),
    resize: (e, c) => {
      const start = measure(), col = wrap.current.querySelectorAll('col'), table = wrap.current.querySelector('table'), w = (dx) => clamp(start[c] + dx, 56, 900);
      const show = (list) => { table.classList.add('is-fixed'); table.style.width = list.reduce((a, x) => a + x, 0) + 'px'; list.forEach((x, i) => { col[i].style.width = x + 'px'; }); };
      dragBy(e, { move: (dx) => show(start.map((x, i) => (i === c ? w(dx) : x))), done: (dx) => { if (dx) put({ ...T.square(now()), widths: start.map((x, i) => Math.round(i === c ? w(dx) : x)) }, '欄寬'); } });
    }
  });
  const measure = () => [...wrap.current.querySelectorAll('tr:first-child > *')].map((x) => Math.round(x.offsetWidth));
  const cellOf = (e) => { const td = e.target.closest?.('[data-r]'); return td ? { r: +td.dataset.r, c: +td.dataset.c, td } : null; };
  // 這些鍵要在格子自己的編輯器之前接住
  const keys = (e) => {
    const p = cellOf(e); if (!p || e.isComposing || e.defaultPrevented) return;
    const mod = e.metaKey || e.ctrlKey, take = () => { e.preventDefault(); e.stopPropagation(); };
    if (document.querySelector('.ed-pop')) return;                              // 正在挑連結或標籤
    if (e.key === 'Tab') { take(); return step(p.r, p.c, e.shiftKey ? -1 : 1); }
    if (e.key === 'Enter' && mod) { take(); return api.leave(block.id, 'down'); }
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !mod && !e.shiftKey && !e.altKey) { const left = e.key === 'ArrowLeft', at = edge(p.td); if (left ? at.start && (p.r || p.c) : at.end && p.r * cols + p.c < rows.length * cols - 1) { take(); const n = p.r * cols + p.c + (left ? -1 : 1); focus(Math.floor(n / cols), n % cols, left ? 'end' : 'start'); } }
  };
  const paste = (e) => { const p = cellOf(e), cells = p && T.readCells(e.clipboardData.getData('text/plain'), e.clipboardData.getData('text/html')); if (!cells) return; e.preventDefault(); e.stopPropagation(); put(T.pasteCells(now(), p.r, p.c, cells), '貼上表格'); focus(Math.min(p.r + cells.length - 1, 1e5), p.c + cells[0].length - 1); };
  const warm = (e) => { if (few) return; const p = cellOf(e); if (p && !hot[p.r]) setHot((h) => ({ ...h, [p.r]: true })); };
  const more = () => [
    { label: '第一列是標題', icon: 'table-properties', checked: !!block.header, run: () => put({ header: !block.header }, '標題列') },
    fixed && { label: '欄寬自動', icon: 'move-horizontal', run: () => put({ widths: widths.map(() => 0) }, '欄寬') },
    { label: '複製整張表', icon: 'copy', run: () => copy(T.toTsv(block), '複製好了，可以貼到試算表') },
    { label: '畫成圖表', icon: 'chart-column', run: async () => { const { tableToChart } = await import('./chart-data.mjs'), made = tableToChart(block); if (made) api.insert([createBlock('chart', made)], block.id, { label: '畫成圖表' }); else toast('表格裡要有一欄數字才畫得出來', { tone: 'warn' }); } },
    { label: '轉成資料庫', icon: 'database', run: () => toDatabase({ block, api }) }
  ];
  const total = widths.reduce((a, w) => a + (w || 140), 0), live = !readOnly && near;
  return html`<${Box} kind="table" ...${{ selected, readOnly }} tools=${html`<${Tool} n="between-vertical-start" label="加一欄" onClick=${() => { put(T.addCol(now(), cols), '加一欄'); focus(0, cols); }} /><${Tool} n="between-horizontal-start" label="加一列" onClick=${() => { put(T.addRow(now(), rows.length), '加一列'); focus(rows.length, 0); }} /><${More} items=${more} />`}>
    <div class="eb-tb-s"><div class="eb-tb-w" ref=${wrap} onKeyDownCapture=${readOnly ? undefined : keys} onPasteCapture=${readOnly ? undefined : paste} onPointerOver=${warm} onPointerDownCapture=${warm} onFocusIn=${warm}>
      <table class=${cx('eb-tb', fixed && 'is-fixed', block.header && 'has-head')} style=${fixed ? { width: total + 'px' } : undefined}><colgroup>${widths.map((w, c) => html`<col key=${c} style=${{ width: fixed ? (w || 140) + 'px' : undefined }} />`)}</colgroup>
        <tbody>${rows.map((row, r) => html`<tr key=${r}>${row.map((v, c) => html`<${Cell} key=${c} ...${{ v, r, c, act }} al=${align[c] || ''} head=${!!block.header && r === 0} live=${live && (few || !!hot[r])} />`)}</tr>`)}</tbody></table>
      ${!readOnly && html`<${Grips} wrap=${wrap} act=${act} sig=${block} />`}</div></div>
    ${!readOnly && html`<button type="button" class="eb-tb-p" aria-label="加一列" onClick=${() => { put(T.addRow(now(), rows.length), '加一列'); focus(rows.length, 0); }}><${Icon} n="plus" /></button>`}</${Box}>`;
}

// 轉成資料庫：原本的表格換成那個資料庫的檢視，復原一次就回來
async function toDatabase({ block, api }) {
  const rows = T.plainRows(block).filter((r) => r.some((x) => x.trim())), header = !!block.header && rows.length > 1;
  if (!rows.length || (header && rows.length < 2)) return toast('表格是空的，先填一些資料', { tone: 'warn' });
  const name = await prompt({ title: '轉成資料庫', text: '第一列會變成欄位名稱，之後可以篩選、換成看板或日曆', value: '', placeholder: '這份資料叫什麼', ok: '建立' });
  if (name === null) return undefined;
  try {
    const [{ planImport }, { importAsDatabase }] = await Promise.all([import('../../views/io.mjs'), import('../../modules/database/create.mjs')]), { plan, body } = planImport({ name, rows, header }), r = importAsDatabase(name.trim() || '表格', plan, body);
    api.replace([block.id], [createBlock('dataview', { source: { collectionId: r.col.id }, view: 'table', indent: block.indent })], { label: '轉成資料庫', focus: false });
    return toast(`已建立「${name.trim() || '表格'}」，共 ${r.added} 筆${r.lost ? `，有 ${r.lost} 格看不懂留空` : ''}`);
  } catch (e) { console.error(e); return toast(e.message && /[\u4e00-\u9fff]/.test(e.message) ? e.message : '沒有轉成功，再試一次', { tone: 'bad' }); }
}
// 從別的區塊轉過來：有 Tab、逗號或「｜」的多行文字拆成格子，其餘一行一列
function fromText(b) {
  const text = b.rows ? '' : String(b.content || ''), cells = /\t/.test(text) ? T.readCells(text) : text.includes('|') ? text.split('\n').filter((l) => !/^[\s|:-]+$/.test(l)).map((l) => l.replace(/^\s*\||\|\s*$/g, '').split('|')) : text.split('\n').map((l) => l.split(/[,，]/));
  const rows = cells.map((r) => r.map((x) => T.cellText(x)));
  return { content: undefined, rows, header: looksLikeHeader(cells) };
}
defineBlock({ type: 'table', name: '表格', group: 'data', icon: 'table', keywords: 'table grid 試算表 欄 列', View: TableBlock, make: () => ({ rows: [['', '', ''], ['', '', ''], ['', '', '']], header: true }), toText: (b) => T.plainRows(b).map((r) => r.filter(Boolean).join('　')).filter(Boolean).join('\n'), turnInto: ['chart'], from: fromText });
