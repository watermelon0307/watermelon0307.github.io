// 紙張與邊界：列印（print.mjs）和 Word（docx-write.mjs）用同一份名稱與尺寸，單位都是毫米。
export const PAPERS = { A4: [210, 297], A5: [148, 210], B5: [182, 257], Letter: [215.9, 279.4] };      // 寬、高。B5 是台灣和日本用的那一種（JIS）
export const MARGINS = { narrow: [11, 11, 14, 11], normal: [18, 17, 20, 17], wide: [25, 30, 27, 30] };       // 上、右、下、左
const PAPER_MIN = 50, PAPER_MAX = 1200, MARGIN_MAX = 60;

const side = (v, d) => (Number.isFinite(+v) && +v > 0 ? Math.min(PAPER_MAX, Math.max(PAPER_MIN, +v)) : d);
/** 名稱或 [寬, 高] → [寬, 高]；看不懂就 A4 */
export const sizeOf = (paper) => (Array.isArray(paper) ? paper.slice(0, 2).map((v, i) => side(v, PAPERS.A4[i])) : PAPERS[Object.keys(PAPERS).find((k) => k.toLowerCase() === String(paper || '').toLowerCase()) || 'A4']);
/** 名稱、一個數字或 [上, 右, 下, 左] → [上, 右, 下, 左] */
export function marginOf(v) {
  const n = (x, d) => (Number.isFinite(+x) && x !== null && x !== '' ? Math.min(MARGIN_MAX, Math.max(0, +x)) : d), base = MARGINS[v] || MARGINS.normal;
  return Array.isArray(v) ? base.map((d, i) => n(v[i], d)) : Number.isFinite(v) ? base.map(() => n(v, 0)) : [...base];
}
