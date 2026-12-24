// 做一張表格：像試算表那樣直接打，從 Excel、Google 試算表整塊貼進來也行。送出去是「|」表格的字，對方看到的就是排好的表格。
import { h, icon, btn, iconBtn, list, row, switchRow } from '../../social/kit.mjs';
import { cache } from '../../social/net.mjs';
import { parse, ready } from './view.mjs';
import { cells, pipe, trim, tsv, MAX_COLS, MAX_ROWS, LIMIT } from './cells.mjs';

let ids = 0; const letter = (n) => String.fromCharCode(65 + n), fresh = (raw, align = []) => ({ cols: raw[0].map((_, n) => ({ id: ++ids, a: align[n] || '' })), rows: raw.map((r) => ({ id: ++ids, c: [...r] })) });
const blank = (r = 5, c = 3) => Array.from({ length: r }, () => Array(c).fill(''));

/** o：{ room, send(字), keep(表格) 太大的時候改放進共享資料庫, raw, align 拿別人的來改 } */
export async function openGrid(stage, o) {
  await ready();
  const bare = o.raw && o.raw[0].every((c) => !c.trim()), from = o.raw ? pipe(o.raw, o.align) : '', mem = cache('ri.table.' + o.room + (from ? '.edit' : '')), old = mem.get(), use = old && (old.from || '') === from ? old : null;
  let head = use ? use.head : !bare, g = fresh(use ? use.raw : o.raw ? (bare ? o.raw.slice(1) : o.raw) : blank(), use ? use.align : o.align), sent = false;
  const raw = () => g.rows.map((r) => r.c), some = () => raw().some((r) => r.some((c) => c.trim()));
  /** 真的要送的：去掉空的列和欄；沒有標題就在上面放一列空的 */
  const out = () => { const t = trim(head ? raw() : [g.cols.map(() => ''), ...raw()], g.cols.map((c) => c.a)); return t; }, text = () => { const t = out(); return t.grid[0]?.length ? pipe(t.grid, t.align) : ''; };
  return stage.push((v) => {
    let box, at = null, note = null; v.el.classList.add('ri-gridv');
    const paint = () => v.redraw.now(), keep = () => { if (!sent) mem.set(some() ? { from, head, raw: raw(), align: g.cols.map((c) => c.a) } : null); };
    /** 動到整張表的事：先記住原來的樣子，提示裡可以復原 */
    const undoable = (say, fn) => { const was = { head, raw: raw().map((r) => [...r]), align: g.cols.map((c) => c.a) }; fn(); changed(); stage.toast(say, { action: { label: '復原', run: () => { head = was.head; g = fresh(was.raw, was.align); changed(); } } }); };
    const changed = () => { paint(); keep(); }, cell = (r, c) => box?.querySelector(`[data-at="${r},${c}"]`), focus = (r, c) => { const t = cell(r, c); if (t) { t.focus(); t.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } };
    const addRow = (n = g.rows.length, go = 0) => { if (g.rows.length >= MAX_ROWS) return stage.toast(`一張表格最多 ${MAX_ROWS} 列`); g.rows.splice(n, 0, { id: ++ids, c: g.cols.map(() => '') }); changed(); focus(n, go); };
    const addCol = (n = g.cols.length, go = 0) => { if (g.cols.length >= MAX_COLS) return stage.toast(`一張表格最多 ${MAX_COLS} 欄`); g.cols.splice(n, 0, { id: ++ids, a: '' }); g.rows.forEach((r) => r.c.splice(n, 0, '')); changed(); focus(go, n); };
    const move = (list, n, to) => { const [x] = list.splice(n, 1); list.splice(to, 0, x); };
    const colMenu = (b, n) => stage.menu(b, [...[['l', '靠左', 'align-left'], ['c', '置中', 'align-center'], ['r', '靠右', 'align-right']].map(([a, label, ic]) => ({ label, icon: ic, on: (g.cols[n].a || 'l') === a, run: () => { g.cols[n].a = a === 'l' ? '' : a; changed(); } })), '-', { label: '右邊加一欄', icon: 'plus', run: () => addCol(n + 1) },
      n > 0 && { label: '往左移', icon: 'arrow-left', run: () => { move(g.cols, n, n - 1); g.rows.forEach((r) => move(r.c, n, n - 1)); changed(); } }, g.cols.length > 1 && { label: '刪掉這一欄', icon: 'trash', bad: true, run: () => undoable('刪掉一欄', () => { g.cols.splice(n, 1); g.rows.forEach((r) => r.c.splice(n, 1)); }) }]);
    const rowMenu = (b, n) => stage.menu(b, [{ label: '下面加一列', icon: 'plus', run: () => addRow(n + 1) }, n > (head ? 1 : 0) && { label: '往上移', icon: 'arrow-up', run: () => { move(g.rows, n, n - 1); changed(); } }, n === 0 && { label: head ? '這一列不是標題' : '這一列當標題', icon: 'heading', run: () => { head = !head; changed(); } }, g.rows.length > 1 && { label: '刪掉這一列', icon: 'trash', bad: true, run: () => undoable('刪掉一列', () => g.rows.splice(n, 1)) }]);

    /** 一整塊貼進來：從 (r, c) 開始放，不夠大就長出來 */
    const drop = (block, r, c) => {
      const h1 = Math.min(block.length, MAX_ROWS - r), w = Math.min(block[0].length, MAX_COLS - c), cut = h1 < block.length || w < block[0].length;
      undoable(cut ? `放得下 ${h1} 列 ${w} 欄，後面的沒有貼上` : `貼上 ${h1} 列 ${w} 欄`, () => {
        while (g.cols.length < c + w) { g.cols.push({ id: ++ids, a: '' }); g.rows.forEach((x) => x.c.push('')); } while (g.rows.length < r + h1) g.rows.push({ id: ++ids, c: g.cols.map(() => '') });
        for (let i = 0; i < h1; i++) { const x = { id: ++ids, c: [...g.rows[r + i].c] }; for (let j = 0; j < w; j++) x.c[c + j] = block[i][j]; g.rows[r + i] = x; }
      });
    };
    /** 剪貼簿的字是不是表格：試算表的（定位點分欄），或聊天裡複製的「|」表格 */
    const block = (t) => { const b = parse(t).k; return b.length === 1 && b[0].t === 'table' ? b[0].raw : cells(t); };
    const fromClip = async () => { let t = ''; try { t = await navigator.clipboard.readText(); } catch { return stage.toast('這個瀏覽器不讓網頁讀剪貼簿，在格子裡長按、貼上也可以'); } if (!v.alive) return; const b = block(t); if (!b) return stage.toast('剪貼簿裡沒有表格，先在試算表選起來複製'); if (some()) drop(b, at?.[0] ?? 0, at?.[1] ?? 0); else { g = fresh(blank(1, 1)); drop(b, 0, 0); } };
    const key = (e, r, c) => {
      if (e.isComposing || e.keyCode === 229) return; const t = e.currentTarget;   // 注音選字的 Enter 不算
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (r + 1 < g.rows.length) focus(r + 1, c); else addRow(r + 1, c); }
      else if (e.key === 'ArrowDown' && t.selectionEnd === t.value.length && r + 1 < g.rows.length) { e.preventDefault(); focus(r + 1, c); } else if (e.key === 'ArrowUp' && !t.selectionStart && r) { e.preventDefault(); focus(r - 1, c); }
      else if (e.key === 'Tab' && !e.shiftKey && r === g.rows.length - 1 && c === g.cols.length - 1) { e.preventDefault(); addRow(r + 1); }
    };
    const one = (r, i, c, n) => h('div.ce', { 'data-v': r.c[n], ref: (el) => { el.dataset.v = r.c[n]; } }, h('textarea', {
      rows: 1, value: r.c[n], 'data-at': i + ',' + n, maxlength: 400, enterkeyhint: 'next', autocapitalize: 'off', 'aria-label': (i || !head ? '第 ' + (head ? i : i + 1) + ' 列' : '標題') + '，' + ((head && i && g.rows[0].c[n].trim()) || '第 ' + (n + 1) + ' 欄'), placeholder: head && !i ? '標題' : undefined,
      oninput: (e) => { r.c[n] = e.currentTarget.value; e.currentTarget.parentNode.dataset.v = r.c[n]; keep(); size(); }, onkeydown: (e) => key(e, i, n), onfocus: () => { at = [i, n]; lit(); }, onpaste: (e) => { const b = block(e.clipboardData?.getData('text/plain') || ''); if (!b) return; e.preventDefault(); drop(b, i, n); }
    }));
    const lit = () => { for (const x of box.querySelectorAll('.hc,.hr')) x.classList.toggle('on', !!at && (x.classList.contains('hc') ? +x.dataset.n === at[1] : +x.dataset.n === at[0])); };
    let wasBig = null, wasSome = null;
    /** 字數快滿了才說；滿了就換一條路：放進共享資料庫 */
    const size = () => { const n = text().length, big = n > LIMIT, any = some(); v.title('表格', { sub: `${g.rows.length - (head ? 1 : 0)} 列 ${g.cols.length} 欄` }); if (big !== wasBig || any !== wasSome) { wasBig = big; wasSome = any; foot(big, any); } if (note) note.textContent = big ? `一則訊息放得下 ${LIMIT.toLocaleString()} 個字，現在 ${n.toLocaleString()} 個。可以存成共享資料庫，再把它傳出來。` : n > LIMIT * .8 ? `${n.toLocaleString()} / ${LIMIT.toLocaleString()} 個字` : ''; };
    const foot = (big, any) => v.foot(big ? btn('存到共享資料庫', stage.run(async () => { const t = out(); await o.keep(t); sent = true; mem.set(null); }), { kind: 'main', icon: 'table' }) : btn('傳到聊天室', () => { const t = text(); if (!t) return; sent = true; mem.set(null); o.send(t); }, { kind: 'main', icon: 'send', disabled: !any }));
    v.right(iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [{ label: '複製到試算表', icon: 'copy', disabled: !some(), run: async () => { const ok = await navigator.clipboard?.writeText(tsv(trim(raw()).grid)).then(() => true, () => false); stage.toast(ok ? '複製好了，可以貼到試算表' : '這個瀏覽器不讓複製'); } }, { label: '清空', icon: 'eraser', disabled: !some(), run: () => undoable('清空了', () => { head = true; g = fresh(blank()); at = null; }) }])));
    v.draw(() => [
      h('div.ri-grid', { key: 'grid', ref: (el) => { box = el; }, role: 'group', 'aria-label': '表格的格子' }, h('table', h('tbody',
        h('tr.hd', { key: 'cols' }, h('td.hr'), g.cols.map((c, n) => h('td.hc', { key: c.id, 'data-n': n }, h('button', { onclick: (e) => colMenu(e.currentTarget, n), 'aria-label': letter(n) + ' 欄的選項' }, letter(n), icon('chevron-down')))), h('td.plus', { key: 'add', rowspan: g.rows.length + 1 }, h('button', { 'aria-label': '加一欄', onclick: () => addCol() }, icon('plus')))),
        g.rows.map((r, i) => h('tr', { key: r.id, class: head && !i && 'top' }, h('td.hr', { 'data-n': i }, h('button', { onclick: (e) => rowMenu(e.currentTarget, i), 'aria-label': head && !i ? '標題列的選項' : '第 ' + (head ? i : i + 1) + ' 列的選項' }, head && !i ? icon('heading') : String(head ? i : i + 1))), g.cols.map((c, n) => h('td', { key: c.id, class: c.a }, one(r, i, c, n))))),
        h('tr.more', { key: 'more' }, h('td.hr'), h('td', { colspan: g.cols.length + 1 }, h('button', { onclick: () => addRow() }, icon('plus'), '加一列')))))),
      h('p.ri-gnote', { key: 'note', role: 'status', ref: (el) => { note = el; queueMicrotask(() => { if (v.alive && v.redraw) { size(); lit(); } }); } }),
      list(switchRow({ key: 'head', title: '第一列是標題', on: head, onchange: (on) => { head = on; changed(); } }), navigator.clipboard?.readText && row({ key: 'clip', title: '從試算表貼上', sub: '先在 Excel 或 Google 試算表選起來複製', icon: 'clipboard', wrap: true, chevron: false, onclick: fromClip }))
    ]);
  });
}
