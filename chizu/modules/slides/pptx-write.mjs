// 簡報 → .pptx。讀的是和畫面同一份圖面：字、圖、形狀、線、表格、圖表都是真的物件，在 PowerPoint 裡點了就能改。
//   deckToPptx(deck, { asset(src) → { bytes, type:'png'|'jpeg'|'gif', w, h } | null, fontName(id), now }) → Promise<Uint8Array>
//   裝飾和底色放進「版面配置」，改字時不會不小心點到；標題與重點接在預留位置上，大綱檢視看得到。
import { escapeXml as X, isSafeHref } from '../../fmt/chars.mjs';
import { inlineTokens } from '../../fmt/blocks.mjs';
import { PALETTE } from '../../fmt/palette.mjs';
import { zip } from '../../fmt/zip.mjs';
import { sceneOf } from './scene.mjs';
import { norm, sectionsOf, layoutOf } from './model.mjs';
import { mix } from './kit.mjs';
import { plain, wrap, cutText } from './measure.mjs';
import { NS, HEAD, PML, TREE, rels, holder, officeFont, themeXml, masterXml, notesMasterXml, CORE, APP } from './pptx-parts.mjs';
import { chartXml, bookOf } from './pptx-chart.mjs';

const E = (px) => Math.round((Number.isFinite(px) ? px : 0) * 9525), pt = (px) => Math.max(100, Math.round((px * 75) / 50) * 50), isHex = (c) => /^#[0-9a-f]{6}$/i.test(c || '');
const PRST = { rect: 'rect', round: 'roundRect', pill: 'roundRect', ellipse: 'ellipse', triangle: 'triangle', diamond: 'diamond', hexagon: 'hexagon', star: 'star5', cloud: 'cloud', parallelogram: 'parallelogram', cylinder: 'can', document: 'flowChartDocument' };
const BUL = { dot: ['•', 110], dash: ['–', 100], bar: ['▎', 90], square: ['■', 62], pill: ['●', 80], mini: ['•', 90], thin: ['–', 90] };

/** 一份檔案共用的東西：顏色對照、圖片、連結 */
function newPart(C, F, faces) { return { C, F, faces, id: 1, rel: [], link(type, target, out) { const hit = this.rel.find((r) => r[1] === type && r[2] === target); if (hit) return hit[0]; const id = 'rId' + (this.rel.length + 1); this.rel.push([id, type, target, out]); return id; } }; }
/** 和主題色一樣的就用主題色：對方在 PowerPoint 換配色時會一起變 */
function color(P, hex, a) {
  const c = String(hex).toLowerCase(), C = P.C, i = C.series.indexOf(c), name = c === C.ink ? 'tx1' : c === C.bg ? 'bg1' : i >= 0 ? 'accent' + (i + 1) : c === C.text ? 'tx2' : c === C.panel ? 'bg2' : '', alpha = a !== undefined && a < 1 ? `<a:alpha val="${Math.round(a * 100000)}"/>` : '';
  return name ? `<a:schemeClr val="${name}">${alpha}</a:schemeClr>` : `<a:srgbClr val="${c.slice(1).toUpperCase()}">${alpha}</a:srgbClr>`;
}
const fill = (P, c, a) => (isHex(c) ? `<a:solidFill>${color(P, c, a)}</a:solidFill>` : '<a:noFill/>');
const xfrm = (e, tag = 'a:xfrm', more = '') => `<${tag}${e.rot ? ` rot="${Math.round(e.rot * 60000)}"` : ''}${more}><a:off x="${E(e.x)}" y="${E(e.y)}"/><a:ext cx="${Math.max(0, E(e.w))}" cy="${Math.max(0, E(e.h))}"/></${tag}>`;
const pen = (P, c, lw, dash, a, more = '') => (isHex(c) ? `<a:ln w="${E(lw || 1.5)}">${fill(P, c, a)}${dash ? '<a:prstDash val="dash"/>' : ''}${more}</a:ln>` : '<a:ln><a:noFill/></a:ln>');

