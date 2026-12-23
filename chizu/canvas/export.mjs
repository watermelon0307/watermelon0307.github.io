// 匯出成 PNG 或 SVG：不是截圖，是照文件重畫一次，所以畫面外、縮得很小的內容也清楚。
// 內建節點的畫法在這裡；使用端的節點用 nodeTypes[種類].draw(node, painter, ctx) 或 options.drawNode 提供（painter 見 painter.mjs）。
import { CanvasPainter, SvgPainter, rectPath } from './painter.mjs';
import { PathText, edgeParts, traceLine, tracePoly, edgeWidth, dashOf, inkOpacity, LABEL_SIZE } from './paint.mjs';
import { STICKY_PAD, stickyFill, stickyFontSize, umlSections, laneNames, uprightParts, isUpright, cropOf, maskPath } from './nodes.mjs';
import { shapeCommands, shapeName, toPath, textBox } from './shapes.mjs';
import { laneOpts } from './types.mjs';
import { labelPoint } from './edges.mjs';
import { inkPath } from './ink.mjs';
import { pathCommands } from './bezier.mjs';
import { inkVar, parseRGB, needFont } from './theme.mjs';
import { maxCanvasArea } from './sheet.mjs';
import { loadImage, safeImageUrl } from './images.mjs';
import { aabb, inflate, unionBoxes } from './geom.mjs';

const SIDE = 16000;              // 瀏覽器的 canvas 單邊上限
const SLICE = 40;                // 畫這麼久（毫秒）就讓畫面喘口氣，不要整頁卡住
const CORNER = 8;                // 便利貼的圓角，和 canvas.css 的 .cv-sticky 一樣

const failure = (message, code) => Object.assign(new Error(message), { code });

// ——— 要匯出哪些東西 ———
function plan(b, { ids, padding = 32 }) {
  const picked = ids === 'selection', list = picked ? [...b.sel] : ids && [].concat(ids), chosen = new Set(picked ? b.edgeSel : (list || []).filter((id) => b.model.edge(id)));
  const inside = list && new Set(b.model.expand(list)), nodes = b.model.ordered().filter((n) => !b.model.isHidden(n.id) && (!inside || inside.has(n.id))), shown = new Set(nodes.map((n) => n.id));
  const edges = [...b.model.edges.values()].filter((e) => {
    if (e.hidden) return false;
    if (!inside || chosen.has(e.id)) return true;
    // 只匯出一部分時，只帶兩端都在裡面的線
    return (e.from.node || e.to.node) && [e.from, e.to].every((end) => !end.node || shown.has(end.node));
  }).map((edge) => ({ edge, route: b.wires.route(edge.id) })).filter((it) => it.route);
  const box = unionBoxes([...nodes.map((n) => inflate(aabb(b.model.box(n.id)), n.type === 'path' ? (n.style.strokeWidth ?? 2) / 2 : 0)), ...edges.map((it) => edgeBounds(b, it))]);
  if (!box) throw failure(list ? '沒有選到可以匯出的東西' : '畫布是空的，沒有東西可以匯出', 'empty');
  return { nodes, edges, box: inflate(box, Math.max(0, padding)) };
}
function edgeBounds(b, { edge, route }) {
  const l = labelRect(b, edge, route), r = inflate(route.box, edgeWidth(edge) / 2 + 8);
  return l ? unionBoxes([r, l]) : r;
}
function labelRect(b, edge, route) {
  if (!edge.label) return null;
  b.pen.font = `500 ${LABEL_SIZE}px ${b.theme.font('--f-ui')}`;
  const p = labelPoint(route, edge), lines = edge.label.split('\n').slice(0, 3), w = Math.max(...lines.map((l) => b.pen.measureText(l).width)) + 12, h = lines.length * 17 + 4;
  return { x: p.x - w / 2, y: p.y - h / 2, w, h, lines, p };
}

