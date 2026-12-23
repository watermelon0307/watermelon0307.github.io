// 圖表、心智圖、流程圖、手寫、3D 離開芝芝就沒有程式可以畫：匯出前先畫成圖。
//   await drawAll(blocks) → Map(區塊編號 → { html, src })　　　　　　　　　　　　網頁用，向量圖，放大不糊；{ print: true } 會縮到一頁放得下
//   await drawAll(blocks, { as: 'png' }) → Map(區塊編號 → { bytes, mime, width, alt })　Word 用，兩倍大；width 是放在紙上的寬度（像素）
//   wide　紙有多寬（預設 A4 的 600）；math: true　公式全部畫成圖（分享的圖片用，那裡沒有自己的公式）
// 一律用白紙和白天的顏色：檔案常常要印，也不知道對方是不是深色模式。空的、畫不出來的不放進來，由呼叫的人改用文字。
// 公式只畫 Word 和網頁自己排不出來的寫法。
import { html, render } from '../../core/lib.mjs';
import { blobs } from '../../core/blobs.mjs';
import { escapeHtml } from '../../fmt/chars.mjs';

const WIDE = 600, TALL = 880, SCALE = 2;                                            // A4 扣掉留白，大約 600 像素寬、900 高
const short = (s, n = 280) => { const t = String(s || '').trim().replace(/\s*\n\s*/g, '、').replace(/[ \t]+/g, ' '); return t.length > n ? t.slice(0, n) + '…' : t; };
const sizeOf = (svg) => { const [, w, h] = /<svg[^>]*?\swidth="([\d.]+)"[^>]*?\sheight="([\d.]+)"/.exec(svg) || [0, WIDE, WIDE * 0.6]; return { w: +w, h: +h }; };
// 放進一頁要縮多少。兩種排法挑縮得少的，字才不會太小
const fit = (p, wide) => Math.min(1, wide / p.w, TALL / p.h);
const clearer = (a, b, wide) => (fit(b, wide) > fit(a, wide) * 1.1 ? b : a);

// 每一種怎麼畫：回傳 { svg 或 blob, w, h, alt }，沒有東西可以畫就回 null。at = { host 看不見的白紙, wide 有多寬, png 要不要點陣圖 }
const DRAW = {
  async chart(b, { host, wide, png }) {
    const [{ hasNumbers, readData }, C] = await Promise.all([import('../../editor/blocks/chart-data.mjs'), import('../../charts/index.mjs')]); if (!hasNumbers(b.data)) return null;
    const type = b.chartType || 'bar', name = C.CHART_TYPES.find((t) => t.type === type)?.name || '圖表', { cols, rows } = readData(b.data), look = { background: '#ffffff', padding: 6 }, say = (v) => (v !== '' && Number.isFinite(+v) ? +(+v).toFixed(4) : v);
    host.style.width = wide - 12 + 'px'; render(html`<${C.Chart} type=${type} data=${b.data} title=${b.title || undefined} unit=${b.unit || undefined} label=${b.title || name} tone="light" animate=${false} table=${false} />`, host); await settled(host);
    const svg = await C.chartToSVG(host, { ...look, fonts: false }), alt = `${name}${b.title ? `「${b.title}」` : ''}：${short([cols.slice(1).join('、'), ...rows.map((r) => r.map(say).join(' '))].filter(Boolean).join('\n'))}`;
    return { ...(png ? { blob: await C.chartToPNG(host, { ...look, scale: SCALE }) } : { svg }), ...sizeOf(svg), alt };
  },
  async mindmap(b, { host, wide }) {
    if (!b.content?.trim()) return null; const { mindToSvg } = await import('../../graph/mind.mjs'), look = { look: b.look || 'soft', tones: b.tones || 'branch', spacing: b.spacing || 1, textScale: b.textScale || 1 }, want = b.structure || 'both';
    const draw = async (structure) => { const svg = await mindToSvg(b.content, { el: host, background: false, structure, ...look }); return { svg, ...sizeOf(svg) }; };
    let pic = await draw(want); if (want === 'both' && fit(pic, wide) < 0.75) pic = clearer(pic, await draw('right'), wide);                  // 左右攤開太寬，改成只往右長
    return { ...pic, alt: `心智圖：${short(b.content.replace(/^\s*[-*+]\s+/gm, ''))}` };
  },
  async diagram(b, { host, wide }) {
    const [{ readDiagram, isBlank, sayDiagram }, { drawDiagram, solidSvg }] = await Promise.all([import('../../editor/blocks/diagram-read.mjs'), import('../../editor/blocks/diagram-draw.mjs')]), m = readDiagram(b.content); if (isBlank(m)) return null;
    let pic = drawDiagram(m); if (fit(pic, wide) < 1) pic = clearer(pic, drawDiagram(m, { narrow: true }), wide);
    return { svg: solidSvg(pic.svg, host), w: pic.w, h: pic.h, alt: `${{ sequence: '時序圖', class: '類別圖' }[m.kind] || '流程圖'}：${short(sayDiagram(m))}` };
  },
  async ink(b, { wide, png }) {
    if (!b.strokes?.length) return null; const [I, { rowsOf }, { isText }] = await Promise.all([import('../ink/export.mjs'), import('../ink/engine/paper.mjs'), import('../ink/engine/strokes.mjs')]), page = { ...b, h: b.h || 240 }, typed = b.strokes.filter(isText).map((s) => s.text).join('、');
    return { ...(png ? { blob: await I.toImage(page, { width: WIDE * SCALE, tone: 'white' }) } : { svg: await I.toSVG(page, { tone: 'white' }) }), w: wide, h: (wide * rowsOf(page)) / 1000, alt: typed ? `手寫：${short(typed)}` : `手寫，${b.strokes.length} 筆` };
  },
  async model3d(b, { wide, png }) {
    const blob = (b.poster && (await blobs.blob(b.poster).catch(() => null))) || (await shoot(b)); if (!blob) return null;
    const flat = await onWhite(blob), w = Math.min(wide, flat.w, Math.max(400, flat.w / SCALE)); return { blob: png ? flat.blob : blob, w, h: (w * flat.h) / flat.w, alt: `3D 模型${b.name ? '：' + b.name : ''}` };
  },
  async math(b, { host, math }) {
    const { parseTex } = await import('../../fmt/tex.mjs'); if (!b.content?.trim() || (!math && !parseTex(b.content).errors.length)) return null;
    const { loadKatex, renderTex } = await import('../../editor/blocks/math.mjs'), made = renderTex(await loadKatex(), b.content).html; if (!made) return null;
    host.style.width = 'max-content'; host.innerHTML = `<div style="padding:6px 10px;font-size:15px">${made}</div>`; await beat(); await document.fonts?.ready; await beat();
    return { ...(await paintFormula(host.firstChild, SCALE)), alt: `公式：${short(b.content)}` };
  }
};

