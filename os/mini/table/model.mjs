// 共享資料庫的資料：欄位、選項、列，和「這個檢視」怎麼篩、怎麼排、怎麼分組。畫面都從這裡拿，不直接翻 store。
//
//   sheet.data  'c:<欄>' {n 名稱, t 類型, o 順序, w 寬, f 公式, a 合計, d 小數, u 單位, tm 要不要幾點}
//               'o:<欄>:<選項>' {n, c 色 0–7, o 順序}　'v:<檢視>' {n, …檢視} 存給大家用的
//   row         一列一個 item：title 是第一欄（編號 t），data[欄] 是值。兩個人改同一列的不同欄不會互相蓋掉
//   row，state 'pack'：匯入時的很多列放在同一個 item，鍵是「第幾列.欄」。一千列只要十幾次寫入，而且還是一格一個鍵
import { uuid } from '../../social/net.mjs';
import { dayKey } from '../../social/time.mjs';
import { compile, dayNo } from './formula.mjs';
import { toNumber, toDate, toLink, toCheck } from './csv.mjs';
import { pool, gently } from './pace.mjs';

export const TYPES = {
  text: { n: '文字', i: 'type', w: 150 }, num: { n: '數字', i: 'hash', w: 96, r: true }, one: { n: '單選', i: 'circle-dot', w: 112 }, many: { n: '多選', i: 'tags', w: 160 },
  date: { n: '日期', i: 'calendar', w: 112 }, check: { n: '勾選', i: 'square-check', w: 72 }, star: { n: '評分', i: 'star', w: 112 }, who: { n: '人', i: 'user', w: 120 },
  link: { n: '連結', i: 'link', w: 150 }, pic: { n: '圖片', i: 'image', w: 88 }, calc: { n: '公式', i: 'sigma', w: 104, r: true }, tally: { n: '計數', i: 'plus', w: 84, r: true }
};
export const NUMERIC = new Set(['num', 'calc', 'tally', 'star']);
/** 合計可以怎麼算：[值, 名稱, 哪些類型] */
export const SUMS = [['sum', '加總', ['num', 'calc', 'tally']], ['avg', '平均', ['num', 'calc', 'tally', 'star']], ['min', '最小', ['num', 'calc', 'tally', 'star', 'date']], ['max', '最大', ['num', 'calc', 'tally', 'star', 'date']], ['yes', '打勾的', ['check']], ['some', '有填的', null], ['uniq', '有幾種', ['text', 'one', 'many', 'who', 'date', 'link']]];
export const sumsFor = (t) => SUMS.filter(([, , ts]) => !ts || ts.includes(t)).map(([v, n]) => [v, t === 'date' && v === 'min' ? '最早' : t === 'date' && v === 'max' ? '最晚' : n]);
/** 篩選的條件：[值, 名稱, 要不要再填一個值] */
const VOID = [['void', '沒有填'], ['some', '有填']];
export const TESTS = {
  text: [['has', '包含', 1], ['not', '不包含', 1], ['is', '就是', 1], ...VOID], num: [['eq', '等於', 1], ['gt', '大於', 1], ['ge', '至少', 1], ['lt', '小於', 1], ['le', '最多', 1], ...VOID],
  one: [['is', '是', 1], ['isnt', '不是', 1], ...VOID], many: [['is', '有', 1], ['isnt', '沒有', 1], ...VOID],
  date: [['on', '就是那天', 1], ['before', '早於', 1], ['after', '晚於', 1], ['week', '這個星期'], ['month', '這個月'], ['past', '已經過了'], ['next', '還沒到'], ...VOID],
  check: [['yes', '有打勾'], ['no', '沒打勾']], who: [['is', '有', 1], ['isnt', '沒有', 1], ...VOID], pic: VOID
};
export const testsFor = (t) => TESTS[{ title: 'text', link: 'text', star: 'num', tally: 'num', calc: 'num' }[t] || t] || TESTS.text;