// ── 文字 ──
function runs(P, t, st) {
  const out = [], put = (s, o) => { if (s) out.push(`<a:r>${rPr(P, o)}<a:t>${X(s)}</a:t></a:r>`); };
  const walk = (list, o) => { for (const k of list) { const kids = (m) => (k.children ? walk(k.children, { ...o, ...m }) : put(k.text, { ...o, ...m }));
    if (k.t === 'text') k.text.split('\n').forEach((s, i) => { if (i) out.push(`<a:br>${rPr(P, o)}</a:br>`); put(s, o); }); else if (k.t === 'br') out.push(`<a:br>${rPr(P, o)}</a:br>`); else if (k.t === 'comment') continue; else if (k.t === 'math' || k.t === 'code' || k.t === 'kbd') put(k.text, { ...o, mono: k.t !== 'math' });
    else kids({ bold: { b: true }, italic: { i: true }, strike: { s: true }, underline: { u: true }, mark: { hl: mix(P.C.bg, P.C.accent, P.C.dark ? 0.4 : 0.5) }, sub: { base: -25000 }, sup: { base: 30000 }, color: { c: PALETTE[k.color]?.[P.C.dark ? 'textDark' : 'text'] || o.c }, bg: { hl: PALETTE[k.color]?.[P.C.dark ? 'dark' : 'bg'] }, link: isSafeHref(k.href) && /^(https?:|mailto:)/i.test(k.href || '') ? { href: k.href } : {} }[k.t] || {}); } };
  walk(inlineTokens(String(t ?? '')), st); return out.join('');
}
function rPr(P, o, tag = 'a:rPr') {
  const face = o.mono ? '<a:latin typeface="Consolas"/>' : o.num ? `<a:latin typeface="${X(P.faces.num[0])}"/><a:ea typeface="${X(P.faces.num[1])}"/>` : `<a:latin typeface="+${o.major ? 'mj' : 'mn'}-lt"/><a:ea typeface="+${o.major ? 'mj' : 'mn'}-ea"/>`;
  return `<${tag} lang="zh-TW" altLang="en-US" sz="${pt(o.size)}" b="${o.b ? 1 : 0}"${o.i ? ' i="1"' : ''}${o.u ? ' u="sng"' : ''}${o.s ? ' strike="sngStrike"' : ''}${o.track ? ` spc="${Math.round(o.track * o.size * 75)}"` : ''}${o.base ? ` baseline="${o.base}"` : ''}>${fill(P, o.c)}${isHex(o.hl) ? `<a:highlight><a:srgbClr val="${o.hl.slice(1).toUpperCase()}"/></a:highlight>` : ''}${face}${o.href ? `<a:hlinkClick r:id="${P.link('hyperlink', o.href, true)}"/>` : ''}</${tag}>`;
}
const styleOf = (e, k = 1) => ({ size: e.size * k, b: (e.weight || 400) >= 600, c: e.color, major: e.font === 'title', num: e.font === 'num' || e.font === 'mono', track: e.track });
function para(P, e, p, i) {
  const st = styleOf(e, p.k || 1), hang = (p.in || 0) * e.size, back = p.mark ? Math.min(hang, (p.mark === 'num' && p.in > 1.3 ? 1.3 : 1.15) * e.size) : 0, natural = P.faces[e.font === 'title' ? 'title' : 'body'][2], b = BUL[p.mark], main = e.markColor || (e.color === P.C.ink ? P.C.mark : e.color);
  const bullet = b ? `<a:buClr>${color(P, main)}</a:buClr><a:buSzPct val="${b[1]}000"/><a:buFont typeface="Arial"/><a:buChar char="${b[0]}"/>` : p.mark === 'num' ? `<a:buClr>${color(P, e.color === P.C.ink ? P.C.text : e.color)}</a:buClr><a:buFont typeface="+mj-lt"/><a:buAutoNum type="arabicPeriod"${/^\d+/.test(p.label) && !P.nums ? ` startAt="${parseInt(p.label, 10)}"` : ''}/>` : '<a:buNone/>';
  const body = runs(P, p.t, st); return `<a:p><a:pPr marL="${E(hang)}" indent="${-E(back)}" algn="${{ center: 'ctr', right: 'r' }[e.align] || 'l'}"${p.lv ? ` lvl="${Math.min(8, p.lv)}"` : ''}><a:lnSpc><a:spcPct val="${Math.round((e.lh / natural) * 100000)}"/></a:lnSpc><a:spcBef><a:spcPts val="${i ? Math.round((p.gap || 0) * e.size * 75) : 0}"/></a:spcBef>${bullet}</a:pPr>${body}${body ? '' : rPr(P, st, 'a:endParaRPr')}</a:p>`;
}
const bodyPr = (e, pad = 0) => `<a:bodyPr wrap="square" lIns="${E(pad)}" tIns="${E(pad)}" rIns="${E(pad)}" bIns="${E(pad)}" rtlCol="0" anchor="${{ middle: 'ctr', bottom: 'b' }[e.valign] || 't'}"><a:normAutofit/></a:bodyPr><a:lstStyle/>`;
function textSp(P, e, name, ph = '') {
  // 不同電腦的字寬差一點點：靠左、只有一行的多留半個字，才不會突然折行
  const one = e.align !== 'center' && e.align !== 'right' && !e.fill && e.x + e.w + e.size * 0.5 < P.W ? { ...e, w: e.w + e.size * 0.5 } : e;
  const num = e.role === 'no' ? (() => { const [a, b] = String(e.paras[0].t).split(String(P.n)), st = styleOf(e); return `<a:p><a:pPr algn="${{ center: 'ctr', right: 'r' }[e.align] || 'l'}"><a:buNone/></a:pPr>${a ? runs(P, a, st) : ''}<a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum">${rPr(P, st)}<a:t>${P.n}</a:t></a:fld>${b ? runs(P, b, st) : ''}</a:p>`; })() : '';
  return `<p:sp><p:nvSpPr><p:cNvPr id="${++P.id}" name="${X(name)}"/><p:cNvSpPr${ph ? '><a:spLocks noGrp="1"/></p:cNvSpPr>' : ' txBox="1"/>'}<p:nvPr>${ph}</p:nvPr></p:nvSpPr><p:spPr>${xfrm(one)}${geom(e.r ? 'round' : 'rect', e)}${fill(P, e.fill)}</p:spPr><p:txBody>${bodyPr(e, e.pad)}${num || e.paras.map((p, i) => para(P, e, p.cut ? { ...p, t: cutText(p) } : p, i)).join('')}</p:txBody></p:sp>`;
}