// 分段下載的中文字型：畫之前先把會用到的字載好，不然匯出的圖會混進替代字型
async function loadFonts(b, nodes, edges) {
  if (nodes.some((n) => n.style.font === 'hand')) await needFont('hand');
  const need = new Map(), add = (weight, family, text) => { if (!text) return; const key = `${weight} 16px ${family}`, set = need.get(key) || new Set(); for (const ch of String(text)) set.add(ch); need.set(key, set); };
  for (const n of nodes) { const f = b.theme.font(n.type === 'frame' ? '--f-title' : { title: '--f-title', hand: '--f-hand', num: '--f-num', mono: '--f-mono', serif: '--f-serif' }[n.style.font] || '--f-ui'); add(n.type === 'frame' ? b.theme.number('--w-t', 600) : n.style.weight || (n.style.bold ? 700 : 400), f, n.data.text || n.data.title || b.titleOf(n)); }
  for (const { edge } of edges) add(500, b.theme.font('--f-ui'), edge.label);
  if (!document.fonts?.load) return;
  const all = Promise.all([...need].map(([font, set]) => document.fonts.load(font, [...set].join('')).catch(() => null)));
  await Promise.race([all, new Promise((ok) => setTimeout(ok, 5000))]);
}

// ——— 逐一畫出來 ———
async function drawAll(p, b, { nodes, edges }, { asData, scale, clear, onProgress }) {
  const env = { b, p, scale, asData, clear, warnings: new Set(), t: performance.now() }, isBack = (n) => b.isContainer(n), over = (it) => b.wires.isOver(it.edge), total = nodes.length + edges.length || 1;
  let done = 0;
  const each = async (list, fn) => { for (const it of list) { await fn(it); done++; if (performance.now() - env.t > SLICE) { onProgress?.(done / total); await new Promise((r) => setTimeout(r, 0)); env.t = performance.now(); } } };
  // 標籤等線都畫完再放，才不會被別條線劃過去
  const raised = (it) => !over(it) && b.wires.labelRaised(it.edge, it.route);
  const wires = async (list) => { await each(list, (it) => drawEdge(it, env)); for (const it of list) if (it.edge.label && !raised(it)) drawLabel(it, env); };
  await each(nodes.filter(isBack), (n) => drawNode(n, env));
  await wires(edges.filter((it) => !over(it)));
  await each(nodes.filter((n) => !isBack(n)), (n) => drawNode(n, env));
  await wires(edges.filter(over));
  for (const it of edges) if (it.edge.label && raised(it)) drawLabel(it, env);
  onProgress?.(1);
  return [...env.warnings];
}

async function drawNode(raw, env) {
  const { b, p } = env, type = b.typeOf(raw), box = b.model.box(raw.id), node = { ...raw, w: box.w, h: box.h }, { w, h } = box, own = type.own?.draw || b.opts.drawNode, depth = p.depth;
  p.save();
  p.translate(box.x + w / 2, box.y + h / 2);
  if (box.rot) p.rotate(box.rot);
  p.translate(-w / 2, -h / 2);
  p.fade(w, h, raw.type === 'image' || raw.type === 'ink' ? 1 : raw.style.opacity ?? 1);
  try {
    const ctx = { w, h, title: type.title(raw), label: type.label, scale: env.scale, theme: b.theme, surface: b.api, load: (source, need) => pictureFrom(source, need || Math.max(w, h) * env.scale, env.asData) };
    if ((own ? await own(node, p, ctx) : false) === false) await (DRAW[type.built ? raw.type : ''] || drawCard)(p, node, env, type);
  } catch (e) {
    console.error('節點匯出失敗', raw.id, e);
    env.warnings.add(`「${type.title(raw)}」畫不出來，改成只有標題的卡片`);
    p.unwind(depth + 2);
    drawCard(p, node, env, type, true);
  }
  p.unwind(depth);
}

