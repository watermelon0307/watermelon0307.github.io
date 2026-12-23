// .pptx → 每張投影片上有哪些東西（位置、文字、圖、表格、圖表、備註）。讀不懂的不會讓整份失敗，記在 warns 裡告訴使用者。
//   readPptx(bytes) → { title, ratio, bg, accent, trans, slides:[{ kind, shapes, notes, skip, sec, bg, trans, build }], media(path) → bytes, warns:[字] }
import { unzip, toBytes, ZipError } from '../../fmt/zip.mjs';
import { parseXml, xmlText, child, children, joinPath, fileFinder } from '../../fmt/xml.mjs';
import { find, findAll } from '../../fmt/html-parse.mjs';
import { tokensToInline } from '../../fmt/inline-write.mjs';
import { mix, toHsl, fromHsl, isHex } from '../../core/color.mjs';
import { RATIOS, ratioOf } from './model.mjs';

export class PptxError extends Error { constructor(m) { super(m); this.name = 'PptxError'; } }
const at = (n, ...path) => path.reduce((x, t) => (x ? child(x, t) : null), n), A = (n, k) => n?.attrs?.[k], num = (v, d = 0) => (v === undefined || v === '' || !Number.isFinite(+v) ? d : +v), px = (emu) => num(emu) / 9525, on = (v) => v === '1' || v === 'true';
const SHAPES = { rect: 'rect', roundRect: 'round', ellipse: 'ellipse', triangle: 'triangle', rtTriangle: 'triangle', diamond: 'diamond', hexagon: 'hexagon', star5: 'star', star4: 'star', star6: 'star', cloud: 'cloud', parallelogram: 'parallelogram', can: 'cylinder', flowChartTerminator: 'pill', flowChartProcess: 'rect', flowChartDecision: 'diamond', flowChartDocument: 'document' };
const PRESET = { black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', blue: '#0000ff', yellow: '#ffff00', gray: '#808080', orange: '#ffa500' };

export function readPptx(bytes) {
  const b = toBytes(bytes); if (b[0] === 0xd0 && b[1] === 0xcf) throw new PptxError('這是舊版的 .ppt，或是有設密碼。用 PowerPoint 打開，另存成 .pptx（不要設密碼）再匯入。');
  let files; const warns = new Set(); try { files = unzip(b, { filter: (e) => !e.dir && /\.(?:xml|rels)$|\/media\//i.test(e.name), onError: (m) => warns.add(m) }); } catch (e) { throw new PptxError(e instanceof ZipError && !/不是 ZIP/.test(e.message) ? e.message + '。' : '這不是 .pptx 檔，或檔案壞了。'); }
  const get = fileFinder(files); if (!get('ppt/presentation.xml')) throw new PptxError(get('word/document.xml') ? '這是 Word 檔。可以在「新增簡報」貼上文字，或選這個檔案當大綱。' : get('xl/workbook.xml') ? '這是 Excel 檔，不是簡報。' : get('Index/Presentation.iwa') || Object.keys(files).some((k) => /\.iwa$/.test(k)) ? '這是 Keynote 檔。在 Keynote 選「檔案 › 輸出至 › PowerPoint」再匯入。' : '這個檔案裡找不到投影片，可能不是 .pptx。');
  return new Reader(get, warns).read();
}

class Reader {
  constructor(get, warns) { this.get = get; this.warns = warns; this.cache = new Map(); this.seenRels = new Map(); }
  xml(path) { if (!this.cache.has(path)) { const src = this.get(path); this.cache.set(path, src ? children(parseXml(src))[0] || null : null); } return this.cache.get(path); }
  rels(path) { if (!this.seenRels.has(path)) { const i = path.lastIndexOf('/'), x = this.xml(`${path.slice(0, i + 1)}_rels/${path.slice(i + 1)}.rels`), m = new Map(); for (const r of children(x)) m.set(A(r, 'Id'), { type: String(A(r, 'Type')).split('/').pop(), path: A(r, 'TargetMode') === 'External' ? A(r, 'Target') : joinPath(path, A(r, 'Target')), out: A(r, 'TargetMode') === 'External' }); this.seenRels.set(path, m); } return this.seenRels.get(path); }
  one(path, type) { return [...this.rels(path).values()].find((r) => r.type === type)?.path; }

  read() {
    const main = 'ppt/presentation.xml', doc = this.xml(main), rel = this.rels(main), size = at(doc, 'p:sldSz'), W = px(A(size, 'cx')) || 1280, H = px(A(size, 'cy')) || 720, near = [...RATIOS].sort((a, b) => Math.abs(Math.log((a.w / a.h) / (W / H))) - Math.abs(Math.log((b.w / b.h) / (W / H))))[0], R = ratioOf(near.v);
    this.k = Math.min(R.w / W, R.h / H); this.ox = (R.w - W * this.k) / 2; this.oy = (R.h - H * this.k) / 2; if (Math.abs((R.w / R.h) / (W / H) - 1) > 0.03) this.warns.add(`原本的比例不常見，放進 ${near.label} 後兩邊會留白`);
    const ids = children(at(doc, 'p:sldIdLst'), 'p:sldId').map((x) => ({ id: A(x, 'id'), path: rel.get(A(x, 'r:id'))?.path })).filter((x) => x.path && this.xml(x.path)); if (!ids.length) throw new PptxError('這份檔案裡沒有投影片。');
    const secs = new Map(); for (const s of findAll(doc, 'p14:section')) { const first = find(s, 'p14:sldId'); if (first) secs.set(A(first, 'id'), A(s, 'name')); } if (secs.size === 1) secs.clear();
    const slides = ids.slice(0, 500).map((x) => { let s; try { s = this.slide(x.path); } catch (e) { console.warn('這張投影片讀不出來', e); this.warns.add('有投影片讀不出來，已經跳過'); return null; } return { ...s, sec: secs.get(x.id) || '' }; }).filter(Boolean), kinds = slides.map((s) => s.trans).filter(Boolean), top = ['magic', 'push', 'fade'].find((k) => kinds.filter((x) => x === k).length > slides.length / 3);
    const core = this.xml('docProps/core.xml'), theme = this.theme(this.one(ids[0].path, 'slideLayout') && this.one(this.one(ids[0].path, 'slideLayout'), 'slideMaster')), common = [...slides.reduce((m, s) => m.set(s.bg, (m.get(s.bg) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1])[0]?.[0];
    return { title: core ? xmlText(at(core, 'dc:title')).trim() : '', ratio: near.v, bg: common || '#ffffff', accent: theme.accent1, trans: top || (kinds.length ? 'fade' : 'none'), nums: !!this.nums, foot: this.foot || '', slides, media: (p) => this.get(p), warns: [...this.warns] };
  }
  theme(master) { const x = this.xml(this.one(master || '', 'theme') || 'ppt/theme/theme1.xml'), out = {}; for (const c of children(find(x || { children: [] }, 'a:clrScheme'))) out[c.tag.slice(2)] = '#' + String(A(at(c, 'a:srgbClr'), 'val') || A(at(c, 'a:sysClr'), 'lastClr') || '000000').toLowerCase(); const map = at(this.xml(master || ''), 'p:clrMap')?.attrs || {}; for (const [k, v] of Object.entries({ bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2', ...map })) if (out[v]) out[k] = out[v]; return out; }

  slide(path) {
    const root = this.xml(path), layout = this.one(path, 'slideLayout'), master = layout && this.one(layout, 'slideMaster'), L = this.xml(layout || ''), M = this.xml(master || ''); this.colors = this.theme(master); this.now = path; this.L = L; this.M = M;
    const bgOf = (x, p) => { const bg = at(x, 'p:cSld', 'p:bg'); return bg && { bg, p }; }, bg = bgOf(root, path) || bgOf(L, layout) || bgOf(M, master), pr = at(bg?.bg, 'p:bgPr'), pic = at(pr, 'a:blipFill'), grad = at(pr, 'a:gradFill');
    const back = pic ? '#ffffff' : this.color(at(pr, 'a:solidFill') || at(bg?.bg, 'p:bgRef')) || (grad ? this.color(find(grad, 'a:gs')) : null) || this.colors.bg1 || '#ffffff', shapes = []; if (grad) this.warns.add('漸層底色改成單一顏色');
    const shell = { off: [0, 0], k: [1, 1], base: [0, 0] }, decoOf = (x, p) => { if (!x) return; this.now = p; for (const s of this.tree(at(x, 'p:cSld', 'p:spTree'), shell, true)) shapes.push({ ...s, back: true }); };
    if (pic) { const R = [this.ox, this.oy], src = this.blip(pic, bg.p); if (src) shapes.push({ k: 'img', path: src, x: 0, y: 0, w: R[0] * 2 + this.pageW(), h: R[1] * 2 + this.pageH(), back: true }); }
    if (A(root, 'showMasterSp') !== '0') { if (A(L, 'showMasterSp') !== '0') decoOf(M, master); decoOf(L, layout); } this.now = path; shapes.push(...this.tree(at(root, 'p:cSld', 'p:spTree'), shell));
    const note = this.one(path, 'notesSlide'), body = note && findAll(this.xml(note), 'p:sp').find((s) => A(find(s, 'p:ph'), 'type') === 'body'), t = find(root, 'p:transition'), kind = t && (find(root, 'p159:morph') || find(root, 'p15:morph') ? 'magic' : at(t, 'p:push') || at(t, 'p:wipe') || at(t, 'p:cover') ? 'push' : 'fade'), anim = at(root, 'p:timing') && find(at(root, 'p:timing'), 'p:bldP'), moves = at(root, 'p:timing') && findAll(at(root, 'p:timing'), 'p:cTn').some((c) => A(c, 'presetClass'));
    if (moves) this.warns.add(anim ? '物件動畫改成「逐項出現」' : '物件動畫沒有帶進來'); if (find(root, 'p:audioCxn') || find(root, 'a:videoFile') || find(root, 'a:audioFile') || find(root, 'p14:media')) this.warns.add('影片和聲音沒有帶進來，只留下封面圖');
    return { kind: A(L, 'type') || '', name: A(at(L, 'p:cSld'), 'name') || '', shapes, notes: body ? children(at(body, 'p:txBody'), 'a:p').map((p) => findAll(p, 'a:t').map(xmlText).join('')).join('\n').trim() : '', skip: A(root, 'show') === '0', bg: back, trans: kind || '', build: anim ? 'each' : '' };
  }
  pageW() { return px(A(at(this.xml('ppt/presentation.xml'), 'p:sldSz'), 'cx')) * this.k; } pageH() { return px(A(at(this.xml('ppt/presentation.xml'), 'p:sldSz'), 'cy')) * this.k; }

  // ── 顏色 ──
  color(node) {
    if (!node) return null; const c = children(node).find((x) => /Clr$/.test(x.tag)); if (!c) return null; const v = A(c, 'val'); let hex = c.tag === 'a:schemeClr' ? this.colors[v] : c.tag === 'a:sysClr' ? '#' + (A(c, 'lastClr') || '000000') : c.tag === 'a:prstClr' ? PRESET[v] : c.tag === 'a:srgbClr' ? '#' + v : null; hex = String(hex || '').toLowerCase(); if (!isHex(hex)) return null;
    for (const m of children(c)) { const p = num(A(m, 'val'), 100000) / 100000; if (m.tag === 'a:lumMod' || m.tag === 'a:lumOff') { const [h, s, l] = toHsl(hex); hex = fromHsl([h, s, Math.max(0, Math.min(100, m.tag === 'a:lumMod' ? l * p : l + p * 100))]); } else if (m.tag === 'a:tint') hex = mix('#ffffff', hex, p); else if (m.tag === 'a:shade') hex = mix('#000000', hex, p); } return hex;
  }
  alpha(node) { const a = find(node || { children: [] }, 'a:alpha'); return a ? num(A(a, 'val'), 100000) / 100000 : 1; }

  // ── 一層一層往裡找 ──
  tree(node, T, deco = false) {
    const out = []; for (const n0 of children(node)) {
      let n = n0; if (n.tag === 'mc:AlternateContent') { const pick = at(n, 'mc:Fallback') || at(n, 'mc:Choice'); if (/a14|m:oMath/.test(A(at(n, 'mc:Choice'), 'Requires') || '')) this.warns.add('方程式變成圖片'); for (const k of children(pick)) out.push(...this.tree({ children: [k] }, T, deco)); continue; }
      if (deco && find(n, 'p:ph')) continue; if (on(A(find(n, 'p:cNvPr'), 'hidden'))) continue;
      if (n.tag === 'p:grpSp') { const f = at(n, 'p:grpSpPr', 'a:xfrm'), o = at(f, 'a:off'), e = at(f, 'a:ext'), co = at(f, 'a:chOff'), ce = at(f, 'a:chExt'), kx = num(A(ce, 'cx')) ? num(A(e, 'cx')) / num(A(ce, 'cx')) : 1, ky = num(A(ce, 'cy')) ? num(A(e, 'cy')) / num(A(ce, 'cy')) : 1; out.push(...this.tree(n, { k: [T.k[0] * kx, T.k[1] * ky], base: [T.base[0] + (px(A(o, 'x')) - T.off[0]) * T.k[0], T.base[1] + (px(A(o, 'y')) - T.off[1]) * T.k[1]], off: [px(A(co, 'x')), px(A(co, 'y'))] }, deco)); continue; }
      const got = n.tag === 'p:sp' ? this.sp(n, T) : n.tag === 'p:pic' ? this.pic(n, T) : n.tag === 'p:cxnSp' ? this.line(n, T) : n.tag === 'p:graphicFrame' ? this.frame(n, T) : null; if (got) out.push(got);
    } return out;
  }
  box(f, T) { if (!f) return null; const o = at(f, 'a:off'), e = at(f, 'a:ext'); if (!o || !e) return null; const p = (v) => Math.round(v * 10) / 10; return { x: p(this.ox + (T.base[0] + (px(A(o, 'x')) - T.off[0]) * T.k[0]) * this.k), y: p(this.oy + (T.base[1] + (px(A(o, 'y')) - T.off[1]) * T.k[1]) * this.k), w: p(px(A(e, 'cx')) * T.k[0] * this.k), h: p(px(A(e, 'cy')) * T.k[1] * this.k), ...(num(A(f, 'rot')) ? { rot: Math.round(num(A(f, 'rot')) / 60000) % 360 } : {}) }; }
  /** 預留位置：版面配置和母片上同一個的樣子 */
  holder(type, idx) { const same = (root) => findAll(at(root, 'p:cSld', 'p:spTree') || { children: [] }, 'p:sp').find((s) => { const ph = find(s, 'p:ph'); return ph && ((idx && A(ph, 'idx') === idx) || (!idx && (A(ph, 'type') || 'body') === type)); }), kind = (root) => findAll(at(root, 'p:cSld', 'p:spTree') || { children: [] }, 'p:sp').find((s) => { const t = A(find(s, 'p:ph'), 'type'); return t === type || (/title/i.test(type) && t === 'title') || (!/title/i.test(type) && t === 'body'); }); return [this.L && (same(this.L) || (/title/i.test(type) ? kind(this.L) : null)), this.M && kind(this.M)].filter(Boolean); }

  sp(n, T) {
    const ph = find(at(n, 'p:nvSpPr'), 'p:ph'), type = ph ? A(ph, 'type') || 'body' : '', up = ph ? this.holder(type, A(ph, 'idx')) : [], pr = at(n, 'p:spPr'); if (/^(dt|ftr|sldNum|hdr)$/.test(type)) { if (type === 'sldNum') this.nums = true; if (type === 'ftr') this.foot ||= findAll(n, 'a:t').map(xmlText).join('').trim(); return null; }
    const box = this.box(at(pr, 'a:xfrm'), T) || up.map((u) => this.box(at(u, 'p:spPr', 'a:xfrm'), { off: [0, 0], k: [1, 1], base: [0, 0] })).find(Boolean); if (!box) return null;
    const styles = [at(n, 'p:txBody', 'a:lstStyle'), ...up.map((u) => at(u, 'p:txBody', 'a:lstStyle')), at(this.M, 'p:txStyles', /title/i.test(type) ? 'p:titleStyle' : ph ? 'p:bodyStyle' : 'p:otherStyle'), at(this.xml('ppt/presentation.xml'), 'p:defaultTextStyle')], paras = this.paras(at(n, 'p:txBody'), styles, !!ph && !/title/i.test(type)), text = paras.some((p) => p.t.trim()), geom = A(at(pr, 'a:prstGeom'), 'prst'), solid = at(pr, 'a:solidFill') || (at(pr, 'a:gradFill') && find(pr, 'a:gs')), style = at(n, 'p:style'), none = at(pr, 'a:noFill'), fill = solid ? this.color(solid) : !none && style && num(A(at(style, 'a:fillRef'), 'idx')) ? this.color(at(style, 'a:fillRef')) : null, ln = at(pr, 'a:ln'), line = ln ? (at(ln, 'a:noFill') ? null : this.color(at(ln, 'a:solidFill'))) : null, body = [at(n, 'p:txBody', 'a:bodyPr'), ...up.map((u) => at(u, 'p:txBody', 'a:bodyPr'))], anchor = body.map((b) => A(b, 'anchor')).find(Boolean);
    if (!text && !fill && !line) return null; const op = solid ? this.alpha(solid) : 1, inset = px(A(body[0], 'lIns') ?? 91440) * this.k, first = paras.find((p) => p.t.trim()) || {};
    // 有底色又只有短短一句的是「形狀裡有字」，其他的當文字框
    if (!ph && (fill || line) && (!text || (paras.length < 3 && (SHAPES[geom] || 'rect') !== 'rect') || first.al === 'ctr')) return { k: 'shape', s: SHAPES[geom] || 'rect', ...box, fill: fill || 'none', ...(op < 1 ? { op } : {}), ...(line ? { line, lw: Math.max(1, Math.round(px(A(ln, 'w') || 12700) * this.k * 10) / 10) } : {}), ...(text ? { t: paras.map((p) => p.t).join('\n').trim(), size: first.size, color: first.color } : {}) };
    return { k: 'text', ph: type, ...box, paras, fill, op, pad: fill ? Math.round(inset) : 0, inset, r: geom === 'roundRect' ? 14 : 0, valign: { ctr: 'middle', b: 'bottom' }[anchor] || 'top', size: first.size || 24, color: first.color, align: { ctr: 'center', r: 'right' }[first.al] || 'left', bold: !!first.bold };
  }
  paras(tx, styles, listy) {
    const out = []; for (const p of children(tx, 'a:p')) {
      const pr = at(p, 'a:pPr'), lv = Math.min(8, num(A(pr, 'lvl'))), chain = [pr, ...styles.map((s) => at(s, `a:lvl${lv + 1}pPr`))].filter(Boolean), def = [...chain.map((c) => at(c, 'a:defRPr')).filter(Boolean)], got = (list, k) => list.map((r) => A(r, k)).find((v) => v !== undefined);
      const mark = chain.map((c) => (at(c, 'a:buNone') ? 'none' : at(c, 'a:buAutoNum') ? 'num' : at(c, 'a:buChar') || at(c, 'a:buBlip') ? 'dot' : '')).find(Boolean) || (listy ? '' : 'none'), runs = [], sizes = [], allBold = children(p, 'a:r').every((r) => on(got([at(r, 'a:rPr'), ...def], 'b'))); let color = null, bold = true;
      for (const r of children(p)) { if (r.tag === 'a:br') { runs.push({ t: 'br' }); continue; } if (r.tag === 'a14:m' || r.tag === 'm:oMath') { this.warns.add('方程式只留下文字'); runs.push({ t: 'text', text: xmlText(r) }); continue; } if (r.tag !== 'a:r' && r.tag !== 'a:fld') continue; const x = at(r, 'a:rPr'), t = xmlText(at(r, 'a:t')).replace(/[\v\r]/g, '\n'); if (!t) continue;
        sizes.push(num(got([x, ...def], 'sz'), 1800)); color ||= this.color(at(x, 'a:solidFill')) || def.map((d) => this.color(at(d, 'a:solidFill'))).find(Boolean); const b = on(got([x, ...def], 'b')); if (!b) bold = false; let k = { t: 'text', text: t }; const wrapIn = (tag, more) => { k = { t: tag, children: [k], ...more }; }, link = at(x, 'a:hlinkClick'), href = link && this.rels(this.now).get(A(link, 'r:id'));
        if (!allBold && on(A(x, 'b')) && !on(got(def, 'b'))) wrapIn('bold'); if (on(A(x, 'i'))) wrapIn('italic'); if (A(x, 'u') && A(x, 'u') !== 'none' && !href) wrapIn('underline'); if (/Strike/.test(A(x, 'strike') || '') && A(x, 'strike') !== 'noStrike') wrapIn('strike'); if (at(x, 'a:highlight')) wrapIn('mark'); if (href?.out && /^(https?:|mailto:)/i.test(href.path)) wrapIn('link', { href: href.path }); runs.push(k); }
      out.push({ t: tokensToInline(runs).trim(), lv, mark, al: got(chain, 'algn') || 'l', size: Math.round((Math.max(...sizes, 0) || num(got(def, 'sz'), 1800)) / 75 * this.k * 10) / 10, color: color || this.colors.tx1, bold: bold && sizes.length > 0 });
    } return out;
  }
  blip(node, from = this.now) { const b = find(node, 'a:blip'), r = b && this.rels(from).get(A(b, 'r:embed') || A(b, 'r:link')); if (!r) return null; if (r.out) { this.warns.add('有圖片是連到外面的，沒有帶進來'); return null; } if (/\.(emf|wmf|tiff?|wdp)$/i.test(r.path)) { const png = findAll(b, 'asvg:svgBlip')[0], svg = png && this.rels(from).get(A(png, 'r:embed')); if (svg) return svg.path; this.warns.add('有些舊格式的圖（EMF、WMF、TIFF）瀏覽器打不開，沒有帶進來'); return null; } return this.get(r.path) ? r.path : null; }
  pic(n, T) { const pr = at(n, 'p:spPr'), ph = find(at(n, 'p:nvPicPr'), 'p:ph'), up = ph ? this.holder(A(ph, 'type') || 'body', A(ph, 'idx')) : [], box = this.box(at(pr, 'a:xfrm'), T) || up.map((u) => this.box(at(u, 'p:spPr', 'a:xfrm'), { off: [0, 0], k: [1, 1], base: [0, 0] })).find(Boolean), path = this.blip(at(n, 'p:blipFill')), c = at(n, 'p:blipFill', 'a:srcRect'), side = (k) => num(A(c, k)) / 1000, spot = (a, b) => (a + b > 1 ? Math.round((a / (a + b)) * 100) : 50); return box && path ? { k: 'img', path, ...box, alt: A(find(n, 'p:cNvPr'), 'descr') || '', ...(c ? { fx: spot(side('l'), side('r')), fy: spot(side('t'), side('b')) } : {}), ...(A(at(pr, 'a:prstGeom'), 'prst') === 'roundRect' ? { r: 16 } : A(at(pr, 'a:prstGeom'), 'prst') === 'ellipse' ? { r: 999 } : {}) } : null; }
  line(n, T) { const pr = at(n, 'p:spPr'), f = at(pr, 'a:xfrm'), b = this.box(f, T); if (!b) return null; const h = on(A(f, 'flipH')), v = on(A(f, 'flipV')), ln = at(pr, 'a:ln'), end = (t) => { const k = A(at(ln, t), 'type'); return k && k !== 'none' ? (k === 'oval' ? 'dot' : 'arrow') : undefined; }; return { k: 'line', x1: h ? b.x + b.w : b.x, y1: v ? b.y + b.h : b.y, x2: h ? b.x : b.x + b.w, y2: v ? b.y : b.y + b.h, color: this.color(at(ln, 'a:solidFill')) || this.color(at(n, 'p:style', 'a:lnRef')) || this.colors.tx1, lw: Math.max(1, Math.round(px(A(ln, 'w') || 9525) * this.k * 10) / 10), a1: end('a:headEnd'), a2: end('a:tailEnd'), ...(at(ln, 'a:prstDash') && A(at(ln, 'a:prstDash'), 'val') !== 'solid' ? { dash: true } : {}) }; }
  frame(n, T) {
    const box = this.box(at(n, 'p:xfrm'), T), data = at(n, 'a:graphic', 'a:graphicData'), tbl = at(data, 'a:tbl'); if (!box || !data) return null;
    if (tbl) { const rows = children(tbl, 'a:tr').map((r) => children(r, 'a:tc').map((c) => (on(A(c, 'hMerge')) || on(A(c, 'vMerge')) ? '' : children(at(c, 'a:txBody'), 'a:p').map((p) => findAll(p, 'a:t').map(xmlText).join('')).join('\n').trim()))), sz = find(tbl, (x) => x.tag === 'a:rPr' && A(x, 'sz')); if (findAll(tbl, (x) => A(x, 'gridSpan') || A(x, 'rowSpan')).length) this.warns.add('表格裡合併的格子拆開了'); return { k: 'table', ...box, rows, head: A(at(tbl, 'a:tblPr'), 'firstRow') !== '0', size: Math.round((num(A(sz, 'sz'), 1800) / 75) * this.k) }; }
    const chart = at(data, 'c:chart'); if (chart) { const got = this.chart(this.xml(this.rels(this.now).get(A(chart, 'r:id'))?.path || '')); if (got) return { k: 'chart', ...box, ...got }; this.warns.add('有一種圖表不認得，沒有帶進來'); return null; }
    const dia = at(data, 'dgm:relIds'); if (dia) { const x = this.xml(this.rels(this.now).get(A(dia, 'r:dm'))?.path || ''), words = findAll(x || { children: [] }, 'dgm:pt').filter((p) => !/pres|parTrans|sibTrans|doc/.test(A(p, 'type') || '')).map((p) => findAll(p, 'a:t').map(xmlText).join('').trim()).filter(Boolean); this.warns.add('SmartArt 變成條列文字'); return words.length ? { k: 'text', ph: '', ...box, paras: words.map((t) => ({ t, lv: 0, mark: 'dot', al: 'l', size: 24 * this.k, color: this.colors.tx1 })), size: 24, color: this.colors.tx1, align: 'left', valign: 'top', inset: 0, smart: true } : null; }
    const pic = find(data, 'p:pic'); this.warns.add('內嵌的物件（例如 Excel）只留下圖片'); return pic ? this.pic(pic, T) : null;
  }
  chart(x) {
    const plot = x && find(x, 'c:plotArea'), g = plot && children(plot).find((c) => /Chart$/.test(c.tag)); if (!g) return null; const val = (n, t) => A(at(n, t), 'val'), type = { 'c:barChart': val(g, 'c:barDir') === 'bar' ? 'hbar' : /tacked/.test(val(g, 'c:grouping') || '') ? 'stacked' : 'bar', 'c:bar3DChart': 'bar', 'c:lineChart': 'line', 'c:line3DChart': 'line', 'c:areaChart': 'area', 'c:pieChart': 'donut', 'c:pie3DChart': 'donut', 'c:doughnutChart': 'donut', 'c:radarChart': 'radar' }[g.tag]; if (!type) return null;
    const pts = (n) => { const out = []; for (const p of findAll(n || { children: [] }, 'c:pt')) out[num(A(p, 'idx'))] = xmlText(at(p, 'c:v')); return out; }, sers = findAll(plot, 'c:ser'), cats = pts(at(sers[0], 'c:cat')), vals = sers.map((s) => pts(at(s, 'c:val'))), n = Math.max(cats.length, ...vals.map((v) => v.length)); if (!sers.length || !n) return null; const clean = (v) => (v === undefined ? '' : Number.isFinite(+v) ? String(Math.round(+v * 1e6) / 1e6) : v);
    return { type, rows: [['', ...sers.map((s, i) => pts(at(s, 'c:tx'))[0] || `數列 ${i + 1}`)], ...Array.from({ length: n }, (_, i) => [cats[i] ?? String(i + 1), ...vals.map((v) => clean(v[i]))])] };
  }
}