// ── 形狀、圖、線、表格 ──
const geom = (s, e) => { const r = s === 'pill' ? 50000 : s === 'round' ? Math.min(50000, Math.round(((e.r ?? 16) / Math.max(1, Math.min(e.w, e.h))) * 100000)) : 0; return `<a:prstGeom prst="${PRST[s] || 'rect'}"><a:avLst>${PRST[s] === 'roundRect' ? `<a:gd name="adj" fmla="val ${r}"/>` : ''}</a:avLst></a:prstGeom>`; };
function shapeSp(P, e, name) {
  const paint = e.grad && isHex(e.fill) ? `<a:gradFill rotWithShape="1"><a:gsLst>${e.grad.map(([at, a]) => `<a:gs pos="${Math.round(at * 100000)}">${color(P, e.fill, a)}</a:gs>`).join('')}</a:gsLst><a:lin ang="5400000" scaled="0"/></a:gradFill>` : fill(P, e.fill, e.op);
  const ink = e.color || (isHex(e.fill) ? inkOver(e.fill, P.C) : P.C.ink), t = { size: e.size || 24, weight: e.weight || 500, color: ink, align: 'center', valign: 'middle', lh: 1.4, font: 'body' };
  return `<p:sp><p:nvSpPr><p:cNvPr id="${++P.id}" name="${X(name)}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${xfrm(e)}${geom(e.s, e)}${paint}${pen(P, e.line, e.lw, e.dash)}</p:spPr><p:txBody>${bodyPr(t, Math.min(e.w, e.h) * 0.08)}${String(e.t || '').split('\n').map((x, i) => para(P, t, { t: x }, i)).join('')}</p:txBody></p:sp>`;
}
const inkOver = (hex, C) => { const v = parseInt(hex.slice(1), 16); return 0.299 * (v >> 16) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255) > 150 ? (C.dark ? '#201d19' : C.ink) : '#ffffff'; };
function lineSp(P, e) {
  const x = Math.min(e.x1, e.x2), y = Math.min(e.y1, e.y2), flip = `${e.x2 < e.x1 ? ' flipH="1"' : ''}${e.y2 < e.y1 ? ' flipV="1"' : ''}`, end = (tag, k) => (k ? `<a:${tag} type="${k === 'dot' ? 'oval' : 'triangle'}"/>` : '');
  return `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${++P.id}" name="線"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr>${xfrm({ x, y, w: Math.abs(e.x2 - e.x1), h: Math.abs(e.y2 - e.y1) }, 'a:xfrm', flip)}<a:prstGeom prst="line"><a:avLst/></a:prstGeom>${pen(P, e.color, e.lw, e.dash, e.op, end('headEnd', e.a1) + end('tailEnd', e.a2))}</p:spPr></p:cxnSp>`;
}
function picSp(P, e, pic) {
  let box = { ...e }, crop = ''; const ar = pic.w / pic.h || 1, br = e.w / e.h;
  if (e.fit === 'contain') { const w = Math.min(e.w, e.h * ar), h = w / ar; box = { ...e, x: e.x + ((e.w - w) * (e.fx ?? 50)) / 100, y: e.y + ((e.h - h) * (e.fy ?? 50)) / 100, w, h }; }
  else if (Math.abs(ar / br - 1) > 0.005) { const cut = ar > br ? 1 - br / ar : 1 - ar / br, a = Math.round(cut * ((ar > br ? e.fx : e.fy) ?? 50) * 1000), b = Math.round(cut * 100000) - a; crop = ar > br ? `<a:srcRect l="${a}" r="${b}"/>` : `<a:srcRect t="${a}" b="${b}"/>`; }
  const frame = e.border ? `<a:ln w="${E(Math.min(e.w, e.h) * 0.028)}"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:miter lim="800000"/></a:ln><a:effectLst><a:outerShdw blurRad="95250" dist="19050" dir="5400000" algn="t" rotWithShape="0"><a:srgbClr val="28221C"><a:alpha val="20000"/></a:srgbClr></a:outerShdw></a:effectLst>` : '', veil = e.dim ? shapeSp(P, { x: e.x, y: e.y, w: e.w, h: e.h, s: 'rect', fill: P.bg, op: e.dim }, '淡化') : '';
  return `<p:pic><p:nvPicPr><p:cNvPr id="${++P.id}" name="圖片" descr="${X(plain(e.alt || ''))}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${P.link('image', '../media/' + pic.name)}"/>${crop}<a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xfrm(box)}${geom(e.r ? 'round' : 'rect', { ...box, r: e.r })}${frame}</p:spPr></p:pic>${veil}`;
}
const frame = (P, e, name, uri, inside) => `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${++P.id}" name="${name}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>${xfrm(e, 'p:xfrm')}<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/${uri}">${inside}</a:graphicData></a:graphic></p:graphicFrame>`;
function tableSp(P, e) {
  const C = P.C, n = e.widths.length, last = e.rows.length - 1, side = (tag, c, w) => (c ? `<a:${tag} w="${E(w)}">${fill(P, c)}</a:${tag}>` : `<a:${tag} w="0"><a:noFill/></a:${tag}>`);
  const rows = e.rows.map((r, i) => { const top = e.head && i === 0, rule = e.look === 'rule', lt = rule && i === 0 ? side('lnT', C.ink, 2.4) : side('lnT'), lb = rule ? side('lnB', top || i === last ? C.ink : C.line, i === last ? 2.4 : top ? 1.4 : 1) : i === last || (top && e.headFill) ? side('lnB') : side('lnB', C.line, 1.2);
    return `<a:tr h="${E(e.heights[i])}">${Array.from({ length: n }, (_, j) => `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${String(r[j] ?? '').split('\n').map((t, q) => para(P, { size: e.size, weight: top || (j === 0 && n > 2) ? e.bold : 400, color: top ? e.headColor : C.ink, align: e.align[j], lh: 1.45, font: 'body' }, { t }, q)).join('')}</a:txBody><a:tcPr marL="${E(e.px)}" marR="${E(e.px)}" marT="${E(e.py)}" marB="${E(e.py)}" anchor="ctr">${side('lnL')}${side('lnR')}${lt}${lb}${top && e.headFill ? fill(P, e.headFill) : '<a:noFill/>'}</a:tcPr></a:tc>`).join('')}</a:tr>`; }).join('');
  return frame(P, e, '表格', 'table', `<a:tbl><a:tblPr${e.head ? ' firstRow="1"' : ''}/><a:tblGrid>${e.widths.map((w) => `<a:gridCol w="${E(e.w * w)}"/>`).join('')}</a:tblGrid>${rows}</a:tbl>`);
}
/** 方格紙：一個由很多線組成的圖形 */
function gridSp(P, g, W, H) { let d = ''; const go = (x1, y1, x2, y2) => { d += `<a:moveTo><a:pt x="${E(x1)}" y="${E(y1)}"/></a:moveTo><a:lnTo><a:pt x="${E(x2)}" y="${E(y2)}"/></a:lnTo>`; }; for (let x = g.gap; x < W; x += g.gap) go(x, 0, x, H); for (let y = g.gap; y < H; y += g.gap) go(0, y, W, y); return `<p:sp><p:nvSpPr><p:cNvPr id="${++P.id}" name="格線"/><p:cNvSpPr/><p:nvPr userDrawn="1"/></p:nvSpPr><p:spPr>${xfrm({ x: 0, y: 0, w: W, h: H })}<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="${E(W)}" h="${E(H)}" fill="none">${d}</a:path></a:pathLst></a:custGeom><a:noFill/>${pen(P, g.color, 1)}</p:spPr></p:sp>`; }

