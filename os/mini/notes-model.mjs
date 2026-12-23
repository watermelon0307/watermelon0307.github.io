// 筆記的內容：怎麼切成一段一段、怎麼接回去、兩個人同時改怎麼合。只有計算，不碰畫面與網路（node 直接測）。
//
// 存在伺服器的永遠是一整份 Markdown。編輯的時候切成「段」（unit）：
//   { id, t, gap, raw, … }   t：p 內文、h 標題、li 清單的一項、quote 引用、code、math、table、hr、fig 圖、figs 好幾張圖、raw 其他
//   raw＝原本那幾行，一個字都沒動；改過的段才會重新寫一次（raw 拿掉），所以沒碰的地方存回去跟原來一模一樣。
//   gap＝前面空幾行。
// 合併以段為單位：各改各的直接合在一起；改到同一段才變成 { t:'clash', mine, theirs }，由人決定。
import { parse, cells, refs, plain, inline } from '../social/markdown.mjs';

let seq = 0;
export const uid = () => 'u' + (++seq).toString(36);
const ITEM = /^([ \t]*)([-*+]|\d{1,3}[.)])(?:([ \t]+)(.*)|)$/, TASK = /^\[([ xX])\](?:[ \t]+|$)/, FENCE = /^ {0,3}(`{3,}|~{3,})/, QUOTE = /^ {0,3}> ?/;
const width = (s) => { let n = 0; for (const c of s) { if (c === ' ') n++; else if (c === '\t') n += 4 - (n % 4); else break; } return n; };
const dedent = (s, n) => { let i = 0, k = 0; while (i < s.length && k < n) { if (s[i] === ' ') k++; else if (s[i] === '\t') k += 4 - (k % 4); else break; i++; } return s.slice(i); };

// ---------- 切開 ----------
export function split(body) {
  const src = String(body ?? '').replace(/\r\n?/g, '\n'), L = src.split('\n'), out = []; let at = 0;
  for (const b of parse(src)) {
    const lines = L.slice(b.from, b.to), raw = lines.join('\n'), gap = b.from - at; at = b.to;
    if (b.t === 'list') { listed(lines).forEach((u, i) => out.push(i ? u : { ...u, gap })); continue; }
    out.push(unit(b, raw, lines, gap));
  }
  return out;
}
function unit(b, raw, lines, gap) {
  const u = { id: uid(), t: 'raw', gap, raw, text: raw };
  switch (b.t) {
    case 'p': return { ...u, t: 'p' };
    case 'h': return { ...u, t: 'h', level: b.level, text: b.v };
    case 'hr': return { ...u, t: 'hr', text: '' };
    case 'quote': case 'call': return { ...u, t: 'quote', text: lines.map((s) => s.replace(QUOTE, '')).join('\n') };
    case 'code': return { ...u, t: 'code', lang: b.lang, text: b.v };
    case 'math': return { ...u, t: 'math', text: b.v };
    case 'fig': return { ...u, t: 'fig', src: b.src, text: b.alt || '' };
    case 'figs': return { ...u, t: 'figs', pics: b.c.map((x) => ({ src: x.src, alt: x.alt || '' })), text: '' };
    case 'table': { const head = cells(lines[0]), rows = lines.slice(2).map((s) => { const r = cells(s).slice(0, head.length); while (r.length < head.length) r.push(''); return r; }); return { ...u, t: 'table', align: b.align.concat(Array(head.length).fill('')).slice(0, head.length), rows: [head, ...rows], text: '' }; }
    default: return u;
  }
}
/** 一串清單 → 一項一段；裡面更深的項目也各自一段（用 ind 記縮排） */
function listed(lines) {
  const out = []; let cur = null, gap = 0, fence = '';
  for (const s of lines) {
    if (!s.trim()) { gap++; continue; }
    const m = fence ? null : ITEM.exec(s), ind = width(s);
    if (m && !(cur && ind >= cur.ind + 8)) {
      const body = m[4] || '', t = TASK.exec(body); cur = { id: uid(), t: 'li', gap, raw: s, ind, mark: m[2], task: t ? t[1] !== ' ' : null, text: t ? body.slice(t[0].length) : body }; out.push(cur);
    } else if (cur && cur.t === 'li' && (ind >= cur.ind + 2 || !gap)) { cur.raw += '\n'.repeat(gap + 1) + s; cur.text += '\n'.repeat(gap + 1) + dedent(s, cur.ind + 2); } else { cur = { id: uid(), t: 'p', gap, raw: s, ind, text: s.trim() }; out.push(cur); }
    const f = FENCE.exec(dedent(s, cur.ind || 0)) || (m && FENCE.exec(cur.text)); if (f) fence = fence ? '' : f[1]; gap = 0;
  }
  return out;
}

// ---------- 接回去 ----------
const pipe = (s) => String(s).replace(/\\?\|/g, '\\|').replace(/\s*\n\s*/g, '<br>');
export function source(u) {
  if (u.raw != null) return u.raw;
  const pre = ' '.repeat(u.ind || 0);
  switch (u.t) {
    case 'h': return '#'.repeat(u.level) + ' ' + u.text.replace(/\s*\n\s*/g, ' ').trim();
    case 'li': { const [a, ...r] = u.text.split('\n'); return pre + u.mark + ' ' + (u.task == null ? '' : u.task ? '[x] ' : '[ ] ') + a + r.map((s) => '\n' + (s.trim() ? pre + ' '.repeat(Math.max(2, u.mark.length + 1)) + s : '')).join(''); }
    case 'quote': return u.text.split('\n').map((s) => ('> ' + s).trimEnd()).join('\n');
    case 'code': { let f = '```'; while (u.text.includes(f)) f += '`'; return f + (u.lang || '') + '\n' + u.text + '\n' + f; }
    case 'math': return '$$\n' + u.text.trim() + '\n$$';
    case 'hr': return '---';
    case 'fig': return '![' + u.text.replace(/[[\]\n]/g, ' ').trim() + '](' + u.src + ')';
    case 'figs': return u.pics.map((x) => '![' + (x.alt || '').replace(/[[\]\n]/g, ' ').trim() + '](' + x.src + ')').join(' ');
    case 'table': return [u.rows[0], u.align.map((a) => (a === 'center' ? ':-:' : a === 'right' ? '--:' : '---')), ...u.rows.slice(1)].map((r, i) => '| ' + (i === 1 ? r : r.map(pipe)).join(' | ') + ' |').join('\n');
    default: return u.text.split('\n').map((s) => pre + s).join('\n');
  }
}
/** 空的段（剛按出來還沒寫字）不存；衝突還沒決定的先存對方的，自己的留在這台 */
const blank = (u) => (u.t === 'p' || u.t === 'raw') && !source(u).trim();
export function join(units) {
  let out = '', first = true, extra = 0;
  for (const u of units.flatMap((x) => (x.t === 'clash' ? x.theirs.map((y, i) => (i ? y : { ...y, gap: x.gap })) : [x]))) {
    if (blank(u)) { extra = Math.max(extra, u.gap); continue; }
    out += (first ? '' : '\n' + '\n'.repeat(Math.max(u.gap, extra))) + source(u); first = false; extra = 0;
  }
  return out;
}
export const same = (a, b) => a === b || (!!a && !!b && a.t === b.t && source(a) === source(b));

// ---------- 編輯：每一個都直接改 units，回傳游標該去哪裡 { i, at } ----------
/** 改過的段：把原文丟掉，下次照現在的樣子寫 */
export const touch = (u, patch) => Object.assign(u, patch, { raw: null });
export const fresh = (t, o = {}) => ({ id: uid(), t, gap: 1, raw: null, text: '', ...(t === 'li' ? { ind: 0, mark: '-', task: null } : t === 'h' ? { level: 2 } : t === 'table' ? { rows: [['', ''], ['', '']], align: ['', ''] } : t === 'code' ? { lang: '' } : {}), ...o });
const next = (mark) => (/\d/.test(mark) ? parseInt(mark, 10) + 1 + mark.slice(-1) : mark);
/** 每一項在第幾層（最外層 0） */
export function levels(units) {
  const st = []; return units.map((u) => { if (u.t !== 'li' && !(u.t === 'p' && u.ind)) { st.length = 0; return 0; } while (st.length && st.at(-1) >= u.ind) st.pop(); const n = st.length; if (u.t === 'li') st.push(u.ind); return Math.min(n, 7); });
}
/** 編號清單的號碼照順序數，不管原文寫幾號（第一項照原文） */
export function numbers(units) { const lv = levels(units), at = []; return units.map((u, i) => { if (u.t !== 'li') { if (!(u.t === 'p' && u.ind)) at.length = 0; return 0; } at.length = lv[i] + 1; const num = /\d/.test(u.mark); at[lv[i]] = num ? (at[lv[i]] ? at[lv[i]] + 1 : parseInt(u.mark, 10)) : 0; return at[lv[i]]; }); }

/** 按下換行。內文：先只是換一行，在空行再按一次就開新的一段；清單：下一項，空的那項再按就離開清單 */
export function enter(units, i, a, b = a) {
  const u = units[i], x = u.text.slice(0, a), y = u.text.slice(b);
  if (u.t === 'li') {
    if (!u.text.trim()) { if (u.ind > 0) return { ...shift(units, i, -1), at: 0 }; units.splice(i, 1, { ...fresh('p', { id: u.id, gap: i ? 1 : 0 }) }); return { i, at: 0 }; }
    touch(u, { text: x.trimEnd() }); units.splice(i + 1, 0, fresh('li', { gap: 0, ind: u.ind, mark: next(u.mark), task: u.task == null ? null : false, text: y.trimStart() })); return { i: i + 1, at: 0 };
  }
  if (u.t === 'h') { touch(u, { text: x }); units.splice(i + 1, 0, fresh('p', { text: y })); return { i: i + 1, at: 0 }; }
  if (u.t === 'p' || u.t === 'quote') {
    if ((x === '' && y === '') || !/(^|\n)[ \t]*$/.test(x) || (x === '' && y)) { if (u.t === 'quote' && !u.text) { units.splice(i, 1, fresh('p', { id: u.id, gap: u.gap })); return { i, at: 0 }; } if (x === '' && y) { units.splice(i, 0, fresh('p', { gap: u.gap })); u.gap = 1; return { i: i + 1, at: 0 }; } touch(u, { text: x + '\n' + y }); return { i, at: a + 1 }; }
    touch(u, { text: x.replace(/\n[ \t]*$/, '') }); units.splice(i + 1, 0, fresh('p', { text: y.replace(/^\n/, '') })); return { i: i + 1, at: 0 };
  }
  touch(u, { text: x + '\n' + y }); return { i, at: a + 1 };
}
/** 在一段的最前面按刪除：先變回普通內文，再跟上一段接起來 */
export function back(units, i) {
  const u = units[i], p = units[i - 1];
  if (u.t === 'li' && u.ind > 0) return { ...shift(units, i, -1), at: 0 };
  if (['li', 'h', 'quote'].includes(u.t)) { touch(u, { t: 'p', gap: i ? 1 : 0 }); delete u.ind; return { i, at: 0 }; }
  if (!p) return null;
  if (p.t === 'hr') { units.splice(i - 1, 1); return { i: i - 1, at: 0 }; }
  if (['p', 'h', 'li', 'quote'].includes(p.t)) { const at = p.text.length; if (u.text) touch(p, { text: p.text + u.text }); units.splice(i, 1); return { i: i - 1, at }; }
  if (!u.text.trim() && units.length > 1) { units.splice(i, 1); return { i: i - 1, at: null }; }   // 上面是圖、表格、程式碼：只收掉空的這段
  return null;
}
/** 清單往裡、往外一層（底下的跟著走）；不是清單的變成清單 */
export function shift(units, i, dir) {
  const u = units[i]; if (u.t !== 'li') return { i, at: null };
  const kids = []; for (let k = i + 1; k < units.length && units[k].t === 'li' && units[k].ind > u.ind; k++) kids.push(units[k]);
  let to = u.ind;
  if (dir > 0) { const p = units[i - 1]; if (!p || p.t !== 'li' || p.ind < u.ind) return { i, at: null }; let k = i - 1; while (k > 0 && units[k].ind > u.ind) k--; to = units[k].ind + Math.max(2, units[k].mark.length + 1); if (levels(units)[i] >= 6) return { i, at: null }; } else { let k = i - 1; while (k >= 0 && units[k].t === 'li' && units[k].ind >= u.ind) k--; to = k >= 0 && units[k].t === 'li' ? units[k].ind : 0; }
  const d = to - u.ind; if (!d) return { i, at: null }; for (const x of [u, ...kids]) touch(x, { ind: Math.max(0, x.ind + d) }); if (/\d/.test(u.mark) && dir > 0) u.mark = '1.'; return { i, at: null };
}
/** 換一種段：to＝'p' | 'h' | 'li' | 'quote' | 'code' | 'math'；o：{ level, mark, task } */
export function turn(units, i, to, o = {}) {
  const u = units[i], p = units[i - 1]; const was = u.t === to && (to !== 'h' || u.level === o.level) && (to !== 'li' || ((u.task == null) === (o.task == null) && /\d/.test(u.mark) === /\d/.test(o.mark || '-')));
  if (was) { to = 'p'; o = {}; }   // 再按一次＝變回內文
  const lines = u.text.split('\n').filter((s) => s.trim()), side = p && p.t === 'li' && u.t === 'li';
  if (to === 'li' && lines.length > 1) { const base = { ...fresh('li'), ...o, ind: u.ind || 0 }; let mark = base.mark; units.splice(i, 1, ...lines.map((s, k) => { const r = { ...base, id: k ? uid() : u.id, gap: k ? 0 : u.gap, mark, text: s.trim() }; mark = next(mark); return r; })); return { i: i + lines.length - 1, at: null }; }
  const { ind, mark, task, level, lang, ...rest } = u; units[i] = { ...fresh(to), ...rest, t: to, raw: null, ...(to === 'li' ? { ind: ind || 0, mark: '-', task: null } : {}), ...o };
  if (to === 'li' && p?.t === 'li' && /\d/.test(units[i].mark) && /\d/.test(p.mark) && p.ind === units[i].ind) units[i].mark = next(p.mark);
  if (to === 'h') units[i].text = units[i].text.replace(/\s*\n\s*/g, ' ');
  if (to !== 'li' && side) units[i].gap = 1; else if (to === 'li' && p?.t === 'li') units[i].gap = 0;
  const n = units[i + 1]; if (to !== 'li' && n && n.gap === 0) n.gap = 1;
  return { i, at: null };
}
/** 打字打出來的捷徑：「- 」「1. 」「[] 」「# 」「> 」「```」。成立就換段並回傳游標 */
export function magic(units, i) {
  const u = units[i]; if (u.t !== 'p' && !(u.t === 'li' && u.task == null)) return null; let m;
  const nl = u.t === 'p' ? u.text.lastIndexOf('\n') : -1;   // 換行之後才打的也算：這一行自己成一段
  if (nl >= 0 && /^(?:[-*+]|\d{1,3}[.)]|#{1,4}|>|\[[ xX]?\])\s$/.test(u.text.slice(nl + 1))) { const tail = u.text.slice(nl + 1); touch(u, { text: u.text.slice(0, nl) }); units.splice(i + 1, 0, fresh('p', { text: tail })); return magic(units, i + 1); }
  if ((m = /^(?:-\s*)?\[([ xX]?)\]\s/.exec(u.text))) { touch(u, { text: u.text.slice(m[0].length) }); if (u.t === 'li') { u.task = m[1].trim() !== ''; return { i, at: 0 }; } const r = turn(units, i, 'li', { task: m[1].trim() !== '' }); return { ...r, at: 0 }; }
  if (u.t === 'li') return null;
  if ((m = /^([-*+]|\d{1,3}[.)])\s/.exec(u.text))) { touch(u, { text: u.text.slice(m[0].length) }); turn(units, i, 'li', { mark: /\d/.test(m[1]) ? m[1] : '-' }); return { i, at: 0 }; }
  if ((m = /^(#{1,4})\s/.exec(u.text))) { touch(u, { text: u.text.slice(m[0].length) }); turn(units, i, 'h', { level: m[1].length }); return { i, at: 0 }; }
  if ((m = /^>\s/.exec(u.text))) { touch(u, { text: u.text.slice(m[0].length) }); turn(units, i, 'quote'); return { i, at: 0 }; }
  if ((m = /^```([\w+-]{0,20})\n/.exec(u.text))) { const lang = m[1]; touch(u, { text: u.text.slice(m[0].length) }); turn(units, i, 'code'); units[i].lang = lang; return { i, at: 0 }; }
  return null;
}
/** 在第 i 段後面放進一整份 Markdown（貼上、匯入）；第 i 段是空的就取代它 */
export function insert(units, i, body) {
  const add = typeof body === 'string' ? split(body) : body; if (!add.length) return { i, at: null };
  const u = units[i], hole = u && u.t === 'p' && !u.text.trim(); add[0].gap = add[0].t === 'li' && u?.t === 'li' ? 0 : 1; if (hole) { add[0].gap = u.gap; units.splice(i, 1, ...add); return { i: i + add.length - 1, at: null }; }
  units.splice(i + 1, 0, ...add); const n = units[i + 1 + add.length]; if (n && n.gap === 0 && n.t !== 'li') n.gap = 1; return { i: i + add.length, at: null };
}

// ---------- 一段裡面 ----------
/** 選起來的字加上／拿掉記號。mark 是 '**' '*' '~~' '==' '`' */
export function wrap(text, a, b, mark) {
  const n = mark.length, sel = text.slice(a, b), core = sel.trim();
  if (text.slice(a - n, a) === mark && text.slice(b, b + n) === mark && !(mark === '*' && text.slice(a - 2, a) === '**' && text.slice(a - 3, a) !== '***')) return { text: text.slice(0, a - n) + sel + text.slice(b + n), a: a - n, b: b - n };
  if (core.length > n * 2 && core.startsWith(mark) && core.endsWith(mark) && !(mark === '*' && core.startsWith('**') && !core.startsWith('***'))) { const inside = core.slice(n, -n); return { text: text.slice(0, a) + sel.replace(core, () => inside) + text.slice(b), a, b: b - n * 2 }; }
  if (!core) return { text: text.slice(0, a) + mark + mark + text.slice(b), a: a + n, b: a + n };
  const s = a + sel.indexOf(core), e = s + core.length; return { text: text.slice(0, s) + mark + core + mark + text.slice(e), a: s + n, b: e + n };
}
/** 畫面上第 n 個字，是原文的第幾個字（畫面上的字是原文拿掉記號之後的樣子） */
export function caret(raw, shown, n) { if (n >= shown.length) return raw.length; let j = 0; for (let i = 0; i < raw.length; i++) { if (j === n) { const c = shown[j]; let k = i; while (k < raw.length && raw[k] !== c) k++; return k < raw.length ? k : i; } if (raw[i] === shown[j] || (/\s/.test(raw[i]) && /\s/.test(shown[j]))) j++; } return raw.length; }

// ---------- 比較與合併 ----------
/** 兩串東西有哪裡不一樣：[{ i, j, put }]＝把 a 的 [i,j) 換成 put */
function hunks(a, b, eq) {
  let s = 0, e = 0; const n = a.length, m = b.length; while (s < n && s < m && eq(a[s], b[s])) s++; while (e < n - s && e < m - s && eq(a[n - 1 - e], b[m - 1 - e])) e++;
  const x = a.slice(s, n - e), y = b.slice(s, m - e); if (!x.length && !y.length) return []; if (!x.length || !y.length || x.length * y.length > 4e6) return [{ i: s, j: s + x.length, put: y }];
  const W = y.length + 1, T = new Uint32Array((x.length + 1) * W); for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) T[i * W + j] = eq(x[i], y[j]) ? T[(i + 1) * W + j + 1] + 1 : Math.max(T[(i + 1) * W + j], T[i * W + j + 1]);
  const out = []; let i = 0, j = 0, h = null; const cut = () => { if (h) { out.push(h); h = null; } };
  while (i < x.length || j < y.length) { if (i < x.length && j < y.length && eq(x[i], y[j])) { cut(); i++; j++; } else { h ||= { i: s + i, j: s + i, put: [] }; if (j >= y.length || (i < x.length && T[(i + 1) * W + j] >= T[i * W + j + 1])) { i++; h.j = s + i; } else h.put.push(y[j++]); } }
  cut();
  return out.flatMap((k) => (k.j - k.i > 1 && k.j - k.i === k.put.length ? k.put.map((p, q) => ({ i: k.i + q, j: k.i + q + 1, put: [p] })) : [k]));   // 一樣多段＝一對一改，拆開比較不會連累隔壁
}
const list3 = (A, B, eq) => { const all = [...A.map((x) => ({ ...x, me: true })), ...B.map((x) => ({ ...x, me: false }))].sort((x, y) => x.i - y.i || (x.j === x.i ? 0 : 1) - (y.j === y.i ? 0 : 1) || x.me - y.me), out = [];
  for (const x of all) { const g = out.at(-1); if (g && ((x.i < g.j && x.j > g.i) || (x.i > g.i && x.i < g.j))) { g.list.push(x); g.j = Math.max(g.j, x.j); } else if (g && x.i === x.j && g.i === g.j && g.i === x.i && g.list.length === 1 && g.list[0].me !== x.me && g.list[0].put.length === x.put.length && x.put.every((p, k) => eq(p, g.list[0].put[k]))) continue; else out.push({ i: x.i, j: x.j, list: [x] }); } return out; };
/** 一段裡面再照行合一次：表格的不同列、同一段的不同行 */
function lines3(b, m, t) {
  const eq = (x, y) => x === y, B = b.split('\n'), groups = list3(hunks(B, m.split('\n'), eq), hunks(B, t.split('\n'), eq), eq); if (B.length < 2) return null;
  let at = 0; const out = []; for (const g of groups) { if (g.list.length > 1) return null; out.push(...B.slice(at, g.i), ...g.list[0].put); at = g.j; } return [...out, ...B.slice(at)].join('\n');
}
/** base＝上次同步的樣子。回傳新的一串段：我沒動的地方沿用 mine 原本的物件（游標、輸入框不會跳） */
export function merge(base, mine, theirs) {
  const A = hunks(base, mine, same), B = hunks(base, theirs, same); if (!B.length) return { units: mine, clash: 0 };
  const own = new Map(); { let k = 0, d = 0; for (const x of [...A, { i: base.length, j: base.length, put: [] }]) { for (; k < x.i; k++) own.set(k, mine[k + d]); d += x.put.length - (x.j - x.i); k = x.j; } }
  const out = []; let at = 0, clash = 0; const keep = (to) => { for (; at < to; at++) out.push(own.get(at) || base[at]); };
  for (const g of list3(A, B, same)) {
    keep(g.i); at = g.j; if (g.list.length === 1) { out.push(...g.list[0].put); continue; }
    // 兩邊都動到同一段：先各自還原成「這一塊改完的樣子」
    const side = (me) => { const r = []; let p = g.i; for (const x of g.list.filter((y) => y.me === me)) { r.push(...base.slice(p, x.i), ...x.put); p = x.j; } return [...r, ...base.slice(p, g.j)]; }, M = side(true), T = side(false), O = base.slice(g.i, g.j);
    if (M.length === T.length && M.every((x, k) => same(x, T[k]))) { out.push(...M); continue; }
    if (O.length === 1 && M.length === 1 && T.length === 1) { const r = M[0].t === T[0].t && lines3(source(O[0]), source(M[0]), source(T[0])); if (r) { const [u] = split(r); if (u && u.t === M[0].t) { out.push({ ...u, id: M[0].id, gap: M[0].gap }); continue; } } }
    clash++; out.push({ id: uid(), t: 'clash', gap: (T[0] || M[0] || O[0]).gap, mine: M, theirs: T });
  }
  keep(base.length); if (out.length) out[0].t !== 'clash' && out[0].gap && (out[0].gap = 0); for (let i = 1; i < out.length; i++) if (!out[i].gap && out[i].t !== 'li') out[i].gap = 1;
  return { units: out, clash };
}
/** 兩個版本的差別：[{ s:'same'|'add'|'cut'|'edit', u, old }]，edit 是同一段改了字 */
export function compare(old, now) {
  const out = []; let at = 0;
  for (const g of hunks(old, now, same)) { for (; at < g.i; at++) out.push({ s: 'same', u: old[at] }); at = g.j; const a = old.slice(g.i, g.j); if (a.length === 1 && g.put.length === 1 && a[0].t === g.put[0].t && close(source(a[0]), source(g.put[0]))) out.push({ s: 'edit', old: a[0], u: g.put[0] }); else { for (const u of a) out.push({ s: 'cut', u }); for (const u of g.put) out.push({ s: 'add', u }); } }
  for (; at < old.length; at++) out.push({ s: 'same', u: old[at] }); return out;
}
const close = (a, b) => { const d = words(a, b), n = d.reduce((s, x) => s + (x.s === 'same' ? x.text.length : 0), 0); return n * 2 >= (a.length + b.length) * .3; };
/** 一段裡哪些字變了：[{ s:'same'|'add'|'cut', text }] */
export function words(a, b) {
  const cut = (s) => s.match(/[A-Za-z0-9]+|\s+|[\s\S]/gu) || [], A = cut(a), out = []; let at = 0, gone = '', came = '';
  const push = (s, t) => { if (!t) return; const l = out.at(-1); if (l && l.s === s) l.text += t; else out.push({ s, text: t }); }, flush = () => { push('cut', gone); push('add', came); gone = came = ''; };   // 連著改的字：先一次寫拿掉的，再一次寫新的
  const kept = (t) => { if (t) { flush(); push('same', t); } };
  for (const g of hunks(A, cut(b), (x, y) => x === y)) { kept(A.slice(at, g.i).join('')); gone += A.slice(g.i, g.j).join(''); came += g.put.join(''); at = g.j; } kept(A.slice(at).join('')); flush(); return out;
}
/** 加了幾個字、少了幾個字 */
export function tally(a, b) { let add = 0, cut = 0; for (const x of compare(split(a), split(b))) { if (x.s === 'add') add += [...plain(source(x.u))].length; else if (x.s === 'cut') cut += [...plain(source(x.u))].length; else if (x.s === 'edit') for (const w of words(source(x.old), source(x.u))) { if (w.s === 'add') add += [...w.text.trim()].length; if (w.s === 'cut') cut += [...w.text.trim()].length; } } return { add, cut }; }

// ---------- 頁與頁的關係 ----------
export const fold = (s) => String(s ?? '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
/** 頁名 → 頁。同名時先找同一個書架的；也認得 Obsidian 的「資料夾/頁名」 */
export function finder(pages, shelves = []) {
  const by = new Map(); for (const p of pages) { const k = fold(p.title); if (k) by.set(k, [...(by.get(k) || []), p]); } const shelf = new Map(shelves.map((s) => [s.id, fold(s.title)]));
  return (name, near) => { const seg = String(name).replace(/\.md$/i, '').split('/'), hits = by.get(fold(name)) || by.get(fold(seg.at(-1))) || []; const dir = seg.length > 1 ? fold(seg.at(-2)) : ''; return (dir && hits.find((p) => shelf.get(p.parent) === dir)) || hits.find((p) => p.parent && p.parent === near) || hits[0] || null; };
}
const memo = new WeakMap(), byKey = new Map();
/** 這一頁提到了什麼。同一個版本只算一次 */
export function about(p) {
  const key = p.id + ':' + p.ver + ':' + p.body.length, had = memo.get(p) || (byKey.get(p.id)?.key === key && byKey.get(p.id).r); if (had) return had;
  const r = refs(p.body), facts = (p.data.facts || []).flatMap((f) => inline(String(f.v || '')).filter((x) => x.t === 'wiki').map((x) => ({ name: x.name, at: x.at })));
  const out = { pages: [...r.pages, ...facts], pics: r.pics, urls: r.urls, tags: [...new Set([...(p.data.tags || []), ...r.tags])], text: plain(p.body) }; memo.set(p, out); byKey.set(p.id, { key, r: out }); return out;
}
/** 哪些頁提到這一頁：[{ page, text }]，text 是提到它的那一句 */
export function backlinks(target, pages, find) {
  const out = []; for (const p of pages) { if (p.id === target.id) continue; const l = about(p).pages.find((x) => find(x.name, p.parent)?.id === target.id); if (!l) continue; const at = p.body.indexOf('[[' + l.name), line = at < 0 ? '' : p.body.slice(p.body.lastIndexOf('\n', at) + 1, (p.body.indexOf('\n', at) + 1 || p.body.length + 1) - 1); out.push({ page: p, text: plain(line, 60) }); } return out;
}
/** 改頁名時，把別頁的 [[舊名字]] 換掉；[[舊#段落|字]] 的後半留著。程式碼裡的不動 */
export function relink(body, from, to) { const k = fold(from); return split(body).map((u, i) => (i ? '\n' + '\n'.repeat(u.gap) : '') + (u.t === 'code' ? source(u) : source(u).replace(/\[\[([^\]\n|#]{1,200})([^\]\n]{0,200})\]\]/g, (all, n, rest) => (fold(n) === k ? '[[' + to + rest + ']]' : all)))).join(''); }
export const pics = (body) => refs(body).pics.map((x) => x.src).filter((s) => s.startsWith('pic:')).map((s) => s.slice(4));
export const count = (body) => plain(body).replace(/\s/g, '').length;