// 分欄裡面比較窄：照那一欄的寬度畫，字才不會跟著縮小
function wanted(blocks, wide, out = []) {
  for (const b of blocks || []) {
    if (DRAW[b.type] && b.id) out.push([b, wide]);
    const cols = b.type === 'columns' ? b.cols || [] : [], sum = cols.reduce((n, c) => n + (+c.w || 50), 0); for (const c of cols) wanted(c.blocks, Math.max(200, (wide * (+c.w || 50)) / sum - 14), out);
  }
  return out;
}
export async function drawAll(blocks, { as = 'svg', print = false, wide: paper = WIDE, math = false } = {}) {
  const out = new Map(), list = wanted(blocks, paper), png = as === 'png'; if (!list.length) return out;
  const host = stage(); await document.fonts?.ready;
  try {
    for (const [b, wide] of list) {
      try { const pic = await DRAW[b.type](b, { host, wide, png, math }); if (pic) out.set(b.id, png ? await forWord(pic) : await forWeb(pic, print ? fit(pic, wide) : 1)); } catch (e) { console.warn('這一塊畫不出來，改用文字', b.type, e); }
      render(null, host); host.textContent = '';
    }
  } finally { host.remove(); }
  return out;
}
async function forWeb({ svg, blob, w, h, alt }, k) {
  const src = await dataUrl(blob || new Blob([svg], { type: 'image/svg+xml' }));
  return { src, html: `<img src="${src}" alt="${escapeHtml(alt)}" width="${Math.round(w * k)}" height="${Math.round(h * k)}" style="max-width:100%;height:auto;background:#fff">` };
}
async function forWord({ svg, blob, w, h, alt }) {
  if (svg) { const { svgToPng } = await import('../../editor/blocks/diagram-draw.mjs'); blob = await svgToPng(svg, w, h, { scale: Math.min(SCALE, Math.sqrt(16e6 / (w * h))), bg: '#ffffff' }); }      // iPhone 的畫布最多大約 1,600 萬像素
  return { bytes: new Uint8Array(await blob.arrayBuffer()), mime: 'image/png', width: Math.round(w), alt };
}