/** 主題的裝飾。疊在圖上面的不算：放進版面配置會跑到圖的後面 */
const fixedOf = (sc) => { const img = sc.els.findIndex((e) => e.k === 'img' && !e.ghost); return sc.els.filter((e, i) => e.base && (img < 0 || i < img)); };
/** 標題折成好幾行時每行差不多長，和畫面一樣 */
function balance(P, e) { const o = { font: P.F[e.font] || e.font, weight: e.weight, track: e.track || 0 }, t = e.paras[0]?.t || '', rows = wrap(t, e.w, e.size, o).length; if (rows < 2 || rows > 4 || t.includes('\n') || e.paras[0].cut) return e; let lo = e.w / rows, hi = e.w; for (let i = 0; i < 8; i++) { const mid = (lo + hi) / 2; if (wrap(t, mid, e.size, o).length > rows) lo = mid; else hi = mid; } const w = Math.min(e.w, hi + e.size * 0.35); return { ...e, w, x: e.align === 'center' ? e.x + (e.w - w) / 2 : e.align === 'right' ? e.x + e.w - w : e.x }; }
const TRANS = { fade: ['', '<p:fade/>'], push: ['', '<p:push dir="l"/>'], magic: ['p159', '<p159:morph option="byObject"/>'] };
function transition(kind, auto) {
  const t = TRANS[kind], adv = auto?.on ? ` advTm="${Math.round((auto.sec || 8) * 1000)}"` : ''; if (!t) return adv ? `<p:transition${adv}/>` : '';
  return t[0] ? `<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice xmlns:p159="http://schemas.microsoft.com/office/powerpoint/2015/09/main" Requires="p159"><p:transition spd="slow"${adv}>${t[1]}</p:transition></mc:Choice><mc:Fallback><p:transition spd="slow"${adv}><p:fade/></p:transition></mc:Fallback></mc:AlternateContent>` : `<p:transition spd="med"${adv}>${t[1]}</p:transition>`;
}
const guid = (n) => `{${(0xa1b2c300 + n).toString(16).toUpperCase()}-4F1E-4C1A-9D3B-7E5A00C41200}`;

