// 欄位的設定：名稱、類型、選項、公式、合計；和「欄位」清單（藏起來、換順序）。
import { h, icon, btn, iconBtn, input, field, chips, segmented, row, list, toggle, select } from '../../social/kit.mjs';
import { TYPES, sumsFor, newId, number } from './model.mjs';
import { compile, toCode, toText, refs } from './formula.mjs';
import { glyph } from './face.mjs';
import { entered } from './typing.mjs';

const OPS = [['+', '+'], ['−', '-'], ['×', '×'], ['÷', '÷'], ['(', '('], [')', ')'], ['加總', '加總('], ['平均', '平均('], ['最大', '最大('], ['最小', '最小('], ['、', '、'], ['今天', '今天']];
/** 新增或修改一欄。c 不給就是新增；回傳新欄位的 id（取消是 null） */
export async function editColumn(ctx, c = null, preset = {}) {
  const { app, sh } = ctx, stage = app.stage, main = c?.id === 't', id = c?.id || newId(); let bad = '', area = null;
  const f = { n: c?.n || '', t: main ? 'title' : c?.t || preset.t || 'text', u: c?.u || '', d: c?.d ?? null, tm: !!c?.tm, a: c?.a || null, f: toText(c?.f, sh.cols), opts: (c?.opts || []).map((o) => ({ ...o })), ...(!c && preset) };
  const others = sh.cols.filter((x) => x.id !== id), usable = others.filter((x) => ['num', 'calc', 'tally', 'star', 'date', 'check', 'many'].includes(x.t));
  const put = (t) => { const a = area.selectionStart ?? area.value.length, b = area.selectionEnd ?? a; f.f = area.value.slice(0, a) + t + area.value.slice(b); l.redraw.now(); area.value = f.f; area.focus(); area.setSelectionRange(a + t.length, a + t.length); look(); };
  const look = () => { const code = toCode(f.f, others), r = compile(code), first = sh.rows.find((x) => refs(code).some((k) => sh.row(x.id) && sh.raw(x, sh.col(k) || { t: '' }) != null)) || sh.rows[0]; if (r.error) return r.error; if (!first) return '有資料之後就會算出來'; const v = r.run((k) => { const col = sh.col(k); return col ? (col.t === 'calc' ? sh.calc(first, col) : numOf(col, sh.raw(first, col))) : null; }); return '「' + (first.title || '第一列') + '」算出來是 ' + (v == null ? '空白' : Number.isNaN(v) ? '算不出來' : number(v, { u: f.u, d: f.d ?? undefined })); };
  const numOf = (col, v) => (v == null ? null : col.t === 'date' ? Date.parse(v.slice(0, 10) + 'T00:00Z') / 864e5 : col.t === 'check' ? 1 : Array.isArray(v) ? v.length : +v);
  const l = stage.sheet({
    title: c ? (main ? '第一欄' : '欄位') : '新增欄位', full: true, focus: !c, body: () => [
      field('名稱', input({ value: f.n, max: 24, raw: true, placeholder: main ? '名稱' : '例如：' + ({ num: '價格', one: '狀態', many: '標籤', date: '日期', check: '買了沒', star: '評分', who: '誰負責', link: '網址', pic: '照片', calc: '小計', tally: '數量' }[f.t] || '作者'), label: '名稱', oninput: (t) => { f.n = t; } }), { error: bad }),
      !main && h('div.so-fld', { key: 'type' }, h('div.lb', '類型'), h('div.tbl-types', { role: 'radiogroup', 'aria-label': '類型' }, Object.entries(TYPES).map(([t, x]) => h('button', { key: t, role: 'radio', 'aria-checked': f.t === t, onclick: () => { f.t = t; f.a = sumsFor(t).some(([v]) => v === f.a) ? f.a : null; l.redraw(); } }, icon(x.i, { style: { '--i': '18px' } }), h('span', x.n))))),
      (f.t === 'one' || f.t === 'many') && h('div.so-fld', { key: 'opts' }, h('div.lb', '選項'), h('div.tbl-opts', f.opts.map((o, i) => h('div', { key: o.id }, h('button.sw', { class: 't' + (o.c ?? 7) % 8, 'aria-label': o.n + '的顏色，按一下換一個', onclick: () => { o.c = ((o.c ?? 7) + 1) % 8; l.redraw(); } }, h('i')), h('input', { value: o.n, maxlength: 30, 'aria-label': '第 ' + (i + 1) + ' 個選項', 'data-no-hans': '', oninput: (e) => { o.n = e.currentTarget.value; } }), i > 0 && iconBtn('arrow-up', '往上移', () => { f.opts.splice(i - 1, 0, f.opts.splice(i, 1)[0]); l.redraw(); }), iconBtn('x', '拿掉「' + o.n + '」', () => { f.opts.splice(i, 1); l.redraw(); }))),
        h('div', { key: 'new' }, h('span.sw', h('i.none')), h('input', { placeholder: '加一個選項，按換行', maxlength: 30, 'aria-label': '加一個選項', enterkeyhint: 'enter', onkeydown: (e) => { if (entered(e)) { e.preventDefault(); addOpt(e.currentTarget); } }, onblur: (e) => addOpt(e.currentTarget) })))),
      f.t === 'calc' && h('div.so-fld', { key: 'calc' }, h('div.lb', '公式'), h('textarea.so-area', { value: f.f, rows: 2, 'aria-label': '公式', placeholder: usable.length ? usable[0].n + ' × 2' : '1 + 2', maxlength: 400, spellcheck: 'false', 'data-no-hans': '', ref: (el) => { area = el; }, oninput: (e) => { f.f = e.currentTarget.value; l.redraw(); } }),
        h('p.hint', look()), usable.length > 0 && h('div.tbl-keys', usable.map((x) => h('button.col', { key: x.id, onclick: () => put(x.n) }, icon(glyph(x.t), { style: { '--i': '14px' } }), x.n))), h('div.tbl-keys', OPS.map(([t, v]) => h('button', { key: t, onclick: () => put(v) }, t)))),
      ['num', 'calc', 'tally'].includes(f.t) && h('div.tbl-two', { key: 'num' }, field('單位', input({ value: f.u, max: 6, raw: true, placeholder: '元、頁、$', label: '單位', oninput: (t) => { f.u = t.trim(); if (f.t === 'calc') l.redraw(); } })), field('小數', select([['', '自動'], ['0', '整數'], ['1', '1 位'], ['2', '2 位']], f.d == null ? '' : String(f.d), (v) => { f.d = v === '' ? null : +v; l.redraw(); }, { label: '小數' }))),
      f.t === 'date' && h('div.so-fld', { key: 'tm' }, segmented([[false, '只要日期'], [true, '日期和時間']], f.tm, (v) => { f.tm = v; l.redraw(); }, { name: 'tbltm', label: '要不要時間' })),
      !main && h('div.so-fld', { key: 'sum' }, h('div.lb', '最下面一行顯示'), chips([[null, '不用'], ...sumsFor(f.t)], f.a, (v) => { f.a = v; l.redraw(); }, { label: '合計' }))
    ],
    foot: () => [c && !main && btn(null, app.run(async () => { const back = await sh.dropCol(c); l.close(); app.toast('拿掉「' + c.n + '」了', { action: { label: '復原', run: () => back().catch((e) => stage.fail(e)) } }); }), { icon: 'trash', kind: 'bad', label: '刪掉這一欄', class: 'fit' }), btn(c ? '儲存' : '新增', app.run(save), { kind: 'main' })]
  });
  const addOpt = (el) => { const names = el.value.split(/[、,，\n]/).map((x) => x.trim()).filter(Boolean); if (!names.length) return; el.value = ''; for (const n of names) if (!f.opts.some((o) => o.n === n)) f.opts.push({ id: newId(), n, c: f.opts.length % 8 }); l.redraw(); };
  async function save() {
    const n = f.n.replace(/\s+/g, ' ').trim(); if (!n) { bad = '寫一下這一欄叫什麼。'; l.redraw.now(); return; } if (others.some((x) => x.n === n)) { bad = '已經有一欄叫「' + n + '」了。'; l.redraw.now(); return; }
    const code = f.t === 'calc' ? toCode(f.f, others) : null; if (code != null) { const e = compile(code).error; if (e) throw new Error('公式還不能用：' + e); if (loops(sh, id, code)) throw new Error('公式繞一圈用到自己了，換一個欄位。'); }
    const v = { n, t: f.t, u: ['num', 'calc', 'tally'].includes(f.t) ? f.u : '', d: ['num', 'calc', 'tally'].includes(f.t) ? f.d : null, tm: f.t === 'date' && f.tm ? 1 : null, a: main ? null : f.a, f: code };
    const patch = {}; if (f.t === 'one' || f.t === 'many') {
      if (c && c.t !== f.t && !c.opts.length && !f.opts.length) { const seen = [...new Set(sh.rows.flatMap((r) => (sh.say(r, c) || '').split(/[、,，]/)).map((x) => x.trim()).filter(Boolean))].slice(0, 30); seen.forEach((x, i) => f.opts.push({ id: newId(), n: x.slice(0, 30), c: i % 8 })); }   // 文字改成單選：現有的字直接變成選項
      f.opts.forEach((o, i) => { const old = c?.map?.get(o.id), nx = { n: o.n.trim() || '選項', c: o.c, o: (i + 1) * 1024 }; if (!old || old.n !== nx.n || old.c !== nx.c || old.o !== nx.o) patch['o:' + id + ':' + o.id] = nx; }); for (const o of c?.opts || []) if (!f.opts.some((x) => x.id === o.id)) patch['o:' + id + ':' + o.id] = null;
    }
    if (c) { if (Object.keys(patch).length) await sh.put(patch, { force: true }); await sh.setCol(id, v); } else { const nx = {}; for (const k in v) if (v[k] != null && v[k] !== '') nx[k] = v[k]; nx.o = preset.o ?? Math.max(0, ...others.filter((x) => x.id !== 't').map((x) => x.o)) + 1024; await sh.put({ ['c:' + id]: nx, ...patch }); }
    l.close(id);
  }
  return (await l.done) ?? null;
}
const loops = (sh, id, code, seen = new Set([id])) => refs(code).some((k) => { if (k === id) return true; const c = sh.col(k); return c?.t === 'calc' && !seen.has(k) && loops(sh, id, c.f, new Set(seen).add(k)); });