// 字的顏色和畫面上一樣：有指定用指定的，沒有就看底色配
const inkOn = (b, node, fill) => node.style.color || (fill && fill !== 'none' && fill !== 'transparent' ? inkVar(fill) || b.theme.readable(fill) : 'ink');
const textStyle = (b, node, size, fill) => { const s = node.style; return { size, font: s.font, weight: s.weight, bold: s.bold, italic: s.italic, align: ['left', 'center', 'right'].includes(s.align) ? s.align : 'left', color: inkOn(b, node, fill) }; };

const DRAW = {
  text(p, node, { b }) { const size = node.style.fontSize || 16; p.textBox(node.data.text, { x: 0, y: 0, w: node.w, h: Infinity }, { ...textStyle(b, node, size), wrap: !node.data.autoW }); },

  sticky(p, node, { b }) {
    const { w, h } = node, fill = stickyFill(node), size = stickyFontSize(node, node, b.measureFor(node));
    p.rect(0, 0, w, h, { radius: CORNER, fill, shadow: true });
    p.path(rectPath(0.5, 0.5, w - 1, h - 1, CORNER - 0.5), { stroke: b.theme.readable(fill), width: 1, opacity: 0.12 });
    p.save(); p.clip(rectPath(0, 0, w, h));
    p.textBox(node.data.text, { x: STICKY_PAD, y: STICKY_PAD, w: w - STICKY_PAD * 2, h: Infinity }, textStyle(b, node, size, fill));
    p.restore();
  },

  shape(p, node, { b }) {
    const { w, h } = node, name = shapeName(node.data.shape), opts = laneOpts(node), cmds = shapeCommands(name, w, h, opts), fill = node.style.fill || 'surface', width = Number.isFinite(node.style.strokeWidth) ? node.style.strokeWidth : 1.5, at = { inset: width / 2, w, h };
    const line = { stroke: b.theme.color(node.style.stroke, 'var(--ink-3)'), width, dash: dashOf({ dash: node.style.dash }, Math.max(width, 1)) };
    p.path(toPath(cmds.outline, at), { fill, ...line });
    if (cmds.detail) p.path(toPath(cmds.detail, at), line);
    const style = textStyle(b, node, node.style.fontSize || 14, fill), box = textBox(name, w, h, opts), text = node.data.text || '';
    if (name === 'class') return drawClass(p, text, w, h, style);
    if (name === 'lane') return drawLanes(p, text, box, opts, style);
    return p.textBox(text, box, { ...style, align: node.style.align ? style.align : 'center', valign: { top: 'top', bottom: 'bottom' }[node.style.valign] || 'middle' });
  },

  async image(p, node, env) {
    const { w, h } = node, { data } = node, crop = cropOf(node), pic = await pictureOf(env, node, Math.max(w / crop.w, h / crop.h) * env.scale), mask = maskPath(node, w, h);
    if (!pic) {
      env.warnings.add('有圖片讀不到，或對方網站不允許取用，匯出的位置留了空框');
      p.rect(1, 1, w - 2, h - 2, { radius: 8, fill: 'surface-2', stroke: 'line', dash: [6, 5] });
      p.textBox(data.alt || '圖片', { x: 8, y: 8, w: w - 16, h: h - 16 }, { size: 13, color: 'ink-3', align: 'center', valign: 'middle' });
      return;
    }
    p.image(pic, 0, 0, w, h, { crop, gray: data.gray, flipX: data.flipX, flipY: data.flipY, opacity: node.style.opacity ?? 1, radius: 6, mask });
  },

  ink(p, node, { b }) { p.path(inkPath(node), { fill: b.theme.color(node.style.color, 'var(--ink)'), opacity: inkOpacity(node) }); },
  path(p, node, { b }) { const width = Number.isFinite(node.style.strokeWidth) ? node.style.strokeWidth : 2; p.path(toPath(pathCommands(node.data, node.w, node.h)), { fill: node.style.fill, stroke: b.theme.color(node.style.stroke, 'var(--ink)'), width, dash: dashOf({ dash: node.style.dash }, Math.max(width, 1)) }); },

  frame(p, node, { b }) {
    const { w, h } = node;
    p.rect(0.75, 0.75, w - 1.5, h - 1.5, { radius: b.theme.number('--r-l', 16) - 0.75, fill: b.theme.color(node.style.fill, 'var(--surface)'), stroke: b.theme.color(node.style.stroke, 'var(--line)'), width: 1.5 });
    p.textBox(node.data.title, { x: 14, y: 0, w: w - 28, h: 38 }, { size: 14, weight: b.theme.number('--w-t', 600), font: 'title', color: 'ink-2', valign: 'middle', wrap: false, maxLines: 1 });
  }
};

