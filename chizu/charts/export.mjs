// 把畫面上的圖存成 SVG 或 PNG。做法是照著畫面重抄一份純 SVG：文字、色塊、線條都寫成屬性，
// 不用 foreignObject（Safari 會把畫布鎖住），字體與圖示一起包進去，拿到別的地方打開也一樣。
import { parseColor } from './color.mjs';

const NS = 'http://www.w3.org/2000/svg', SKIP = '.cht-tools, .cht-tip, .cht-sr, .cht-table, .cht-probe, [data-cht-skip], [hidden], script, style';
const STYLE = ['fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'paint-order', 'stop-color', 'stop-opacity'], TEXT = ['font-family', 'font-size', 'font-weight', 'letter-spacing'];
const PLAIN = { 'fill-opacity': '1', 'fill-rule': 'nonzero', 'stroke-opacity': '1', 'stroke-dasharray': 'none', 'stroke-linecap': 'butt', 'stroke-linejoin': 'miter', opacity: '1', 'paint-order': 'normal', 'letter-spacing': 'normal', 'stop-opacity': '1' };
const r2 = (n) => Math.round(n * 100) / 100;
// 瀏覽器畫字和色塊時會對齊到螢幕像素，SVG 不會；照同樣的規則先對齊，存出來才會跟畫面一樣、邊緣也清楚
const snap = (v) => { const k = globalThis.devicePixelRatio || 1; return Math.ceil(v * k - 0.5) / k; };
// 等寬數字沒有對應的 SVG 屬性，只能寫在 style 裡；漏掉的話數字會變窄、位置對不上
const digits = (cs) => (cs.fontVariantNumeric && cs.fontVariantNumeric !== 'normal' ? `font-variant-numeric:${cs.fontVariantNumeric}` : null);
const make = (tag, attrs = {}, text) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v != null && v !== '') el.setAttribute(k, v); if (text != null) el.textContent = text; return el; };

/* ---- 圖示：把雪碧圖裡的那一個抄進來 ---- */

const sprites = new Map();
async function symbolOf(href) {
  const [file, id] = String(href).split('#');
  if (!sprites.has(file)) sprites.set(file, fetch(file).then((r) => (r.ok ? r.text() : '')).then((t) => new DOMParser().parseFromString(t, 'image/svg+xml')).catch(() => null));
  return (await sprites.get(file))?.getElementById(id) || null;
}
// 雪碧圖用 var(--x, 預設) 和 currentColor 換色，存成檔案後沒有變數可以查，要先換成真正的值
const settle = (css, cs) => css.replace(/var\((--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\))?[^()]*))?\)/g, (_, name, rest) => cs.getPropertyValue(name).trim() || rest || '').replace(/currentcolor/gi, cs.color);
const settleAll = (el, cs) => { for (const a of [...el.attributes]) if (a.name === 'style' || /currentcolor/i.test(a.value)) el.setAttribute(a.name, settle(a.value, cs)); };

/* ---- 內嵌的 SVG：把算好的樣式寫成屬性 ---- */

async function copySvg(from) {
  const cs = getComputedStyle(from), tag = from.tagName.toLowerCase();
  if (cs.display === 'none') return null;
  if (tag === 'use') {
    const symbol = await symbolOf(from.href?.baseVal || from.getAttribute('href'));
    if (!symbol) return null;
    // 線條的粗細、端點、填不填色都寫在 symbol 自己身上，要一起帶過來
    const box = make('svg', { fill: cs.fill });
    for (const a of symbol.attributes) if (a.name !== 'id') box.setAttribute(a.name, a.value);
    box.setAttribute('width', '100%'); box.setAttribute('height', '100%');
    for (const n of symbol.children) box.appendChild(document.importNode(n, true));
    [box, ...box.querySelectorAll('*')].forEach((e) => settleAll(e, cs));
    return box;
  }
  const el = from.cloneNode(false);
  for (const a of [...el.attributes]) if (/^(class|style|aria-|data-|tabindex|role|focusable)/.test(a.name)) el.removeAttribute(a.name);
  const drawn = !['svg', 'g', 'defs', 'lineargradient', 'radialgradient', 'pattern', 'clippath'].includes(tag) || tag === 'g';
  if (drawn || tag === 'stop') for (const k of STYLE) { const v = cs.getPropertyValue(k); if (/^stop/.test(k) !== (tag === 'stop') || !v || v === PLAIN[k] || (tag === 'g' && k !== 'opacity')) continue; el.setAttribute(k, v); }
  // tspan 會繼承外層的設定，所以連「正常」也要寫出來
  if (tag === 'text' || tag === 'tspan') for (const k of TEXT) { const v = cs.getPropertyValue(k); if (v && (v !== PLAIN[k] || tag === 'tspan')) el.setAttribute(k, v); }
  if (tag === 'text' && digits(cs)) el.setAttribute('style', digits(cs));
  if (from.style?.transform && cs.transform !== 'none') el.setAttribute('transform', cs.transform);
  for (const n of from.childNodes) { if (n.nodeType === 3) { if (n.data) el.appendChild(document.createTextNode(n.data)); } else if (n.nodeType === 1 && !n.matches(SKIP)) { const c = await copySvg(n); if (c) el.appendChild(c); } }
  return el;
}