/** 全部欄位：開關是「我要不要看到」，箭頭是大家一起換順序 */
export function allColumns(ctx) {
  const { app, sh, st } = ctx, l = app.stage.sheet({ title: '欄位', body: () => {
    const cs = sh.cols; return [list(cs.map((c, i) => row({ key: c.id, icon: glyph(c.t), title: h('span', { 'data-no-hans': '' }, c.n), sub: TYPES[c.t]?.n || '每一列的名稱', end: h('span.tbl-ends', i > 1 && iconBtn('arrow-up', '「' + c.n + '」往前移', app.run(async () => { const a = cs[i - 1], b = cs[i - 2]; await sh.setCol(c.id, { o: b && b.id !== 't' ? (a.o + b.o) / 2 : a.o - 1024 }); })), iconBtn('pencil', '改「' + c.n + '」', () => { l.close(); editColumn(ctx, c); }), i ? toggle(!st.hide.includes(c.id), (on) => { ctx.set({ hide: on ? st.hide.filter((x) => x !== c.id) : [...st.hide, c.id] }); }, '顯示「' + c.n + '」') : null) })))];
  }, foot: () => btn('新增欄位', () => { l.close(); editColumn(ctx); }, { kind: 'main', icon: 'plus', block: true }) });
  const off = app.store.on(() => l.redraw()); l.done.then(off); return l;
}