function drawClass(p, text, w, h, style) {
  let y = 0;
  umlSections(text).forEach((sec, i) => {
    if (i) p.line(1, y + 0.6, w - 1, y + 0.6, { stroke: style.color, width: 1.2, opacity: 0.34 });
    if (y < h) y += Math.max(26, p.textBox(sec, { x: 12, y: y + 7 + (i ? 1.2 : 0), w: w - 24, h: h - y - 8 }, i ? style : { ...style, align: 'center', bold: true, weight: 700 }) + 14 + (i ? 1.2 : 0));
  });
}
function drawLanes(p, text, box, { dir }, style) {
  const names = laneNames(text), one = { ...style, weight: 600, align: 'center', valign: 'middle', wrap: false, maxLines: 1 };
  names.forEach((name, i) => {
    if (dir !== 'row') return p.textBox(name, { x: box.x + (box.w * i) / names.length + 8, y: box.y, w: box.w / names.length - 16, h: box.h }, one);
    return verticalText(p, name, box.x + box.w / 2, box.y + (box.h * (i + 0.5)) / names.length, box.h / names.length - 16, one);
  });
}
// 直排：中文一個字一格直立，英數轉 90 度
function verticalText(p, text, x, y, room, style) {
  const parts = uprightParts(text), long = (t) => (isUpright(t) ? style.size : p.measure(t, style)), total = parts.reduce((n, t) => n + long(t), 0);
  let at = y - Math.min(total, room) / 2;
  for (const t of parts) {
    const len = long(t);
    if (at + len > y + room / 2 + 1) break;
    if (isUpright(t)) p.text(t, x, at + len / 2, style); else { p.save(); p.translate(x, at + len / 2); p.rotate(90); p.text(t.trim(), 0, 0, style); p.restore(); }
    at += len;
  }
}

// 沒有畫法的種類：和畫面上的替代卡片一樣，老實寫出標題
function drawCard(p, node, env, type, quiet = false) {
  const { w, h } = node, title = type.title(node), kind = type.label === title ? '' : type.label, room = w - 30, lines = Math.max(1, Math.min(3, Math.floor((h - 20 - (kind ? 19 : 0)) / 19.6)));
  if (!quiet) env.warnings.add(`「${type.label}」沒有提供匯出的畫法，只畫出標題`);
  p.rect(0.5, 0.5, w - 1, h - 1, { radius: env.b.theme.number('--r-m', 12) - 0.5, fill: 'surface', stroke: 'line-2', width: 1, shadow: true });
  const tall = Math.min(lines * 19.6, measureLines(p, title, room) * 19.6), top = (h - tall - (kind ? 18.8 : 0)) / 2;
  p.textBox(title, { x: 15, y: top, w: room, h: tall + 1 }, { size: 14, color: 'ink', maxLines: lines });
  if (kind) p.textBox(kind, { x: 15, y: top + tall + 2, w: room, h: 18 }, { size: 12, color: 'ink-3', wrap: false, maxLines: 1 });
}
const measureLines = (p, text, w) => Math.max(1, Math.ceil(p.measure(text, { size: 14 }) / w));

