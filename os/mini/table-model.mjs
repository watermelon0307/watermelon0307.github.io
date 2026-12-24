// 共享資料庫的計算：欄位、格子的寫法、算式、篩選、排序、分組、加總、CSV。沒有畫面、不碰網路，node 也能直接測。
//
// 一張表格（kind 'sheet'）的設定拆成一個欄一個鍵，兩個人同時改不同欄不會互相蓋掉：
//   data.c_<欄id> = { n 名字, t 種類, o 順序, w 寬度, f 金額符號或 '%', d 小數, m 要不要時間, opts:{選項id:{n,t,o}}, e 算式, s 底下統計 }
//   data.v_<檢視id> = { n 名字, k 'grid|cards|lanes', o 順序, by 分欄用的欄, g 分組, sort:[[欄,1|-1]], where:[[欄,條件,值]], hide:{欄:1}, pic 封面欄 }
//   data.lead = { t 'sum|left|pick|next', c 欄, of 對照的欄或數字 }   // 最上面那個重點
// 一列（kind 'row'，parent＝表格）：title 是第一欄（欄 id 永遠是 't'），其他格在 data[欄id]：
//   文字、連結＝字串；數字＝數字；日期＝'2026-12-23' 或 '2026-12-23T14:30'（沒有時區，寫幾點就是幾點）；
//   單選＝選項 id；多選、人、圖片＝id 陣列；勾選＝true；評分＝1–5。

export const TYPES = {
  text: ['文字', 'type'], num: ['數字', 'hash'], date: ['日期', 'calendar'], pick: ['單選', 'circle-dot'], tags: ['多選', 'tags'], check: ['勾選', 'square-check'],
  who: ['人', 'user'], pic: ['圖片', 'image'], stars: ['評分', 'star'], link: ['連結', 'link'], calc: ['算式', 'sigma']
};
export const TITLE = 't';
export const sid = (n = 4) => { let s = ''; const b = crypto.getRandomValues(new Uint8Array(n)); for (const x of b) s += 'abcdefghjkmnpqrstuvwxyz23456789'[x % (s ? 31 : 23)]; return s; };
const byO = (a, b) => (a.o ?? 0) - (b.o ?? 0) || (a.id < b.id ? -1 : 1);
const under = (data, pre) => Object.entries(data || {}).filter(([k, v]) => k.startsWith(pre) && v && typeof v === 'object').map(([k, v]) => ({ id: k.slice(pre.length), ...v })).sort(byO);

/** 欄位，照順序；第一欄永遠在最前面 */
export function columns(sheet) {
  const all = under(sheet.data, 'c_').filter((c) => TYPES[c.t]), i = all.findIndex((c) => c.id === TITLE);
  const first = i >= 0 ? all.splice(i, 1)[0] : { id: TITLE, n: '名稱', t: 'text', o: -1 };
  return [{ ...first, t: 'text' }, ...all];
}
export const views = (sheet) => under(sheet.data, 'v_');
export const options = (col) => under(Object.fromEntries(Object.entries(col?.opts || {}).map(([k, v]) => ['x' + k, v])), 'x');
/** 存進伺服器的樣子：拿掉 id 與空的 */
export const pack = ({ id, ...c }) => { void id; for (const k in c) if (c[k] == null || c[k] === '') delete c[k]; return c; };

