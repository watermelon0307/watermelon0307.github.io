// 圖面 → HTML 字串。樣式全部寫在標籤上，所以同一段字串可以放進畫面、縮圖、播放、列印和單一網頁檔。
//   paint(scene, { url（圖片代號 → 網址）, chart（圖表 → SVG 字串）, edit（顯示提示字）, links（連結可以點）, only })
import { escapeHtml, escapeText, isSafeHref } from '../../fmt/chars.mjs';
import { inlineTokens } from '../../fmt/blocks.mjs';
import { inlineToHtml } from '../../fmt/html.mjs';
import { PALETTE } from '../../fmt/palette.mjs';
import { shapeCommands, toPath, shapeName } from '../../canvas/shapes.mjs';
import { fontOf } from '../../core/fonts.mjs';
import { mix } from './kit.mjs';
import { plain, cutText } from './measure.mjs';

const TC = "'Noto Sans TC','PingFang TC','Noto Sans CJK TC','Microsoft JhengHei UI','Microsoft JhengHei',system-ui,sans-serif";
const STACKS = { noto: "'Inter'," + TC, mono: "'JetBrains Mono','Inter'," + TC };
export const stackOf = (id) => (STACKS[id] || fontOf(id).stack || STACKS.noto).replace(/"/g, "'");
const n = (v) => String(Math.round(v * 100) / 100), px = (v) => n(v) + 'px', alpha = (hex, a) => { const v = parseInt(hex.slice(1), 16); return `rgba(${v >> 16},${(v >> 8) & 255},${v & 255},${a})`; };
const box = (e) => `position:absolute;left:${px(e.x)};top:${px(e.y)};width:${px(e.w)};height:${px(e.h)};box-sizing:border-box;${e.rot ? `transform:rotate(${n(e.rot)}deg);` : ''}${e.op ? `opacity:${e.op};` : ''}`;

/** 粗體、螢光、顏色這些 → 直接帶樣式的標籤 */
export function inline(content, C, { links = false } = {}) {
  const run = (list) => list.map((k) => {
    const kids = () => (k.children ? run(k.children) : escapeText(k.text || '')), wrap = (tag, css) => `<${tag} style="${css}">${kids()}</${tag}>`;
    switch (k.t) {
      case 'text': return escapeText(k.text).replace(/\n/g, '<br>');
      case 'br': return '<br>';
      case 'bold': return wrap('b', 'font-weight:700');
      case 'italic': return wrap('i', 'font-style:italic');
      case 'strike': return wrap('s', 'text-decoration:line-through');
      case 'underline': return wrap('u', 'text-decoration:underline;text-underline-offset:.16em;text-decoration-thickness:.06em');
      case 'mark': return wrap('span', `background:${mix(C.bg, C.accent, C.dark ? 0.4 : 0.5)};padding:0 .12em;border-radius:.12em`);
      case 'sub': case 'sup': return wrap(k.t, 'font-size:.7em;line-height:0');
      case 'code': case 'kbd': return `<code style="font-family:${STACKS.mono};font-size:.88em;background:${mix(C.bg, C.ink, 0.08)};padding:.08em .3em;border-radius:.2em;color:inherit">${escapeText(k.text)}</code>`;
      case 'color': return wrap('span', `color:${PALETTE[k.color]?.[C.dark ? 'textDark' : 'text'] || 'inherit'}`);
      case 'bg': return wrap('span', `background:${PALETTE[k.color]?.[C.dark ? 'dark' : 'bg'] || 'none'};padding:0 .12em;border-radius:.12em`);
      case 'link': return links && isSafeHref(k.href) ? `<a href="${escapeHtml(k.href)}" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline;text-underline-offset:.16em">${kids()}</a>` : wrap('span', 'text-decoration:underline;text-underline-offset:.16em');
      case 'math': return inlineToHtml(k.display ? `$$${k.text}$$` : `$${k.text}$`, {});
      case 'comment': return '';
      default: return kids();
    }
  }).join('');
  return run(inlineTokens(String(content ?? '')));
}

// ── 文字 ──
const SVG = (w, h, body, css = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${n(w)}" height="${n(h)}" viewBox="0 0 ${n(w)} ${n(h)}" style="position:absolute;overflow:visible;${css}">${body}</svg>`;
/** 項目符號：em 為單位畫在行首，量好垂直置中 */
function marker(p, e, C, at) {
  const mid = e.lh / 2, spot = (w, h, css) => `<span aria-hidden="true" style="position:absolute;left:${n(at)}em;top:${n(mid - h / 2)}em;width:${n(w)}em;height:${n(h)}em;${css}"></span>`, main = e.markColor || (e.color === C.ink ? C.mark : e.color);
  switch (p.mark) {
    case 'dot': return spot(0.32, 0.32, `border-radius:50%;background:${main}`);
    case 'dash': return spot(0.56, 0.085, `background:${main}`);
    case 'bar': return spot(0.13, 0.82, `background:${main};border-radius:.06em`);
    case 'square': return spot(0.3, 0.3, `background:${main}`);
    case 'pill': return spot(0.44, 0.44, `border-radius:50%;background:${main}`);
    case 'mini': return spot(0.2, 0.2, `border-radius:50%;background:${mix(e.color, C.bg, 0.45)}`);
    case 'thin': return spot(0.34, 0.06, `background:${mix(e.color, C.bg, 0.45)}`);
    case 'num': return `<span style="position:absolute;left:${n(at)}em;top:0;font-family:${stackOf(e.numFace || 'noto')};font-weight:600;color:${e.color === C.ink ? C.text : e.color}">${escapeText(p.label)}</span>`;
    default: return '';
  }
}
function textBox(e, scene, o) {
  const C = scene.C, face = scene.F[e.font] || e.font, bad = e.ghost, tag = e.path === 'title' ? ' role="heading" aria-level="2"' : '';
  const css = `${box(e)}display:flex;flex-direction:column;justify-content:${{ middle: 'center', bottom: 'flex-end' }[e.valign] || 'flex-start'};text-align:${e.align || 'left'};font-family:${stackOf(face)};font-size:${px(e.size)};font-weight:${e.weight || 400};line-height:${n(e.lh)};color:${e.color};letter-spacing:${e.track ? n(e.track) + 'em' : 'normal'};white-space:pre-wrap;overflow-wrap:anywhere;line-break:strict;${e.font === 'title' && (scene.T.id !== 'memo' || e.path !== 'title') ? 'text-wrap:balance;' : ''}${e.fill ? `background:${e.fill};` : ''}${e.pad ? `padding:${px(e.pad)};` : ''}${e.r ? `border-radius:${px(e.r)};` : ''}`;
  if (bad) return `<div${attrs(e, o)} data-ghost="1" style="${css}opacity:.42"><div>${escapeText(e.ph || '')}</div></div>`;
  const body = e.paras.map((p, i) => {
    const s = (p.k || 1), step = p.step ? ` data-b="${p.step}"` : '', hang = (p.in || 0) / s, at = hang - (p.mark === 'num' && hang > 1.3 ? 1.3 : Math.min(hang, 1.15 / s)) + (p.mark === 'dot' || p.mark === 'square' || p.mark === 'mini' ? 0.16 : 0.04);
    return `<div${step}${e.list ? ` data-k="${escapeHtml(keyOf(p.t))}"` : ''}${tag} style="position:relative;${s !== 1 ? `font-size:${n(s)}em;` : ''}${i && p.gap ? `margin-top:${n(p.gap / s)}em;` : ''}${hang ? `padding-left:${n(hang)}em;` : ''}">${p.mark ? marker(p, { ...e, numFace: scene.F.num }, C, at) : ''}${p.cut ? cutText(p).split('\n').map((t) => inline(t, C, o)).join('<br>') : inline(p.t, C, o) || '&#8203;'}</div>`;
  }).join('');
  return `<div${attrs(e, o)} style="${css}">${body}</div>`;
}
const keyOf = (t) => 't:' + plain(t).trim().slice(0, 60);
/** data-p：對應哪個欄位　data-k：換頁時認得「同一個東西」　data-b：第幾步出現 */
function attrs(e, o) {
  const key = e.deco && !e.free ? '' : e.k === 'text' ? (e.list && e.paras?.length > 1 ? '' : keyOf(e.paras?.map((p) => p.t).join('\n') || '')) : e.k === 'img' ? 'i:' + (e.src || '') : e.free ? 'e:' + e.id : '';
  return `${o.edit && e.path ? ` data-p="${escapeHtml(e.path)}"` : ''}${key && !e.ghost ? ` data-k="${escapeHtml(key)}"` : ''}${e.step ? ` data-b="${e.step}"` : ''}${e.deco ? ' data-d="1"' : ''}`;
}

// ── 圖、形狀、線 ──
const PIC = '<path d="M3 5.5A2.5 2.5 0 0 1 5.5 3h13A2.5 2.5 0 0 1 21 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 18.5zM3.5 17l4.6-4.6a2 2 0 0 1 2.8 0L17 18.5M14 15.5l1.6-1.6a2 2 0 0 1 2.8 0L21 16.5M15.5 8.5h.01" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>';
function image(e, scene, o) {
  const C = scene.C, r = e.r ? `border-radius:${px(e.r)};` : '';
  if (e.ghost) { const s = Math.min(48, e.w * 0.3, e.h * 0.3); return `<div${attrs(e, o)} data-ghost="1" style="${box(e)}${r}background:${mix(C.bg, C.ink, 0.045)};color:${C.sub};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${px(s * 0.25)};font-family:${stackOf(scene.F.body)};font-size:${px(Math.max(15, s * 0.42))}"><svg width="${n(s)}" height="${n(s)}" viewBox="0 0 24 24">${PIC}</svg>${escapeText(e.ph)}</div>`; }
  const src = o.url(e.src), frame = e.border ? `padding:${px(Math.min(e.w, e.h) * 0.028)};background:#fff;box-shadow:0 2px 10px rgba(40,34,28,.2);` : '';
  const img = src ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(e.alt || '')}" draggable="false" style="display:block;width:100%;height:100%;object-fit:${e.fit === 'contain' ? 'contain' : 'cover'};object-position:${n(e.fx)}% ${n(e.fy)}%;${r}">` : `<div style="width:100%;height:100%;${r}background:${mix(C.bg, C.ink, 0.06)}"></div>`;
  return `<div${attrs(e, o)} style="${box(e)}${frame}">${img}${e.dim ? `<div style="position:absolute;inset:0;background:${alpha(scene.bg, e.dim)}"></div>` : ''}</div>`;
}
function shape(e, scene, o) {
  const edge = e.line ? `${px(e.lw || 1.5)} ${e.dash ? 'dashed' : 'solid'} ${e.line}` : '', fill = e.grad ? `background:linear-gradient(to bottom,${e.grad.map(([at, a]) => `${alpha(e.fill, a)} ${n(at * 100)}%`).join(',')});` : e.fill ? `background:${e.fill};` : '', words = e.t ? `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:${px(Math.min(e.w, e.h) * 0.08)};font-family:${stackOf(scene.F.body)};font-size:${px(e.size || 24)};line-height:1.4;font-weight:${e.weight || 500};color:${e.color || inkFor(e.fill, scene)};white-space:pre-wrap;overflow-wrap:anywhere"><div>${inline(e.t, scene.C, o)}</div></div>` : '';
  if (['rect', 'round', 'ellipse'].includes(e.s)) return `<div${attrs(e, o)} style="${box(e)}${fill}${edge ? `border:${edge};` : ''}border-radius:${e.s === 'ellipse' ? '50%' : px(e.r || (e.s === 'round' ? 16 : 0))}">${words}</div>`;
  // 外框之外還有細節線的（圓柱的上緣、文件的折角）：沒有外框色就用深一點的底色描
  const { outline, detail } = shapeCommands(shapeName(e.s), e.w, e.h), lw = e.lw || 1.5, at = { inset: e.line ? lw / 2 : 0, w: e.w, h: e.h }, pen = (c) => ` stroke="${c}" stroke-width="${n(lw)}" stroke-linejoin="round" stroke-linecap="round"${e.dash ? ` stroke-dasharray="${n(lw * 3)}"` : ''}`;
  return `<div${attrs(e, o)} style="${box(e)}">${SVG(e.w, e.h, `<path d="${toPath(outline, at)}" fill="${e.fill || 'none'}"${e.line ? pen(e.line) : ''}/>${detail?.length ? `<path d="${toPath(detail, at)}" fill="none"${pen(e.line || (e.fill ? mix(e.fill, scene.C.ink, 0.3) : scene.C.ink))}/>` : ''}`, 'left:0;top:0')}${words}</div>`;
}
const inkFor = (fill, scene) => { if (!fill) return scene.C.ink; const v = parseInt(fill.slice(1), 16); return 0.299 * (v >> 16) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255) > 150 ? (scene.C.dark ? '#201d19' : scene.C.ink) : '#ffffff'; };
/** 箭頭的三個角 */
export function arrowHead(x1, y1, x2, y2, lw) { const a = Math.atan2(y2 - y1, x2 - x1), s = Math.max(9, lw * 4), p = (d, w) => [x2 - Math.cos(a) * d + Math.sin(a) * w, y2 - Math.sin(a) * d - Math.cos(a) * w]; return [[x2, y2], p(s, s * 0.42), p(s, -s * 0.42)]; }
function line(e, o) {
  const x = Math.min(e.x1, e.x2), y = Math.min(e.y1, e.y2), w = Math.max(1, Math.abs(e.x2 - e.x1)), h = Math.max(1, Math.abs(e.y2 - e.y1)), at = (a, b) => [a - x, b - y], [ax, ay] = at(e.x1, e.y1), [bx, by] = at(e.x2, e.y2), len = Math.hypot(bx - ax, by - ay) || 1, cut = Math.max(9, e.lw * 4) * 0.7, end = (on, x1, y1, x2, y2) => (on === 'arrow' ? [x2 - ((x2 - x1) / len) * cut, y2 - ((y2 - y1) / len) * cut] : [x2, y2]);
  const [sx, sy] = end(e.a1, bx, by, ax, ay), [ex, ey] = end(e.a2, ax, ay, bx, by), tip = (on, x1, y1, x2, y2) => (on === 'arrow' ? `<polygon points="${arrowHead(x1, y1, x2, y2, e.lw).map((p) => p.map(n).join(',')).join(' ')}" fill="${e.color}"/>` : on === 'dot' ? `<circle cx="${n(x2)}" cy="${n(y2)}" r="${n(e.lw * 1.8)}" fill="${e.color}"/>` : '');
  return `<div${attrs(e, o)} style="position:absolute;left:${px(x)};top:${px(y)};width:${px(w)};height:${px(h)};${e.op ? `opacity:${e.op}` : ''}">${SVG(w, h, `<path d="M${n(sx)} ${n(sy)}L${n(ex)} ${n(ey)}" stroke="${e.color}" stroke-width="${n(e.lw)}" fill="none"${e.dash ? ` stroke-dasharray="${n(e.lw * 3)} ${n(e.lw * 2.4)}"` : ''}/>${tip(e.a1, bx, by, ax, ay)}${tip(e.a2, ax, ay, bx, by)}`, 'left:0;top:0')}</div>`;
}

