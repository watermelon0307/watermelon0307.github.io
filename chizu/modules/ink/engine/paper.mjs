// 紙：紙上印的線、點、小字（純函式）。畫面、縮圖、SVG、PDF 都從這裡拿同一份，看起來才會一樣。
// 高度沿用筆記區塊的寫法：h＝紙寬 720 時的像素高；程式裡一律換成 1000 單位寬的「列」。
export const PAPERS = [['line', '橫線'], ['', '空白'], ['grid', '方格'], ['dot', '點陣'], ['cornell', '康乃爾'], ['staff', '五線譜'], ['plan', '計畫']];
export const TONES = [['auto', '跟著外觀'], ['white', '白紙'], ['cream', '米色'], ['dark', '深色']];
export const PAGE_H = 1018, LAND_H = 509, MAX_H = 8000;
export const rowsOf = (page) => Math.max(40, (page?.h || PAGE_H) / 0.72);
export const hOf = (rows) => Math.round(rows * 0.72 * 10) / 10;
export const paperName = (p) => (PAPERS.find((x) => x[0] === (p || '')) || PAPERS[1])[1];

const GAP = 46, CELL = 40, known = new Map();
/** → { lines: [[x1, y1, x2, y2, 深一點?]], dots: 間隔 | 0, words: [{ x, y, size, text }], boxes: [[x, y, 邊長]] } */
export function marksOf(type, rows) {
  const key = `${type || ''} ${Math.round(rows)}`; if (known.has(key)) return known.get(key);
  const m = { lines: [], dots: 0, words: [], boxes: [] }; MAKE[type]?.(m, rows);
  if (known.size > 60) known.clear();
  known.set(key, m); return m;
}
const across = (m, y, x1 = 0, x2 = 1000, strong = false) => m.lines.push([x1, y, x2, y, strong]);
const down = (m, x, y1, y2, strong = false) => m.lines.push([x, y1, x, y2, strong]);
const word = (m, text, x, y, size = 17) => m.words.push({ text, x, y, size });
const MAKE = {
  line(m, H) { for (let y = GAP; y < H - 4; y += GAP) across(m, y); },
  grid(m, H) { for (let y = CELL; y < H - 2; y += CELL) across(m, y); for (let x = CELL; x < 1000; x += CELL) down(m, x, 0, H); },
  dot(m) { m.dots = CELL; },
  // 康乃爾：左邊寫線索，右邊寫筆記，下面用自己的話總結
  cornell(m, H) {
    const top = 138, foot = Math.max(top + GAP * 4, H - 230);
    word(m, '主題', 36, 42); word(m, '日期', 760, 42); word(m, '線索', 36, top + 30); word(m, '筆記', 306, top + 30); word(m, '總結', 36, foot + 32);
    for (let y = top + GAP * 2; y < foot - 6; y += GAP) across(m, y, 276, 1000);
    across(m, top, 0, 1000, true); across(m, foot, 0, 1000, true); down(m, 276, top, foot, true);
  },
  staff(m, H) { for (let y = 110; y + 64 < H - 20; y += 164) { for (let i = 0; i < 5; i++) across(m, y + i * 16, 50, 950, true); down(m, 50, y, y + 64, true); down(m, 950, y, y + 64, true); } },
  // 一天的計畫：左邊是時間，右邊是要做的事
  plan(m, H) {
    word(m, '日期', 50, 56); across(m, 78, 50, 950, true);
    const top = 124, bottom = H - 50, n = Math.max(6, Math.min(16, Math.floor((bottom - top) / 62))), step = (bottom - top) / n;
    for (let i = 0; i <= n; i++) { across(m, top + i * step, 112, 480); if (i < n) word(m, String(7 + i).padStart(2, '0'), 64, top + i * step + 8, 19); }
    const list = (title, y, count) => { word(m, title, 530, y); for (let i = 0; i < count; i++) { const at = y + 54 + i * 54; m.boxes.push([530, at - 26, 22]); across(m, at + 8, 568, 950); } return y + 54 * count + 78; };
    let y = list('最重要的三件事', 132, 3); y = list('其他要做的', y, Math.max(0, Math.min(8, Math.floor((H * 0.68 - y) / 54))));
    word(m, '記一下', 530, y); for (let at = y + GAP; at < bottom; at += GAP) across(m, at, 530, 950);
  }
};

/** 把紙畫上去。k 一單位幾個裝置像素；ox、oy 畫布左上角在紙上的位置（裝置像素）；region 只畫這一塊（單位） */
export function paintPaper(ctx, type, rows, { k, ox = 0, oy = 0, region, look, thick = 1 }) {
  if (!type || !MAKE[type]) return;
  const m = marksOf(type, rows), r = region || { x: 0, y: 0, w: 1000, h: rows }, X = (v) => Math.round(v * k - ox), Y = (v) => Math.round(v * k - oy);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  for (const strong of [false, true]) {
    ctx.fillStyle = strong ? look.lineStrong : look.line;
    for (const [x1, y1, x2, y2, s] of m.lines) {
      if (!!s !== strong || x2 < r.x || x1 > r.x + r.w || y2 < r.y - 2 || y1 > r.y + r.h + 2) continue;
      if (y1 === y2) ctx.fillRect(X(x1), Y(y1), X(x2) - X(x1), thick); else ctx.fillRect(X(x1), Y(y1), thick, Y(y2) - Y(y1));
    }
  }
  if (m.dots) {
    ctx.fillStyle = look.lineStrong; ctx.beginPath(); const rad = Math.max(0.8, 1.5 * k);
    for (let y = Math.max(m.dots, Math.floor(r.y / m.dots) * m.dots); y < Math.min(rows, r.y + r.h + 4); y += m.dots) for (let x = Math.max(m.dots, Math.floor(r.x / m.dots) * m.dots); x < Math.min(1000, r.x + r.w + 4); x += m.dots) { ctx.moveTo(x * k - ox + rad, y * k - oy); ctx.arc(x * k - ox, y * k - oy, rad, 0, 7); }
    ctx.fill();
  }
  ctx.strokeStyle = look.lineStrong; ctx.lineWidth = thick * 1.3;
  for (const [x, y, s] of m.boxes) if (y + s > r.y && y < r.y + r.h) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x * k - ox, y * k - oy, s * k, s * k, 4 * k) : ctx.rect(x * k - ox, y * k - oy, s * k, s * k); ctx.stroke(); }
  ctx.fillStyle = look.words; ctx.textBaseline = 'alphabetic';
  for (const w of m.words) if (w.y > r.y - 30 && w.y - 30 < r.y + r.h) { ctx.font = `500 ${w.size * k}px ${look.font}`; ctx.fillText(w.text, w.x * k - ox, w.y * k - oy); }
}
