// 內建節點的 DOM：文字、便利貼、形狀（含 UML 類別、泳道）、圖片、筆畫、路徑、外框，以及不認得的種類用的小卡片。
// 每個函式都會對同一個 el 重複呼叫，能沿用的 DOM 就沿用：整個重建會讓圖片閃一下、打到一半的字不見。
import { shapeCommands, toPath, textBox, shapeName } from './shapes.mjs';
import { laneOpts } from './types.mjs';
import { inkPath, brushOf } from './ink.mjs';
import { pathCommands } from './bezier.mjs';
import { cssColor, inkVar, fontVar, needFont } from './theme.mjs';
import { fitFontSize, wrapText } from './text.mjs';
import { dashOf } from './paint.mjs';

const SVG = 'http://www.w3.org/2000/svg';
const div = (cls) => { const d = document.createElement('div'); d.className = cls; return d; };
const svg = (name, attrs = {}) => { const e = document.createElementNS(SVG, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
const setAttr = (el, key, v) => { if (el.getAttribute(key) !== String(v)) el.setAttribute(key, v); };

function part(el, key, build) {
  if (el.cvPart?.key !== key) { el.textContent = ''; el.cvPart = { key, ...build(el) }; }
  return el.cvPart;
}

export const LINE = 1.4;
export const STICKY_PAD = 14;
export const stickyFill = (node) => node.style.fill || 'cheese-soft';

// 字的樣子：文件裡的 style → CSS
function textCss(node, ctx, size, fill) {
  const st = node.style;
  needFont(st.font);
  return {
    fontSize: size + 'px', lineHeight: String(LINE), fontFamily: `var(${fontVar(st.font)})`, fontWeight: st.weight || (st.bold ? 700 : 400), fontStyle: st.italic ? 'italic' : 'normal',
    textAlign: ['left', 'center', 'right'].includes(st.align) ? st.align : '', color: cssColor(st.color) || (fill ? inkVar(fill) || ctx.theme.readable(fill) : 'var(--ink)')
  };
}
const dress = (el, css) => { for (const [k, v] of Object.entries(css)) if (el.style[k] !== v) el.style[k] = v; };

// iPhone 點到字級小於 16px 的輸入框會自動放大整個網頁：輸入框用 16px 排版，再縮回原本的樣子
const PHONE_ZOOMS = /iP(hone|ad|od)/.test(globalThis.navigator?.userAgent || '') || (/Macintosh/.test(globalThis.navigator?.userAgent || '') && globalThis.navigator?.maxTouchPoints > 1);

// 編輯框：後面墊一份看不見的同樣文字撐開高度，輸入框疊在上面，字多字少都剛好
function editor(el, ctx, node, { key, value, css, placeholder, pad = 0 }) {
  const p = part(el, 'edit:' + key, (host) => {
    const box = div('cv-edit'), ghost = div('cv-edit-ghost'), area = document.createElement('textarea'), self = { box, area, ghost, k: 1 };
    ghost.setAttribute('aria-hidden', 'true');
    area.className = 'cv-edit-area'; area.rows = 1; area.spellcheck = false; area.value = value; area.setAttribute('aria-label', '編輯' + ctx.label); area.placeholder = placeholder;
    self.grow = () => { ghost.textContent = (area.value || placeholder) + '\u200b'; box.style.marginBottom = self.k < 1 ? (self.k - 1) * box.offsetHeight + 'px' : ''; };
    area.addEventListener('input', () => { self.grow(); ctx.edit.input(area.value, { w: Math.ceil(box.offsetWidth * self.k) + 1, h: Math.round(box.offsetHeight * self.k) }); });
    box.append(ghost, area); host.append(box);
    return self;
  });
  const size = parseFloat(css.fontSize) || 16, k = (p.k = PHONE_ZOOMS && size < 16 ? size / 16 : 1);
  dress(p.box, { ...css, padding: pad / k + 'px', fontSize: size / k + 'px', transform: k < 1 ? `scale(${k})` : '', width: k < 1 && !node.data.autoW ? 100 / k + '%' : '' });
  p.grow();
  if (p.ready) return;
  p.ready = true;
  // iPhone 只有在手指動作的當下 focus 才會叫出鍵盤，所以這裡不能等下一幀
  p.area.focus({ preventScroll: true });
  if (ctx.edit.selectAll) p.area.select(); else p.area.setSelectionRange(value.length, value.length);
}

function renderText(node, el, ctx) {
  const css = textCss(node, ctx, node.style.fontSize || 16);
  el.className = 'cv-body cv-text' + (node.data.autoW ? ' is-auto' : '');
  if (ctx.editing) return editor(el, ctx, node, { key: 'text', value: node.data.text || '', css, placeholder: '輸入文字' });
  const p = part(el, 'text', (h) => { const d = div('cv-text-run'); h.append(d); return { d }; });
  dress(p.d, css);
  if (p.text !== node.data.text) p.d.textContent = p.text = node.data.text || '';
}

// 便利貼的字級：有指定就照指定，沒有就找剛好放得下的
export function stickyFontSize(node, box, measure) {
  if (node.style.fontSize) return node.style.fontSize;
  return fitFontSize(node.data.text || '', Math.max(10, box.w - STICKY_PAD * 2), Math.max(10, box.h - STICKY_PAD * 2), measure, { min: 11, max: 26, lineHeight: LINE });
}
export function stickyNeedsHeight(node, box, measure) {
  const size = stickyFontSize(node, box, measure), lines = wrapText(node.data.text || '', (box.w - STICKY_PAD * 2) / size, measure).length;
  return Math.ceil(lines * size * LINE + STICKY_PAD * 2);
}
function renderSticky(node, el, ctx) {
  const fill = stickyFill(node), css = textCss(node, ctx, stickyFontSize(node, ctx.box, ctx.measure(node)), fill);
  el.className = 'cv-body cv-sticky';
  el.style.setProperty('--paper', cssColor(fill, 'var(--cheese-soft)'));
  el.style.setProperty('--rim', inkVar(fill) || ctx.theme.readable(fill));    // 細邊：淺紙深一點，深紙亮一點
  if (ctx.editing) return editor(el, ctx, node, { key: 'sticky', value: node.data.text || '', css, placeholder: '寫點什麼', pad: STICKY_PAD });
  const p = part(el, 'sticky', (h) => { const d = div('cv-sticky-run'); h.append(d); return { d }; });
  dress(p.d, css);
  if (p.text !== node.data.text) p.d.textContent = p.text = node.data.text || '';
}

const strokeWidth = (node, fallback = 1.5) => (Number.isFinite(node.style.strokeWidth) ? node.style.strokeWidth : fallback);
function dressPath(path, node, { fill, stroke, width }) {
  setAttr(path, 'stroke-width', width);
  path.style.fill = fill; path.style.stroke = width ? stroke : 'none';
  const dash = dashOf({ dash: node.style.dash }, Math.max(width, 1));
  if (dash.length) setAttr(path, 'stroke-dasharray', dash.join(' ')); else path.removeAttribute('stroke-dasharray');
}

function renderShape(node, el, ctx) {
  const name = shapeName(node.data.shape), { w, h } = ctx.box, opts = laneOpts(node), width = strokeWidth(node), cmds = shapeCommands(name, w, h, opts), fill = node.style.fill || 'surface';
  el.className = 'cv-body cv-shape';
  const p = part(el, 'shape', (host) => {
    const s = svg('svg', { class: 'cv-svg', 'aria-hidden': 'true' }), a = svg('path'), b = svg('path'), t = div('cv-shape-text');
    b.style.fill = 'none'; s.append(a, b); host.append(s, t);
    return { a, b, t };
  });
  const paint = { fill: cssColor(fill, 'var(--surface)'), stroke: cssColor(node.style.stroke, 'var(--ink-3)'), width };
  setAttr(p.a, 'd', toPath(cmds.outline, { inset: width / 2, w, h }));
  dressPath(p.a, node, paint);
  p.b.style.display = cmds.detail ? '' : 'none';
  if (cmds.detail) { setAttr(p.b, 'd', toPath(cmds.detail, { inset: width / 2, w, h })); dressPath(p.b, node, { ...paint, fill: 'none' }); }
  shapeText(p, node, ctx, name, opts, textCss(node, ctx, node.style.fontSize || 14, fill === 'none' || fill === 'transparent' ? null : fill));
}

function shapeText(p, node, ctx, name, opts, css) {
  const r = textBox(name, ctx.box.w, ctx.box.h, opts), t = p.t, value = node.data.text || '', mode = ctx.editing ? 'edit' : name === 'class' ? 'class' : name === 'lane' ? 'lane-' + opts.dir : 'plain';
  dress(t, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
  t.className = 'cv-shape-text is-' + mode + (node.style.valign === 'top' || node.style.valign === 'bottom' ? ' v-' + node.style.valign : '');
  if (ctx.editing) {
    const hint = name === 'class' ? '名稱\n---\n屬性\n---\n方法' : name === 'lane' ? '一行一條泳道' : '輸入文字';
    return editor(t, ctx, node, { key: 'shape', value, css: { ...css, textAlign: css.textAlign || (name === 'class' ? 'left' : 'center') }, placeholder: hint });
  }
  const now = mode + '|' + value;
  dress(t, name === 'lane' && !node.style.weight ? { ...css, fontWeight: 600 } : css);
  if (t.cvPart?.key === now) return;
  t.textContent = ''; t.cvPart = { key: now };
  if (mode === 'class') for (const [i, sec] of umlSections(value).entries()) { const d = div('cv-uml' + (i ? '' : ' is-name')); d.textContent = sec; t.append(d); }
  else if (name === 'lane') for (const line of laneNames(value)) { const d = div('cv-lane-name'); if (mode === 'lane-row') upright(d, line); else d.textContent = line; t.append(d); }
  else { const d = div('cv-shape-run'); d.textContent = value; t.append(d); }
}
// 直排的字一格一格自己疊：很多中文字型的直排間距是壞的，字會疊在一起。英數整串轉 90 度
export const uprightParts = (text) => text.match(/[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]|[^\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]+/g) || [];
export const isUpright = (part) => part.charCodeAt(0) > 0x2e7f;
function upright(el, text) { for (const t of uprightParts(text)) { const d = document.createElement('span'); d.className = isUpright(t) ? 'cv-up' : 'cv-turn'; d.textContent = t; el.append(d); } }
// UML 類別：用一行 --- 分成名稱、屬性、方法
export const umlSections = (text) => { const s = String(text || '').split(/^\s*-{2,}\s*$/m).map((v) => v.replace(/^\n+|\n+$/g, '')); return s.length > 1 ? s : [s[0], '', '']; };
export const laneNames = (text) => { const l = String(text || '').split('\n').map((v) => v.trim()).filter(Boolean); return l.length ? l : ['']; };

export const cropOf = (node) => { const c = node.data.crop; return c && c.w > 0 && c.h > 0 ? c : { x: 0, y: 0, w: 1, h: 1 }; };
export const maskPath = (node, w, h) => { const m = node.data.mask; return !m || m === 'none' || m === 'rect' ? null : toPath(shapeCommands(m, w, h).outline); };

function renderImage(node, el, ctx) {
  const { w, h } = ctx.box, crop = cropOf(node);
  el.className = 'cv-body cv-image';
  const p = part(el, 'image', (host) => {
    const box = div('cv-image-clip'), img = document.createElement('img'), note = div('cv-image-note');
    img.alt = ''; img.draggable = false; img.decoding = 'async';
    box.append(img); host.append(box, note);
    return { box, img, note };
  });
  // 裁切後留下的那一塊要用整張圖的比例來算需要幾個像素
  const got = ctx.images.use(node, (Math.max(w / crop.w, h / crop.h)) * ctx.zoom * Math.min(devicePixelRatio || 1, 3)), mask = maskPath(node, w, h);
  if (got.url && p.url !== got.url) swapImage(p, got.url);
  dress(p.img, { width: w / crop.w + 'px', height: h / crop.h + 'px', left: (-crop.x * w) / crop.w + 'px', top: (-crop.y * h) / crop.h + 'px', filter: node.data.gray ? 'grayscale(1)' : '' });
  dress(p.box, { transform: node.data.flipX || node.data.flipY ? `scale(${node.data.flipX ? -1 : 1},${node.data.flipY ? -1 : 1})` : '', clipPath: mask ? `path('${mask}')` : '', opacity: String(node.style.opacity ?? 1) });
  el.classList.toggle('is-square', !mask);
  el.classList.toggle('is-wait', got.state === 'loading');
  p.note.textContent = got.state === 'error' ? '這張圖讀不到' + (node.data.alt ? '：' + node.data.alt : '') : '';
}
// 新的縮圖先在背景解好再換上去，縮放時才不會閃白
function swapImage(p, url) {
  p.url = url;
  if (!p.img.getAttribute('src')) { p.img.src = url; return; }
  const next = new Image();
  next.src = url;
  const put = () => { if (p.url === url) p.img.src = url; };
  (next.decode ? next.decode() : Promise.reject(new Error('沒有 decode'))).then(put, put);
}

function vector(el, cls) { el.className = 'cv-body ' + cls; return part(el, cls, (host) => { const s = svg('svg', { class: 'cv-svg', 'aria-hidden': 'true' }), a = svg('path'); s.append(a); host.append(s); return { a }; }); }
function renderInk(node, el, ctx) {
  const p = vector(el, 'cv-ink');
  setAttr(p.a, 'd', inkPath({ ...node, w: ctx.box.w, h: ctx.box.h }));
  p.a.style.fill = cssColor(node.style.color, 'var(--ink)');
  p.a.style.opacity = node.style.opacity ?? brushOf(node.data.brush).opacity;
}
function renderPath(node, el, ctx) {
  const p = vector(el, 'cv-path');
  setAttr(p.a, 'd', toPath(pathCommands(node.data, ctx.box.w, ctx.box.h)));
  dressPath(p.a, node, { fill: cssColor(node.style.fill, 'none'), stroke: cssColor(node.style.stroke, 'var(--ink)'), width: strokeWidth(node, 2) });
}

function renderFrame(node, el, ctx) {
  el.className = 'cv-body cv-frame';
  const p = part(el, 'frame', (host) => { const head = div('cv-frame-head'), body = div('cv-frame-body'); head.dataset.cvDrag = ''; host.append(body, head); return { head, body }; });
  p.body.style.background = cssColor(node.style.fill, 'var(--surface)');
  p.body.style.borderColor = cssColor(node.style.stroke, 'var(--line)');
  if (ctx.editing) return editor(p.head, ctx, node, { key: 'frame', value: node.data.title || '', css: { fontSize: '14px' }, placeholder: '外框名稱' });
  part(p.head, 'title', () => ({}));
  p.head.textContent = node.data.title || '';
}

// 使用端沒有提供畫法的種類：老實顯示標題，不要一片空白，也不要讓整個畫布壞掉
function renderCard(node, el, ctx) {
  el.className = 'cv-body cv-card';
  const p = part(el, 'card', (host) => { const a = div('cv-card-title'), b = div('cv-card-kind'); host.append(a, b); return { a, b }; });
  p.a.textContent = ctx.title; p.b.textContent = ctx.label === ctx.title ? '' : ctx.label;
}

const RENDER = { text: renderText, sticky: renderSticky, shape: renderShape, image: renderImage, ink: renderInk, path: renderPath, frame: renderFrame };
export function renderBuiltin(node, el, ctx) {
  // 圖片和筆畫有自己的透明度作法（筆刷本身就半透明）
  const own = node.type === 'image' || node.type === 'ink', o = own ? '' : String(node.style.opacity ?? '');
  (RENDER[node.type] || renderCard)(node, el, ctx);
  if (el.style.opacity !== o) el.style.opacity = o;
}

// 內建種類編輯的是 data 的哪個欄位
export const editField = (node) => (node.type === 'frame' ? 'data.title' : 'data.text');
