// 流程圖、時序圖、類別圖 → SVG 字串。顏色一律用 CSS 變數，換主題與日夜不用重畫；要存成圖片時再換成真的顏色。
import { layered, roundPath } from '../../graph/layered.mjs';

const F = 14, LH = 20, esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const FONT = "'Inter','Noto Sans TC',-apple-system,BlinkMacSystemFont,'PingFang TC','Microsoft JhengHei',sans-serif";
let pen = null;
const measure = (t, size = F, weight = 500) => { pen ||= document.createElement('canvas').getContext('2d'); pen.font = `${weight} ${size}px ${FONT}`; return pen.measureText(t).width; };
// 中文一個字一個字斷，英文整個字一起
function wrap(text, max, size = F, weight = 500) {
  return text.split('\n').flatMap((line) => {
    const out = []; let cur = '';
    for (const w of line.match(/[\u2e80-\u9fff\uff00-\uffef]|[^\s\u2e80-\u9fff\uff00-\uffef]+|\s+/g) || ['']) { if (cur.trim() && measure(cur + w, size, weight) > max) { out.push(cur.trim()); cur = w.trim() ? w : ''; } else cur += w; }
    return [...out, cur.trim()];
  });
}
const words = (rows, x, y, o = {}) => { const { size = F, weight = 500, fill = 'var(--ink)', anchor = 'middle', lh = LH } = o, top = y - ((rows.length - 1) * lh) / 2; return rows.map((r, i) => `<text x="${x.toFixed(1)}" y="${(top + i * lh).toFixed(1)}" dy=".35em" text-anchor="${anchor}" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(r)}</text>`).join(''); };
const TINTS = ['taro', 'matcha', 'sea', 'strawberry', 'caramel', 'cocoa', 'cheese'];
const LINE = 'var(--ink-3)';