export async function deckToPptx(deck, { asset = async () => null, fontName = (id) => id, now = new Date() } = {}) {
  const files = {}, types = [], media = new Map(), layouts = [], first = sceneOf(deck, 0), { W, H } = first, C = first.C, faces = { title: officeFont(first.F.title, fontName), body: officeFont(first.F.body, fontName), num: officeFont(first.F.num, fontName) }, N = deck.slides.length; let charts = 0, notes = 0;
  const pictureOf = async (src) => { if (!media.has(src)) { const a = await asset(src).catch(() => null); media.set(src, a && { ...a, name: `image${media.size + 1}.${a.type === 'jpeg' ? 'jpg' : a.type}` }); if (a) files['ppt/media/' + media.get(src).name] = a.bytes; } return media.get(src); };
  /** 一樣東西 → XML */
  const draw = async (P, e, ph) => {
    if (e.ghost) return ''; if (e.k === 'text') return textSp(P, e.font === 'title' && !e.list && P.look !== 'memo' ? balance(P, e) : e, e.path === 'title' ? '標題' : e.role === 'no' ? '頁碼' : e.deco ? '頁首頁尾' : '文字', ph); if (e.k === 'shape') return shapeSp(P, e, e.deco ? '裝飾' : '形狀'); if (e.k === 'line') return lineSp(P, e); if (e.k === 'table') return tableSp(P, e);
    if (e.k === 'img') { const pic = await pictureOf(e.src); return pic ? picSp(P, e, pic) : ''; }
    if (e.k === 'chart') { const n = ++charts; files[`ppt/charts/chart${n}.xml`] = chartXml(e, P.C, mix(P.bg, P.C.ink, 0.16)); files[`ppt/charts/_rels/chart${n}.xml.rels`] = rels([['rId1', 'package', `../embeddings/sheet${n}.xlsx`]]); files[`ppt/embeddings/sheet${n}.xlsx`] = bookOf(e.rows); types.push([`/ppt/charts/chart${n}.xml`, 'application/vnd.openxmlformats-officedocument.drawingml.chart+xml']); return frame(P, e, '圖表', 'chart', `<c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="${P.link('chart', `../charts/chart${n}.xml`)}"/>`); }
    return '';
  };
  const bgXml = (P, c) => `<p:bg><p:bgPr>${fill(P, c)}<a:effectLst/></p:bgPr></p:bg>`, box = (e) => [E(e.x), E(e.y), E(e.w), E(e.h)];
  // 底色和裝飾一樣的投影片共用同一個版面配置
  const layoutFor = async (sc, s) => {
    const deco = fixedOf(sc), t = sc.els.find((e) => e.path === 'title'), list = sc.els.find((e) => e.path === 'items' && e.k === 'text'), no = sc.els.find((e) => e.role === 'no'), foot = sc.els.find((e) => e.role === 'foot'), key = JSON.stringify([sc.bg, sc.grid, deco.map(({ id, ...e }) => e), !!t, !!list, !!no, !!foot]), hit = layouts.find((l) => l.key === key); if (hit) return hit;
    const n = layouts.length + 1, P = Object.assign(newPart(C, sc.F, faces), { W, bg: sc.bg, n: 0 }), name = layoutOf(s.lay).name, same = layouts.filter((l) => l.base === name).length; let inside = sc.grid ? gridSp(P, sc.grid, W, H) : ''; for (const e of deco) inside += await draw(P, e);
    const holes = (t ? holder(++P.id, '標題', 'title', box(t), '標題') : '') + (list ? holder(++P.id, '內容', 'body', box(list), '內容', 1) : '') + (foot ? holder(++P.id, '頁尾', 'ftr', box(foot), '', 3) : '') + (no ? holder(++P.id, '頁碼', 'sldNum', box(no), '', 4) : '');
    files[`ppt/slideLayouts/slideLayout${n}.xml`] = `${HEAD}<p:sldLayout ${NS} preserve="1" userDrawn="1"><p:cSld name="${X(name + (same ? ` ${same + 1}` : ''))}">${bgXml(P, sc.bg)}<p:spTree>${TREE}${inside}${holes}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;
    files[`ppt/slideLayouts/_rels/slideLayout${n}.xml.rels`] = rels([...P.rel, ['rId' + (P.rel.length + 1), 'slideMaster', '../slideMasters/slideMaster1.xml']]); types.push([`/ppt/slideLayouts/slideLayout${n}.xml`, PML + 'slideLayout+xml']); const l = { key, n, base: name, title: !!t, body: !!list, no: !!no, foot: !!foot }; layouts.push(l); return l;
  };
  for (let i = 0; i < N; i++) {
    const s = norm(deck.slides[i]), sc = sceneOf(deck, i), l = await layoutFor(sc, s), P = Object.assign(newPart(sc.C, sc.F, faces), { W, bg: sc.bg, n: i + 1 }); P.C = { ...sc.C, ...(sc.C.bg === C.bg ? {} : { series: sc.C.series }) }; P.link('slideLayout', `../slideLayouts/slideLayout${l.n}.xml`); let body = '', usedT = false, usedB = false;
    const still = new Set(fixedOf(sc)), live = sc.els.filter((e) => !still.has(e)), rows = []; for (const e of live) { const g = e.free && s.els.find((x) => 'el:' + x.id === e.path)?.grp, last = rows.at(-1); if (g && last?.g === g) last.list.push(e); else rows.push({ g, list: [e] }); }
    for (const { g, list } of rows) {
      let part = ''; for (const e of list) { let ph = ''; if (e.path === 'title' && !usedT && !e.ghost) { ph = '<p:ph type="title"/>'; usedT = true; } else if (e.path === 'items' && e.k === 'text' && l.body && !usedB && !e.ghost) { ph = '<p:ph type="body" idx="1"/>'; usedB = true; } else if (e.role === 'no' && l.no) ph = '<p:ph type="sldNum" sz="quarter" idx="4"/>'; else if (e.role === 'foot' && l.foot) ph = '<p:ph type="ftr" sz="quarter" idx="3"/>'; part += await draw(P, e, ph); }
      if (g && list.length > 1) { const pos = list.map((e) => (e.k === 'line' ? [Math.min(e.x1, e.x2), Math.min(e.y1, e.y2), Math.max(e.x1, e.x2), Math.max(e.y1, e.y2)] : [e.x, e.y, e.x + e.w, e.y + e.h])), a = [0, 1].map((k) => Math.min(...pos.map((p) => p[k]))), b = [2, 3].map((k) => Math.max(...pos.map((p) => p[k]))), at = `x="${E(a[0])}" y="${E(a[1])}"`, size = `cx="${E(b[0] - a[0])}" cy="${E(b[1] - a[1])}"`; part = `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="${++P.id}" name="群組"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off ${at}/><a:ext ${size}/><a:chOff ${at}/><a:chExt ${size}/></a:xfrm></p:grpSpPr>${part}</p:grpSp>`; } body += part;
    }
    if (s.notes) { const n = ++notes; P.link('notesSlide', `../notesSlides/notesSlide${n}.xml`); files[`ppt/notesSlides/notesSlide${n}.xml`] = `${HEAD}<p:notes ${NS}><p:cSld><p:spTree>${TREE}<p:sp><p:nvSpPr><p:cNvPr id="2" name="投影片"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="備註"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${s.notes.split('\n').map((t) => `<a:p>${t ? `<a:r><a:rPr lang="zh-TW" altLang="en-US"/><a:t>${X(t)}</a:t></a:r>` : '<a:endParaRPr lang="zh-TW"/>'}</a:p>`).join('')}</p:txBody></p:sp></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`; files[`ppt/notesSlides/_rels/notesSlide${n}.xml.rels`] = rels([['rId1', 'notesMaster', '../notesMasters/notesMaster1.xml'], ['rId2', 'slide', `../slides/slide${i + 1}.xml`]]); types.push([`/ppt/notesSlides/notesSlide${n}.xml`, PML + 'notesSlide+xml']); }
    files[`ppt/slides/slide${i + 1}.xml`] = `${HEAD}<p:sld ${NS}${s.skip ? ' show="0"' : ''}><p:cSld><p:spTree>${TREE}${body}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>${transition(s.trans || deck.trans || 'fade', deck.auto)}</p:sld>`; files[`ppt/slides/_rels/slide${i + 1}.xml.rels`] = rels(P.rel); types.push([`/ppt/slides/slide${i + 1}.xml`, PML + 'slide+xml']);
  }
  // 母片、主題、清單
  const name = first.T.name, no = [E(W * 0.8), E(H * 0.93), E(W * 0.14), E(H * 0.04)], n = layouts.length, secs = sectionsOf(deck.slides).filter((x) => x.own);
  files['ppt/slideMasters/slideMaster1.xml'] = masterXml({ title: [E(W * 0.06), E(H * 0.07), E(W * 0.88), E(H * 0.12)], body: [E(W * 0.06), E(H * 0.25), E(W * 0.88), E(H * 0.62)], no }, layouts); files['ppt/slideMasters/_rels/slideMaster1.xml.rels'] = rels([...layouts.map((l, i) => ['rId' + (i + 1), 'slideLayout', `../slideLayouts/slideLayout${l.n}.xml`]), ['rId' + (n + 1), 'theme', '../theme/theme1.xml']]);
  files['ppt/theme/theme1.xml'] = themeXml(name, C, faces.title, faces.body); types.push(['/ppt/theme/theme1.xml', 'application/vnd.openxmlformats-officedocument.theme+xml'], ['/ppt/slideMasters/slideMaster1.xml', PML + 'slideMaster+xml']);
  const main = [['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ...deck.slides.map((_, i) => ['rId' + (i + 2), 'slide', `slides/slide${i + 1}.xml`])], add = (type, target) => { const id = 'rId' + (main.length + 1); main.push([id, type, target]); return id; }, nm = notes ? add('notesMaster', 'notesMasters/notesMaster1.xml') : '';
  if (notes) { files['ppt/notesMasters/notesMaster1.xml'] = notesMasterXml(W, H); files['ppt/notesMasters/_rels/notesMaster1.xml.rels'] = rels([['rId1', 'theme', '../theme/theme2.xml']]); files['ppt/theme/theme2.xml'] = themeXml(name + ' 備註', C, faces.title, faces.body); types.push(['/ppt/notesMasters/notesMaster1.xml', PML + 'notesMaster+xml'], ['/ppt/theme/theme2.xml', 'application/vnd.openxmlformats-officedocument.theme+xml']); }
  for (const [part, xml] of [['presProps', deck.auto?.on ? `<p:presentationPr ${NS}><p:showPr${deck.auto.loop ? ' loop="1"' : ''} showNarration="1"><p:present/></p:showPr></p:presentationPr>` : `<p:presentationPr ${NS}/>`], ['viewProps', `<p:viewPr ${NS}/>`]]) { files[`ppt/${part}.xml`] = HEAD + xml; add(part, part + '.xml'); types.push([`/ppt/${part}.xml`, PML + part + '+xml']); }
  files['ppt/tableStyles.xml'] = `${HEAD}<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>`; add('tableStyles', 'tableStyles.xml'); types.push(['/ppt/tableStyles.xml', PML + 'tableStyles+xml']); add('theme', 'theme/theme1.xml');
  const spans = secs.map((x, i) => [i ? x.from : 0, (secs[i + 1]?.from ?? N) - 1, x.name]), sections = secs.length ? `<p:extLst><p:ext uri="{521415D9-36F7-43E2-AB2F-B90AF26B5E84}"><p14:sectionLst xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main">${spans.map(([a, b, t], i) => `<p14:section name="${X(t)}" id="${guid(i)}"><p14:sldIdLst>${Array.from({ length: b - a + 1 }, (_, k) => `<p14:sldId id="${256 + a + k}"/>`).join('')}</p14:sldIdLst></p14:section>`).join('')}</p14:sectionLst></p:ext></p:extLst>` : '';
  files['ppt/presentation.xml'] = `${HEAD}<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>${nm ? `<p:notesMasterIdLst><p:notesMasterId r:id="${nm}"/></p:notesMasterIdLst>` : ''}<p:sldIdLst>${deck.slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${E(W)}" cy="${E(H)}"/><p:notesSz cx="6858000" cy="9144000"/>${sections}</p:presentation>`;
  files['ppt/_rels/presentation.xml.rels'] = rels(main); types.push(['/ppt/presentation.xml', PML + 'presentation.main+xml']); const at = now.toISOString().replace(/\.\d+Z/, 'Z'); files['docProps/core.xml'] = CORE(deck.title || '', at); files['docProps/app.xml'] = APP(N); types.push(['/docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml'], ['/docProps/app.xml', 'application/vnd.openxmlformats-officedocument.extended-properties+xml']);
  files['_rels/.rels'] = rels([['rId1', 'officeDocument', 'ppt/presentation.xml'], ['rId2', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'], ['rId3', 'extended-properties', 'docProps/app.xml']]);
  const kinds = { rels: 'application/vnd.openxmlformats-package.relationships+xml', xml: 'application/xml', png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
  return zip({ '[Content_Types].xml': `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">${Object.entries(kinds).map(([e, t]) => `<Default Extension="${e}" ContentType="${t}"/>`).join('')}${types.map(([p, t]) => `<Override PartName="${p}" ContentType="${t}"/>`).join('')}</Types>`, ...files }, { now });
}