/* ---- 一般的 HTML：文字一行一行、底色一塊一塊 ---- */

let pen;
function baseline(cs, rect) {
  pen ||= document.createElement('canvas').getContext('2d');
  pen.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  // 瀏覽器排版時把上緣和下緣各自取整數，這裡照做，字才不會差半個像素
  const m = pen.measureText('字g'), up = Math.round(m.fontBoundingBoxAscent), down = Math.round(m.fontBoundingBoxDescent), size = parseFloat(cs.fontSize);
  // Firefox 115 量不到字體的上下緣，用一般中文字體的比例估
  return up ? rect.top + (rect.height - (up + down)) / 2 + up : rect.top + rect.height / 2 + size * 0.35;
}
const tidyText = (t) => t.replace(/[ \t\n\r\f]+/g, ' ');   // 全形空白是排版的一部分，不能收掉
// 換行的文字要拆成一行一個 <text>：照每個字的高度分組
function linesOf(node) {
  const range = document.createRange(), text = node.data, from = text.length - text.trimStart().length, to = text.trimEnd().length, out = [];
  range.setStart(node, from); range.setEnd(node, to);
  if (range.getClientRects().length <= 1) { const rect = range.getBoundingClientRect(); return rect.width ? [{ text: tidyText(text.slice(from, to)), rect }] : []; }
  let i = from;
  for (const ch of Array.from(text.slice(from, to))) {
    range.setStart(node, i); range.setEnd(node, i + ch.length); i += ch.length;
    const b = range.getClientRects()[0], last = out[out.length - 1], same = b && last && Math.abs(last.rect.top - b.top) < b.height / 2;
    if (!b || !b.width || (!same && !ch.trim())) continue;
    if (same) { last.text += ch; last.rect = { left: last.rect.left, top: last.rect.top, height: last.rect.height, width: b.right - last.rect.left }; } else out.push({ text: ch, rect: { left: b.left, top: b.top, height: b.height, width: b.width } });
  }
  return out.map((l) => ({ ...l, text: tidyText(l.text).trimEnd() }));
}