// 箭頭用同一支筆畫，方向朝線的最後一段
function head(points, kind, atStart) {
  const p = atStart ? points[0] : points[points.length - 1], q = atStart ? points[1] : points[points.length - 2], a = Math.atan2(p.y - q.y, p.x - q.x), at = (d, s) => `${(p.x - Math.cos(a) * d - Math.sin(a) * s).toFixed(1)} ${(p.y - Math.sin(a) * d + Math.cos(a) * s).toFixed(1)}`, tip = `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  if (kind === 'extends') return `<path d="M${tip}L${at(13, 8)}L${at(13, -8)}Z" fill="var(--surface)" stroke="${LINE}" stroke-width="1.5" stroke-linejoin="round"/>`;
  if (kind === 'compose' || kind === 'aggregate') return `<path d="M${tip}L${at(8, 5.5)}L${at(16, 0)}L${at(8, -5.5)}Z" fill="${kind === 'compose' ? LINE : 'var(--surface)'}" stroke="${LINE}" stroke-width="1.5" stroke-linejoin="round"/>`;
  return `<path d="M${at(8, 5)}L${tip}L${at(8, -5)}" fill="none" stroke="${LINE}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`;
}
const path = (d, dash, w = 1.5) => `<path d="${d}" fill="none" stroke="${LINE}" stroke-width="${w}"${dash ? ' stroke-dasharray="5 5"' : ''}/>`;
const tag = (text, x, y) => { const rows = wrap(text, 150, 12, 400), w = Math.max(...rows.map((r) => measure(r, 12, 400))) + 10, h = rows.length * 16 + 4; return `<rect x="${(x - w / 2).toFixed(1)}" y="${(y - h / 2).toFixed(1)}" width="${w.toFixed(1)}" height="${h}" rx="5" fill="var(--paper, var(--bg))"/>${words(rows, x, y, { size: 12, weight: 400, fill: 'var(--ink-2)', lh: 16 })}`; };
const wrapSvg = (body, x, y, w, h) => ({ svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${[x, y, w, h].map((n) => Math.round(n)).join(' ')}" width="${Math.round(w)}" height="${Math.round(h)}" font-family="${FONT.replace(/"/g, "'")}" role="img">${body}</svg>`, w, h });

const BOX = {
  box: (w, h) => ({ w: w + 30, h: h + 20, r: 9 }), round: (w, h) => ({ w: w + 34, h: h + 20, r: 16 }), pill: (w, h) => ({ w: w + 40, h: h + 20, r: 99 }), io: (w, h) => ({ w: w + 48, h: h + 20 }), hex: (w, h) => ({ w: w + 50, h: h + 20 }), data: (w, h) => ({ w: w + 32, h: h + 32 }),
  circle: (w, h) => { const d = Math.max(48, Math.hypot(w, h) + 16); return { w: d, h: d, r: 999 }; }, ask: (w, h) => { const H = Math.max(56, h * 2 + 14); return { w: Math.max(84, w / (1 - h / H) + 14), h: H }; }
};
function shape(n, x, y, w, h, tint) {
  const st = `fill="${tint ? `var(--${tint}-soft)` : n.shape === 'ask' ? 'var(--cheese-soft)' : 'var(--surface)'}" stroke="var(--line)" stroke-width="1.3" stroke-linejoin="round"`, P = (list) => `<path d="M${list.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L')}Z" ${st}/>`;
  if (n.shape === 'ask') return P([[x + w / 2, y], [x + w, y + h / 2], [x + w / 2, y + h], [x, y + h / 2]]);
  if (n.shape === 'hex') return P([[x + 14, y], [x + w - 14, y], [x + w, y + h / 2], [x + w - 14, y + h], [x + 14, y + h], [x, y + h / 2]]);
  if (n.shape === 'io') return P([[x + 14, y], [x + w, y], [x + w - 14, y + h], [x, y + h]]);
  if (n.shape === 'data') return `<path d="M${x} ${y + 7}a${w / 2} 7 0 0 1 ${w} 0v${h - 14}a${w / 2} 7 0 0 1 ${-w} 0Z" ${st}/><path d="M${x} ${y + 7}a${w / 2} 7 0 0 0 ${w} 0" fill="none" stroke="var(--line)" stroke-width="1.3"/>`;
  return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${Math.min(BOX[n.shape]?.(0, 0).r || 9, h / 2, w / 2)}" ${st}/>`;
}
const labelGap = (edges, flat) => { const w = Math.max(0, ...edges.filter((e) => e.label).map((e) => Math.min(150, measure(e.label, 12, 400)))); return flat ? 46 + w : w ? 66 : 44; };

function drawFlow(m, dir) {
  const flat = dir === 'LR' || dir === 'RL', info = new Map(m.nodes.map((n) => { const rows = wrap(n.text, 190), w = Math.max(...rows.map((r) => measure(r))), s = (BOX[n.shape] || BOX.box)(w, rows.length * LH - 2); return [n.id, { n, rows, w: Math.max(54, s.w), h: s.h }]; }));
  const out = layered(m.nodes.map((n) => ({ id: n.id, w: info.get(n.id).w, h: info.get(n.id).h })), m.edges, { dir, gapLayer: labelGap(m.edges, flat), gapNode: 26, route: 'ortho' }), tint = new Map(m.groups.map((g, i) => [g.id, TINTS[i % TINTS.length]]));
  let body = '', tags = '';
  for (const e of out.edges) { const src = m.edges[e.index]; body += path(roundPath(e.points, 9), src.line === 'dot', src.line === 'thick' ? 2.6 : 1.5) + (src.end ? head(e.points, 'arrow') : '') + (src.start ? head(e.points, 'arrow', true) : ''); if (src.label && e.label) tags += tag(src.label, e.label.x, e.label.y); }
  for (const p of out.nodes) { const it = info.get(p.id), x = p.cx - it.w / 2, y = p.cy - it.h / 2; body += shape(it.n, x, y, it.w, it.h, tint.get(it.n.group)) + words(it.rows, p.cx, p.cy + (it.n.shape === 'data' ? 4 : 0)); }
  let { x, y, w, h } = out.bounds, foot = '';
  // 分組用顏色區分，名稱列在圖的下面：框會跟排好的線打架
  if (m.groups.some((g) => g.title)) { let at = x + 4; for (const g of m.groups) { if (!g.title) continue; const t = measure(g.title, 12, 400); foot += `<circle cx="${at + 5}" cy="${y + h + 28}" r="5" fill="var(--${tint.get(g.id)})"/>${words([g.title], at + 16, y + h + 28, { size: 12, weight: 400, fill: 'var(--ink-2)', anchor: 'start' })}`; at += t + 36; } w = Math.max(w, at - x); h += 34; }
  return wrapSvg(body + tags + foot, x - 14, y - 14, w + 28, h + 28);
}
function drawClass(m) {
  const info = new Map(m.nodes.map((n) => { const lines = [n.text, n.note, ...n.fields, ...n.methods].filter(Boolean), w = Math.max(...lines.map((t, i) => measure(t, i ? 12.5 : F, i ? 400 : 600))) + 32, top = n.note ? 46 : 34; return [n.id, { n, w: Math.max(100, w), top, h: top + (n.fields.length ? n.fields.length * 19 + 11 : 0) + (n.methods.length ? n.methods.length * 19 + 11 : 0) }]; }));
  const out = layered(m.nodes.map((n) => ({ id: n.id, w: info.get(n.id).w, h: info.get(n.id).h })), m.edges, { dir: m.dir || 'TB', gapLayer: 64, gapNode: 34, route: 'ortho' });
  let body = '', tags = '';
  for (const e of out.edges) { const s = m.edges[e.index]; body += path(roundPath(e.points, 9), s.dash) + (s.head ? head(e.points, s.head, s.at === 'start') : ''); if (s.label && e.label) tags += tag(s.label, e.label.x, e.label.y); }
  for (const p of out.nodes) {
    const { n, w, h, top } = info.get(p.id), x = p.cx - w / 2, y = p.cy - h / 2; let at = y + top;
    body += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="var(--surface)" stroke="var(--line)" stroke-width="1.3"/>${n.note ? words([`« ${n.note} »`], p.cx, y + 14, { size: 11, weight: 400, fill: 'var(--ink-3)' }) : ''}${words([n.text], p.cx, y + top - 17, { weight: 600 })}`;
    for (const part of [n.fields, n.methods]) if (part.length) { body += `<path d="M${x} ${at}h${w}" stroke="var(--line-2)" stroke-width="1"/>` + part.map((t, i) => words([t], x + 14, at + 15 + i * 19, { size: 12.5, weight: 400, fill: 'var(--ink-2)', anchor: 'start' })).join(''); at += part.length * 19 + 11; }
  }
  const b = out.bounds; return wrapSvg(body + tags, b.x - 14, b.y - 14, b.w + 28, b.h + 28);
}
function drawSequence(m) {
  const at = new Map(), ids = m.people.map((p) => p.id), boxW = m.people.map((p) => Math.max(76, measure(p.text) + 32)), gap = ids.map(() => 0), textOf = (s) => (s.text ? wrap(s.text, 220, 13, 400) : []);
  for (const s of m.steps) if (s.type === 'msg') { const a = ids.indexOf(s.from), b = ids.indexOf(s.to), w = Math.max(0, ...textOf(s).map((t) => measure(t, 13, 400))) + 30, lo = Math.min(a, b), n = Math.max(1, Math.abs(a - b)); if (a === b) gap[a] = Math.max(gap[a], w + 40); else for (let i = lo; i < lo + n; i++) gap[i] = Math.max(gap[i], w / n); }
  let x = 0; ids.forEach((id, i) => { x += boxW[i] / 2; at.set(id, x); x += Math.max(boxW[i] / 2 + (boxW[i + 1] || 0) / 2 + 26, gap[i]) - (boxW[i + 1] || 0) / 2; });
  const right = Math.max(at.get(ids.at(-1)) + boxW.at(-1) / 2, ids.reduce((r, id, i) => Math.max(r, at.get(id) + (m.steps.some((s) => s.type === 'msg' && s.from === id && s.to === id) ? gap[i] : 0)), 0));
  let y = 58, body = ''; const WORD = { loop: '重複', alt: '如果', else: '否則', opt: '可能', par: '同時', and: '同時', critical: '一定要', option: '或是', break: '中止', rect: '' };
  for (const s of m.steps) {
    if (s.type === 'end') { body += `<path d="M0 ${y + 4}H${right}" stroke="var(--line-2)" stroke-width="1"/>`; y += 16; continue; }
    if (s.type === 'mark') { const t = [WORD[s.word], s.text].filter(Boolean).join('：'); y += 12; body += `<path d="M0 ${y}H${right}" stroke="var(--line-2)" stroke-width="1"/>${t ? tag(t, Math.min(right / 2, 20 + measure(t, 12, 400) / 2), y) : ''}`; y += 16; continue; }
    const rows = textOf(s);
    if (s.type === 'note') { const xs = s.over.map((id) => at.get(id)), w = Math.max(90, Math.max(...rows.map((t) => measure(t, 13, 400))) + 24, Math.max(...xs) - Math.min(...xs) + 60), c = (Math.min(...xs) + Math.max(...xs)) / 2, h = rows.length * 18 + 12; body += `<rect x="${c - w / 2}" y="${y}" width="${w}" height="${h}" rx="7" fill="var(--cheese-soft)"/>${words(rows, c, y + h / 2, { size: 13, weight: 400, lh: 18 })}`; y += h + 14; continue; }
    const a = at.get(s.from), b = at.get(s.to), h = rows.length * 17;
    if (s.from === s.to) { y += 8; const pts = [{ x: a, y }, { x: a + 30, y }, { x: a + 30, y: y + Math.max(20, h) }, { x: a + 3, y: y + Math.max(20, h) }]; body += path(roundPath(pts, 7), s.dash) + head(pts, 'arrow') + words(rows, a + 40, y + Math.max(20, h) / 2, { size: 13, weight: 400, anchor: 'start', lh: 17 }); y += Math.max(20, h) + 20; continue; }
    y += h + 6; const pts = [{ x: a, y }, { x: b + (b > a ? -2 : 2), y }];
    body += (rows.length ? words(rows, (a + b) / 2, y - 6 - h / 2, { size: 13, weight: 400, lh: 17 }) : '') + path(`M${pts[0].x} ${y}L${pts[1].x} ${y}`, s.dash) + head(pts, 'arrow'); y += 20;
  }
  const tops = m.people.map((p, i) => { const c = at.get(p.id); return `<path d="M${c} 38V${y + 6}" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="3 5"/><rect x="${c - boxW[i] / 2}" y="0" width="${boxW[i]}" height="38" rx="10" fill="var(--surface)" stroke="var(--line)" stroke-width="1.3"/>${words([p.text], c, 19, { weight: 600 })}`; }).join('');
  return wrapSvg(tops + body, -14, -14, right + 28, y + 34);
}
/** narrow：畫面窄時，沒有指定方向的流程圖改成由上往下 */
export function drawDiagram(m, { narrow = false } = {}) { return m.kind === 'sequence' ? drawSequence(m) : m.kind === 'class' ? drawClass(m) : drawFlow(m, m.dir || (narrow || m.nodes.length > 6 ? 'TB' : 'LR')); }
/** 把 CSS 變數換成現在主題真正的顏色，存成檔案或放進別的文件才有顏色 */
export function solidSvg(svg, el = document.documentElement) { const css = getComputedStyle(el), get = (n, d) => { const v = css.getPropertyValue(n).trim(); return v.startsWith('var(') ? get(/--[\w-]+/.exec(v)[0], d) : v || d || '#888'; }; return svg.replace(/var\((--[\w-]+)(?:,\s*var\((--[\w-]+)\))?\)/g, (_, a, b) => get(a, b && get(b))); }
export async function svgToPng(svg, w, h, { scale = 2, bg } = {}) {
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode();
  const c = document.createElement('canvas'); c.width = w * scale; c.height = h * scale; const g = c.getContext('2d'); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); } g.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('圖片太大，存不了'))), 'image/png'));
}
