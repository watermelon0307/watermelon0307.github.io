// 辨識的流程：找行 → 一行一行交給核心認 → 整理成文字與位置。核心怎麼載入由外面給（瀏覽器在 worker.mjs，測試在 Node）。
import { layout, pageRows, stripOf, columnStrip, rowsOf } from './lines.mjs';
import { blank, turn } from './pixels.mjs';
import { tidyLine, isHan } from './tidy.mjs';

const mean = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0),
  SURE = 88, // 一段字的把握低於這個，就換個切法再認一次
  ROOMY = 0.3;
export class Stopped extends Error {
  constructor() {
    super('已停止');
    this.name = 'AbortError';
  }
}

/** M＝載好的核心；model(lang)＝那種語言的資料（Uint8Array） */
export class Reader {
  constructor(M, model) {
    this.M = M;
    this.model = model;
    this.loaded = new Set();
    this.apis = new Map();
    this.look = { height: 46, margin: 0.16 };
    this.mode = '7';
  }
  async api(langs) {
    const key = langs.join('+');
    if (this.apis.has(key)) return this.apis.get(key);
    for (const l of langs)
      if (!this.loaded.has(l)) {
        this.M.FS.writeFile(`/${l}.traineddata`, await this.model(l));
        this.loaded.add(l);
      }
    const api = new this.M.TessBaseAPI();
    if (api.Init(null, key, 1) === -1) throw new Error('文字辨識的資料壞了，請到「讀圖的語言」重新下載。');
    for (const [k, v] of [
      ['debug_file', '/dev/null'],
      ['preserve_interword_spaces', '1'],
      ['tessedit_do_invert', '0'],
      ['tessedit_pageseg_mode', this.mode],
    ])
      api.SetVariable(k, v);
    this.apis.set(key, api);
    return api;
  }
  /** 認一條：{ w, h, data } → { text, conf, marks:[{ text, x0, x1 }] } */
  strip(api, img) {
    const head = new TextEncoder().encode(`P5\n${img.w} ${img.h}\n255\n`),
      file = new Uint8Array(head.length + img.data.length);
    file.set(head);
    file.set(img.data, head.length);
    this.M.FS.writeFile('/input', file);
    if (api.SetImageFile(1, 0) === 1) return { text: '', conf: 0, marks: [] };
    api.Recognize(null);
    const json = JSON.parse(api.GetJSONText()),
      marks = [];
    let sum = 0,
      n = 0;
    for (const b of json.blocks || [])
      for (const p of b.paragraphs || [])
        for (const l of p.lines || [])
          for (const w of l.words || []) {
            const k = [...w.text].length;
            sum += w.confidence * k;
            n += k;
            marks.push({
              text: w.text,
              x0: w.bbox.x0,
              x1: w.bbox.x1,
              conf: w.confidence,
              symbols: (w.symbols || []).map((s) => ({ text: s.text, x0: s.bbox.x0, x1: s.bbox.x1 })),
            });
          }
    return { text: spell(marks, img.h), conf: n ? sum / n : 0, marks };
  }
  /** gray：灰階圖。langs：第一個是主要的語言。onStep(0–1, 說明)、stopped() 讓外面能停 */
  async read(gray, { langs = ['chi_tra', 'eng'], onStep = () => {}, stopped = () => false, breathe } = {}) {
    const lay = layout(gray);
    onStep(0.05, '找字在哪裡');
    const api = (this.main = await this.api([langs[0]]));
    this.latin = langs[0] !== 'eng' && langs.includes('eng') ? await this.api(['eng']) : null;
    if (stopped()) throw new Stopped();
    let work = { lay, turn: 0 };
    if (lay.dir === 'v') work = this.upright(api, gray, lay);
    else {
      const rows = pageRows(lay);
      work.rows = rows;
      if (rows.length && this.trust(api, lay, rows) < 58) {
        const g = turn(gray, 180),
          l2 = layout(g),
          r2 = pageRows(l2);
        if (this.trust(api, l2, r2) > 70) work = { lay: l2, rows: r2, turn: 180 };
      }
    }
    const out = work.columns
      ? await this.columns(api, work, onStep, stopped, breathe)
      : await this.rows(api, work, onStep, stopped, breathe);
    // 中文頁面裡單獨一兩個字母，多半是紙的邊：沒把握的丟掉；落在所有字外面的（紙角長得就像 r、L），再有把握也不是字
    const cjk = out.filter((l) => [...l.text].some(isHan)).length > out.length / 2,
      lone = (l) => cjk && /^[A-Za-z]{1,2}$/.test(l.text),
      body = out.filter((l) => l.text && worth(l) && !lone(l)).map((l) => l.box),
      x0 = Math.min(...body.map((b) => b.x)),
      x1 = Math.max(...body.map((b) => b.x + b.w)),
      y0 = Math.min(...body.map((b) => b.y)),
      y1 = Math.max(...body.map((b) => b.y + b.h)),
      outside = ({ box: b }) => body.length > 0 && (b.x + b.w / 2 < x0 || b.x + b.w / 2 > x1 || b.y + b.h / 2 < y0 || b.y + b.h / 2 > y1),
      stray = (l) => lone(l) && (l.conf < 90 || outside(l));
    const lines = out
      .filter((l) => l.text && worth(l) && !stray(l))
      .map((l) => ({
        text: l.text,
        confidence: Math.round(l.conf),
        box: toSource(l.box, work, gray),
        ...(l.cells && { cells: l.cells.map((c) => ({ text: c.text, box: toSource(c.box, work, gray) })) }),
      }));
    return {
      text: compose(lines),
      lines,
      confidence: Math.round(mean(lines.map((l) => l.confidence))),
      angle: work.lay.angle,
      turn: work.turn,
      vertical: !!work.columns,
      width: gray.w,
      height: gray.h,
    };
  }
  /** 認一行：先用主要的語言，裡面的英文和數字再單獨用英文認一次（兩種一起開，短短的中文會被認成英文字母） */
  line(img) {
    const { main, latin } = this,
      r = this.strip(main, img);
    if (!latin) return r;
    const all = r.marks.flatMap((m) => (m.symbols.length ? m.symbols.map((s) => ({ ...s, conf: m.conf })) : [m]));
    const han = all.filter((s) => isHan(s.text) || /[\uac00-\ud7af]/.test(s.text)).length;
    // 幾乎都是英數、只夾一兩個中文字（教室「A101」被認成「人 A101」「全 205」）：用英文再認一次
    if (!han || (han <= 2 && han / all.length <= 0.34)) {
      const e = this.strip(latin, img),
        bare = (t) => t.replace(/\s/g, ''),
        rest = bare(all.filter((s) => !isHan(s.text)).map((s) => s.text).join(''));
      if (!han ? e.conf >= r.conf - 6 : r.conf < 75 && e.conf >= r.conf + 8) return e;
      // 英文認出來的剛好就是拿掉中文字剩下的那一串：那個中文字是多認出來的。真的有中文字的話，英文那邊不會什麼都沒看到
      if (han && e.conf >= 70 && rest.length > 1 && bare(e.text) === rest) return e;
    }
    if (!han) return r;
    const runs = [];
    let run = null;
    for (const [i, s] of all.entries()) {
      if (/^[\x21-\x7e]+$/.test(s.text) && !(run && s.x0 - all[i - 1].x1 > img.h * 1.3)) {
        if (!run) runs.push((run = { from: i, to: i }));
        else run.to = i;
      } else run = /^[\x21-\x7e]+$/.test(s.text) ? (runs.push({ from: i, to: i }), runs.at(-1)) : null;
    }
    const swap = new Map();
    for (const { from, to } of runs) {
      const part = all.slice(from, to + 1),
        text = part.map((s) => s.text).join('');
      if (!/[A-Za-z]{2}|[A-Za-z][\d@.]|\d[A-Za-z]/.test(text)) continue;
      const a = Math.max(from ? all[from - 1].x1 : 0, part[0].x0 - 5),
        b = Math.min(to < all.length - 1 ? all[to + 1].x0 : img.w, part.at(-1).x1 + 5),
        e = this.strip(latin, pad(img, a, b)),
        was = mean(part.map((s) => s.conf));
      if (e.text && e.conf >= was - 4) swap.set(from, { to, marks: e.marks.map((m) => shift(m, a - 12)) });
    }
    if (!swap.size) return r;
    // 整條幾乎認不出來（紙的邊、花紋）時，換掉其中一小段英文不會讓它變成字：照原來的低分回去，後面才丟得掉
    if (r.conf < 30 && [...swap].reduce((n, [from, w]) => n + w.to - from + 1, 0) < all.length * 0.6) return r;
    const marks = [];
    for (let i = 0; i < all.length; i++) {
      const w = swap.get(i);
      if (w) {
        marks.push(...w.marks);
        i = w.to;
      } else {
        const last = marks.at(-1),
          s = all[i],
          m = { text: s.text, x0: s.x0, x1: s.x1, conf: s.conf, symbols: [s] };
        if (last?.own && s.x0 - last.x1 < img.h * 0.3 && !isHan(s.text) && !isHan(last.text.at(-1))) {
          last.text += s.text;
          last.x1 = s.x1;
          last.symbols.push(s);
        } else marks.push(Object.assign(m, { own: true }));
      }
    }
    return { text: spell(marks, img.h), conf: mean(marks.flatMap((m) => [...m.text].map(() => m.conf))), marks };
  }
  // 挑幾行字多的先認認看，看這個方向對不對
  trust(api, lay, rows) {
    const few = [...rows]
      .sort((a, b) => b.segs.reduce((n, s) => n + s.parts.length, 0) - a.segs.reduce((n, s) => n + s.parts.length, 0))
      .slice(0, 3);
    return mean(
      few.flatMap((r) =>
        (stripOf(r, lay, this.look)?.pieces || []).slice(0, 2).map((p) => this.strip(api, p.img).conf),
      ),
    );
  }
  // 字是直的：可能是照片轉了 90 度，也可能真的是直排
  upright(api, gray, lay) {
    const cols = verticalColumns(lay),
      probe = cols.length
        ? mean(
            [...cols]
              .sort((a, b) => b.parts.length - a.parts.length)
              .slice(0, 2)
              .map((c) => this.strip(api, columnStrip(c, lay).img).conf),
          )
        : 0;
    let best = { score: probe, work: { lay, columns: cols, turn: 0 } };
    for (const t of [270, 90]) {
      const g = turn(gray, t),
        l = layout(g),
        rows = pageRows(l),
        score = rows.length ? this.trust(api, l, rows) : 0;
      if (score > best.score) best = { score, work: { lay: l, rows, turn: t } };
    }
    return best.work;
  }
  async rows(api, { lay, rows }, onStep, stopped, breathe) {
    const out = [];
    for (const [i, row] of rows.entries()) {
      await breathe?.();
      if (stopped()) throw new Stopped();
      let s = stripOf(row, lay, this.look);
      if (!s) continue;
      let cells = this.cells(s, () => stripOf(row, lay, { ...this.look, margin: ROOMY }));
      onStep(0.1 + (0.9 * (i + 1)) / rows.length, '讀字');
      if (s.mixed)
        for (const sign of [1, -1]) {
          const t = stripOf(row, lay, { ...this.look, sign });
          if (!t) continue;
          const c = this.cells(t);
          if (score(c) > score(cells) + 2) {
            s = t;
            cells = c;
          }
        } // 描邊的字幕：只看亮的、只看暗的各認一次
      if (cells.length)
        out.push({
          text: cells.map((c, k) => (k ? (c.gap > 2 ? '　' : ' ') : '') + c.text).join(''),
          conf: score(cells),
          box: s.box,
          em: s.em,
          cells: cells.length > 1 ? cells : null,
        });
    }
    return single(out);
  }
  /** again()：同一列留寬一點白邊再切一次。沒把握的那幾段用它再認一次，留比較有把握的（同一個字，邊留多少、放多大，認出來會不一樣） */
  cells(s, again) {
    let wide;
    return s.pieces
      .map((p, i) => {
        let r = this.line(p.img);
        if (again && r.conf < SURE) {
          wide ??= again() || { pieces: [] };
          const q = wide.pieces.length === s.pieces.length && wide.pieces[i],
            r2 = q && this.line(q.img);
          if (r2 && r2.conf > r.conf + 2) r = r2;
        }
        return { text: tidyLine(r.text), conf: r.conf, gap: p.gap, box: { x: p.x, y: s.box.y, w: p.w, h: s.box.h } };
      })
      .filter((c) => c.text && (s.pieces.length === 1 || worth(c)));
  }
  async columns(api, { lay, columns }, onStep, stopped, breathe) {
    const out = [];
    for (const [i, c] of columns.entries()) {
      await breathe?.();
      if (stopped()) throw new Stopped();
      const r = this.line(columnStrip(c, lay).img);
      onStep(0.1 + (0.9 * (i + 1)) / columns.length, '讀字');
      out.push({ text: tidyLine(r.text), conf: r.conf, box: { x: c.x, y: c.y, w: c.w, h: c.h }, em: c.w });
    }
    return out;
  }
}
// 韓文的空格有意義，但核心常把一個詞拆開：貼得很近的接回去
const KO = /[\uac00-\ud7af]/,
  spell = (marks, h) =>
    marks
      .map(
        (m, i) =>
          (i && !(KO.test(m.text) && KO.test(marks[i - 1].text) && m.x0 - marks[i - 1].x1 < h * 0.17) ? ' ' : '') +
          m.text,
      )
      .join('');
