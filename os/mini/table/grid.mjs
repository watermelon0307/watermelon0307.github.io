// 表格檢視：第一欄和標題列固定，只畫看得到的那幾列，所以一千列也順。
// 每一欄的寬是格子上的一個變數（--c0、--c1…）：拖寬度時只改那個變數，不用重畫任何一列。
import { h, icon, paint } from '../../social/kit.mjs';
import { TYPES, total } from './model.mjs';
import { face } from './face.mjs';
import { editCell, typed } from './edit.mjs';
import { parse } from './csv.mjs';

const ROW = 46, HEAD = 44, GROUP = 48, PAD = 8;   // PAD：上下多畫幾列，捲的時候不會看到空白
/** o：{ ctx, look:()=>({rows,groups}), cols:()=>[欄], open(列, 欄), column(欄, 按鈕), addCol(按鈕), menu(列, 位置) } */
export function grid(o) {
  const { ctx } = o, sh = ctx.sh, wide = () => document.documentElement.classList.contains('wos-wide');
  let list = [], cols = [], xs = [], at = null, from = null, ed = null, drawn = '', nodes = new Map(), flash = new Map(), mark = new Map(), dragging = null, full = 0, groups = false;
  const inner = h('div.tbl-in'), head = h('div.tbl-hd', { role: 'row', ontouchmove: (e) => { if (dragging) e.preventDefault(); } }), body = h('div.tbl-rows', { role: 'rowgroup' }), foot = h('div.tbl-ft', { role: 'row' });
  inner.append(head, body, foot);
  const el = h('div.tbl-grid', { tabindex: '0', role: 'grid', 'aria-label': '表格，方向鍵移動，換行鍵修改', onscroll: () => { el.classList.toggle('slid', el.scrollLeft > 2); rows(); }, onkeydown: keys, onpaste: paste, oncopy: (e) => { if (e.target === el && at) { e.preventDefault(); e.clipboardData.setData('text/plain', area().map((r) => r.map(([row, c]) => sh.say(row, c, true).replace(/[\t\n]+/g, ' ')).join('\t')).join('\n')); } }, onfocus: () => { if (!at && list.length && wide()) pick(firstRow(), 0); }, onblur: () => el.classList.remove('live') }, inner);

  // ---------- 排版 ----------
  const width = (c) => Math.max(56, Math.min(600, c.w || (c.id === 't' ? 168 : TYPES[c.t]?.w || 140)));
  function layout() {
    const vw = el.clientWidth || 390, base = cols.map(width); if (cols.length && !wide()) base[0] = Math.min(base[0], Math.round(vw * .44));
    let rest = vw - base.reduce((a, b) => a + b, 0) - 48; const free = cols.map((c, i) => i).filter((i) => i && !cols[i].w);
    if (rest > 0 && !cols[0]?.w) { const t = Math.min(rest, Math.max(0, (free.length ? 300 : 460) - base[0])); base[0] += t; rest -= t; }
    if (rest > 0 && free.length) { const each = Math.floor(rest / free.length); for (const i of free) base[i] += each; }
    xs = []; let x = 0; base.forEach((w, i) => { xs.push([x, w]); inner.style.setProperty('--c' + i, w + 'px'); x += w; }); full = Math.max(vw, x + 48); inner.style.width = full + 'px';
  }
  function build() {
    const r = o.look(); cols = o.cols(); list = []; let y = 0; groups = !!r.groups; const put = (x, hh) => { list.push({ ...x, y, h: hh }); y += hh; };
    if (r.groups) for (const g of r.groups) { put({ g, key: 'g' + g.key }, GROUP); if (!o.shut.has(g.key)) for (const row of g.rows) put({ row, key: g.key + '/' + row.id }, ROW); } else for (const row of r.rows) put({ row, key: row.id }, ROW);
    body.style.height = y + 'px'; el.setAttribute('aria-rowcount', String(r.rows.length + 1)); el.setAttribute('aria-colcount', String(cols.length));
    if (at) { const i = list.findIndex((x) => x.key === at.key); if (i < 0 || !cols[at.c]) at = from = null; else at.i = i; } if (from) { const i = list.findIndex((x) => x.key === from.key); if (i < 0) from = null; else from.i = i; }
    layout(); paintHead(); paintFoot(r.rows); drawn = ''; rows();
  }
  const spot = (i) => { let a = 0, b = list.length - 1; while (a < b) { const m = (a + b) >> 1; if (list[m].y + list[m].h <= i) a = m + 1; else b = m; } return a; };
  function rows() {
    const top = el.scrollTop, a = Math.max(0, spot(top) - PAD), b = Math.min(list.length, spot(top + el.clientHeight) + PAD + 1), step = Math.floor(a / 4), sig = step + ':' + Math.ceil(b / 4) + ':' + list.length + ':' + (at ? at.key + at.c + (from ? from.key + from.c : '') : '') + ':' + (ed ? ed.id : ''); if (sig === drawn) return; drawn = sig;
    const shape = cols.map((c) => c.id + c.t + (c.d ?? '')).join() + sh.item?.ver, seen = new Set(), out = [];
    for (let i = step * 4; i < Math.min(list.length, Math.ceil(b / 4) * 4); i++) {
      const x = list[i], tag = shape + (x.g ? x.g.rows.length + x.g.label + o.shut.has(x.g.key) : x.row.x.ver + (x.row.x.busy ? 'b' : '') + bumped(x.row)) + '@' + x.y, old = nodes.get(x.key); seen.add(x.key);
      if (old?.tag === tag) { out.push(old.node); continue; } const node = x.g ? band(x) : line(x, i); nodes.set(x.key, { tag, node }); out.push(node);
    }
    for (const k of nodes.keys()) if (!seen.has(k)) nodes.delete(k);
    paint(body, out, cursor(), ed && h('div.tbl-at', { key: 'ed' + ed.id, style: { top: ed.y + 'px' } }, h('div.tbl-ed', { class: ed.c === 0 && 'first', keep: true, key: ed.id, style: { left: xs[ed.c][0] + 'px', width: xs[ed.c][1] + 'px' } }, ed.node)));
    for (const n of body.children) { const m = nodes.get(n.__p?.key); if (m) m.node = n; }   // paint 會沿用舊節點：記住真的在畫面上的那一個
  }
  const bumped = (row) => (sh.bumps.size ? cols.map((c) => sh.bumps.get(row.id + ' ' + c.id)?.n || '').join() : '');
  /** 別人剛改的那一格閃一下，知道是哪裡變了 */
  function fresh(row, c) { const k = row.id + ' ' + c.id, now = JSON.stringify(sh.raw(row, c) ?? null), old = mark.get(k); mark.set(k, now); if (old !== undefined && old !== now && row.x.editor && row.x.editor !== ctx.app.me) flash.set(k, Date.now()); return Date.now() - (flash.get(k) || 0) < 1400; }
  const line = (x, i) => h('div.tbl-r', { key: x.key, role: 'row', id: 'r-' + x.key, 'aria-rowindex': i + 2, style: { top: x.y + 'px' }, class: x.row.x.fresh && 'new', onclick: (e) => tap(e, x), oncontextmenu: (e) => { e.preventDefault(); o.menu(x.row, e); } },
    cols.map((c, n) => h('div.tbl-c', { key: c.id, role: 'gridcell', data: { c: n }, class: [n === 0 && 'first', TYPES[c.t]?.r && 'r', c.t === 'check' && 'mid', fresh(x.row, c) && 'ping'], style: { width: 'var(--c' + n + ')' }, 'aria-label': c.n + '：' + (sh.say(x.row, c) || '沒有填') }, face(sh, x.row, c) || (c.t === 'check' ? h('i.tbl-off') : c.id === 't' ? h('b.tbl-un', '沒有名稱') : null))));
  const band = (x) => h('div.tbl-g', { key: x.key, role: 'row', style: { top: x.y + 'px' } }, h('button', { 'aria-expanded': !o.shut.has(x.g.key), onclick: () => { if (!o.shut.delete(x.g.key)) o.shut.add(x.g.key); build(); } }, icon(o.shut.has(x.g.key) ? 'chevron-right' : 'chevron-down', { style: { '--i': '16px' } }), h('b', x.g.label), h('small', String(x.g.rows.length)), cols.filter((c) => c.a && c.a !== 'some').slice(0, 2).map((c) => { const t = total(sh, x.g.rows, c); return t && h('small', c.n + ' ' + t); })));
  function paintHead() {
    paint(head, cols.map((c, n) => h('div.tbl-c', { key: c.id, role: 'columnheader', data: { c: n }, class: [n === 0 && 'first', TYPES[c.t]?.r && 'r'], style: { width: 'var(--c' + n + ')' }, 'aria-sort': sortOf(c) === 1 ? 'ascending' : sortOf(c) === -1 ? 'descending' : undefined },
      h('button', { 'aria-label': c.n + '，' + (TYPES[c.t]?.n || '名稱') + '，欄位選單', 'data-no-press': '', onclick: (e) => { if (!dragging) o.column(c, e.currentTarget); }, onpointerdown: (e) => n && carry(e, n) }, h('span.so-clip', c.n, c.u && h('small', '（' + c.u + '）')), sortOf(c) ? icon(sortOf(c) > 0 ? 'arrow-up' : 'arrow-down', { style: { '--i': '12px' } }) : null),
      h('i.tbl-grip', { onpointerdown: (e) => stretch(e, n), 'aria-hidden': 'true' }))), h('div.tbl-c.add', { key: '+' }, h('button', { 'aria-label': '新增欄位', onclick: (e) => o.addCol(e.currentTarget) }, icon('plus', 18))));
  }
  const sortOf = (c) => ctx.st.sort.find((x) => x.c === c.id)?.d;
  function paintFoot(rs) { foot.hidden = !rs.length; paint(foot, cols.map((c, n) => h('div.tbl-c', { key: c.id, role: 'gridcell', class: [n === 0 && 'first', TYPES[c.t]?.r && 'r'], style: { width: 'var(--c' + n + ')' } }, n === 0 ? h('span', '共 ' + rs.length + ' 列') : c.a ? h('span', h('small', o.sumName(c)), total(sh, rs, c)) : null)), h('div.tbl-c.add', { key: '+' })); }

  // ---------- 選到哪一格 ----------
  const firstRow = () => list.findIndex((x) => x.row), box = () => { const f = from || at; return { a: Math.min(at.i, f.i), b: Math.max(at.i, f.i), l: Math.min(at.c, f.c), r: Math.max(at.c, f.c) }; };
  const area = () => { const q = box(), out = []; for (let i = q.a; i <= q.b; i++) if (list[i].row) out.push(cols.slice(q.l, q.r + 1).map((c) => [list[i].row, c])); return out; };
  function cursor() {
    if (!at || !el.classList.contains('live')) return null; const q = box(), y = list[q.a].y, hh = list[q.b].y + list[q.b].h - y, first = q.l === 0 && q.r === 0;
    return h('div.tbl-at', { key: 'at', style: { top: y + 'px' } }, h('div.tbl-cur', { class: [first && 'first', from && 'many'], style: { left: xs[q.l][0] + 'px', width: xs[q.r][0] + xs[q.r][1] - xs[q.l][0] + 'px', height: hh + 'px' } }));
  }
  function pick(i, c, more) {
    if (i < 0 || !list[i]?.row) return; if (more) from ||= at; else from = null; at = { i, c, key: list[i].key }; el.classList.add('live'); el.setAttribute('aria-activedescendant', 'r-' + at.key);
    const x = list[i], top = x.y, view = el.clientHeight - HEAD - (foot.hidden ? 0 : foot.offsetHeight); if (top < el.scrollTop) el.scrollTop = top; else if (top + x.h > el.scrollTop + view) el.scrollTop = top + x.h - view;
    if (c) { const [l, w] = xs[c], first = xs[0][1]; if (l - first < el.scrollLeft) el.scrollLeft = l - first; else if (l + w > el.scrollLeft + el.clientWidth) el.scrollLeft = l + w - el.clientWidth; } drawn = ''; rows();
  }
  const step = (i, d) => { let n = i + d; while (list[n] && !list[n].row) n += Math.sign(d) || 1; return list[n]?.row ? n : i; };
  const hit = (e) => { const c = e.target.closest('.tbl-c'); return c ? +c.dataset.c : null; };
  function tap(e, x) {
    const c = hit(e); if (c == null) return; const i = list.findIndex((y) => y.key === x.key), col = cols[c];
    if (wide()) { const again = at?.key === x.key && at.c === c && el.classList.contains('live'); el.focus({ preventScroll: true }); pick(i, c, e.shiftKey); if (!e.shiftKey && (col.t === 'check' || again)) edit(c); return; }
    if (c === 0) o.open(x.row); else { at = { i, c, key: x.key }; edit(c); }   // 手機：點名字打開整列，點其他格直接改那一格
  }
  // ---------- 改 ----------
  async function edit(c, seed) {
    if (!at) return; const x = list[at.i], col = cols[c], cellEl = nodes.get(x.key)?.node.children[c];
    if (!typed(col)) { await editCell(ctx, x.row, col, cellEl); if (wide()) el.focus({ preventScroll: true }); return; }
    const old = seed ?? sh.say(x.row, col, true); let done = false; const id = x.key + col.id;
    const end = async (move) => { if (done) return; done = true; const v = input.value; ed = null; drawn = ''; rows(); if (move !== 'blur' && wide()) el.focus({ preventScroll: true }); if (move === 'esc') return; if (v !== old || seed != null) ctx.put(x.row, col, v); if (Array.isArray(move)) { const [dy, dx] = move, n = step(at.i, dy), k = Math.max(0, Math.min(cols.length - 1, at.c + dx)); pick(n, k); } };
    const input = h('input', { type: 'text', value: old, inputmode: TYPES[col.t]?.r ? 'decimal' : undefined, 'aria-label': col.n, 'data-no-hans': '', autocomplete: 'off', enterkeyhint: 'done', maxlength: col.id === 't' ? 120 : 2000, onblur: () => end('blur'), onkeydown: (e) => { if (e.isComposing) return; const go = e.key === 'Enter' ? [e.shiftKey ? -1 : 1, 0] : e.key === 'Tab' ? [0, e.shiftKey ? -1 : 1] : e.key === 'Escape' ? 'esc' : null; e.stopPropagation(); if (go) { e.preventDefault(); end(wide() || go === 'esc' ? go : 'done'); } } });
    ed = { id, c, y: x.y, node: input }; drawn = ''; rows(); input.focus({ preventScroll: true }); if (seed == null) input.select(); else input.setSelectionRange(old.length, old.length);
    if (!wide() && c) { const [l, w] = xs[c]; if (l - xs[0][1] < el.scrollLeft) el.scrollLeft = l - xs[0][1]; else if (l + w > el.scrollLeft + el.clientWidth) el.scrollLeft = l + w - el.clientWidth; }
  }
  function keys(e) {
    if (e.target !== el || !list.length || e.isComposing) return; const K = e.key, cmd = e.ctrlKey || e.metaKey; if (!at) { if (/^Arrow|Enter/.test(K)) { e.preventDefault(); pick(firstRow(), 0); } return; }
    const to = { ArrowUp: [step(at.i, -1), at.c], ArrowDown: [step(at.i, 1), at.c], ArrowLeft: [at.i, Math.max(0, at.c - 1)], ArrowRight: [at.i, Math.min(cols.length - 1, at.c + 1)], Home: [cmd ? firstRow() : at.i, 0], End: [cmd ? list.length - 1 : at.i, cols.length - 1], PageDown: [step(Math.min(list.length - 1, at.i + 10), 0), at.c], PageUp: [step(Math.max(0, at.i - 10), 0), at.c] }[K];
    const col = cols[at.c], row = list[at.i].row;
    if (to) { e.preventDefault(); const jump = cmd && /Arrow/.test(K) ? { ArrowUp: [firstRow(), at.c], ArrowDown: [list.length - 1, at.c], ArrowLeft: [at.i, 0], ArrowRight: [at.i, cols.length - 1] }[K] : to; pick(jump[0], jump[1], e.shiftKey); } else if (K === 'Tab') { const n = at.c + (e.shiftKey ? -1 : 1); if (n < 0 || n >= cols.length) return; e.preventDefault(); pick(at.i, n); } else if (K === 'Enter' && cmd) { e.preventDefault(); o.open(row); } else if (K === 'Enter' || K === 'F2') { e.preventDefault(); edit(at.c); } else if (K === 'Escape') { if (from) { from = null; drawn = ''; rows(); e.stopPropagation(); } } else if (K === 'Delete' || K === 'Backspace') { e.preventDefault(); ctx.clear(area().flat()); } else if (cmd && K.toLowerCase() === 'z') { e.preventDefault(); ctx.undo(); } else if (K === ' ') { e.preventDefault(); if (typed(col)) o.open(row); else edit(at.c); } else if (K.length === 1 && !cmd && !e.altKey && typed(col)) { e.preventDefault(); edit(at.c, K); }
  }
  /** 從試算表貼上：從選到的那一格往右、往下填，列不夠就接在後面加 */
  function paste(e) { if (e.target !== el || !at) return; const text = e.clipboardData?.getData('text/plain'); if (!text) return; e.preventDefault(); const t = parse(text), rs = list.slice(at.i).filter((x) => x.row).map((x) => x.row), cs = cols.slice(at.c); ctx.fill(t, rs, cs); }

  // ---------- 拖：欄寬、欄的順序 ----------
  const scale = () => { const r = el.getBoundingClientRect(); return r.width / el.offsetWidth || 1; };
  function stretch(e, n) {
    e.preventDefault(); e.stopPropagation(); const k = scale(), x0 = e.clientX, w0 = xs[n][1], g = e.currentTarget, id = e.pointerId; let w = w0; try { g.setPointerCapture(id); } catch { /* 合成事件 */ } el.classList.add('sizing');
    const move = (ev) => { if (ev.pointerId !== id) return; w = Math.round(Math.max(56, Math.min(600, w0 + (ev.clientX - x0) / k))); inner.style.setProperty('--c' + n, w + 'px'); inner.style.width = full + w - w0 + 'px'; };
    const up = (ev) => { if (ev.pointerId !== id) return; g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up); el.classList.remove('sizing'); if (Math.abs(w - w0) > 2) ctx.col(cols[n].id, { w }); else layout(); };
    g.addEventListener('pointermove', move); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
  }
  function carry(e, n) {   // 滑鼠拉過 6px 就拿起來；手指要先按住，不然是在捲動
    if (e.button) return; const b = e.currentTarget, c = b.parentNode, k = scale(), x0 = e.clientX, y0 = e.clientY, id = e.pointerId, touch = e.pointerType !== 'mouse'; let on = false, dx = 0, to = n, hold = 0;
    const lift = () => { on = true; dragging = n; try { b.setPointerCapture(id); } catch { /* 已經放開 */ } el.classList.add('moving'); c.classList.add('up'); };
    const move = (ev) => { if (ev.pointerId !== id) return; dx = (ev.clientX - x0) / k; if (!on) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 6) { if (touch) return end(); lift(); } else return; } c.style.transform = 'translate3d(' + dx + 'px,0,0)'; const mid = xs[n][0] + xs[n][1] / 2 + dx; to = n; for (let i = 1; i < cols.length; i++) { const m = xs[i][0] + xs[i][1] / 2; if (i < n && mid < m) { to = i; break; } if (i > n && mid > m) to = i; } [...head.children].forEach((z, i) => { if (z !== c && i && i < cols.length) z.style.transform = i > n && i <= to ? `translate3d(${-xs[n][1]}px,0,0)` : i < n && i >= to ? `translate3d(${xs[n][1]}px,0,0)` : ''; }); };
    const end = () => { clearTimeout(hold); b.removeEventListener('pointermove', move); b.removeEventListener('pointerup', up); b.removeEventListener('pointercancel', end); [...head.children].forEach((z) => { z.style.transform = ''; z.classList.remove('up'); }); el.classList.remove('moving'); setTimeout(() => { dragging = null; }, 0); };
    const up = () => { const go = on && to !== n; end(); if (!go) return; const rest = cols.filter((x, i) => i !== n), a = rest[to - 1], z = rest[to]; ctx.col(cols[n].id, { o: z ? ((a.id === 't' ? 0 : a.o) + z.o) / 2 : a.o + 1024 }); };
    if (touch) hold = setTimeout(lift, 320);
    b.addEventListener('pointermove', move); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', end);
  }

  const size = new ResizeObserver(() => { if (cols.length) { layout(); drawn = ''; rows(); } }); size.observe(el);
  return {
    el, build, stop: () => size.disconnect(),
    /** 捲到這一列，讓它亮一下 */
    show(id) { const i = list.findIndex((x) => x.row?.id === id); if (i < 0) return false; const x = list[i]; el.scrollTop = Math.max(0, x.y - el.clientHeight / 2); drawn = ''; rows(); const n = nodes.get(x.key)?.node; if (n) { n.classList.remove('hey'); void n.offsetWidth; n.classList.add('hey'); } return true; }
  };
}
