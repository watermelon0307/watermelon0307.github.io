// 資料實驗室的大腦：讀檔、照步驟算、看懂每一欄、回答問題。平常在 Worker 裡跑，不會卡住畫面。
import { parseDelimited } from '../../../calc/csv.mjs';
import { fromRows, toRows, colOf, show, mainBlock } from './frame.mjs';
import { runSteps, checkSteps } from './steps.mjs';
import { profile, columnFacts, tidy } from './profile.mjs';
import { readAsk, ideas } from './ask.mjs';
import { say } from './say.mjs';

const MAX = 500000;
/** 檔案 → { sheets:[{ name, rows }] }。Excel 的日期換成日期字，算式用算好的值 */
async function readBytes(name, bytes) {
  if (/\.xlsx$/i.test(name) || (bytes[0] === 0x50 && bytes[1] === 0x4b)) {
    const { fromXLSX, Book } = await import('../../../calc/sheet.mjs'), book = new Book(fromXLSX(bytes), { now: new Date() }); book.recalc();
    const plain = (v) => (v === null || v === undefined || v === '' ? null : typeof v === 'object' ? (v.toISO ? v.toISO().slice(0, 16) : null) : v), sheets = book.sheets.map((s) => { const rows = []; s.eachCell((c) => { const v = plain(c.value); if (v !== null) (rows[c.row] ||= [])[c.col] = v; }); const main = mainBlock(Array.from(rows, (r) => r || [])); return { name: s.name, rows: main.rows, more: main.more }; }).filter((s) => s.rows.length); if (!sheets.length) throw new Error('這個檔案裡沒有資料。'); return sheets;
  }
  if (/\.json$/i.test(name)) { const { readJson, jsonToRows } = await import('../../../calc/data.mjs'), r = readJson(new TextDecoder().decode(bytes)); if (!r.ok) throw new Error(`這個 JSON 讀不懂：${r.error}`); const list = Array.isArray(r.value) ? r.value : Object.values(r.value || {}).find((x) => Array.isArray(x)) || r.value, t = jsonToRows(list); return [{ name: '資料', rows: [...(t.columns ? [t.columns.map((c) => c.title || c.key || c)] : []), ...t.rows], header: true }]; }
  const t = parseDelimited(bytes, /\.tsv$/i.test(name) ? { delimiter: '\t' } : {}); return [{ name: '資料', rows: t.rows }];
}