// ── 表格、圖表 ──
function table(e, scene, o) {
  const C = scene.C, cols = e.widths.length, rows = e.rows.map((r, i) => {
    const top = e.head && i === 0, last = i === e.rows.length - 1;
    return `<tr style="height:${px(e.heights[i])};${top && e.headFill ? `background:${e.headFill};` : ''}">${Array.from({ length: cols }, (_, j) => {
      const edge = e.look === 'rule' ? `border-top:${i === 0 ? `2.4px solid ${C.ink}` : 'none'};border-bottom:${top || last ? `${last ? 2.4 : 1.4}px solid ${C.ink}` : `1px solid ${C.line}`};` : `border-bottom:${last || (top && e.headFill) ? 'none' : `1.2px solid ${C.line}`};`;
      return `<td${o.edit ? ` data-cell="${i}:${j}"` : ''} style="box-sizing:border-box;padding:${px(e.py)} ${px(e.px)};text-align:${e.align[j]};vertical-align:middle;font-weight:${top || (j === 0 && cols > 2) ? e.bold : 400};color:${top ? e.headColor : C.ink};${edge}">${inline(r[j] ?? '', C, o)}</td>`;
    }).join('')}</tr>`;
  }).join('');
  return `<div${attrs(e, o)} style="${box(e)}overflow:visible"><table style="border-collapse:collapse;table-layout:fixed;width:100%;font-family:${stackOf(scene.F.body)};font-size:${px(e.size)};line-height:1.45;color:${C.ink};margin:0;overflow-wrap:anywhere;white-space:pre-wrap;line-break:strict;border-spacing:0;background:none"><colgroup>${e.widths.map((w) => `<col style="width:${n(w * 100)}%">`).join('')}</colgroup><tbody>${rows}</tbody></table></div>`;
}
const chartBox = (e, scene, o) => `<div${attrs(e, o)} style="${box(e)}">${o.chart(e, scene) || ''}</div>`;