async function copyHtml(node, out, at) {
  if (node.nodeType === 3) {
    if (!node.data.trim()) return;
    const cs = getComputedStyle(node.parentElement);
    for (const l of linesOf(node)) {
      const line = cs.textDecorationLine;
      out.appendChild(make('text', { x: r2(at.x(l.rect.left)), y: r2(at.y(snap(baseline(cs, l.rect)))), fill: cs.color, 'font-family': cs.fontFamily, 'font-size': cs.fontSize, 'font-weight': cs.fontWeight, 'letter-spacing': cs.letterSpacing === 'normal' ? null : cs.letterSpacing, style: digits(cs), 'text-decoration': line && line !== 'none' ? line : null }, l.text));
    }
    return;
  }
  if (node.nodeType !== 1 || node.matches(SKIP)) return;
  const cs = getComputedStyle(node), b = node.getBoundingClientRect();
  if (cs.display === 'none' || cs.opacity === '0') return;
  if (node instanceof SVGSVGElement) {
    const el = await copySvg(node);
    if (!el || !b.width) return;
    ['x', 'y', 'width', 'height'].forEach((k) => el.setAttribute(k, r2(k === 'x' ? at.x(snap(b.left)) : k === 'y' ? at.y(snap(b.top)) : (k === 'width' ? b.width : b.height) / at.k)));
    el.setAttribute('overflow', 'visible');
    out.appendChild(el);
    return;
  }
  if (node.tagName === 'CANVAS') { out.appendChild(make('image', { x: r2(at.x(b.left)), y: r2(at.y(b.top)), width: r2(b.width / at.k), height: r2(b.height / at.k), href: node.toDataURL('image/png') })); return; }
  const fill = parseColor(cs.backgroundColor);
  if (fill && fill[3] > 0 && b.width && b.height && node !== at.root) out.appendChild(make('rect', { x: r2(at.x(snap(b.left))), y: r2(at.y(snap(b.top))), width: r2((snap(b.right) - snap(b.left)) / at.k), height: r2((snap(b.bottom) - snap(b.top)) / at.k), rx: r2(Math.min(parseFloat(cs.borderTopLeftRadius) || 0, b.width / at.k / 2, b.height / at.k / 2)), fill: cs.backgroundColor }));
  for (const n of node.childNodes) await copyHtml(n, out, at);
}

/* ---- 字體：只包有用到的字 ---- */