// ---------- 格子 ----------
export const raw = (row, col) => (col.id === TITLE ? row.title || undefined : row.data[col.id]);
/** 要改這一格：給 store.save 的 patch。空的一律當作拿掉 */
export function patchOf(col, v) {
  const no = v == null || v === '' || v === false || (Array.isArray(v) && !v.length);
  return col.id === TITLE ? { title: no ? '' : String(v) } : { data: { [col.id]: no ? null : v } };
}
export const isEmpty = (v) => v == null || v === '' || v === false || (Array.isArray(v) && !v.length);
const comma = (s) => s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
/** 數字的寫法：1234.5 → 1,234.5；f 是金額符號（NT$、¥…）或 % */
export function num(v, col = {}) {
  if (v == null || !Number.isFinite(v)) return ''; const neg = v < 0, d = col.d ?? null, abs = Math.abs(v);
  let s = d != null ? abs.toFixed(d) : String(Math.round(abs * 1e6) / 1e6); if (/e/.test(s)) s = abs.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 6 });
  const [i, f] = s.split('.'), body = comma(i) + (f ? '.' + f : ''), sign = neg && +s !== 0 ? '−' : '';
  return col.f === '%' ? sign + body + '%' : sign + (col.f ? col.f + (/[A-Za-z$]$/.test(col.f) && col.f.length > 1 ? ' ' : '') : '') + body;
}
const WEEK = '日一二三四五六';
export const dateOf = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(s || ''); if (!m) return null; const d = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)); return d.getMonth() === +m[2] - 1 ? d : null; };
const two = (n) => String(n).padStart(2, '0');
export const dayStr = (d) => d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
/** 12/26（六）；不是今年就加年份；有時間就接在後面 */
export function dateText(s, long = false) {
  const d = dateOf(s); if (!d) return ''; const same = d.getFullYear() === new Date().getFullYear();
  const day = long ? (same ? '' : d.getFullYear() + ' 年 ') + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日（' + WEEK[d.getDay()] + '）' : (same ? '' : d.getFullYear() + '/') + (d.getMonth() + 1) + '/' + d.getDate() + '（' + WEEK[d.getDay()] + '）';
  return day + (s.length > 10 ? ' ' + s.slice(11) : '');
}
export const linkText = (u) => { try { const x = new URL(u); return x.hostname.replace(/^www\./, '') + (x.pathname === '/' ? '' : decodeURIComponent(x.pathname)); } catch { return String(u || ''); } };
export const okLink = (u) => { try { const x = new URL(/^https?:\/\//i.test(u) ? u : 'https://' + u); return x.protocol === 'https:' && /\.[a-z0-9-]{2,}$/i.test(x.hostname) ? x.href : x.protocol === 'http:' && /\./.test(x.hostname) ? 'https:' + x.href.slice(5) : ''; } catch { return ''; } };
/** 一格的文字：匯出、搜尋、卡片、讀螢幕都用它。people(id) 給名字 */
export function text(row, col, ctx = {}) {
  const v = col.t === 'calc' ? calc(row, col, ctx) : raw(row, col);
  if (isEmpty(v) && col.t !== 'calc') return '';
  switch (col.t) {
    case 'num': case 'calc': return num(v, col);
    case 'date': return dateText(v);
    case 'pick': return col.opts?.[v]?.n || '';
    case 'tags': return (Array.isArray(v) ? v : []).map((x) => col.opts?.[x]?.n).filter(Boolean).join('、');
    case 'who': return (Array.isArray(v) ? v : [v]).map((x) => ctx.people?.(x) || '已離開的成員').join('、');
    case 'check': return '✓';
    case 'stars': return '★'.repeat(v);
    case 'pic': return v.length + ' 張圖片';
    case 'link': return linkText(v);
    default: return String(v);
  }
}

// ---------- 算式 ----------
// 存成一串記號：{ c:'欄id' }、數字、'+' '-' '*' '/' '(' ')'、'sum(' 'avg(' 'min(' 'max('、','。用欄 id 不用名字，改名不會壞。
const FN = { 'sum(': (a) => a.reduce((x, y) => x + y, 0), 'avg(': (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN), 'min(': (a) => Math.min(...a), 'max(': (a) => Math.max(...a) };
/** 算得出來就給數字，寫到一半或除以零給 null。空格當 0；函式裡的空格略過 */
export function evaluate(tokens, get) {
  let i = 0; const list = tokens || [], peek = () => list[i];
  const need = (t) => { if (list[i] !== t) throw 0; i++; };
  const atom = (loose) => {
    const t = list[i++];
    if (typeof t === 'number') return t;
    if (t && typeof t === 'object') { const v = get(t.c); return v == null ? (loose ? undefined : 0) : v; }
    if (t === '-') { const v = atom(); return v == null ? v : -v; }
    if (t === '(') { const v = expr(); need(')'); return v; }
    if (FN[t]) { const a = []; if (peek() !== ')') for (;;) { const v = expr(true); if (v !== undefined) a.push(v); if (peek() === ',') { i++; continue; } break; } need(')'); if (!a.length) return 0; return FN[t](a); }
    throw 0;
  };
  const term = (loose) => { let v = atom(loose); while (peek() === '*' || peek() === '/') { const op = list[i++], w = atom() ?? 0; v = op === '*' ? (v ?? 0) * w : (v ?? 0) / w; } return v; };
  const expr = (loose) => { let v = term(loose); while (peek() === '+' || peek() === '-') { const op = list[i++], w = term() ?? 0; v = op === '+' ? (v ?? 0) + w : (v ?? 0) - w; } return v; };
  try { if (!list.length) return null; const v = expr(); return i === list.length && Number.isFinite(v) ? Math.round(v * 1e9) / 1e9 : null; } catch (e) { if (e === 0) return null; throw e; }
}
/** 一欄算式在這一列的值。算式可以用別的算式欄，繞回自己就當作沒有 */
export function calc(row, col, ctx = {}, seen = new Set()) {
  if (seen.has(col.id)) return null; const next = new Set(seen).add(col.id);
  return evaluate(col.e, (id) => { const c = ctx.map?.get(id); if (!c) return null; if (c.t === 'calc') return calc(row, c, ctx, next); const v = raw(row, c); return typeof v === 'number' ? v : v === true ? 1 : null; });
}
export const numeric = (col) => ['num', 'calc', 'stars', 'check'].includes(col.t);
/** 算式會不會繞回自己（編輯時擋掉） */
export const loops = (col, map) => { const go = (id, seen) => { if (seen.has(id)) return true; const c = map.get(id); if (!c || c.t !== 'calc') return false; const n = new Set(seen).add(id); return (c.e || []).some((t) => t?.c && go(t.c, n)); }; return go(col.id, new Set()); };
export const formula = (tokens, map) => (tokens || []).map((t) => (typeof t === 'number' ? String(t) : t?.c ? map.get(t.c)?.n || '（拿掉的欄）' : { '*': '×', '/': '÷', '-': '−', 'sum(': '加總（', 'avg(': '平均（', 'min(': '最小（', 'max(': '最大（', '(': '（', ')': '）', ',': '、' }[t] || t)).join(' ').replace(/（ /g, '（').replace(/ ）/g, '）').replace(/ 、 ?/g, '、');

/** 整張表共用的東西：欄位對照、人名、今天 */
export const context = (sheet, extra = {}) => { const cols = columns(sheet); return { cols, map: new Map(cols.map((c) => [c.id, c])), me: '', people: () => '', now: Date.now(), ...extra }; };
const value = (row, col, ctx) => (col.t === 'calc' ? calc(row, col, ctx) : raw(row, col));

// ---------- 底下的統計 ----------
export const SUMS = { sum: '加總', avg: '平均', min: '最小', max: '最大', count: '有填的', left: '沒勾的' };
export const sumKinds = (col) => (['num', 'calc'].includes(col.t) ? ['sum', 'avg', 'min', 'max', 'count'] : col.t === 'stars' ? ['avg', 'count'] : col.t === 'check' ? ['count', 'left'] : ['count']);
export function summarize(rows, col, kind, ctx) {
  const all = rows.map((r) => value(r, col, ctx)); if (kind === 'left') return all.filter((v) => !v).length; const got = all.filter((v) => !isEmpty(v)); if (kind === 'count') return got.length;
  const n = got.filter((v) => typeof v === 'number'); if (!n.length) return kind === 'sum' ? 0 : null;
  const total = n.reduce((a, b) => a + b, 0); return Math.round((kind === 'sum' ? total : kind === 'avg' ? total / n.length : kind === 'min' ? Math.min(...n) : Math.max(...n)) * 1e6) / 1e6;
}
export const sumText = (v, col, kind) => (v == null ? '' : kind === 'count' || kind === 'left' ? String(v) : num(v, { ...col, d: col.d ?? (kind === 'avg' ? (Number.isInteger(v) ? null : 1) : null), f: col.t === 'stars' ? '' : col.f }));

// ---------- 篩選 ----------
const day0 = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
const span = (key, now) => { const d = day0(now), a = (n) => dayStr(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)), w = (d.getDay() + 6) % 7; return { today: [a(0), a(0)], week: [a(-w), a(6 - w)], next7: [a(0), a(7)], month: [dayStr(new Date(d.getFullYear(), d.getMonth(), 1)), dayStr(new Date(d.getFullYear(), d.getMonth() + 1, 0))], past: ['0000-00-00', a(-1)] }[key]; };
/** 每種欄位能用的條件：[鍵, 說法, 要不要填值（text num date opts who）] */
export const OPS = {
  text: [['has', '包含', 'text'], ['not', '不包含', 'text'], ['any', '有寫'], ['none', '空的']],
  num: [['eq', '等於', 'num'], ['gt', '大於', 'num'], ['lt', '小於', 'num'], ['any', '有填'], ['none', '空的']],
  date: [['today', '今天'], ['week', '這一週'], ['next7', '接下來 7 天'], ['month', '這個月'], ['past', '已經過了'], ['before', '在這天之前', 'date'], ['after', '從這天開始', 'date'], ['any', '有填'], ['none', '空的']],
  pick: [['in', '是', 'opts'], ['out', '不是', 'opts'], ['any', '有選'], ['none', '還沒選']],
  tags: [['in', '有其中一個', 'opts'], ['out', '都沒有', 'opts'], ['any', '有選'], ['none', '還沒選']],
  check: [['any', '勾了'], ['none', '還沒勾']],
  who: [['me', '是我'], ['in', '是', 'who'], ['any', '有填'], ['none', '還沒填']],
  pic: [['any', '有圖片'], ['none', '沒有圖片']], link: [['any', '有連結'], ['none', '沒有連結'], ['has', '包含', 'text']],
  stars: [['gt', '高於', 'num'], ['eq', '等於', 'num'], ['none', '還沒評']]
};
OPS.calc = OPS.num;
export const opLabel = (col, op) => (OPS[col?.t] || []).find((x) => x[0] === op)?.[1] || '';
/** 條件寫完整了沒有：少了值的先不算 */
export const ready = (col, [, op, v]) => { const o = (OPS[col?.t] || []).find((x) => x[0] === op); return !!o && (!o[2] || (Array.isArray(v) ? v.length > 0 : v != null && v !== '')); };
export function passes(row, where, ctx) {
  for (const w of where || []) {
    const col = ctx.map.get(w[0]); if (!col || !ready(col, w)) continue; const [, op, want] = w, v = value(row, col, ctx), none = isEmpty(v);
    if (op === 'any') { if (none) return false; } else if (op === 'none') { if (!none) return false; }
    else if (op === 'has' || op === 'not') { const hit = !none && text(row, col, ctx).toLowerCase().includes(String(want).toLowerCase()) || (!none && col.t === 'link' && String(v).toLowerCase().includes(String(want).toLowerCase())); if (hit !== (op === 'has')) return false; }
    else if (op === 'eq') { if (v !== +want) return false; } else if (op === 'gt') { if (!(typeof v === 'number' && v > +want)) return false; } else if (op === 'lt') { if (!(typeof v === 'number' && v < +want)) return false; }
    else if (op === 'me') { if (!(Array.isArray(v) && v.includes(ctx.me))) return false; }
    else if (op === 'in' || op === 'out') { const set = [].concat(want), hit = !none && [].concat(v).some((x) => set.includes(x)); if (hit !== (op === 'in')) return false; }
    else if (op === 'before') { if (none || v.slice(0, 10) >= want) return false; } else if (op === 'after') { if (none || v.slice(0, 10) < want) return false; }
    else { const s = span(op, ctx.now); if (!s || none || v.slice(0, 10) < s[0] || v.slice(0, 10) > s[1]) return false; }
  }
  return true;
}
export const search = (row, q, ctx) => { const k = q.trim().toLowerCase(); return !k || ctx.cols.some((c) => c.t !== 'pic' && text(row, c, ctx).toLowerCase().includes(k)) || (row.body || '').toLowerCase().includes(k); };

// ---------- 排序、分組 ----------
const words = new Intl.Collator('zh-Hant', { numeric: true, sensitivity: 'base' });
const rank = (row, col, ctx) => { const v = value(row, col, ctx); if (col.t === 'check') return v ? 1 : 0; if (isEmpty(v)) return null; if (col.t === 'pick') return col.opts?.[v] ? col.opts[v].o ?? 0 : null; if (typeof v === 'number') return v; if (col.t === 'date') return v; return text(row, col, ctx); };
/** 空的一律排在最後，不管正反 */
export function sortRows(rows, sort, ctx) {
  const by = (sort || []).map(([id, d]) => [ctx.map.get(id), d]).filter(([c]) => c && c.t !== 'pic'); if (!by.length) return rows;
  const keys = new Map(rows.map((r) => [r.id, by.map(([c]) => rank(r, c, ctx))]));
  return [...rows].sort((a, b) => { const x = keys.get(a.id), y = keys.get(b.id); for (let i = 0; i < by.length; i++) { if (x[i] === y[i]) continue; if (x[i] == null) return 1; if (y[i] == null) return -1; const c = typeof x[i] === 'string' && by[i][0].t !== 'date' ? words.compare(x[i], y[i]) : x[i] < y[i] ? -1 : 1; if (c) return c * by[i][1]; } return a.pos - b.pos || a.made - b.made; });
}
export const canGroup = (c) => ['pick', 'who', 'check', 'date', 'stars', 'tags'].includes(c.t);
/** 分組：[{ key, name, tone, rows, v }]；v＝在這一組新增時要先填的值。單選照選項的順序，空的排最後；keep＝沒有東西的組也留著 */
export function groupRows(rows, col, ctx, { keep = false, month = false } = {}) {
  const map = new Map(), put = (key, make, r) => { let g = map.get(key); if (!g) { g = { key, rows: [], ...make() }; map.set(key, g); } if (r) g.rows.push(r); };
  if (keep && col.t === 'pick') for (const o of options(col)) put(o.id, () => ({ name: o.n, tone: o.t, at: o.o ?? 0, v: o.id }));
  if (keep && col.t === 'check') { put('no', () => ({ name: '還沒', at: 0, v: null })); put('yes', () => ({ name: '好了', at: 1, v: true })); }
  for (const r of rows) {
    const v = raw(r, col);
    if (col.t === 'check') { put(v ? 'yes' : 'no', () => ({ name: v ? '好了' : '還沒', at: v ? 1 : 0, v: v ? true : null }), r); continue; }
    if (isEmpty(v) || (col.t === 'pick' && !col.opts?.[v])) { put('', () => ({ name: '還沒' + (col.t === 'pick' || col.t === 'tags' ? '選' : col.t === 'stars' ? '評分' : '填'), at: Infinity, v: null }), r); continue; }
    if (col.t === 'pick') put(v, () => ({ name: col.opts[v].n, tone: col.opts[v].t, at: col.opts[v].o ?? 0, v }), r);
    else if (col.t === 'tags') for (const x of v) { if (col.opts?.[x]) put(x, () => ({ name: col.opts[x].n, tone: col.opts[x].t, at: col.opts[x].o ?? 0, v: [x] }), r); }
    else if (col.t === 'who') { const k = [...v].sort().join(); put(k, () => ({ name: v.map((x) => ctx.people(x)).join('、'), who: v, at: 0, v }), r); }
    else if (col.t === 'stars') put(String(v), () => ({ name: '★'.repeat(v), at: -v, v }), r);
    else if (col.t === 'date') { const k = v.slice(0, month ? 7 : 10); put(k, () => ({ name: month ? +k.slice(0, 4) + ' 年 ' + +k.slice(5, 7) + ' 月' : dateText(k, true), at: k, v: month ? k + '-01' : k }), r); }
  }
  return [...map.values()].sort((a, b) => (a.at === b.at ? words.compare(a.name, b.name) : a.at === Infinity ? 1 : b.at === Infinity ? -1 : a.at < b.at ? -1 : 1));
}

// ---------- 最上面的重點 ----------
/** 給畫面的重點：{ big, unit, note, part（0–1）, bars:[{n,t,k}] } 或 null */
export function headline(sheet, rows, ctx) {
  const l = sheet.data.lead, col = l && ctx.map.get(l.c); if (!col) return null;
  if (l.t === 'sum' && numeric(col)) {
    const v = summarize(rows, col, 'sum', ctx) || 0, c2 = typeof l.of === 'string' ? ctx.map.get(l.of) : null, goal = c2 ? summarize(rows, c2, 'sum', ctx) : typeof l.of === 'number' ? l.of : null, bare = { ...col, f: col.f === '%' ? '%' : '' };
    return { big: num(v, col), note: goal ? (c2 ? c2.n : '目標') + ' ' + num(goal, bare) : col.n, rest: goal ? (v > goal ? '超出 ' + num(v - goal, bare) : '還剩 ' + num(goal - v, bare)) : '', part: goal ? v / goal : null, over: goal != null && v > goal };
  }
  if (l.t === 'left' && col.t === 'check') { const left = rows.filter((r) => !raw(r, col)).length, all = rows.length; return { big: String(left), unit: all ? '個還沒' + col.n.replace(/了$/, '') : '個', note: all ? '共 ' + all + ' 個' : '還沒有東西', part: all ? (all - left) / all : null, done: all > 0 && !left }; }
  if (l.t === 'pick' && col.t === 'pick') { const g = groupRows(rows, col, ctx, { keep: true }).filter((x) => x.key), all = rows.length || 1; return { bars: g.map((x) => ({ n: x.name, t: x.tone, k: x.rows.length, w: x.rows.length / all })), big: null }; }
  if (l.t === 'next' && col.t === 'date') { const now = dayStr(new Date(ctx.now)), next = rows.filter((r) => (raw(r, col) || '').slice(0, 10) >= now).sort((a, b) => (raw(a, col) < raw(b, col) ? -1 : 1))[0]; return next ? { row: next, title: next.title || '還沒取名字', note: dateText(raw(next, col), true) } : { title: '後面還沒有排', note: '' }; }
  return null;
}
export const leadKinds = (cols) => [cols.some((c) => c.t === 'num' || c.t === 'calc') && 'sum', cols.some((c) => c.t === 'check') && 'left', cols.some((c) => c.t === 'pick') && 'pick', cols.some((c) => c.t === 'date') && 'next'].filter(Boolean);

// ---------- CSV ----------
/** 認得逗號、Tab、分號；引號裡可以換行；回傳二維陣列（去掉整列都空的） */
export function parseCSV(input) {
  const s = String(input).replace(/^\uFEFF/, ''), first = s.slice(0, s.search(/\r?\n/) < 0 ? undefined : s.search(/\r?\n/)).replace(/"[^"]*"/g, '');
  const cut = ['\t', ',', ';'].map((c) => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0], D = cut[1] > 1 ? cut[0] : ',';
  const out = []; let row = [], cell = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && !cell.trim()) { q = true; cell = ''; } else if (c === D) { row.push(cell); cell = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell); out.push(row); row = []; cell = ''; } else cell += c;
  }
  if (cell || row.length) { row.push(cell); out.push(row); }
  const w = Math.max(0, ...out.map((r) => r.length));
  return out.map((r) => Array.from({ length: w }, (_, i) => (r[i] ?? '').trim())).filter((r) => r.some(Boolean));
}
/** Excel 會把 = + - @ 開頭的字當公式執行：前面加一個 '，匯入時再拿掉 */
const guard = (t) => (/^[=+\-@\t\r]/.test(t) ? "'" + t : t);
const quote = (t) => (/[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t);
export function toCSV(cols, rows, ctx, sep = ',') {
  const cell = (r, c) => { const v = value(r, c, ctx); if (c.t === 'num' || c.t === 'calc' || c.t === 'stars') return v == null ? '' : String(v); if (c.t === 'check') return v ? '是' : ''; if (c.t === 'date') return (v || '').replace('T', ' '); if (c.t === 'link') return v || ''; return guard(text(r, c, ctx)); };
  const f = sep === ',' ? quote : (t) => t.replace(/[\t\r\n]+/g, ' ');
  return [cols.map((c) => f(guard(c.n))).join(sep), ...rows.map((r) => cols.map((c) => f(cell(r, c))).join(sep))].join('\r\n');
}
const NUM = /^\(?[-−+]?\s*(?:NT\$|US\$|HK\$|RM|[$¥￥€£₩])?\s*[-−]?\d{1,3}(?:[,，]\d{3})*(?:\.\d+)?\s*%?\)?$|^[-−+]?(?:NT\$|US\$|HK\$|RM|[$¥￥€£₩])?\s*\d+(?:\.\d+)?\s*%?$/;
export const readNum = (t) => { const s = String(t).trim(); if (!NUM.test(s)) return null; const neg = /^\(.*\)$/.test(s) || /[-−]/.test(s), n = parseFloat(s.replace(/[^\d.]/g, '')); return Number.isFinite(n) ? (neg ? -n : n) : null; };
export function readDate(t, year = new Date().getFullYear()) {
  const s = String(t).trim(); let m = /^(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})\s*日?(?:[T\s]+(\d{1,2}):(\d{2})(?::\d{2})?)?$/.exec(s), y, mo, d, h, mi;
  if (m) [, y, mo, d, h, mi] = m; else if ((m = /^(\d{1,2})\s*[/月]\s*(\d{1,2})\s*日?(?:\s*[（(][日一二三四五六][）)])?(?:\s+(\d{1,2}):(\d{2}))?$/.exec(s))) { y = year; [, mo, d, h, mi] = m; } else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s))) { y = m[3]; if (+m[1] > 12) { d = m[1]; mo = m[2]; } else { mo = m[1]; d = m[2]; } } else return null;
  const out = y + '-' + two(mo) + '-' + two(d) + (h != null ? 'T' + two(h) + ':' + mi : ''); return dateOf(out) ? out : null;
}
const YES = /^(true|yes|y|是|有|好|v|x|✓|✔|1|完成|done|checked)$/i, NO = /^(false|no|n|否|沒有|0|unchecked)?$/i;
/** 猜這一欄是什麼：給一串字，回傳欄位種類 */
export function guess(list) {
  const got = list.map((x) => String(x).trim()).filter(Boolean); if (!got.length) return 'text';
  if (got.every((x) => /^(true|false|yes|no|是|否|✓|✔|v|x)$/i.test(x))) return 'check';
  if (got.every((x) => readDate(x))) return 'date';
  if (got.every((x) => readNum(x) != null) && !got.some((x) => /^0\d+$/.test(x))) return 'num';   // 0912… 這種是電話、編號
  if (got.every((x) => /^https?:\/\/\S+$/i.test(x))) return 'link';
  const set = new Set(got); if (got.length >= 4 && set.size <= 12 && set.size <= got.length / 2 && [...set].every((x) => [...x].length <= 12)) return 'pick';
  return 'text';
}
/** 一欄的字 → 可以存的值。單選、多選會補上新選項（直接加進 col.opts） */
export function convert(t, col, tones = 8) {
  const s = String(t ?? '').trim().replace(/^'(?=[=+\-@])/, ''); if (!s) return null;
  if (col.t === 'num') return readNum(s); if (col.t === 'date') return readDate(s); if (col.t === 'check') return YES.test(s) ? true : NO.test(s) ? null : null;
  if (col.t === 'stars') { const n = /^★+$/.test(s.replace(/☆/g, '')) ? s.replace(/☆/g, '').length : Math.round(readNum(s) || 0); return n >= 1 && n <= 5 ? n : null; }
  if (col.t === 'link') return okLink(s) || null; if (col.t === 'calc' || col.t === 'pic' || col.t === 'who') return null;
  const opt = (n) => { col.opts ||= {}; const old = Object.entries(col.opts).find(([, o]) => o.n === n); if (old) return old[0]; const k = sid(3), i = Object.keys(col.opts).length; if (i >= 60) return null; col.opts[k] = { n: n.slice(0, 24), t: 't' + (i % tones), o: i }; return k; };
  if (col.t === 'pick') return opt(s); if (col.t === 'tags') { const ids = s.split(/[、,，;；|]/).map((x) => x.trim()).filter(Boolean).map(opt).filter(Boolean); return ids.length ? [...new Set(ids)] : null; }
  return s.slice(0, 2000);
}
/** 一欄的寬度（px）：w 是 1 窄、2 一般、3 寬 */
export const width = (c) => Math.round(({ text: 160, num: 92, date: 112, pick: 92, tags: 148, check: 68, who: 88, pic: 84, stars: 104, link: 148, calc: 96 }[c.t] || 120) * ({ 1: .72, 3: 1.55 }[c.w] || 1));