// ---------- 小工具 ----------
export const dataUrl = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('附件讀不出來')); r.readAsDataURL(blob); });
const pngOf = (canvas) => new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('圖太大，這台裝置存不下來'))), 'image/png'));
function sheetOf(w, h) { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = Math.ceil(w); c.height = Math.ceil(h); g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height); return [c, g]; }
// 畫圖要讀目前主題的顏色：放一塊看不見的白紙，固定用白天那一套
function stage() {
  const el = document.createElement('div'); el.setAttribute('aria-hidden', 'true'); el.inert = true; el.dataset.mode = 'light'; el.dataset.theme = document.documentElement.dataset.theme || '';
  el.style.cssText = 'position:fixed;left:-20000px;top:0;background:#fff;--bg:#fff;--surface:#fff;--chart-surface:#fff;--card:#fff;color:var(--ink);font-family:var(--f-ui);font-size:15px;line-height:1.6';
  document.body.append(el); return el;
}
// 圖表要量兩次才知道自己多大；分頁在背景時 requestAnimationFrame 不會動，所以也用計時器頂著
const beat = () => new Promise((ok) => { const t = setTimeout(ok, 120); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); ok(); })); });
async function settled(el) { for (let i = 0, h = -1; i < 12; i++) { await beat(); const now = el.scrollHeight; if (now === h && i > 1) return; h = now; } }
async function onWhite(blob) {
  const url = URL.createObjectURL(blob), img = new Image(); img.src = url;
  try { await img.decode(); const w = img.naturalWidth, h = img.naturalHeight, [c, g] = sheetOf(w, h); g.drawImage(img, 0, 0); return { blob: await pngOf(c), w, h }; } finally { URL.revokeObjectURL(url); }
}
// 預覽圖要在筆記裡打開過才有；從別處匯進來、還沒看過的現在拍一張
async function shoot(b) {
  const file = b.blobId && (await blobs.blob(b.blobId).catch(() => null)); if (!file) return null;
  const { show3d } = await import('../../editor/blocks/model3d-view.mjs'), view = await show3d(document.createElement('canvas'), await file.arrayBuffer(), b.ext || /\.(\w+)$/.exec(b.name || '')?.[1]?.toLowerCase() || 'glb');
  const k = SCALE / Math.min(devicePixelRatio || 1, SCALE);                           // 一般螢幕只有一倍，畫大一點補回來
  try { view.resize(WIDE * k, Math.round(((b.h || 320) * WIDE * k) / 720)); view.zoom(1.15); return await view.shot(); } finally { view.stop(); }
}

// 排好的公式照位置畫到畫布：線、根號、字。（整塊網頁轉成圖在 Safari 會被擋，所以一樣一樣畫）
async function paintFormula(box, k) {
  const at = box.getBoundingClientRect(), [c, g] = sheetOf(at.width * k, at.height * k), shown = box.querySelector('.katex-html'), range = document.createRange(), mark = document.createElement('span'), texts = [];
  g.scale(k, k); g.translate(-at.left, -at.top);
  for (const el of shown.querySelectorAll('*')) {
    const cs = getComputedStyle(el), r = el.getBoundingClientRect(); if (cs.visibility === 'hidden' || cs.color === 'rgba(0, 0, 0, 0)') continue;
    if (el instanceof SVGSVGElement) paintPaths(g, el, el.parentElement.getBoundingClientRect(), r, cs.color);
    if (el instanceof SVGElement) continue;
    for (const [side, x, y, w, h] of [['Top', r.left, r.top, r.width, 0], ['Bottom', r.left, r.bottom, r.width, -1], ['Left', r.left, r.top, 0, r.height], ['Right', r.right, r.top, -1, r.height]]) {
      const t = cs[`border${side}Style`] === 'none' ? 0 : parseFloat(cs[`border${side}Width`]); if (!t) continue;
      g.fillStyle = cs[`border${side}Color`]; if (side === 'Top' || side === 'Bottom') g.fillRect(x, y + h * t, w, t); else g.fillRect(x + w * t, y, t, h);
    }
    for (const n of el.childNodes) if (n.nodeType === 3 && n.data.replace(/\u200b/g, '').trim()) texts.push([n, cs]);
  }
  mark.style.cssText = 'display:inline-block;width:0;height:0';                       // 空的行內方塊底邊就是基線，每個瀏覽器都量得到
  for (const [n, cs] of texts) { n.before(mark); const y = mark.getBoundingClientRect().bottom; range.selectNodeContents(n); g.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; g.fillStyle = cs.color; g.fillText(n.data, range.getBoundingClientRect().left, y); mark.remove(); }
  return { blob: await pngOf(c), w: at.width, h: at.height };
}
function paintPaths(g, svg, frame, r, color) {
  const [, , w, h] = (svg.getAttribute('viewBox') || `0 0 ${r.width} ${r.height}`).split(/[\s,]+/).map(Number), how = svg.getAttribute('preserveAspectRatio') || 'xMidYMid', kx = r.width / w, ky = r.height / h, k = /slice/.test(how) ? Math.max(kx, ky) : Math.min(kx, ky), none = /none/.test(how);
  g.save(); g.beginPath(); g.rect(frame.left - 1, frame.top - 1, frame.width + 2, frame.height + 2); g.clip();
  g.translate(r.left + (none || /xMin/.test(how) ? 0 : (r.width - w * k) * (/xMax/.test(how) ? 1 : 0.5)), r.top + (none || /YMin/.test(how) ? 0 : (r.height - h * k) / 2)); g.scale(none ? kx : k, none ? ky : k); g.fillStyle = color;
  for (const p of svg.querySelectorAll('path')) g.fill(new Path2D(p.getAttribute('d')));
  g.restore();
}