function drawEdge({ edge, route }, env) {
  const { b, p } = env, width = edgeWidth(edge), color = b.theme.color(edge.color, 'var(--ink-3)') || b.theme.color('ink-3'), parts = edgeParts(edge, route), label = labelRect(b, edge, route), paper = label && paperUnder(b, label.p, env.clear), to = new PathText();
  traceLine(to, route, parts.cutA, parts.cutB);
  // 透明底沒有「紙的顏色」可以墊在標籤後面：改成讓線在標籤那裡斷開
  if (label && !paper) { const o = inflate(route.box, 60); p.save(); p.clip(rectPath(o.x, o.y, o.w, o.h) + rectPath(label.x, label.y, label.w, label.h), 'evenodd'); }
  p.path(to.d, { stroke: color, width, dash: dashOf(edge, width) });
  if (label && !paper) p.restore();
  for (const head of parts.heads) {
    const d = new PathText();
    for (const poly of head.polys || []) tracePoly(d, poly, true);
    for (const l of head.lines || []) tracePoly(d, l, false);
    p.path(d.d, { fill: head.fill === 'line' ? color : head.fill === 'paper' ? paperUnder(b, head.polys[0][0], env.clear) : null, stroke: head.fill === 'line' ? null : color, width });
  }
}
function drawLabel({ edge, route }, { b, p, clear }) {
  const label = labelRect(b, edge, route), paper = paperUnder(b, label.p, clear);
  if (paper) p.rect(label.x, label.y, label.w, label.h, { radius: 7, fill: paper });
  label.lines.forEach((l, i) => p.text(l, label.p.x, label.p.y + (i - (label.lines.length - 1) / 2) * 17, { size: LABEL_SIZE, weight: 500, align: 'center', color: edge.color ? 'ink' : 'ink-2' }));
}
// 透明底又沒有外框墊著（或外框是半透明的）：回 null，讓線在標籤那裡斷開
function paperUnder(b, p, clear) {
  const frame = b.stage.frameColorAt(p);
  return clear && (!frame || (parseRGB(frame)?.a ?? 1) < 1) ? null : b.stage.paperAt(p);
}

// ——— 圖片 ———
async function pictureOf(env, node, need) {
  const got = await env.b.images.forExport(node, need);
  if (!got) return null;
  if (!env.asData) return got;
  const href = await dataUrl(got, need);
  return href && { ...got, href };
}
async function pictureFrom(source, need, asData) {
  const own = source instanceof Blob, url = own ? URL.createObjectURL(source) : safeImageUrl(source);
  if (!url) return null;
  try {
    let blob = own ? source : null;
    if (!own) { try { const r = await fetch(url); if (r.ok) blob = await r.blob(); } catch { blob = null; } }
    const img = await loadImage(url, !own), got = { img, blob, w: img.naturalWidth || 300, h: img.naturalHeight || 200 };
    if (!asData) return got;
    const href = await dataUrl(got, need);
    return href && { ...got, href };
  } catch { return null; } finally { if (own) setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
const readData = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
// SVG 要把圖片包進檔案裡。原圖比需要的大很多就先縮小，不然一張手機照片就讓檔案多好幾 MB
async function dataUrl({ img, blob, w, h }, need) {
  const type = blob?.type || '', common = /^image\/(png|jpe?g|gif|svg\+xml)$/.test(type);
  if (common && (/svg|gif/.test(type) || blob.size < 300e3 || Math.max(w, h) <= need * 1.3)) return readData(blob);
  const k = Math.min(1, need / Math.max(w, h)), c = document.createElement('canvas'), ctx = c.getContext('2d');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, 0, 0, c.width, c.height);
  try { return c.toDataURL(/jpe?g/.test(type) ? 'image/jpeg' : 'image/png', 0.9); } catch { return null; }
}

// ——— 對外 ———
// 打到一半的字、裁到一半的圖先收好；改路徑是每一步都存的，不必打斷
function ready(b) { b.keys.settle(); b.finishEdit(true); if (b.mode?.kind === 'crop') b.endMode(true); b.finishAnim(); }

// 要求的尺寸超過瀏覽器做得到的，就降低倍率；先試畫一個點，有些手機超過上限時不會報錯，只會給一張空白的圖
function makeCanvas(box, scale) {
  let k = Math.min(scale, SIDE / box.w, SIDE / box.h, Math.sqrt(maxCanvasArea() / (box.w * box.h)));
  for (let i = 0; i < 6; i++, k *= 0.7) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(box.w * k)); canvas.height = Math.max(1, Math.round(box.h * k));
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.fillRect(0, 0, 1, 1);
    let ok = false;
    try { ok = ctx.getImageData(0, 0, 1, 1).data[3] === 255; } catch { ok = false; }
    ctx.clearRect(0, 0, 1, 1);
    if (ok) return { canvas, ctx, k };
  }
  throw failure('圖太大了，這台裝置沒有足夠的記憶體。可以先選取一部分再匯出', 'too-big');
}