const shift = (m, d) => ({
  ...m,
  x0: m.x0 + d,
  x1: m.x1 + d,
  symbols: (m.symbols || []).map((s) => ({ ...s, x0: s.x0 + d, x1: s.x1 + d })),
});
// 切一段出來，左右各留 12 點白邊
function pad(img, a, b) {
  a = Math.max(0, Math.floor(a));
  b = Math.min(img.w, Math.ceil(b));
  const out = blank(b - a + 24, img.h, 255);
  for (let y = 0; y < img.h; y++) out.data.set(img.data.subarray(y * img.w + a, y * img.w + b), y * out.w + 12);
  return out;
}
// 直排的欄：把座標對調再連行，從右讀到左
function verticalColumns(lay) {
  const f = (b) => ({ x: b.y, y: b.x, w: b.h, h: b.w, n: b.n, e: b.e });
  return rowsOf(lay.list.map(f))
    .filter((r) => r.parts.length > 2 && r.h > lay.unit * 0.5)
    .map((r) => ({ x: r.y, y: r.x, w: r.h, h: r.w, parts: r.parts.map(f) }))
    .sort((a, b) => b.x - a.x || a.y - b.y);
}
// 同一塊字被找到兩次（紙角的碎片帶到旁邊那一行）：留比較有把握的。
// 一塊蓋住好幾行的，不是那幾行又認了一次，是紙的邊、外框被拉成的一大條：丟掉大的，不能讓它把底下真的字擠掉
const area = (b) => b.w * b.h,
  wordsIn = (t) => [...t].filter((c) => isHan(c) || /[A-Za-z0-9\uac00-\ud7af]/.test(c)).length;
