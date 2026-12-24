// 表格檢視：第一欄和標題列固定，只畫看得到的那幾列，所以一千列也順。
// 每一欄的寬是格子上的一個變數（--c0、--c1…）：拖寬度時只改那個變數，不用重畫任何一列。
import { h, icon, paint } from '../../social/kit.mjs';
import { TYPES, total } from './model.mjs';
import { face } from './face.mjs';
import { editCell, typed } from './edit.mjs';
import { composing } from './typing.mjs';
import { parse } from './csv.mjs';

const ROW = 46, HEAD = 44, GROUP = 48, PAD = 8;   // PAD：上下多畫幾列，捲的時候不會看到空白
/** o：{ ctx, look:()=>({rows,groups}), cols:()=>[欄], open(列, 欄), column(欄, 按鈕), addCol(按鈕), menu(列, 位置) } */
export function grid(o) {
  const { ctx } = o, sh = ctx.sh, wide = () => document.documentElement.classList.contains('wos-wide');
  let list = [], cols = [], xs = [], at = null, from = null, drawn = '', nodes = new Map(), flash = new Map(), mark = new Map(), dragging = null, full = 0, groups = false;
  // 整張表只有一個輸入框，一直留在畫面上：別人存了什麼、整張重畫，我打到一半的字和輸入法都不會斷。
  // 平板、電腦選到文字或數字的格子時，焦點就在它身上（藏著）：直接打字就開始改，注音的第一個鍵也收得到。
  let ed = null, quiet = false, finger = matchMedia('(pointer: coarse)').matches;   // ed：正在改 { key 哪一列, col, row 開始改那時候的樣子, old 原本的字, over 直接打字蓋掉的 }
  const key = h('input', { type: 'text', tabindex: '-1', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done', 'data-no-hans': '', oncompositionstart: begin, oninput: begin, onblur: (e) => { if (quiet) return; end('blur'); left(e); } }), slot = h('div.tbl-ed', key), lane = h('div.tbl-at.idle', { key: 'ed', role: 'presentation' }, slot);
  const inner = h('div.tbl-in'), head = h('div.tbl-hd', { role: 'row', ontouchmove: (e) => { if (dragging) e.preventDefault(); } }), body = h('div.tbl-rows', { role: 'rowgroup' }), foot = h('div.tbl-ft', { role: 'row' });
  inner.append(head, body, foot);
  const el = h('div.tbl-grid', { tabindex: '0', role: 'grid', 'aria-label': '表格，方向鍵移動，換行鍵修改', onscroll: () => { el.classList.toggle('slid', el.scrollLeft > 2); rows(); }, onkeydown: keys, onpaste: paste, onbeforecopy: copy, oncopy: copy, oncut: (e) => { if (copy(e)) ctx.clear(area().flat()); }, onpointerdown: sweep, onblur: left,
    onfocus: (e) => { if (!wide() || !list.length || el.contains(e.relatedTarget) || !el.matches(':focus-visible')) return; if (at) pick(at.i, at.c); else pick(firstRow(), 0); } }, inner);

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
    const still = (p) => { if (!p) return null; const i = list.findIndex((x) => x.key === p.key), c = cols.findIndex((x) => x.id === p.id); return i < 0 || c < 0 ? null : { ...p, i, c }; }; at = still(at); from = at && still(from);   // 記的是哪一列、哪一欄，別人同時加一欄也不會跳到別格
    layout(); paintHead(); paintFoot(r.rows); drawn = ''; if (ed && !(list.some((x) => x.key === ed.key) && cols.some((c) => c.id === ed.col.id))) end('gone'); else rows();   // 正在改的那一列或那一欄不見了：打的字先存起來
  }
  /** 輸入框跟著那一格走 */
  function seat() {
    const i = ed ? list.findIndex((x) => x.key === ed.key) : at ? at.i : -1, c = ed ? cols.findIndex((x) => x.id === ed.col.id) : at ? at.c : -1; lane.classList.toggle('idle', !ed); if (!list[i] || !xs[c]) return;
    lane.style.top = list[i].y + 'px'; slot.style.left = xs[c][0] + 'px'; slot.style.width = xs[c][1] + 'px'; for (const n of [lane, slot]) n.classList.toggle('first', c === 0); slot.classList.toggle('r', !!TYPES[cols[c].t]?.r);
  }
  const spot = (i) => { let a = 0, b = list.length - 1; while (a < b) { const m = (a + b) >> 1; if (list[m].y + list[m].h <= i) a = m + 1; else b = m; } return a; };
  function rows() {
    const top = el.scrollTop, a = Math.max(0, spot(top) - PAD), b = Math.min(list.length, spot(top + el.clientHeight) + PAD + 1), step = Math.floor(a / 4), sig = step + ':' + Math.ceil(b / 4) + ':' + list.length + ':' + (at ? at.key + at.c + (from ? from.key + from.c : '') : ''); if (sig === drawn) return; drawn = sig; seat();
    const shape = cols.map((c) => c.id + c.t + (c.d ?? '')).join() + sh.item?.ver + wide(), seen = new Set(), out = [];
    for (let i = step * 4; i < Math.min(list.length, Math.ceil(b / 4) * 4); i++) {
      const x = list[i], tag = shape + (x.g ? x.g.rows.length + x.g.label + o.shut.has(x.g.key) : x.row.x.ver + (x.row.x.busy ? 'b' : '') + bumped(x.row)) + '@' + x.y + '#' + i, old = nodes.get(x.key); seen.add(x.key);
      if (old?.tag === tag) { out.push(old.node); continue; } const node = x.g ? band(x) : line(x, i); nodes.set(x.key, { tag, node }); out.push(node);
    }
    for (const k of nodes.keys()) if (!seen.has(k)) nodes.delete(k);
    paint(body, out, cursor(), lane);
    for (const n of body.children) { const m = nodes.get(n.__p?.key); if (m) m.node = n; }   // paint 會沿用舊節點：記住真的在畫面上的那一個
  }
  const bumped = (row) => (sh.bumps.size ? cols.map((c) => sh.bumps.get(row.id + ' ' + c.id)?.n || '').join() : '');
  /** 別人剛改的那一格閃一下，知道是哪裡變了 */
  function fresh(row, c) { const k = row.id + ' ' + c.id, now = JSON.stringify(sh.raw(row, c) ?? null), old = mark.get(k); mark.set(k, now); if (old !== undefined && old !== now && row.x.editor && row.x.editor !== ctx.app.me) flash.set(k, Date.now()); return Date.now() - (flash.get(k) || 0) < 1400; }
  const line = (x, i) => h('div.tbl-r', { key: x.key, role: 'row', 'aria-rowindex': i + 2, style: { top: x.y + 'px' }, class: x.row.x.fresh && 'new', onclick: (e) => tap(e, x), oncontextmenu: (e) => { e.preventDefault(); o.menu(x.row, e); } },
    cols.map((c, n) => h('div.tbl-c', { key: c.id, role: 'gridcell', id: 'tc-' + i + '-' + n, data: { c: n }, class: [n === 0 && 'first', TYPES[c.t]?.r && 'r', c.t === 'check' && 'mid', fresh(x.row, c) && 'ping'], style: { width: 'var(--c' + n + ')' }, 'aria-label': c.n + '：' + (sh.say(x.row, c) || '沒有填') }, face(sh, x.row, c) || (c.t === 'check' ? h('i.tbl-off') : c.id === 't' ? h('b.tbl-un', '沒有名稱') : null), n === 0 && wide() && h('button.tbl-open', { key: 'open', tabindex: '-1', 'aria-label': '打開「' + (x.row.title || '沒有名稱') + '」', onclick: (e) => { e.stopPropagation(); o.open(x.row); } }, icon('file-text', 17)))));
  const band = (x) => h('div.tbl-g', { key: x.key, role: 'row', style: { top: x.y + 'px' } }, h('button', { 'aria-expanded': !o.shut.has(x.g.key), onclick: () => { if (!o.shut.delete(x.g.key)) o.shut.add(x.g.key); build(); } }, icon(o.shut.has(x.g.key) ? 'chevron-right' : 'chevron-down', { style: { '--i': '16px' } }), h('b', x.g.label), h('small', String(x.g.rows.length)), cols.filter((c) => c.a && c.a !== 'some').slice(0, 2).map((c) => { const t = total(sh, x.g.rows, c); return t && h('small', c.n + ' ' + t); })));
  function paintHead() {
    paint(head, cols.map((c, n) => h('div.tbl-c', { key: c.id, role: 'columnheader', data: { c: n }, class: [n === 0 && 'first', TYPES[c.t]?.r && 'r'], style: { width: 'var(--c' + n + ')' }, 'aria-sort': sortOf(c) === 1 ? 'ascending' : sortOf(c) === -1 ? 'descending' : undefined },
      h('button', { 'aria-label': c.n + '，' + (TYPES[c.t]?.n || '名稱') + '，欄位選單', 'data-no-press': '', onclick: (e) => { if (!dragging) o.column(c, e.currentTarget); }, onpointerdown: (e) => n && carry(e, n) }, h('span.so-clip', c.n, c.u && h('small', '（' + c.u + '）')), sortOf(c) ? icon(sortOf(c) > 0 ? 'arrow-up' : 'arrow-down', { style: { '--i': '12px' } }) : null),
      h('i.tbl-grip', { onpointerdown: (e) => stretch(e, n), 'aria-hidden': 'true' }))), h('div.tbl-c.add', { key: '+' }, h('button', { 'aria-label': '新增欄位', onclick: (e) => o.addCol(e.currentTarget) }, icon('plus', 18))));
  }
  const sortOf = (c) => ctx.st.sort.find((x) => x.c === c.id)?.d;
  function paintFoot(rs) { foot.hidden = !rs.length; paint(foot, cols.map((c, n) => h('div.tbl-c', { key: c.id, role: 'gridcell', class: [n === 0 && 'first', TYPES[c.t]?.r && 'r'], style: { width: 'var(--c' + n + ')' } }, n === 0 ? h('span', '共 ' + rs.length + ' 列') : c.a ? h('span', h('small', o.sumName(c)), h('b', total(sh, rs, { ...c, u: '' }))) : null)), h('div.tbl-c.add', { key: '+' })); }

  // ---------- 選到哪一格 ----------
  const firstRow = () => list.findIndex((x) => x.row), box = () => { const f = from || at; return { a: Math.min(at.i, f.i), b: Math.max(at.i, f.i), l: Math.min(at.c, f.c), r: Math.max(at.c, f.c) }; };
  const area = () => { const q = box(), out = []; for (let i = q.a; i <= q.b; i++) if (list[i].row) out.push(cols.slice(q.l, q.r + 1).map((c) => [list[i].row, c])); return out; };
  function cursor() {
    if (!at || !el.classList.contains('live')) return null; const q = box(), y = list[q.a].y, hh = list[q.b].y + list[q.b].h - y, first = q.l === 0 && q.r === 0;
    return h('div.tbl-at', { key: 'at', class: q.l === 0 && 'first', style: { top: y + 'px' } }, h('div.tbl-cur', { class: [first && 'first', from && 'many'], style: { left: xs[q.l][0] + 'px', width: xs[q.r][0] + xs[q.r][1] - xs[q.l][0] + 'px', height: hh + 'px' } }));
  }
  function pick(i, c, more) {
    if (i < 0 || !list[i]?.row) return; if (more) from ||= at; else from = null; at = spotOf(i, c); reveal(); if (wide()) { hold(); return; } el.classList.add('live'); drawn = ''; rows();
  }
  const spotOf = (i, c) => ({ i, c, key: list[i].key, id: cols[c].id });
  /** 焦點放好：能打字的格子放在輸入框，其他的放在表格 */
  function hold() {
    const col = cols[at.c], to = typed(col) ? key : el; dress(col, finger ? 'none' : 'text'); for (const n of [el, key]) n.setAttribute('aria-activedescendant', 'tc-' + at.i + '-' + at.c); if (document.activeElement !== to) to.focus({ preventScroll: true }); el.classList.add('live'); drawn = ''; rows();
  }
  const dress = (col, mode) => { key.maxLength = col.id === 't' ? 120 : 2000; key.inputMode = mode; key.setAttribute('aria-label', col.n); };
  function left(e) { if (e.relatedTarget !== el && e.relatedTarget !== key) el.classList.remove('live'); }
  function reveal() {
    const { i, c } = at, x = list[i], top = x.y, view = el.clientHeight - HEAD - (foot.hidden ? 0 : foot.offsetHeight); if (top < el.scrollTop) el.scrollTop = top; else if (top + x.h > el.scrollTop + view) el.scrollTop = top + x.h - view;
    if (c) { const [l, w] = xs[c], first = xs[0][1]; if (l - first < el.scrollLeft) el.scrollLeft = l - first; else if (l + w > el.scrollLeft + el.clientWidth) el.scrollLeft = l + w - el.clientWidth; }
  }
  const step = (i, d) => { let n = i + d; while (list[n] && !list[n].row) n += Math.sign(d) || 1; return list[n]?.row ? n : i; };
  const hit = (e) => { const c = e.target.closest('.tbl-c'); return c ? +c.dataset.c : null; };
  function tap(e, x) {
    const c = hit(e); if (c == null) return; const i = list.findIndex((y) => y.key === x.key), col = cols[c];
    if (swept) return; if (wide() && !finger) { const again = at?.key === x.key && at.c === c && el.classList.contains('live'); pick(i, c, e.shiftKey); if (!e.shiftKey && (col.t === 'check' || again)) edit(c); return; }
    if (c === 0) o.open(x.row); else { at = spotOf(i, c); edit(c); }   // 手指：點名字打開整列，點其他格直接改那一格
  }
  /** 滑鼠按著拉過去：選一塊 */
  function sweep(e) {
    finger = e.pointerType !== 'mouse'; swept = false; const cellAt = (ev) => { const c = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('.tbl-r > .tbl-c'); return c && el.contains(c) ? [c.parentNode.__p.key, +c.dataset.c] : null; }, a = !finger && !e.button && !e.shiftKey && wide() && cellAt(e); if (!a) return;
    const move = (ev) => { const b = cellAt(ev); if (!b || (!swept && b.join() === a.join())) return; const i = list.findIndex((x) => x.key === b[0]), i0 = list.findIndex((x) => x.key === a[0]); if (i < 0 || i0 < 0 || (swept && at.i === i && at.c === b[1])) return; if (!swept) { swept = true; pick(i0, a[1]); } pick(i, b[1], true); }, up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }
  let swept = false;
  // ---------- 改 ----------
  /** 選到一格就直接打字：蓋掉原本的 */
  function begin() {
    if (ed) return; const x = at && list[at.i], col = at && cols[at.c]; if (!x?.row || !typed(col)) { key.value = ''; return; }
    from = null; ed = { key: x.key, col, row: x.row, old: sh.say(x.row, col, true), over: true }; reveal(); drawn = ''; rows();
  }
  async function edit(c) {
    if (!at) return; const x = list[at.i], col = cols[c]; if (!typed(col)) { await editCell(ctx, x.row, col); const f = document.activeElement; if (wide() && at && (!f || f === document.body || el.contains(f))) hold(); return; }
    const old = sh.say(x.row, col, true); ed = { key: x.key, col, row: x.row, old }; key.value = old; drawn = ''; rows();
    if (finger && document.activeElement === key) { quiet = true; key.blur(); quiet = false; }   // 觸控：重新取得焦點，螢幕鍵盤才會出來
    dress(col, TYPES[col.t]?.r ? 'decimal' : 'text'); key.removeAttribute('aria-activedescendant'); key.focus({ preventScroll: true }); key.select();
    if (c) { const [l, w] = xs[c]; if (l - xs[0][1] < el.scrollLeft) el.scrollLeft = l - xs[0][1]; else if (l + w > el.scrollLeft + el.clientWidth) el.scrollLeft = l + w - el.clientWidth; }
  }
  /** 改完。how：'esc' 不改、'blur' 點到別處、'done' 收起鍵盤、[往下, 往右] 存了再往那邊走 */
  function end(how) {
    if (!ed) return; const { row, col, old } = ed, v = key.value; ed = null; key.value = ''; if (how !== 'esc' && v !== old) ctx.put(row, sh.col(col.id) || col, v);
    if (Array.isArray(how) && at) { pick(step(at.i, how[0]), Math.max(0, Math.min(cols.length - 1, at.c + how[1]))); return; }
    drawn = ''; rows(); if (how === 'blur') return; if (wide() && at) hold(); else { quiet = true; key.blur(); quiet = false; }
  }
  function keys(e) {
    if ((e.target !== el && e.target !== key) || !list.length || composing(e)) return; const K = e.key, cmd = e.ctrlKey || e.metaKey;
    if (ed) {
      const go = K === 'Enter' ? [e.shiftKey ? -1 : 1, 0] : K === 'Tab' ? [0, e.shiftKey ? -1 : 1] : K === 'Escape' ? 'esc' : !wide() ? null : K === 'ArrowDown' ? [1, 0] : K === 'ArrowUp' ? [-1, 0] : ed.over && K === 'ArrowLeft' ? [0, -1] : ed.over && K === 'ArrowRight' ? [0, 1] : null;
      e.stopPropagation(); if (go) { e.preventDefault(); end(wide() || go === 'esc' ? go : 'done'); } return;
    }
    if (!at) { if (/^Arrow|Enter/.test(K)) { e.preventDefault(); pick(firstRow(), 0); } return; }
    const to = { ArrowUp: [step(at.i, -1), at.c], ArrowDown: [step(at.i, 1), at.c], ArrowLeft: [at.i, Math.max(0, at.c - 1)], ArrowRight: [at.i, Math.min(cols.length - 1, at.c + 1)], Home: [cmd ? firstRow() : at.i, 0], End: [cmd ? list.length - 1 : at.i, cols.length - 1], PageDown: [step(Math.min(list.length - 1, at.i + 10), 0), at.c], PageUp: [step(Math.max(0, at.i - 10), 0), at.c] }[K];
    const col = cols[at.c], row = list[at.i].row, stop = () => e.preventDefault();
    if (to) { stop(); const jump = cmd && /Arrow/.test(K) ? { ArrowUp: [firstRow(), at.c], ArrowDown: [list.length - 1, at.c], ArrowLeft: [at.i, 0], ArrowRight: [at.i, cols.length - 1] }[K] : to; pick(jump[0], jump[1], e.shiftKey); }
    else if (K === 'Tab') { const n = at.c + (e.shiftKey ? -1 : 1); if (n < 0 || n >= cols.length) return; stop(); pick(at.i, n); }
    else if (K === 'Enter' && cmd) { stop(); o.open(row); }
    else if (K === 'Enter' || K === 'F2') { stop(); edit(at.c); }
    else if (K === 'Escape') { if (from) { from = null; drawn = ''; rows(); e.stopPropagation(); } }
    else if (K === 'Delete' || K === 'Backspace') { stop(); ctx.clear(area().flat()); }
    else if (cmd && K.toLowerCase() === 'z') { stop(); ctx.undo(); }
    else if (cmd && K.toLowerCase() === 'a') { stop(); pick(firstRow(), 0); pick(list.length - 1, cols.length - 1, true); }
    else if (K === ' ') { stop(); if (typed(col)) o.open(row); else edit(at.c); }
    else if (K.length === 1 && !cmd && !e.altKey && typed(col) && e.target === el) hold();   // 字會打進剛拿到焦點的輸入框，接著就是 begin()
  }
  function copy(e) { if ((e.target !== el && e.target !== key) || !at || ed) return false; e.preventDefault(); e.clipboardData?.setData('text/plain', area().map((r) => r.map(([row, c]) => sh.say(row, c, true).replace(/[\t\n]+/g, ' ')).join('\t')).join('\n')); return true; }
  /** 從試算表貼上：從選到的那一格往右、往下填，列不夠就接在後面加 */
  function paste(e) { if ((e.target !== el && e.target !== key) || !at || ed) return; const text = e.clipboardData?.getData('text/plain'); if (!text) return; e.preventDefault(); const t = parse(text), rs = list.slice(at.i).filter((x) => x.row).map((x) => x.row), cs = cols.slice(at.c); ctx.fill(t, rs, cs); }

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
