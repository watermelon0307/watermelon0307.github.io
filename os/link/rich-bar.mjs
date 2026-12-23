// 輸入框上面的排版小工具：＋面板的「排版」打開，右邊的叉收起。按一下就把記號包在選到的字外面，不用自己打星號。
// 「預覽」用的是和泡泡同一支（rich-body.mjs），看到什麼就是送出後的樣子。開著與否記在這次的聊天室（C.fmt）。
import { h, icon, btn, area, field, input, paint } from '../social/kit.mjs';
import { tex } from '../social/markdown.mjs';
import { body } from './rich-body.mjs';

// 前六個不用滑就看得到：表格、公式放在裡面，別處找不到；斜體、刪除線這些往後排
const TOOLS = [['粗體', 'bold', '**'], ['清單', 'list', '- '], ['勾選', 'list-checks', '- [ ] '], ['表格', 'table'], ['公式', 'sigma'], ['標題', 'heading', '# '], ['引用', 'quote', '> '], ['連結', 'link'], ['斜體', 'italic', '*'], ['刪除線', 'strikethrough', '~~'], ['程式碼', 'code', '`']];

export default function (X) {
  const { S } = X;
  /** 改輸入框的字，跟自己打的一樣會存草稿、會長高 */
  function put(inp, text, a, b) { inp.value = text; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.focus(); inp.setSelectionRange(a, b ?? a); }
  function apply(inp, mark) {
    const v = inp.value, a = inp.selectionStart, b = inp.selectionEnd, pick = v.slice(a, b);
    if (/^(\*|~|`)/.test(mark)) {
      if (mark === '`' && pick.includes('\n')) return put(inp, v.slice(0, a) + '```\n' + pick + '\n```' + v.slice(b), a + 4, a + 4 + pick.length);
      const n = mark.length, on = v.slice(a - n, a) === mark && v.slice(b, b + n) === mark && !(n === 1 && v[a - 2] === '*'); if (on) return put(inp, v.slice(0, a - n) + pick + v.slice(b + n), a - n, b - n);
      const t = pick.replace(/^\s+|\s+$/g, ''), i = a + pick.indexOf(t);   // 頭尾的空白留在記號外面，不然不算
      const pre = mark !== '**' && mark !== '`' && i && !/[\s\p{P}]/u.test(v[i - 1]) ? ' ' : '', post = mark !== '**' && mark !== '`' && v[i + t.length] && !/[\s\p{P}]/u.test(v[i + t.length]) ? ' ' : '';   // 斜體、刪除線要跟旁邊的字隔開
      return put(inp, v.slice(0, i) + pre + mark + t + mark + post + v.slice(i + t.length), i + pre.length + n, i + pre.length + n + t.length);
    }
    const from = v.lastIndexOf('\n', a - 1) + 1, to = v.indexOf('\n', b) < 0 ? v.length : v.indexOf('\n', b), rows = v.slice(from, to).split('\n'), re = /^(- \[[ x]\] |- |> |#{1,3} )/, off = rows.every((r) => r.startsWith(mark) && re.exec(r)?.[1] === mark);
    const next = rows.map((r) => (off ? '' : mark) + r.replace(re, '')).join('\n'), end = from + next.length; put(inp, v.slice(0, from) + next + v.slice(to), end);
  }
  /** 整塊的東西前後各空一行 */
  function block(inp, text) { const v = inp.value, a = inp.selectionEnd, head = v.slice(0, a).replace(/\s+$/, ''), tail = v.slice(a).replace(/^\s+/, ''), t = (head ? head + '\n\n' : '') + text; put(inp, t + (tail ? '\n\n' + tail : ''), t.length); }

  // ---------- 表格 ----------
  async function table(C) {
    let g = [['', ''], ['', ''], ['', '']]; const stage = X.sheets(), n = () => g[0].length;
    const clean = (t) => t.replace(/\s+/g, ' ').trim().replace(/\|/g, '\\|');
    const s = stage.sheet({ title: '表格', body: () => [
      h('div.lkr-grid', { style: { '--n': n() } }, g.map((r, i) => r.map((v, k) => h('input', { key: i + '-' + k, class: !i && 'top', value: v, maxlength: 80, placeholder: i ? '' : '標題', 'aria-label': (i ? '第 ' + i + ' 列' : '標題') + '第 ' + (k + 1) + ' 欄', oninput: (e) => { v = g[i][k] = e.currentTarget.value; feet(); } })))),
      h('div.lkr-gridacts', btn('加一列', () => { g.push(Array(n()).fill('')); s.redraw(); }, { small: true, icon: 'plus', disabled: g.length > 20 }), btn('加一欄', () => { g.forEach((r) => r.push('')); s.redraw(); }, { small: true, icon: 'plus', disabled: n() > 5 }), (g.length > 2 || n() > 2) && btn('減少', (e) => stage.menu(e.currentTarget, [g.length > 2 && { icon: 'minus', label: '少一列', run: () => { g.pop(); s.redraw(); } }, n() > 2 && { icon: 'minus', label: '少一欄', run: () => { g.forEach((r) => r.pop()); s.redraw(); } }]), { small: true, icon: 'minus' }))] });
    const feet = () => s.foot(btn('插入', () => s.close(true), { kind: 'main', block: true, disabled: !g.some((r) => r.some((x) => x.trim())) })); feet();
    if (await s.done !== true || S.chat !== C) return; const rows = g.filter((r, i) => !i || r.some((x) => x.trim())).map((r) => '| ' + r.map(clean).join(' | ') + ' |'); rows.splice(1, 0, '|' + ' --- |'.repeat(n()));
    if (C.dom.inp.value.length + rows.join('\n').length > 1990) return X.toast('表格太長，超過一則訊息'); block(C.dom.inp, rows.join('\n'));
  }
  // ---------- 公式、連結 ----------
  const MATH = [['分數', '\\frac{a}{b}'], ['根號', '\\sqrt{x}'], ['次方', 'x^{2}'], ['下標', 'x_{1}'], ['加總', '\\sum_{i=1}^{n}'], ['積分', '\\int_{0}^{1}'], ['約等於', '\\approx'], ['大於等於', '\\ge'], ['圓周率', '\\pi']];
  async function math(C) {
    let v = ''; const s = X.sheets().sheet({ title: '公式', focus: 'textarea', body: () => [h('div.lkr-math', { class: !v.trim() && 'none' }, v.trim() ? tex(v, { display: true }) : '預覽'), area({ value: v, max: 500, rows: 2, label: '公式', placeholder: 'x = \\frac{-b}{2a}', oninput: (t) => { v = t; s.redraw(); feet(); } }),
      h('div.lkr-chips', MATH.map(([label, t]) => h('button.so-chip', { onclick: () => { const a = s.body.querySelector('textarea'); a.setRangeText(t, a.selectionStart, a.selectionEnd, 'end'); a.dispatchEvent(new Event('input', { bubbles: true })); a.focus(); } }, label)))] });
    const feet = () => s.foot(btn('插入', () => s.close(true), { kind: 'main', block: true, disabled: !v.trim() })); feet();
    if (await s.done === true && S.chat === C) block(C.dom.inp, '$$' + v.trim().replace(/\s*\n\s*/g, ' ') + '$$');
  }
  async function link(C) {
    const inp = C.dom.inp, a = inp.selectionStart, b = inp.selectionEnd; let t = inp.value.slice(a, b), u = '', err = '';
    const s = X.sheets().sheet({ title: '連結', focus: true, body: () => [field('網址', input({ id: 'lkr-u', value: u, type: 'url', mode: 'url', max: 1000, placeholder: 'https://', oninput: (x) => { u = x; if (err) { err = ''; s.redraw(); } } }), { error: err, id: 'lkr-u' }), field('顯示文字', input({ id: 'lkr-t', value: t, max: 100, placeholder: '可不填', oninput: (x) => { t = x; } }), { id: 'lkr-t' })],
      foot: btn('插入', () => { let x = u.trim(); if (!/^[a-z]+:/i.test(x)) x = 'https://' + x; let ok = false; try { const y = new URL(x); ok = y.protocol === 'https:' && y.hostname.includes('.') && !/[\s()<>]/.test(y.href); u = y.href; } catch { /* 不是網址 */ } if (!ok) { err = '請輸入 https:// 開頭的網址。'; s.redraw.now(); return; } s.close(true); }, { kind: 'main', block: true }) });
    if (await s.done !== true || S.chat !== C) return; const v = inp.value, out = t.trim() ? '[' + t.trim().replace(/[[\]]/g, '') + '](' + u + ')' : u + ' '; put(inp, v.slice(0, a) + out + v.slice(b), a + out.length);
  }
  const RUN = { 表格: table, 公式: math, 連結: link };

  // ---------- 那一排 ----------
  function draw(C) {
    const d = C.dom; if (!d) return; d.fmt?.remove(); d.fmt = null; if (!C.fmt) return;
    const see = h('div.lkr-see', { hidden: !C.fmtSee }), eye = h('button.lkr-eye', { 'aria-pressed': String(!!C.fmtSee), onclick: () => { C.fmtSee = !C.fmtSee; eye.setAttribute('aria-pressed', String(C.fmtSee)); show(); } }, '預覽');
    const show = () => { see.hidden = !C.fmtSee; if (!C.fmtSee) return; const v = d.inp.value.trim(); paint(see, v ? h('div.lk-msg.me', h('div.lk-col', h('div.lk-bub', body(v)))) : h('p', '輸入文字後顯示預覽')); };
    const keep = (e) => e.preventDefault();   // 按工具的時候輸入框不能失去焦點，不然鍵盤會收下去
    d.fmt = h('div.lkr-bar', see, h('div.lkr-tools', h('div.row', { role: 'toolbar', 'aria-label': '排版' }, TOOLS.map(([label, ic, mark]) => h('button', { 'aria-label': label, title: label, onpointerdown: keep, onmousedown: keep, onclick: () => (mark ? apply(d.inp, mark) : RUN[label](C)) }, icon(ic, 20)))),
      eye, h('button.x', { 'aria-label': '收起排版', onclick: () => { C.fmt = false; draw(C); } }, icon('x', 18))));
    d.comp.before(d.fmt); C.fmtShow = show; show();
  }
  X.on('composer', draw); X.on('input', (C) => { if (C?.fmt) C.fmtShow?.(); }); X.before((C) => { if (C.fmt) setTimeout(() => X.S.chat === C && C.fmtShow?.(), 0); });
  X.tool?.({ id: 'format', label: '排版', icon: 'bold', run: (b, C) => { C.fmt = true; X.setPanel(''); draw(C); C.dom.inp.focus(); } });
}