const short = () => uuid().replace(/-/g, '').slice(0, 5), str = (x) => (x == null ? '' : String(x));
export const newId = short;
const PACK = 7000, most = (d) => new TextEncoder().encode(JSON.stringify(d)).length + Object.keys(d).length * 2;   // 伺服器一個 item 收 12000；先裝到 7000，之後慢慢填也放得下
const clean = (v) => (v === '' || v === false || v === undefined || (Array.isArray(v) && !v.length) ? null : v);

export class Sheet {
  constructor(app, id) { this.app = app; this.s = app.store; this.id = id; this.stale = true; this.bumps = new Map(); this.off = this.s.on(() => { this.stale = true; }); }
  get item() { return this.s.get(this.id); }
  get cols() { this.#read(); return this._cols; }
  get rows() { this.#read(); return this._rows; }
  get views() { this.#read(); return this._views; }
  col(id) { return this.cols.find((c) => c.id === id) || null; }
  opt(col, id) { return col.map?.get(id) || null; }
  row(id) { return this.rows.find((r) => r.id === id) || null; }
  #read() {
    if (!this.stale) return; this.stale = false; const cols = [], opts = {}, views = [];
    for (const [k, v] of Object.entries(this.item?.data || {})) {
      const [a, b, c] = k.split(':'); if (!v || typeof v !== 'object') continue;
      if (a === 'c') cols.push({ ...v, id: b, n: str(v.n), t: b === 't' ? 'title' : TYPES[v.t] ? v.t : 'text', o: b === 't' ? -Infinity : +v.o || 0 });
      else if (a === 'o') (opts[b] ||= []).push({ ...v, id: c, n: str(v.n) }); else if (a === 'v') views.push({ ...v, id: b });
    }
    if (!cols.some((c) => c.id === 't')) cols.push({ id: 't', n: '名稱', t: 'title', o: -Infinity });
    cols.sort((a, b) => a.o - b.o || (a.id < b.id ? -1 : 1)); views.sort((a, b) => a.o - b.o);
    for (const c of cols) { c.opts = (opts[c.id] || []).sort((a, b) => a.o - b.o || (a.id < b.id ? -1 : 1)); c.map = new Map(c.opts.map((o) => [o.id, o])); if (c.t === 'calc') c.run = compile(c.f); }
    const rows = [];
    for (const x of this.s.list('row', { parent: this.id })) {
      if (x.state !== 'pack') { rows.push({ id: x.id, x, n: null, title: x.title, v: x.data, pos: x.pos }); continue; }
      const at = new Map();
      for (const k in x.data) { const i = k.indexOf('.'), n = k.slice(0, i), c = k.slice(i + 1); let r = at.get(n); if (!r) at.set(n, r = { id: x.id + '.' + n, x, n: +n, title: '', v: {}, pos: x.pos + +n }); if (c === 't') r.title = str(x.data[k]); else if (c === '~') r.pos = +x.data[k]; else r.v[c] = x.data[k]; }
      for (const r of at.values()) rows.push(r);
    }
    rows.sort((a, b) => a.pos - b.pos || a.x.made - b.x.made || (a.id < b.id ? -1 : 1));
    if (this.bumps.size) for (const r of rows) for (const c of cols) { const by = this.bumps.get(r.id + ' ' + c.id); if (by) r.v = { ...r.v, [c.id]: (+r.v[c.id] || 0) + by.n }; }
    this._cols = cols; this._rows = rows; this._views = views;
  }

  // ---------- 一格的值 ----------
  /** 存著的樣子；公式是現算的 */
  raw(row, col) { return col.id === 't' ? row.title : col.t === 'calc' ? this.calc(row, col) : this.fit(col, row.v[col.id]); }
  /** 欄位換過類型之後，舊的值照新的類型讀：不用把每一列都重寫一次，換回來也還在 */
  fit(col, v) {
    if (v == null || v === '') return null; const text = typeof v === 'string', list = Array.isArray(v), named = (x) => col.map?.get(x)?.n;
    switch (col.t) {
      case 'num': case 'tally': return typeof v === 'number' ? v : text ? toNumber(named(v) ?? v) : v === true ? 1 : null;
      case 'star': { const n = typeof v === 'number' ? v : text ? toNumber(v) : null; return n == null ? null : Math.max(0, Math.min(5, Math.round(n))) || null; }
      case 'one': { const x = list ? v[0] : v; return typeof x !== 'string' && typeof x !== 'number' ? null : col.map.has(x) ? x : col.opts.find((o) => o.n === String(x))?.id ?? null; }
      case 'many': { const ids = (list ? v : [v]).map((x) => (col.map.has(x) ? x : col.opts.find((o) => o.n === String(x))?.id)).filter(Boolean); return ids.length ? ids : null; }
      case 'date': return text ? (/^\d{4}-\d\d-\d\d/.test(v) ? v : toDate(v)) : null;
      case 'check': return v === true || (text && toCheck(v)) || (typeof v === 'number' && v > 0) || null;
      case 'who': return list && typeof v[0] === 'string' ? v : text ? this.parse(col, v) : null;
      case 'link': return v.u ? v : text && toLink(v) ? { u: toLink(v) } : null; case 'pic': return list && v[0]?.b ? v : null;
      default: return text ? named(v) ?? v : typeof v === 'number' ? String(v) : v === true ? '有' : v.u ? v.n || v.u : list ? v.map((x) => named(x) ?? (typeof x === 'string' ? this.app.room.nameOf(x) : '')).filter(Boolean).join('、') || null : null;
    }
  }
  calc(row, col, seen = new Set()) {
    if (seen.has(col.id)) return NaN; const memo = (row.memo ||= {}); if (col.id in memo) return memo[col.id];
    const next = new Set(seen).add(col.id); return (memo[col.id] = col.run.run((id) => { const c = this.col(id); return !c ? null : c.t === 'calc' ? this.calc(row, c, next) : num(c, this.fit(c, row.v[id])); }));
  }
  /** 給人看的字：搜尋、讀屏、匯出都用它 */
  say(row, col, plain = false) {
    const v = this.raw(row, col); if (v == null || v === '') return '';
    switch (col.t) {
      case 'num': case 'calc': case 'tally': return Number.isNaN(v) ? '算不出來' : plain ? String(+(+v).toFixed(10)) : number(v, col);
      case 'one': return this.opt(col, v)?.n || ''; case 'many': return [].concat(v).map((x) => this.opt(col, x)?.n).filter(Boolean).join('、');
      case 'date': return plain ? str(v).replace('T', ' ') : dateText(v); case 'check': return plain ? 'TRUE' : '有'; case 'star': return plain ? str(v) : v + ' 顆星';
      case 'who': return [].concat(v).map((p) => this.app.room.nameOf(p)).join('、'); case 'link': return plain ? str(v.u) : str(v.n || v.u); case 'pic': return plain ? '' : [].concat(v).length + ' 張圖';
      default: return str(v);
    }
  }
  /** 貼上來、匯入的字 → 這一欄存的值。看不懂回 null；沒有的選項放進 need，之後一次加 */
  parse(col, text, need) {
    const t = str(text).trim(); if (!t) return null;
    switch (col.t) {
      case 'title': return t.replace(/\s+/g, ' ').slice(0, 120); case 'num': case 'tally': return toNumber(t); case 'date': return toDate(t)?.slice(0, col.tm ? 16 : 10) ?? null; case 'check': return toCheck(t) || null;
      case 'star': { const n = /^[★☆]+$/.test(t) ? (t.match(/★/g) || []).length : toNumber(t); return n == null ? null : Math.max(0, Math.min(5, Math.round(n))) || null; }
      case 'one': case 'many': { const ids = (col.t === 'one' ? [t] : t.split(/[、,，;；|]/)).map((x) => x.trim().slice(0, 30)).filter(Boolean).map((n) => col.opts.find((o) => o.n === n)?.id || need?.(col, n)).filter(Boolean); return col.t === 'one' ? ids[0] || null : ids.length ? [...new Set(ids)] : null; }
      case 'who': { const ids = this.app.room.people.filter((p) => t.split(/[、,，;；]/).some((n) => [this.app.room.nameOf(p.id), p.nickname].includes(n.trim()))).map((p) => p.id); return ids.length ? ids : null; }
      case 'link': { const u = toLink(t); return u ? { u } : null; } case 'calc': case 'pic': return null; default: return t.slice(0, 2000);
    }
  }

  // ---------- 寫 ----------
  /** 改一列的幾格：set(row, { 欄: 值 })；'t' 是第一欄。同一格別人剛改過會丟 CONFLICT */
  async set(row, patch, o) {
    const p = {}; for (const k in patch) p[k] = k === 't' ? str(patch[k]).replace(/\s+/g, ' ').trim().slice(0, 120) : clean(patch[k]);
    if (row.n == null) { const { t, ...data } = p; return this.s.save(row.x.id, { ...(t !== undefined && { title: t }), ...(Object.keys(data).length && { data }) }, o); }
    const data = {}; for (const k in p) data[row.n + '.' + k] = p[k];
    try { return await this.s.save(row.x.id, { data }, o); } catch (e) { if (e.code !== 'LINK_TOO_BIG') throw e; return this.set(await this.unpack(row), patch, o); }
  }
  /** 打包的一列搬成自己的 item：要分享它、或那一包放不下的時候。先新增再清掉，斷在中間也不會少一列 */
  async unpack(row) {
    if (row.n == null) return row; const x = await this.s.add('row', { parent: this.id, title: row.title, data: row.v, pos: row.pos });
    await this.s.save(row.x.id, { data: this.#gone(row) }, { force: true }); return this.row(x.id) || { id: x.id, x, n: null, title: x.title, v: x.data, pos: x.pos };
  }
  #gone(row) { const o = {}; for (const k in this.s.get(row.x.id)?.data || {}) if (k.startsWith(row.n + '.')) o[k] = null; return o; }
  /** 計數的加減：連按只送一次；兩個人同時按，撞到就拿最新的數字再加，不會少算 */
  bump(row, col, by) {
    const key = row.id + ' ' + col.id, b = this.bumps.get(key) || { n: 0, wait: [] }; clearTimeout(b.t); b.n += by; this.bumps.set(key, b); this.stale = true;
    const at = () => { const d = this.s.get(row.x.id)?.data; return d && (+d[row.n == null ? col.id : row.n + '.' + col.id] || 0); };
    return new Promise((ok, no) => { b.wait.push([ok, no]); b.t = setTimeout(async () => {
      await this.s.line?.get(row.x.id); const n = b.n, list = b.wait; b.n = 0; b.wait = []; this.bumps.delete(key); this.stale = true;
      try { for (let i = 0; ; i++) { const now = at(); if (now == null) throw Object.assign(new Error('這一列已經不在了'), { code: 'LINK_GONE' }); try { await this.set(row, { [col.id]: now + n }); break; } catch (e) { if (e.code !== 'CONFLICT' || i > 5) throw e; } } list.forEach(([f]) => f()); } catch (e) { this.stale = true; list.forEach(([, f]) => f(e)); }
    }, 350); });
  }
  /** 標籤、人、圖片是一串：兩個人同時加不同的，撞到就在最新的那一串上再做一次 */
  async mix(row, col, fn) { for (let i = 0; ; i++) { const now = this.row(row.id) || row; try { return await this.set(now, { [col.id]: fn(this.raw(now, col) || []) }); } catch (e) { if (e.code !== 'CONFLICT' || i > 4) throw e; } } }
  /** 加一列；回傳的 promise 有 .id */
  add(cells = {}, pos) { const { t = '', ...data } = cells; for (const k in data) if (clean(data[k]) == null) delete data[k]; return this.s.add('row', { parent: this.id, title: str(t).slice(0, 120), data, pos: pos ?? (this.rows.at(-1)?.pos || 0) + 1024 }); }
  /** 一次很多列。onpart(做完幾列) */
  async bulk(list, onpart) {
    if (list.length <= 12) { let n = 0; for (const c of list) { await gently(() => this.add(c)); onpart?.(++n); } return; }
    let pos = Math.ceil(((this.rows.at(-1)?.pos || 0) + 1024) / 1024) * 1024, data = {}, n = 0, done = 0, size = 0;
    const send = async () => { if (!n) return; await this.s.add('row', { parent: this.id, state: 'pack', data, pos }); done += n; pos += 1024; data = {}; n = 0; size = 0; onpart?.(done); };
    for (const c of list) {
      const one = {}; one[n + '.t'] = str(c.t).slice(0, 120); for (const k in c) if (k !== 't' && clean(c[k]) != null) one[n + '.' + k] = c[k];
      const w = most(one); if (n && (size + w > PACK || n >= 200)) { await send(); const again = {}; for (const k in one) again['0.' + k.slice(k.indexOf('.') + 1)] = one[k]; Object.assign(data, again); } else Object.assign(data, one);
      n++; size += w;
    }
    await send();
  }
  /** 刪幾列；回傳「放回來」的函式 */
  async drop(rows) {
    const own = rows.filter((r) => r.n == null), packs = new Map(); for (const r of rows) if (r.n != null) packs.set(r.x.id, [...(packs.get(r.x.id) || []), r]);
    const back = [];
    for (const [id, rs] of packs) { const old = this.s.get(id)?.data || {}, gone = Object.assign({}, ...rs.map((r) => this.#gone(r))); if (Object.keys(gone).length >= Object.keys(old).length) { await this.s.drop(id); back.push(() => this.s.restore(id)); } else { const keep = Object.fromEntries(Object.keys(gone).map((k) => [k, old[k]])); await this.s.save(id, { data: gone }, { force: true }); back.push(() => this.s.save(id, { data: keep }, { force: true })); } }
    await pool(own, 5, (r) => gently(() => this.s.drop(r.id))); for (const r of own) back.push(() => this.s.restore(r.id));
    return () => pool(back, 4, (f) => f());
  }
  /** 一次改很多列：[[列, { 欄: 值 }]]。打包在一起的併成一次寫入 */
  async many(jobs, o = { force: true }) {
    const packs = new Map(), own = []; for (const [r, p] of jobs) if (r.n == null) own.push([r, p]); else { const d = packs.get(r.x.id) || packs.set(r.x.id, {}).get(r.x.id); for (const k in p) d[r.n + '.' + k] = k === 't' ? str(p[k]).slice(0, 120) : clean(p[k]); }
    await pool([...packs], 3, ([id, data]) => gently(() => this.s.save(id, { data }, o))); await pool(own, 4, ([r, p]) => gently(() => this.set(r, p, o)));
  }
  // ---------- 欄位、選項、檢視：各自一個鍵，兩個人同時加欄位不會撞 ----------
  put(patch, o) { return this.s.save(this.id, { data: patch }, o); }
  colPatch(c, patch) { const { id, opts, map, run, ...v } = c, n = { ...v, ...patch }; for (const k in n) if (n[k] == null || n[k] === '') delete n[k]; if (id === 't') { delete n.t; delete n.o; } return { ['c:' + id]: n }; }
  /** 改一欄。對方同時改了同一欄（例如他改名、我調寬）：拿最新的再套一次我改的那幾項 */
  async setCol(id, patch) { for (let i = 0; ; i++) { const c = this.col(id); if (!c) throw new Error('這一欄已經不在了'); try { return await this.put(this.colPatch(c, patch)); } catch (e) { if (e.code !== 'CONFLICT' || i > 3) throw e; } } }
  addCol(v) { const id = short(); return { id, patch: { ['c:' + id]: { n: v.n, t: v.t, o: v.o ?? Math.max(0, ...this.cols.filter((c) => c.id !== 't').map((c) => c.o)) + 1024, ...v } } }; }
  /** 拿掉一欄；回傳放回來的函式。每一列的值留著，放回來就又看得到 */
  async dropCol(c) { const keep = {}, gone = {}; for (const [k, v] of Object.entries(this.item.data)) if (k === 'c:' + c.id || k.startsWith('o:' + c.id + ':')) { keep[k] = v; gone[k] = null; } await this.put(gone, { force: true }); return () => this.put(keep); }
  newOpts(col, names) { const from = Math.max(0, ...col.opts.map((o) => o.o || 0)), out = {}; names.forEach((n, i) => { out['o:' + col.id + ':' + short()] = { n: n.slice(0, 30), c: (col.opts.length + i) % 8, o: from + (i + 1) * 1024 }; }); return out; }
}
/** 拿去算的數字：勾選是 1，日期是第幾天，多選是幾個 */
export function num(c, v) { if (v == null || v === '') return null; if (c.t === 'date') return dayNo(v); if (c.t === 'check') return v ? 1 : 0; if (Array.isArray(v)) return v.length; return Number.isFinite(+v) ? +v : null; }
const fmt = new Map();
export function number(v, c = {}) { const d = c.d ?? (Number.isInteger(v) ? 0 : 2), k = c.d ?? 'a' + d; if (!fmt.has(k)) fmt.set(k, new Intl.NumberFormat('zh-TW', c.d != null ? { minimumFractionDigits: d, maximumFractionDigits: d } : { maximumFractionDigits: 2 })); return (/^[$¥€£]|^NT\$/.test(c.u || '') ? c.u : '') + fmt.get(k).format(v) + (c.u && !/^[$¥€£]|^NT\$/.test(c.u) ? ' ' + c.u : ''); }
export function dateText(v, year = new Date().getFullYear()) { const m = /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d:\d\d))?/.exec(v || ''); return m ? (+m[1] === year ? '' : m[1] + '/') + +m[2] + '/' + +m[3] + (m[4] ? ' ' + m[4] : '') : ''; }

// ---------- 檢視：篩、排、分組、合計 ----------
export const fresh = () => ({ as: 'grid', where: [], any: false, sort: [], group: null, hide: [], by: null, on: null });
const lower = (t) => str(t).toLowerCase();
function passes(sh, row, c, w, now) {
  const v = sh.raw(row, c), none = v == null || v === '' || (Array.isArray(v) && !v.length); if (w.op === 'void') return none; if (w.op === 'some') return !none; if (w.op === 'yes') return !!v; if (w.op === 'no') return !v;
  if (['week', 'month', 'past', 'next'].includes(w.op)) { if (none) return false; const d = dayNo(v), t = dayNo(now); return w.op === 'past' ? d < t : w.op === 'next' ? d >= t : w.op === 'month' ? v.slice(0, 7) === now.slice(0, 7) : d >= t - (((t + 4) % 7) + 7) % 7 && d < t - (((t + 4) % 7) + 7) % 7 + 7; }
  if (w.v == null || w.v === '') return true;   // 條件還沒填完：先不擋
  if (NUMERIC.has(c.t)) { const n = +v, x = +w.v; return !none && { eq: n === x, gt: n > x, ge: n >= x, lt: n < x, le: n <= x }[w.op]; }
  if (c.t === 'date') return !none && (w.op === 'on' ? v.slice(0, 10) === w.v : w.op === 'before' ? v.slice(0, 10) < w.v : v.slice(0, 10) > w.v);
  if (c.t === 'one' || c.t === 'many' || c.t === 'who') { const has = [].concat(v ?? []).includes(w.v); return w.op === 'is' ? has : !has; }
  const t = lower(sh.say(row, c)), q = lower(w.v).trim(); return w.op === 'has' ? t.includes(q) : w.op === 'not' ? !t.includes(q) : t === q;
}
const rank = (sh, row, c) => { const v = sh.raw(row, c); if (v == null || v === '' || Number.isNaN(v)) return null; if (c.t === 'one') { const i = c.opts.findIndex((o) => o.id === v); return i < 0 ? null : i; } if (NUMERIC.has(c.t) || c.t === 'check') return +v; if (c.t === 'date') return v; return sh.say(row, c); };
const cmp = (a, b) => (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'zh-Hant-TW', { numeric: true }));
/** 一欄的合計 → 可以直接放上去的字 */
export function total(sh, rows, c, how = c.a) {
  if (!how) return ''; const vals = rows.map((r) => sh.raw(r, c)).filter((v) => v != null && v !== '' && !(Array.isArray(v) && !v.length));
  if (how === 'some') return vals.length + ' 列'; if (how === 'yes') return vals.length + '/' + rows.length; if (how === 'uniq') return new Set(vals.flat().map((v) => v?.u || v)).size + ' 種'; if (!vals.length) return '';
  if (c.t === 'date') { const s = [...vals].sort(); return dateText(how === 'min' ? s[0] : s.at(-1)); }
  const ns = vals.map(Number).filter(Number.isFinite); if (!ns.length) return ''; const n = how === 'min' ? Math.min(...ns) : how === 'max' ? Math.max(...ns) : ns.reduce((a, b) => a + b, 0) / (how === 'avg' ? ns.length : 1);
  return number(+n.toFixed(10), how === 'avg' && c.d == null ? { ...c, d: Number.isInteger(n) ? undefined : 1 } : c);
}
/** 這個檢視看得到的列：{ rows, groups:[{ key, label, col, opt, person, rows }] 或 null } */
export function look(sh, st, q = '') {
  const now = dayKey(), cols = sh.cols, where = st.where.map((w) => [sh.col(w.c), w]).filter(([c]) => c), find = lower(q).trim();
  let rows = sh.rows.filter((r) => (!where.length || (st.any ? where.some(([c, w]) => passes(sh, r, c, w, now)) : where.every(([c, w]) => passes(sh, r, c, w, now)))) && (!find || cols.some((c) => c.t !== 'pic' && lower(sh.say(r, c)).includes(find))));
  const by = st.sort.map((x) => [sh.col(x.c), x.d]).filter(([c]) => c);
  if (by.length) { const keys = new Map(rows.map((r) => [r, by.map(([c]) => rank(sh, r, c))])); rows = [...rows].sort((a, b) => { const x = keys.get(a), y = keys.get(b); for (let i = 0; i < by.length; i++) { if (x[i] == null || y[i] == null) { if (x[i] !== y[i]) return x[i] == null ? 1 : -1; continue; } const d = cmp(x[i], y[i]) * by[i][1]; if (d) return d; } return a.pos - b.pos; }); }   // 空白的永遠排最後
  const g = sh.col(st.group); return { rows, groups: g ? split(sh, rows, g) : null };
}
/** 照一欄分組。單選、多選照選項的順序，沒填的放最後 */
export function split(sh, rows, c, all = false) {
  const map = new Map(), at = (k, o) => { if (!map.has(k)) map.set(k, { key: k, ...o, rows: [] }); return map.get(k); };
  const picks = c.t === 'one' || c.t === 'many'; if (picks) for (const o of c.opts) at(o.id, { label: o.n, opt: o });
  for (const r of rows) {
    const v = sh.raw(r, c), list = v == null || v === '' || (Array.isArray(v) && !v.length) ? [''] : c.t === 'many' || c.t === 'who' ? v : [v];
    for (const x of list) { const k = c.t === 'date' && x ? x.slice(0, 7) : c.t === 'link' && x ? x.u : c.t === 'check' ? (x ? 'y' : '') : str(x); at(k, { label: !k ? (c.t === 'check' ? '沒打勾' : '沒有填') : c.t === 'date' ? k.slice(0, 4) + ' 年 ' + +k.slice(5) + ' 月' : c.t === 'who' ? sh.app.room.nameOf(k) : c.t === 'check' ? '打勾了' : c.t === 'star' ? k + ' 顆星' : sh.say(r, c), person: c.t === 'who' && k ? k : null }).rows.push(r); }
  }
  const out = [...map.values()].filter((g) => all ? g.key !== '' || g.rows.length : g.rows.length); if (!picks) out.sort((a, b) => cmp(NUMERIC.has(c.t) ? +a.key : a.key, NUMERIC.has(c.t) ? +b.key : b.key));
  return [...out.filter((g) => g.key !== ''), ...out.filter((g) => g.key === '')];
}
