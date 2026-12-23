// 表格。整張表是一個打字面，每一格是一段文字（代號：區塊/列/欄），所以輸入法、連結、標籤和內文一樣。
// Tab 下一格、Enter 往下一格、方向鍵走得出去；欄與列的動作在上緣、左緣的把手，也都能從選單做。
import { html, useRef, useMemo, useState, useLayoutEffect, useEffect } from '../../core/lib.mjs';
import { cx } from '../../core/ui/hooks.mjs';
import { Icon } from '../../core/ui/base.mjs';
import { menu } from '../../core/ui/overlay.mjs';
import { Surface, caret, isFlat } from '../surface.mjs';
import { draw, mark, atEdge } from '../dom.mjs';
import { plainOf, slice, sizeOfContent, runsOf, textRuns, replace } from '../inline.mjs';
import { inlineToHtml } from '../../fmt/html-write.mjs';
import { parseDelimited } from '../../calc/csv.mjs';
import { Inline } from '../inline-view.mjs';
import { justAdded } from '../ctx.mjs';

const at = (id) => { const p = id.split('/'); return [+p[1], +p[2]]; };
class Grid {
  constructor() { this.features = { slash: false, wiki: true, tag: true, at: true, marks: true }; }
  get rows() { return this.b.rows; }
  id(r, c) { return `${this.b.id}/${r}/${c}`; }
  content(id) { const [r, c] = at(id); return this.rows[r]?.[c] ?? ''; }
  look(k) { return this.ed.look(k); }
  readOnly() { return false; }
  // 先把畫面改好再通知外面：外面重畫時內容已經一樣，就不會動到游標
  put(list, opt) { const m = new Map(list), rows = this.rows.map((row, r) => row.map((v, c) => m.get(this.id(r, c)) ?? v)); this.b = { ...this.b, rows }; this.up({ rows }, opt); }
  typed(id, c) { if (c !== this.content(id)) this.put([[id, c]], { merge: 'cell' + id }); }
  edit(list, sel, o = {}) { const diff = list.filter(([id, c]) => c !== this.content(id)); for (const [id, c] of diff) { const x = this.s.find(id); if (x) draw(x, c, this.look.bind(this)); } if (diff.length) this.put(diff, { label: o.label }); if (sel) { this.s.place(sel, o); if (isFlat(sel)) this.s.watch(sel.f.id, this.content(sel.f.id), sel.f.o); } }
  go(r, c, where = 'all') { const id = this.id(r, c), n = sizeOfContent(this.content(id)); this.s.place(where === 'all' ? { a: { id, o: 0 }, f: { id, o: n } } : caret(id, where === 'start' ? 0 : n)); }
  enter(sel) { const [r, c] = at(sel.f.id); if (r + 1 < this.rows.length) this.go(r + 1, c, 'end'); else if (this.rows[r].some((x) => x)) this.addRow(r + 1, c); else { if (this.rows.length > 1) this.shape(this.rows.slice(0, -1)); this.ed.leave(this.b.id, 1); } }
  backStart() {} deleteEnd() {}
  removeRange(sel) { this.edit(this.s.parts(sel).map(([id, a, b]) => [id, replace(this.content(id), a, b).content]), caret(sel.a.id, Math.min(sel.a.o, sizeOfContent(this.content(sel.a.id)))), { label: '清掉幾格' }); }
  insert(sel, text) { this.removeRange(sel); const id = sel.a.id, x = replace(this.content(id), sel.a.o, sel.a.o, textRuns(text)); this.edit([[id, x.content]], caret(id, x.end)); }
  undo() { this.ed.top.undo(); } redo() { this.ed.top.redo(); }
  link(sel) { import('../layer.mjs').then((m) => m.editLink(this.s, sel)); }
  all(sel) { const id = sel.f.id, n = sizeOfContent(this.content(id)); if (Math.abs(sel.a.o - sel.f.o) < n && sel.a.id === id) this.s.place({ a: { id, o: 0 }, f: { id, o: n } }); else this.ed.pick([this.b.id]); }
  key(e, sel) {
    const k = e.key; if (!sel) return false; const [r, c] = at(sel.f.id), H = this.rows.length, W = this.rows[0].length;
    if (k === 'Escape') { this.ed.pick([this.b.id]); return true; }
    if (k === 'Tab') { let i = r * W + c + (e.shiftKey ? -1 : 1); if (i < 0) return true; if (i >= H * W) this.addRow(H, 0); else this.go(Math.floor(i / W), i % W); return true; }
    if ((k === 'ArrowUp' || k === 'ArrowDown') && isFlat(sel) && !e.shiftKey && !e.metaKey && !e.ctrlKey) { const d = k === 'ArrowUp' ? -1 : 1, box = this.s.find(sel.f.id); if (!box || !atEdge(box, d)) return false; if (r + d < 0 || r + d >= H) this.ed.leave(this.b.id, d); else this.go(r + d, c, 'end'); return true; }
    return false;
  }
  copy(sel) {
    if (sel.a.id === sel.f.id) { const c = slice(this.content(sel.a.id), Math.min(sel.a.o, sel.f.o), Math.max(sel.a.o, sel.f.o)); return { text: plainOf(c), html: inlineToHtml(c) }; }
    const [r1, c1] = at(sel.a.id), [r2, c2] = at(sel.f.id), part = this.rows.slice(Math.min(r1, r2), Math.max(r1, r2) + 1).map((row) => row.slice(Math.min(c1, c2), Math.max(c1, c2) + 1));
    return { text: part.map((x) => x.map((v) => plainOf(v).replace(/[\t\n]/g, ' ')).join('\t')).join('\n'), html: `<table>${part.map((x) => `<tr>${x.map((v) => `<td>${inlineToHtml(v)}</td>`).join('')}</tr>`).join('')}</table>` };
  }
  async paste(data, sel, { plain } = {}) {
    const t = data.getData('text/plain').replace(/\r/g, ''), [r, c] = at(sel.f.id), grid = /\t/.test(t) || (/\n/.test(t.trim()) && /<table/i.test(data.getData('text/html'))) ? parseDelimited(t.replace(/\n$/, ''), { delimiter: '\t' }).rows : null;
    if (grid?.length > 1 || grid?.[0]?.length > 1) { this.fill(r, c, grid.map((row) => row.map((v) => String(v ?? '')))); return; }
    let runs = textRuns(t); const h = !plain && data.getData('text/html'); if (h) { const { htmlToBlocks } = await import('../../fmt/html-read.mjs'); const x = htmlToBlocks(h).map((b) => b.content).filter(Boolean).join('<br>'); if (x) runs = runsOf(x); }
    const id = sel.f.id, one = sel.a.id === id, x = replace(this.content(id), one ? Math.min(sel.a.o, sel.f.o) : sel.f.o, one ? Math.max(sel.a.o, sel.f.o) : sel.f.o, runs); this.edit([[id, x.content]], caret(id, x.end), { out: true });
  }
  // 從試算表貼過來的一塊：格子不夠就自己長出來
  fill(r0, c0, grid) {
    const W = Math.max(this.rows[0].length, c0 + Math.max(...grid.map((x) => x.length))), H = Math.max(this.rows.length, r0 + grid.length);
    this.shape(Array.from({ length: H }, (_, r) => Array.from({ length: W }, (_, c) => { const v = grid[r - r0]?.[c - c0]; return v !== undefined && r >= r0 && c >= c0 ? v.replace(/([*_`[\]\\#=~$])/g, '\\$1').replace(/\n/g, '<br>') : this.rows[r]?.[c] ?? ''; })), [r0 + grid.length - 1, c0 + grid[grid.length - 1].length - 1], '貼上表格');
  }
  // 改行列：等畫好再放游標
  shape(rows, to, label = '改表格', more = {}) { this.want = to; this.up({ rows, ...more }, { label }); }
  addRow(i, c = 0) { const n = this.rows.slice(); n.splice(i, 0, Array(this.rows[0].length).fill('')); this.shape(n, [i, c], '加一列'); }
  addCol(i) { const ins = (l, v) => { if (!l?.length) return l; const n = l.slice(); while (n.length < i) n.push(v); n.splice(i, 0, v); return n; }; this.shape(this.rows.map((r) => ins(r, '')), [0, i], '加一欄', { align: ins(this.b.align, null), widths: ins(this.b.widths, 0) }); }
  dropRow(i) { if (this.rows.length < 2) return; this.shape(this.rows.filter((_, r) => r !== i), null, '刪掉一列'); }
  dropCol(i) { if (this.rows[0].length < 2) return; const f = (l) => l?.filter((_, c) => c !== i); this.shape(this.rows.map(f), null, '刪掉一欄', { align: f(this.b.align), widths: f(this.b.widths) }); }
  moveRow(i, d) { const n = this.rows.slice(), j = i + d; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; this.shape(n, [j, 0], '搬動一列'); }
  moveCol(i, d) { const j = i + d; if (j < 0 || j >= this.rows[0].length) return; const sw = (l, v) => { const n = Array.from({ length: this.rows[0].length }, (_, k) => l?.[k] ?? v); [n[i], n[j]] = [n[j], n[i]]; return n; }; this.shape(this.rows.map((r) => sw(r, '')), [0, j], '搬動一欄', { align: sw(this.b.align, null), widths: sw(this.b.widths, 0) }); }
  sort(c, d) {
    const num = (s) => { const x = plainOf(s).replace(/[,，\s$＄%元]/g, ''); return x !== '' && Number.isFinite(+x) ? +x : null; }, head = this.b.header ? this.rows.slice(0, 1) : [], body = this.rows.slice(head.length);
    body.sort((p, q) => { const a = p[c], b = q[c]; if (!a !== !b) return a ? -1 : 1; const x = num(a), y = num(b); return (x !== null && y !== null ? x - y : plainOf(a).localeCompare(plainOf(b), 'zh-Hant-TW-u-kn-true')) * d; }); this.shape([...head, ...body], null, '排序');
  }
}
function Cell({ g, r, c, v, head, al }) {
  const n = useRef(); useLayoutEffect(() => { if (n.current.__c !== v) draw(n.current, v, (k) => g.look(k)); else mark(n.current, v); });
  const T = head ? 'th' : 'td'; return html`<${T} scope=${head ? 'col' : undefined} class=${al ? 'al-' + al : ''}><div class="ed-tc" ref=${n} data-tid=${g.id(r, c)} /></${T}>`;
}
// 合計只看數字欄：八成以上是數字才顯示
const sumOf = (rows, c) => { let n = 0, t = 0, k = 0; for (const r of rows) { const s = plainOf(r[c]).trim(); if (!s) continue; k++; const x = +s.replace(/[,，\s$＄元]/g, ''); if (Number.isFinite(x)) { n++; t += x; } } return n > 1 && n >= k * 0.8 ? t : null; };
// 整欄都是數字就靠右對齊，小數點和位數才好比；使用者自己選過的照他的
const sides = (b) => { const body = b.header ? b.rows.slice(1) : b.rows; return b.rows[0].map((_, c) => b.align[c] || (sumOf(body, c) !== null ? 'right' : '')); };
export function Table({ b, ed, up }) {
  const g = useMemo(() => new Grid(), []), root = useRef(), wrap = useRef(), [edge, setEdge] = useState(null); Object.assign(g, { b, ed, up });
  useLayoutEffect(() => { const s = (g.s = new Surface(root.current, g)); root.current.__surface = s; if (justAdded(b.id)) requestAnimationFrame(() => g.go(0, 0, 'start')); return () => s.destroy(); }, []);
  useLayoutEffect(() => { if (g.want) { const w = g.want; g.want = null; g.go(Math.min(w[0], b.rows.length - 1), Math.min(w[1], b.rows[0].length - 1), 'end'); } });
  // 把手跟著滑鼠或游標所在的格子
  const follow = (cell) => { if (!cell) return; const w = wrap.current.getBoundingClientRect(), q = cell.getBoundingClientRect(), t = root.current.getBoundingClientRect(), [r, c] = at(cell.querySelector('[data-tid]').dataset.tid); setEdge((o) => (o && o.r === r && o.c === c && o.x === q.left - w.left && o.w === q.width && o.h === q.height ? o : { r, c, x: q.left - w.left, w: q.width, y: q.top - w.top, h: q.height, t: t.top - w.top })); };
  useEffect(() => { const h = () => { const s = getSelection().focusNode, e = s && (s.nodeType === 1 ? s : s.parentElement)?.closest('td,th'); if (e && root.current?.contains(e)) follow(e); }; document.addEventListener('selectionchange', h); return () => document.removeEventListener('selectionchange', h); }, []);
  const W = b.rows[0].length, al = useMemo(() => sides(b), [b.rows, b.align, b.header]), colMenu = (c) => (e) => menu(e, [{ label: '左邊加一欄', icon: 'arrow-left-to-line', run: () => g.addCol(c) }, { label: '右邊加一欄', icon: 'arrow-right-to-line', run: () => g.addCol(c + 1) }, '-', c > 0 && { label: '往左搬', icon: 'arrow-left', run: () => g.moveCol(c, -1) }, c < W - 1 && { label: '往右搬', icon: 'arrow-right', run: () => g.moveCol(c, 1) }, { label: '小到大排', icon: 'arrow-up-narrow-wide', run: () => g.sort(c, 1) }, { label: '大到小排', icon: 'arrow-down-wide-narrow', run: () => g.sort(c, -1) }, '-', ...[['left', '靠左', 'align-left'], ['center', '置中', 'align-center'], ['right', '靠右', 'align-right']].map(([v, label, icon]) => ({ label, icon, checked: (al[c] || 'left') === v, run: () => up({ align: Array.from({ length: W }, (_, k) => (k === c ? v : b.align[k] ?? null)) }) })), '-', W > 1 && { label: '刪掉這一欄', icon: 'trash-2', danger: true, run: () => g.dropCol(c) }], { title: `第 ${c + 1} 欄` });
  const rowMenu = (r) => (e) => menu(e, [{ label: '上面加一列', icon: 'arrow-up-to-line', run: () => g.addRow(r) }, { label: '下面加一列', icon: 'arrow-down-to-line', run: () => g.addRow(r + 1) }, '-', r > 0 && { label: '往上搬', icon: 'arrow-up', run: () => g.moveRow(r, -1) }, r < b.rows.length - 1 && { label: '往下搬', icon: 'arrow-down', run: () => g.moveRow(r, 1) }, { label: '第一列當標題', icon: 'panel-top', checked: b.header, run: () => up({ header: !b.header }) }, { label: '數字欄顯示合計', icon: 'sigma', checked: !!b.total, run: () => up({ total: b.total ? undefined : true }) }, '-', b.rows.length > 1 && { label: '刪掉這一列', icon: 'trash-2', danger: true, run: () => g.dropRow(r) }], { title: `第 ${r + 1} 列` });
  const size = (c) => (e) => {
    e.preventDefault(); e.stopPropagation(); const th = [...root.current.querySelector('tr').children], w0 = th.map((x) => Math.round(x.getBoundingClientRect().width)), x0 = e.clientX, t = e.currentTarget; t.setPointerCapture(e.pointerId); const cols = root.current.querySelectorAll('col'); let w = w0[c]; cols.forEach((x, i) => { x.style.width = w0[i] + 'px'; }); root.current.firstElementChild.classList.add('is-sized');
    const mv = (m) => { w = Math.round(Math.max(56, w0[c] + m.clientX - x0)); cols[c].style.width = w + 'px'; }, end = () => { t.removeEventListener('pointermove', mv); t.removeEventListener('pointerup', end); up({ widths: w0.map((v, i) => (i === c ? w : v)) }, { label: '改欄寬' }); }; t.addEventListener('pointermove', mv); t.addEventListener('pointerup', end);
  };
  const sized = b.widths.some(Boolean), body = b.header ? b.rows.slice(1) : b.rows;
  return html`<div class="ed-tw" ref=${wrap} onPointerMove=${(e) => e.pointerType === 'mouse' && follow(e.target.closest?.('td,th'))} onPointerLeave=${() => setEdge(null)}>
    <div class="ed-ts"><div ref=${root} contenteditable="true" role="textbox" aria-multiline="true" aria-label="表格" spellcheck=${false}><table class=${cx('ed-tbl', sized && 'is-sized')}><colgroup>${b.rows[0].map((_, c) => html`<col key=${c} style=${{ width: b.widths[c] ? b.widths[c] + 'px' : undefined }} />`)}</colgroup><tbody>${b.rows.map((row, r) => html`<tr key=${r}>${row.map((v, c) => html`<${Cell} key=${c} g=${g} r=${r} c=${c} v=${v} head=${b.header && r === 0} al=${al[c]} />`)}</tr>`)}</tbody></table></div>
      ${b.total && html`<table class=${cx('ed-tbl is-sum', sized && 'is-sized')} aria-label="合計"><colgroup>${b.rows[0].map((_, c) => html`<col key=${c} style=${{ width: b.widths[c] ? b.widths[c] + 'px' : undefined }} />`)}</colgroup><tbody><tr>${b.rows[0].map((_, c) => { const s = sumOf(body, c); return html`<td key=${c} class=${al[c] ? 'al-' + al[c] : ''}>${s !== null ? html`<small>合計</small> ${s.toLocaleString('zh-TW', { maximumFractionDigits: 4 })}` : ''}</td>`; })}</tr></tbody></table>`}</div>
    ${edge && html`<button type="button" class="ed-tg is-c" tabindex="-1" style=${{ left: edge.x + 'px', width: edge.w + 'px', top: edge.t + 'px' }} aria-label=${`第 ${edge.c + 1} 欄的選單`} onMouseDown=${(e) => e.preventDefault()} onClick=${colMenu(edge.c)}><${Icon} n="ellipsis" /></button><button type="button" class="ed-tg is-r" tabindex="-1" style=${{ top: edge.y + 'px', height: edge.h + 'px' }} aria-label=${`第 ${edge.r + 1} 列的選單`} onMouseDown=${(e) => e.preventDefault()} onClick=${rowMenu(edge.r)}><${Icon} n="ellipsis-vertical" /></button><i class="ed-tz" style=${{ left: edge.x + edge.w + 'px', top: edge.t + 'px' }} onPointerDown=${size(edge.c)} />`}
    <button type="button" class="ed-ta is-col" tabindex="-1" aria-label="加一欄" title="加一欄" onMouseDown=${(e) => e.preventDefault()} onClick=${() => g.addCol(W)}><${Icon} n="plus" /></button><button type="button" class="ed-ta is-row" tabindex="-1" aria-label="加一列" title="加一列" onMouseDown=${(e) => e.preventDefault()} onClick=${() => g.addRow(b.rows.length)}><${Icon} n="plus" /></button>
  </div>`;
}
function Still({ b }) {
  const sized = b.widths.some(Boolean), al = sides(b); return html`<div class="ed-ts"><table class=${cx('ed-tbl', sized && 'is-sized')}><colgroup>${b.rows[0].map((_, c) => html`<col key=${c} style=${{ width: b.widths[c] ? b.widths[c] + 'px' : undefined }} />`)}</colgroup><tbody>${b.rows.map((row, r) => html`<tr key=${r}>${row.map((v, c) => { const T = b.header && !r ? 'th' : 'td'; return html`<${T} key=${c} class=${al[c] ? 'al-' + al[c] : ''}><div class="ed-tc"><${Inline} content=${v} /></div></${T}>`; })}</tr>`)}</tbody></table></div>`;
}
export default { table: (p) => (p.ed ? html`<${Table} ...${p} />` : html`<${Still} b=${p.b} />`) };