/** 匯出 PNG → { blob, width, height, scale, warnings:[白話提醒] }。沒有東西可以匯出時丟出 Error（message 可以直接給人看）
 *  scale：1 單位畫布＝幾個像素（預設 2）　ids：'selection' 或一串 id，不給就是全部　transparent：透明底　background：底色（預設和畫布一樣）
 *  padding：四周留白（預設 32）　onProgress(0–1) */
export async function exportPNG(b, { scale = 2, ids = null, transparent = false, background = 'var(--cv-paper)', padding, onProgress } = {}) {
  ready(b);
  const what = plan(b, { ids, padding }), { box } = what;
  await loadFonts(b, what.nodes, what.edges);
  const { canvas, ctx, k } = makeCanvas(box, Math.max(0.01, scale));
  if (!transparent) { ctx.fillStyle = b.theme.color(background, 'var(--cv-paper)') || b.theme.color('var(--cv-paper)'); ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.setTransform(canvas.width / box.w, 0, 0, canvas.height / box.h, (-box.x * canvas.width) / box.w, (-box.y * canvas.height) / box.h);
  const warnings = await drawAll(new CanvasPainter(ctx, b.theme, k), b, what, { asData: false, scale: k, clear: transparent, onProgress });
  if (k < scale * 0.99) warnings.unshift(`內容範圍很大，倍率從 ${scale} 倍降到 ${k >= 0.1 ? Math.round(k * 100) / 100 : k.toPrecision(2)} 倍，才放得進一張圖`);
  const { width, height } = canvas, blob = await new Promise((ok) => canvas.toBlob(ok, 'image/png'));
  canvas.width = canvas.height = 1;
  if (!blob) throw failure('圖片存不出來，可能是記憶體不足。請降低倍率，或只選一部分再試', 'too-big');
  return { blob, width, height, scale: k, warnings };
}

/** 匯出 SVG → { text, blob, width, height, warnings }。圖片會包進檔案；字型不會，在沒有同一套字型的電腦上會換成別的字型 */
export async function exportSVG(b, { ids = null, transparent = false, background = 'var(--cv-paper)', padding, title = '', imageScale = 2, onProgress } = {}) {
  ready(b);
  const what = plan(b, { ids, padding }), { box } = what, p = new SvgPainter(b.theme);
  await loadFonts(b, what.nodes, what.edges);
  if (!transparent) p.rect(box.x, box.y, box.w, box.h, { fill: b.theme.color(background, 'var(--cv-paper)') || b.theme.color('var(--cv-paper)') });
  const warnings = await drawAll(p, b, what, { asData: true, scale: imageScale, clear: transparent, onProgress }), text = p.toString({ box, title });
  return { text, blob: new Blob([text], { type: 'image/svg+xml' }), width: box.w, height: box.h, warnings };
}
