// 辨識的流程：找行 → 一行一行交給核心認 → 整理成文字與位置。核心怎麼載入由外面給（瀏覽器在 worker.mjs，測試在 Node）。
import { layout, pageRows, stripOf, columnStrip, rowsOf } from './lines.mjs';
import { turn } from './pixels.mjs';
import { tidyLine, isHan } from './tidy.mjs';

const mean = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);
export class Stopped extends Error { constructor() { super('已停止'); this.name = 'AbortError'; } }

/** M＝載好的核心；model(lang)＝那種語言的資料（Uint8Array） */
export class Reader {
  constructor(M, model) { this.M = M; this.model = model; this.loaded = new Set(); this.apis = new Map(); }
  async api(langs) {
    const key = langs.join('+'); if (this.apis.has(key)) return this.apis.get(key);
    for (const l of langs) if (!this.loaded.has(l)) { this.M.FS.writeFile(`/${l}.traineddata`, await this.model(l)); this.loaded.add(l); }
    const api = new this.M.TessBaseAPI(); if (api.Init(null, key, 1) === -1) throw new Error('文字辨識的資料壞了，請到「讀圖的語言」重新下載。');
    for (const [k, v] of [['debug_file', '/dev/null'], ['preserve_interword_spaces', '1'], ['tessedit_do_invert', '0'], ['tessedit_pageseg_mode', '7']]) api.SetVariable(k, v); this.apis.set(key, api); return api;
  }
  /** 認一條：{ w, h, data } → { text, conf, marks:[{ text, x0, x1 }] } */
  strip(api, img) {
    const head = new TextEncoder().encode(`P5\n${img.w} ${img.h}\n255\n`), file = new Uint8Array(head.length + img.data.length); file.set(head); file.set(img.data, head.length); this.M.FS.writeFile('/input', file);
    if (api.SetImageFile(1, 0) === 1) return { text: '', conf: 0, marks: [] }; api.Recognize(null); const json = JSON.parse(api.GetJSONText()), marks = []; let sum = 0, n = 0;
    for (const b of json.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) for (const w of l.words || []) { const k = [...w.text].length; sum += w.confidence * k; n += k; marks.push({ text: w.text, x0: w.bbox.x0, x1: w.bbox.x1, conf: w.confidence, symbols: (w.symbols || []).map((s) => ({ text: s.text, x0: s.bbox.x0, x1: s.bbox.x1 })) }); }
    return { text: marks.map((m) => m.text).join(' '), conf: n ? sum / n : 0, marks };
  }
  /** gray：灰階圖。langs：第一個是主要的語言。onStep(0–1, 說明)、stopped() 讓外面能停 */
  async read(gray, { langs = ['chi_tra', 'eng'], onStep = () => {}, stopped = () => false } = {}) {
    const lay = layout(gray); onStep(0.05, '找字在哪裡'); const api = await this.api(langs); if (stopped()) throw new Stopped();
    let work = { lay, turn: 0 }; if (lay.dir === 'v') work = this.upright(api, gray, lay); else { const rows = pageRows(lay); work.rows = rows; if (rows.length && this.trust(api, lay, rows) < 58) { const g = turn(gray, 180), l2 = layout(g), r2 = pageRows(l2); if (this.trust(api, l2, r2) > 70) work = { lay: l2, rows: r2, turn: 180 }; } }
    const out = work.columns ? this.columns(api, work, onStep, stopped) : this.rows(api, work, onStep, stopped); await null;
    const lines = out.filter((l) => l.text && worth(l)).map((l) => ({ text: l.text, confidence: Math.round(l.conf), box: toSource(l.box, work, gray), ...(l.cells && { cells: l.cells }) }));
    return { text: compose(lines), lines, confidence: Math.round(mean(lines.map((l) => l.confidence))), angle: work.lay.angle, turn: work.turn, vertical: !!work.columns, width: gray.w, height: gray.h };
  }
  // 挑幾行字多的先認認看，看這個方向對不對
  trust(api, lay, rows) { const few = [...rows].sort((a, b) => b.segs.reduce((n, s) => n + s.parts.length, 0) - a.segs.reduce((n, s) => n + s.parts.length, 0)).slice(0, 3); return mean(few.map((r) => this.strip(api, stripOf(r, lay).img).conf)); }
  // 字是直的：可能是照片轉了 90 度，也可能真的是直排
  upright(api, gray, lay) {
    const cols = verticalColumns(lay), probe = cols.length ? mean([...cols].sort((a, b) => b.parts.length - a.parts.length).slice(0, 2).map((c) => this.strip(api, columnStrip(c, lay).img).conf)) : 0; let best = { score: probe, work: { lay, columns: cols, turn: 0 } };
    for (const t of [270, 90]) { const g = turn(gray, t), l = layout(g), rows = pageRows(l), score = rows.length ? this.trust(api, l, rows) : 0; if (score > best.score) best = { score, work: { lay: l, rows, turn: t } }; } return best.work;
  }
  rows(api, { lay, rows }, onStep, stopped) {
    const out = []; for (const [i, row] of rows.entries()) { if (stopped()) throw new Stopped(); const s = stripOf(row, lay), r = this.strip(api, s.img); onStep(0.1 + 0.9 * (i + 1) / rows.length, '讀字');
      const cells = split(r.marks, s.spans); out.push({ text: cells.map((c) => c.text).filter(Boolean).join('　'), conf: r.conf, box: { x: row.x, y: row.y, w: row.w, h: row.h }, em: row.em, cells: cells.length > 1 ? cells : null }); } return out;
  }
  columns(api, { lay, columns }, onStep, stopped) {
    return columns.map((c, i) => { if (stopped()) throw new Stopped(); const r = this.strip(api, columnStrip(c, lay).img); onStep(0.1 + 0.9 * (i + 1) / columns.length, '讀字'); return { text: tidyLine(r.text), conf: r.conf, box: { x: c.x, y: c.y, w: c.w, h: c.h }, em: c.w }; });
  }
}
// 直排的欄：把座標對調再連行，從右讀到左
function verticalColumns(lay) { const f = (b) => ({ x: b.y, y: b.x, w: b.h, h: b.w, n: b.n, e: b.e }); return rowsOf(lay.list.map(f)).filter((r) => r.parts.length > 2 && r.h > lay.unit * 0.5).map((r) => ({ x: r.y, y: r.x, w: r.h, h: r.w, parts: r.parts.map(f) })).sort((a, b) => b.x - a.x || a.y - b.y); }
// 橫條裡隔很開的幾段，照位置拆回幾格
function split(marks, spans) {
  if (spans.length < 2) return [{ text: tidyLine(join(marks)) }]; const cells = spans.map(() => []);
  for (const m of marks) for (const s of m.symbols.length ? m.symbols : [m]) { const c = (s.x0 + s.x1) / 2; let k = spans.findIndex((p) => c < p.to); if (k < 0) k = spans.length - 1; const at = cells[k], last = at.at(-1); if (last && last.from === m) last.text += s.text; else at.push({ from: m, text: s.text }); }
  return cells.map((c) => ({ text: tidyLine(join(c)) }));
}
const join = (list) => list.map((m) => m.text).join(' ');
// 沒把握又不像字的丟掉：圖示、花紋、紙的邊緣常被認成幾個符號
function worth({ text, conf }) { const t = text.replace(/\s/g, ''), n = [...t].length, word = [...t].filter((c) => isHan(c) || /[A-Za-z0-9\uac00-\ud7af]/.test(c)).length; if (!word) return n === 1 && conf > 80; if (conf < 38) return false; if (n <= 2 && conf < 62) return false; return word / n > 0.45 || conf > 75; }
// 位置換算回原圖（轉正、放大、轉向都倒回去）
function toSource(b, { lay, turn: t }, gray) {
  const { src, angle, k } = lay, r = (angle * Math.PI) / 180, s = Math.sin(r), c = Math.cos(r), W0 = (t % 180 ? gray.h : gray.w) * k, H0 = (t % 180 ? gray.w : gray.h) * k, pts = [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]].map(([x, y]) => {
    const dx = x - src.w / 2, dy = y - src.h / 2; let u = (dx * c - dy * s + W0 / 2) / k, v = (dx * s + dy * c + H0 / 2) / k; if (t === 90) [u, v] = [v, gray.h - u]; else if (t === 180) [u, v] = [gray.w - u, gray.h - v]; else if (t === 270) [u, v] = [gray.w - v, u]; return [u, v]; });
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x = Math.max(0, Math.min(...xs)), y = Math.max(0, Math.min(...ys)); return { x: Math.round(x), y: Math.round(y), w: Math.round(Math.min(gray.w, Math.max(...xs)) - x), h: Math.round(Math.min(gray.h, Math.max(...ys)) - y) };
}
export const compose = (lines) => lines.map((l) => l.text).join('\n').trim();