export class Engine {
  constructor() { this.parts = new Map(); this.cache = new Map(); this.now = null; }
  /** 讀進一份（id 是 'main' 或第二份的編號）。sheet 選哪一張工作表；header 強制第一列是不是欄名 */
  async load({ id = 'main', name = '', bytes, sheet = '', header }) {
    const sheets = await readBytes(name, bytes), s = sheets.find((x) => x.name === sheet) || sheets.reduce((a, b) => (b.rows.length > a.rows.length ? b : a)), cut = s.rows.length > MAX, got = fromRows(cut ? s.rows.slice(0, MAX) : s.rows, { header: header ?? s.header }); if (!got.frame.cols.length || !got.frame.n) throw new Error('這個檔案裡沒有看得懂的表格。第一列放欄名，下面一列一筆。');
    this.parts.set(id, got.frame); this.cache.clear(); return { n: got.frame.n, cols: got.frame.cols.map((c) => ({ name: c.name, type: c.type })), header: got.header, sheet: s.name, sheets: sheets.map((x) => x.name), warn: cut ? `只讀前 ${MAX.toLocaleString()} 列，後面的沒有讀進來` : s.more ? '這張工作表有好幾塊表格，讀的是最大的那一塊' : '' };
  }
  drop({ id }) { this.parts.delete(id); this.cache.clear(); }
  get ctx() { return { parts: this.parts, now: new Date().toISOString() }; }
  #run(steps) { const main = this.parts.get('main'); if (!main) throw new Error('資料還沒讀進來。'); if (this.cache.size > 24) for (const k of [...this.cache.keys()].slice(0, 12)) this.cache.delete(k); return runSteps(main, steps, this.ctx, this.cache); }
  /** 照步驟做完，回傳每一步的結果和每一欄的樣子 */
  run({ steps = [] }) { const r = this.#run(steps); if (this.now?.f !== r.f) this.now = { f: r.f, profile: profile(r.f) }; const p = this.now.profile; return { report: r.report, n: r.f.n, before: this.parts.get('main').n, cols: r.f.cols.map((c) => ({ name: c.name, type: c.type, fmt: c.fmt })), profile: p, ideas: ideas(p.cols) }; }
  /** 表格捲到哪裡就拿哪裡；steps 給了就是看那一步做完的樣子 */
  page({ steps, from = 0, to = 100 }) { const f = steps ? this.#run(steps).f : this.now.f; return { from, n: f.n, rows: toRows(f, from, to) }; }
  /** 還沒加進去的一步先試算：說會怎樣，挑幾列改到的給人看 */
  peek({ steps = [], draft }) {
    const a = this.#run(steps).f, r = runSteps(a, [{ ...draft, id: 'draft' }], this.ctx), b = r.f, rep = r.report[0], names = new Set(a.cols.map((c) => c.name)), changed = b.cols.filter((c) => !names.has(c.name) || colOf(a, c.name).v !== c.v), rows = [];
    if (b.n === a.n) for (let i = 0; i < b.n && rows.length < 4; i++) { const c = changed.find((x) => (colOf(a, x.name)?.v[i] ?? null) !== x.v[i]); if (c) rows.push({ row: i + 1, col: c.name, from: show(colOf(a, c.name)?.v[i] ?? null, colOf(a, c.name)), to: show(c.v[i], c), fresh: !names.has(c.name) }); }
    const first = draft.op === 'sort' && [...new Set([...(draft.by || []).map((x) => x.col), ...names])].slice(0, 3).map((x) => colOf(b, x)).filter(Boolean);   // 排序要先看到照著排的那一欄
    return { ...rep, before: a.n, rows, table: first ? this.#small({ n: b.n, cols: first }, 4) : draft.op === 'group' || (draft.op === 'join' && !rep.bad) ? this.#small(b, 5) : null };
  }
  /** 某一欄所有不同的值，給統一寫法和篩選用 */
  values({ steps = [], col, limit = 400 }) { const c = colOf(this.#run(steps).f, col), m = new Map(); for (const x of c?.v || []) if (x !== null) m.set(x, (m.get(x) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([v, n]) => ({ v, n, text: show(v, c) })); }
  column({ steps = [], col }) { const f = this.#run(steps).f, c = colOf(f, col); return c ? columnFacts(c, f.n) : null; }
  /** 做到某一步時有哪些欄，改舊步驟的表單要用 */
  heads({ steps = [] }) { return this.#run(steps).f.cols.map((c) => ({ name: c.name, type: c.type, fmt: c.fmt })); }
  odd({ steps = [], col, limit = 50 }) { const f = this.#run(steps).f, c = this.column({ steps, col }), v = colOf(f, col)?.v || [], idx = []; if (c?.out) for (let i = 0; i < v.length && idx.length < limit; i++) if (v[i] !== null && (v[i] < c.out.low || v[i] > c.out.high)) idx.push(i); return { rows: idx.map((i) => f.cols.map((x) => show(x.v[i], x))), cols: f.cols.map((x) => x.name), at: idx }; }
  #small(f, max) { return { n: f.n, cols: f.cols.map((c) => ({ name: c.name, type: c.type, fmt: c.fmt })), rows: toRows(f, 0, max) }; }
  /** 回答一個問題。q 是一句話；也可以直接給 spec（模型或存起來的步驟）*/
  ask({ steps = [], q = '', spec = null }) {
    const base = this.run({ steps }), f = this.#run(steps).f, cols = base.profile.cols; let got = spec; if (got) { const c = checkSteps(got.steps, f.cols); if (!c.steps.length && got.look?.type !== 'scatter') throw new Error(c.bad[0] || '這個問法還不會算'); got = { ...got, steps: c.steps }; } else got = readAsk(q, cols, this.ctx.now); if (!got) return null;
    const r = runSteps(f, got.steps.map((s, i) => ({ ...s, id: 'q' + i })), this.ctx), warn = r.report.filter((x) => x.warn).map((x) => x.warn), used = got.steps.find((s) => s.op === 'filter') ? r.report[got.steps.findIndex((s) => s.op === 'filter')].n : f.n, out = r.f, look = { ...got.look }; if (look.type === 'scatter') { const a = colOf(out, look.x), b = colOf(out, look.y); if (!a || !b) throw new Error('要兩個數字欄才能看關係。'); const p = []; for (let i = 0; i < out.n; i++) if (typeof a.v[i] === 'number' && typeof b.v[i] === 'number') p.push([a.v[i], b.v[i]]); look.r = corr(p); const every = Math.max(1, Math.ceil(p.length / 1500)); return { spec: got, look, used: p.length, warn, text: say({ look, p }), table: { n: p.length, cols: [{ name: look.x, type: 'number', fmt: a.fmt }, { name: look.y, type: 'number', fmt: b.fmt }], rows: p.filter((_, i) => i % every === 0) } }; }
    const table = this.#small(out, 400); return { spec: got, look, used, warn, text: say({ look, table, used, all: f.n, spec: got }), table };
  }
  /** 整份拿去存檔或匯出 */
  all({ steps = [], max = Infinity }) { const f = this.#run(steps).f; return { ...this.#small(f, Math.min(f.n, max)), n: f.n }; }
}
function corr(p) { const n = p.length; if (n < 3) return null; let sx = 0, sy = 0; for (const [x, y] of p) { sx += x; sy += y; } const mx = sx / n, my = sy / n; let a = 0, b = 0, c = 0; for (const [x, y] of p) { a += (x - mx) * (y - my); b += (x - mx) ** 2; c += (y - my) ** 2; } return b && c ? tidy(a / Math.sqrt(b * c)) : null; }