function single(list) {
  const hit = (a, b) => b !== a && share(a.box, b.box) > 0.45,
    cover = new Set(list.filter((a) => list.filter((b) => hit(a, b) && area(b.box) < area(a.box)).length > 1)),
    rest = list.filter((a) => !cover.has(a));
  const beats = (b, a) => {
    const ka = area(a.box),
      kb = area(b.box),
      na = wordsIn(a.text),
      nb = wordsIn(b.text);
    if (Math.max(ka, kb) > Math.min(ka, kb) * 3 && na !== nb) return nb > na; // 大小差很多就不是同一行認兩次：字多的才是真的
    return b.conf > a.conf || (b.conf === a.conf && rest.indexOf(b) < rest.indexOf(a));
  };
  return rest.filter((a) => !rest.some((b) => hit(a, b) && beats(b, a)));
}
const share = (a, b) =>
  (Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))) /
  Math.max(1, Math.min(a.w * a.h, b.w * b.h));
const score = (cells) => {
  let n = 0,
    sum = 0;
  for (const c of cells) {
    const k = [...c.text].length;
    n += k;
    sum += k * c.conf;
  }
  return n ? sum / n : 0;
};
// 沒把握又不像字的丟掉：圖示、花紋、紙的邊緣常被認成幾個符號
function worth({ text, conf }) {
  const t = text.replace(/\s/g, ''),
    n = [...t].length,
    word = [...t].filter((c) => isHan(c) || /[A-Za-z0-9\uac00-\ud7af]/.test(c)).length;
  if (!word) return n === 1 && conf > 80;
  if (n > 4 && (t.match(/[一—–\-_.・'‘’`~=|人二]/g) || []).length > n * 0.6) return false;
  if (conf < 38) return false;
  if (n <= 2 && conf < 62) return false;
  return word / n > 0.45 || conf > 75;
}
// 位置換算回原圖（轉正、放大、轉向都倒回去）
function toSource(b, { lay, turn: t }, gray) {
  const { src, angle, k } = lay,
    r = (angle * Math.PI) / 180,
    s = Math.sin(r),
    c = Math.cos(r),
    W0 = (t % 180 ? gray.h : gray.w) * k,
    H0 = (t % 180 ? gray.w : gray.h) * k,
    pts = [
      [b.x, b.y],
      [b.x + b.w, b.y],
      [b.x, b.y + b.h],
      [b.x + b.w, b.y + b.h],
    ].map(([x, y]) => {
      const dx = x - src.w / 2,
        dy = y - src.h / 2;
      let u = (dx * c - dy * s + W0 / 2) / k,
        v = (dx * s + dy * c + H0 / 2) / k;
      if (t === 90) [u, v] = [v, gray.h - u];
      else if (t === 180) [u, v] = [gray.w - u, gray.h - v];
      else if (t === 270) [u, v] = [gray.w - v, u];
      return [u, v];
    });
  const xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]),
    x = Math.max(0, Math.min(...xs)),
    y = Math.max(0, Math.min(...ys));
  return {
    x: Math.round(x),
    y: Math.round(y),
    w: Math.round(Math.min(gray.w, Math.max(...xs)) - x),
    h: Math.round(Math.min(gray.h, Math.max(...ys)) - y),
  };
}
export const compose = (lines) =>
  lines
    .map((l) => l.text)
    .join('\n')
    .trim();