/** 方格紙：用線畫，印出來才清楚 */
function gridSvg({ gap, color }, W, H) { let d = ''; for (let x = gap; x < W; x += gap) d += `M${n(x)} 0V${n(H)}`; for (let y = gap; y < H; y += gap) d += `M0 ${n(y)}H${n(W)}`; return SVG(W, H, `<path d="${d}" stroke="${color}" stroke-width="1" fill="none"/>`, 'left:0;top:0'); }

const same = (x) => x;
export function paint(scene, opts = {}) {
  const o = { url: same, chart: () => '', edit: false, links: false, ...opts };
  return (scene.grid ? gridSvg(scene.grid, scene.W, scene.H) : '') + scene.els.map((e) => {
    if (e.ghost && !o.edit) return '';
    if (o.only && !o.only(e)) return '';
    return e.k === 'text' ? textBox(e, scene, o) : e.k === 'img' ? image(e, scene, o) : e.k === 'shape' ? shape(e, scene, o) : e.k === 'line' ? line(e, o) : e.k === 'table' ? table(e, scene, o) : chartBox(e, scene, o);
  }).join('');
}
/** 整張（含底色），放進任何地方都是固定大小；外面再用 transform 縮放 */
export const paintPage = (scene, opts) => `<div class="sl-pg" style="position:relative;width:${scene.W}px;height:${scene.H}px;overflow:hidden;background:${scene.bg};color:${scene.C.ink};font-kerning:normal;-webkit-text-size-adjust:100%">${paint(scene, opts)}</div>`;
export const fontsIn = (scene) => [...new Set(scene.els.filter((e) => e.k !== 'img' && e.k !== 'line').map((e) => scene.F[e.font || 'body'] || 'noto'))];