const files = new Map();
const asData = (url) => { if (!files.has(url)) files.set(url, fetch(url).then((r) => (r.ok ? r.blob() : null)).then((b) => b && new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = () => ok(null); f.readAsDataURL(b); })).catch(() => null)); return files.get(url); };
const parseRange = (text) => (text || '').split(',').map((s) => s.trim()).filter(Boolean).map((s) => { const m = /^U\+([0-9a-f?]+)(?:-([0-9a-f]+))?$/i.exec(s); if (!m) return [0, 0x10ffff]; return [parseInt(m[1].replace(/\?/g, '0'), 16), parseInt(m[2] || m[1].replace(/\?/g, 'f'), 16)]; });
const unquote = (s) => s.trim().replace(/^['"]|['"]$/g, '');

function faces() {
  const out = [];
  for (const sheet of document.styleSheets) {
    let rules;
    try { rules = sheet.cssRules; } catch { continue; }   // 別的網域的樣式表讀不到
    const walk = (list, base) => { for (const r of list || []) { if (r instanceof CSSFontFaceRule) out.push({ css: r.style, base }); else if (r.styleSheet) { try { walk(r.styleSheet.cssRules, r.styleSheet.href || base); } catch { /* 同上 */ } } else if (r.cssRules) walk(r.cssRules, base); } };
    walk(rules, sheet.href || location.href);
  }
  return out.map(({ css, base }) => ({ family: unquote(css.getPropertyValue('font-family')), weight: css.getPropertyValue('font-weight') || '400', style: css.getPropertyValue('font-style') || 'normal', range: css.getPropertyValue('unicode-range'), spans: parseRange(css.getPropertyValue('unicode-range')), url: (() => { const m = /url\((['"]?)([^'")]+)\1\)/.exec(css.getPropertyValue('src')); return m && new URL(m[2], base).href; })() })).filter((f) => f.url);
}

async function fontCss(svg) {
  const used = new Map();
  for (const t of svg.querySelectorAll('text')) for (const e of [t, ...t.querySelectorAll('tspan')]) { const stack = e.getAttribute('font-family'); if (stack) used.set(stack, (used.get(stack) || '') + e.textContent); }
  const list = faces(), need = new Set();
  for (const [stack, text] of used) {
    const names = stack.split(',').map(unquote);
    for (const ch of new Set(text)) { const code = ch.codePointAt(0); for (const n of names) { const mine = list.filter((f) => f.family === n), hit = mine.filter((f) => !f.spans.length || f.spans.some(([a, b]) => code >= a && code <= b)); if (hit.length) { hit.forEach((f) => need.add(f)); break; } } }
  }
  const css = await Promise.all([...need].map(async (f) => { const data = await asData(f.url); return data ? `@font-face{font-family:"${f.family}";font-weight:${f.weight};font-style:${f.style};${f.range ? `unicode-range:${f.range};` : ''}src:url(${data})}` : ''; }));
  return css.join('');
}

/* ---- 對外 ---- */

function groundOf(el) { for (let n = el; n; n = n.parentElement) { const c = getComputedStyle(n).backgroundColor, v = parseColor(c); if (v && v[3] > 0.95) return c; } return getComputedStyle(document.documentElement).colorScheme.includes('dark') ? '#1b1a18' : '#ffffff'; }

async function build(target, { background, padding = 16, fonts = true } = {}) {
  // 給的是外層容器：裡面只有一張圖就只存那張，好幾張就整塊一起存
  const inside = target?.matches?.('.cht') ? [target] : [...(target?.querySelectorAll?.('.cht') || [])].filter((n) => !n.parentElement.closest('.cht')), root = inside.length === 1 ? inside[0] : target;
  if (!root?.getBoundingClientRect || !root.isConnected) throw new Error('找不到要存成圖片的圖表。');
  // 動畫播到一半會抄到半透明的圖，先讓它們結束
  root.getAnimations?.({ subtree: true }).forEach((a) => { try { a.cancel(); } catch { /* 已經結束 */ } });
  await document.fonts?.ready;
  const b = root.getBoundingClientRect(), k = root.offsetWidth ? b.width / root.offsetWidth : 1, w = Math.ceil(b.width / k + padding * 2), h = Math.ceil(b.height / k + padding * 2);
  if (!b.width || !b.height) throw new Error('這張圖現在沒有顯示在畫面上，先打開再存。');
  const ground = background === undefined ? groundOf(root) : background, svg = make('svg', { xmlns: NS, width: w, height: h, viewBox: `0 0 ${w} ${h}` });
  if (ground && ground !== 'transparent') svg.appendChild(make('rect', { width: w, height: h, fill: ground }));
  const body = make('g', {}), at = { root, k, x: (v) => (v - snap(b.left)) / k + padding, y: (v) => (v - snap(b.top)) / k + padding };
  svg.appendChild(body);
  await copyHtml(root, body, at);
  if (fonts) { const css = await fontCss(svg); if (css) svg.insertBefore(make('style', {}, css), svg.firstChild); }
  return { text: new XMLSerializer().serializeToString(svg), w, h };
}

/** 圖表 → SVG 字串。el 是圖表本身或包著它的元素。用法見 index.mjs。 */
export const chartToSVG = async (el, options) => (await build(el, options)).text;

const MOST = 16e6;   // iPhone 的畫布最多約 1,677 萬像素，超過會變成空白
/** 圖表 → PNG 的 Blob。scale 預設 2（給高解析螢幕與簡報用）。 */
export async function chartToPNG(el, { scale = 2, ...options } = {}) {
  const { text, w, h } = await build(el, options), k = Math.min(scale, Math.sqrt(MOST / (w * h))), img = new Image(), canvas = document.createElement('canvas');
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text);
  await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('這張圖轉成圖片時失敗了，可以改存 SVG。')); });
  canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
  const g = canvas.getContext('2d'), draw = () => { g.clearRect(0, 0, canvas.width, canvas.height); g.drawImage(img, 0, 0, canvas.width, canvas.height); };
  draw();
  // Safari 第一次畫的時候內嵌字體常常還沒好，等一下再畫一次
  if (/^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent)) { await new Promise((ok) => setTimeout(ok, 160)); draw(); }
  return new Promise((ok, no) => canvas.toBlob((blob) => (blob ? ok(blob) : no(new Error('圖太大，這台裝置存不下來，把圖縮小一點再試。'))), 'image/png'));
}

/** 直接下載成檔案。type：'png'｜'svg' */
export async function downloadChart(el, { name, type = 'png', ...options } = {}) {
  const blob = type === 'svg' ? new Blob([await chartToSVG(el, options)], { type: 'image/svg+xml' }) : await chartToPNG(el, options), url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url;
  a.download = `${(name || el.querySelector?.('.cht-title')?.textContent || '圖表').replace(/[\\/:*?"<>|\n\r\t]+/g, ' ').trim().slice(0, 80)}.${type}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return blob;
}
