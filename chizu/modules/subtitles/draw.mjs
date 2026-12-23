// 畫字幕。播放時的預覽、燒進影片、圖片字幕都用這一份，所以看到的就是做出來的。
// 大小和位置都用「畫面高度的百分之幾」記，換到別的解析度比例一樣。
export const STYLE = {
  font: 'sans',
  bold: true,
  size: 5.4,
  color: '#FFFFFF',
  edge: '#000000',
  outline: 1.6,
  back: 'none',
  backColor: '#000000',
  backAlpha: 0.6,
  place: 'bottom',
  margin: 5,
  first: 'text',
  trSize: 0.8,
  trColor: '#FFFFFF'
};
export const PRESETS = [
  { id: 'plain', name: '白字黑邊', style: {} },
  { id: 'box', name: '黑底白字', style: { back: 'box', outline: 0, backAlpha: 0.62 } },
  { id: 'warm', name: '黃字黑邊', style: { color: '#FFE27A', trColor: '#FFFFFF' } },
  {
    id: 'light',
    name: '白底黑字',
    style: { back: 'box', backColor: '#FFFFFF', backAlpha: 0.88, color: '#2E2822', trColor: '#6A5F54', outline: 0, font: 'round' }
  },
  { id: 'film', name: '電影細體', style: { font: 'serif', bold: false, size: 4.8, outline: 1.2, margin: 4 } },
  { id: 'big', name: '短影音大字', style: { font: 'round', size: 8.2, outline: 3.4, margin: 16 } }
];
export const FONTS = [
  { v: 'sans', label: '黑體', css: "'Noto Sans TC','PingFang TC','Microsoft JhengHei',sans-serif" },
  { v: 'round', label: '圓體', css: "'Huninn','Yuanti TC','PingFang TC','Noto Sans TC',sans-serif" },
  { v: 'serif', label: '宋體', css: "'Songti TC','Noto Serif TC','Noto Serif CJK TC','PMingLiU',serif" },
  { v: 'kai', label: '楷體', css: "'Iansui','Kaiti TC','BiauKai','DFKai-SB',serif" }
];
export const fontOf = (s, px) => `${s.bold ? 700 : 400} ${px}px ${(FONTS.find((f) => f.v === s.font) || FONTS[0]).css}`;
/** 網頁字型要先載入，不然第一格會畫成別的字 */
export const readyFont = async (style, text = '字') => {
  try {
    await document.fonts?.load(fontOf({ ...STYLE, ...style }, 40), text.slice(0, 400));
  } catch {
    /* 用系統字 */
  }
};

const CJK = /[\u2e80-\u9fff\uac00-\ud7af\u3000-\u30ff\uff00-\uffef]/;
/** 太寬就換行：中日韓一個字一個字、英文一個詞一個詞；標點不放在行首 */
export function wrap(g, text, max) {
  const out = [];
  for (const line of String(text || '').split('\n')) {
    if (g.measureText(line).width <= max) {
      if (line.trim()) out.push(line.trim());
      continue;
    }
    let cur = '';
    for (const w of line.match(
      /[\u2e80-\u9fff\uac00-\ud7af\u3000-\u30ff\uff00-\uffef]|[^\s\u2e80-\u9fff\uac00-\ud7af\u3000-\u30ff\uff00-\uffef]+|\s+/g
    ) || []) {
      if (cur && g.measureText(cur + w).width > max && !/^[，。！？；：、」』）,.!?;:)]/.test(w)) {
        out.push(cur.trim());
        cur = CJK.test(w) || w.trim() ? w : '';
      } else cur += w;
    }
    if (cur.trim()) out.push(cur.trim());
  }
  return out;
}
const rgba = (hex, a) => {
  const h = /^#?([0-9a-f]{6})/i.exec(hex || '')?.[1] || '000000';
  return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},${a})`;
};

/** 這一刻要出現的那幾條（可能同時有兩條） */
export function activeAt(items, t) {
  const out = [];
  let a = 0,
    b = items.length - 1,
    hit = -1;
  while (a <= b) {
    const m = (a + b) >> 1;
    if (items[m].t <= t) {
      hit = m;
      a = m + 1;
    } else b = m - 1;
  }
  for (let i = hit; i >= 0 && i > hit - 6; i--) if (items[i].end > t) out.unshift(items[i]);
  return out;
}

/** 把一條字幕畫上去 → 用掉的高度。show：'both'｜'text'｜'tr' */
export function drawCue(g, x, w, h, style, { show = 'both', lift = 0 } = {}) {
  const s = { ...STYLE, ...style },
    rows = [],
    add = (text, k, color) => {
      if (!text?.trim()) return;
      const px = (s.size * h * k) / 100;
      g.font = fontOf(s, px);
      for (const l of wrap(g, text, w * 0.9)) rows.push({ l, px, color, w: g.measureText(l).width });
    },
    a = () => show !== 'tr' && add(x.text, 1, s.color),
    b = () => (show !== 'text' || !x.text) && add(x.tr, show === 'tr' ? 1 : s.trSize, show === 'tr' ? s.color : s.trColor);
  if (s.first === 'tr') {
    b();
    a();
  } else {
    a();
    b();
  }
  if (show === 'tr' && !rows.length) add(x.text, 1, s.color);
  if (!rows.length) return 0;
  const gap = 1.34,
    all = rows.reduce((n, r) => n + r.px * gap, 0),
    edge = (s.margin * h) / 100,
    top = s.place === 'top' ? edge + lift : s.place === 'middle' ? (h - all) / 2 + lift : h - edge - all - lift;
  let y = top;
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  if (s.back !== 'none') {
    const pad = rows[0].px * 0.42,
      bw = Math.min(w, Math.max(...rows.map((r) => r.w)) + pad * 2),
      r = rows[0].px * 0.22;
    g.fillStyle = rgba(s.backColor, s.backAlpha);
    g.beginPath();
    const by = top - pad * 0.35,
      bh = all + pad * 0.7;
    if (s.back === 'bar') g.rect(0, by, w, bh);
    else if (g.roundRect) g.roundRect((w - bw) / 2, by, bw, bh, r);
    else g.rect((w - bw) / 2, by, bw, bh);
    g.fill();
  }
  for (const r of rows) {
    const cy = y + (r.px * gap) / 2;
    g.font = fontOf(s, r.px);
    if (s.outline > 0 && s.back === 'none') {
      g.strokeStyle = s.edge;
      g.lineWidth = ((s.outline * h) / 1080) * 3.2 * (r.px / ((s.size * h) / 100));
      g.strokeText(r.l, w / 2, cy);
    }
    g.fillStyle = r.color;
    g.fillText(r.l, w / 2, cy);
    y += r.px * gap;
  }
  g.restore();
  return all;
}
export function drawAt(g, items, t, w, h, style, opts) {
  let lift = 0;
  for (const x of activeAt(items, t).reverse()) lift += drawCue(g, x, w, h, style, { ...opts, lift });
}
