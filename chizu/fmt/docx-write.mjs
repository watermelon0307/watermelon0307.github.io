// 區塊 → Word（.docx）
//
//   blocksToDocx(note, { images, page, font, nameOf, now, author }) → Uint8Array
//     images   圖片內容：{ blobId 或網址或區塊 id: { bytes, mime } }、Map，或 docxToBlocks 回傳的那種陣列
//              圖表、手寫、心智圖也可以先畫成 PNG，用「區塊 id」當鍵放進來；沒放就改成文字或表格
//              可以多給 width（放在紙上幾像素寬，沒給就和版心一樣寬）和 alt（替代文字）
//     page     'A4'（預設）｜'A5'｜'B5'｜'Letter'｜[寬, 高] 毫米　　landscape 橫的　　margin 同 print.mjs，不給是 2.54 公分
//     footer   { text 頁尾的字, num 要不要頁碼 }，不給就是置中的頁碼　　font { latin, cjk }　　now：寫進檔案資訊的時間（ISO 或毫秒）
//   docxAssets(note) → [{ key, type:'image'|'render', block }]　匯出前要先準備哪些圖
//   docxImageOk(mime)　Word 收不收這種圖（WebP、SVG、AVIF 不收，要先轉成 PNG）
import { childEnd, listNumbers, walk, LIST_TYPES } from './blocks.mjs';
import { inlineTokens, inlineText } from './inline.mjs';
import { inlineRuns } from './inline-write.mjs';
import { escapeXml, isCJK, isSafeHref } from './chars.mjs';
import { PALETTE } from './palette.mjs';
import { SIZES, isSize, isFace, faceXml, sizeStyle } from './letters.mjs';
import { sizeOf, marginOf } from './paper.mjs';
import { extOfMime, imageSize, sniffImage } from './media.mjs';
import { plainBlocks, hostOf } from './simple.mjs';
import { texToOmml } from './tex-out.mjs';
import { zip } from './zip.mjs';
import { NS, HEAD, STEP, TEXT_SIZE, HEAD_SIZES, stylesXml, numberingXml, settingsXml, footnotesXml, footerXml, relsXml, rootRels, typesXml, coreXml, appXml } from './docx-parts.mjs';

const MARGIN = 1440, EMU = 635, twips = (mm) => Math.round(mm * 1440 / 25.4);                       // 1 twip = 635 EMU
const PICTURES = new Set(['chart', 'mindmap', 'diagram', 'ink', 'model3d', 'poll', 'dataview', 'form', 'embed', 'math']);
export const docxImageOk = (mime) => /^image\/(?:png|jpeg|gif|bmp|tiff|x-emf|x-wmf)$/.test(mime || '');

export function docxAssets(note) {
  const out = [];
  walk(Array.isArray(note) ? note : note?.blocks || [], (b) => {
    if (b.type === 'image' && (b.blobId || b.url)) out.push({ key: b.blobId || b.url, type: 'image', block: b });
    else if (b.type === 'gallery') for (const x of b.items || []) { if (x.blobId || x.url) out.push({ key: x.blobId || x.url, type: 'image', block: b }); }
    else if (['chart', 'mindmap', 'diagram', 'ink', 'model3d'].includes(b.type)) out.push({ key: b.id, type: 'render', block: b });
  });
  return out;
}

export function blocksToDocx(note, opts = {}) {
  const blocks = Array.isArray(note) ? note : note?.blocks || [], title = Array.isArray(note) ? '' : String(note?.title ?? '').trim();
  const w = new DocxWriter(opts, blocks), paper = sizeOf(opts.page).map(twips), [pw, ph] = opts.landscape ? paper.reverse() : paper, [mt, mr, mb, ml] = opts.margin === undefined ? [MARGIN, MARGIN, MARGIN, MARGIN] : marginOf(opts.margin).map(twips);
  w.collect(blocks);
  w.width = pw - ml - mr; w.height = ph - mt - mb;
  const body = (title && opts.title !== false ? w.p('Title', w.runs([{ t: 'text', text: title }])) : '') + w.run(blocks), notes = w.finishNotes();
  const document = `${HEAD}<w:document ${NS}><w:body>${body}${/<\/w:tbl>$/.test(body) || !body ? '<w:p/>' : ''}<w:sectPr><w:footerReference w:type="default" r:id="rId5"/><w:pgSz w:w="${pw}" w:h="${ph}"${opts.landscape ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${mt}" w:right="${mr}" w:bottom="${mb}" w:left="${ml}" w:header="${Math.min(720, mt >> 1)}" w:footer="${Math.min(720, mb >> 1)}" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const font = { latin: opts.font?.latin || 'Calibri', cjk: opts.font?.cjk || 'Microsoft JhengHei' };
  return zip({
    '[Content_Types].xml': typesXml(w.exts), '_rels/.rels': rootRels(), 'docProps/core.xml': coreXml({ title, author: opts.author, tags: Array.isArray(note) ? [] : note?.tags, now: opts.now }), 'docProps/app.xml': appXml(),
    'word/document.xml': document, 'word/_rels/document.xml.rels': relsXml(w.rels), 'word/styles.xml': stylesXml(font), 'word/numbering.xml': numberingXml(w.lists), 'word/settings.xml': settingsXml(), 'word/footer1.xml': footerXml({ ...opts.footer, width: w.width }),
    'word/footnotes.xml': footnotesXml(notes), 'word/_rels/footnotes.xml.rels': relsXml(w.noteRels), ...w.media
  }, { now: opts.now });
}

class DocxWriter {
  constructor(opts, blocks) {
    this.o = opts; this.blocks = blocks; this.exts = new Set(); this.media = {}; this.lists = []; this.shapes = 0; this.pics = new Map();
    this.rels = ['styles', 'numbering', 'settings', 'footnotes', 'footer'].map((t, i) => ({ id: 'rId' + (i + 1), type: t, target: t === 'footer' ? 'footer1.xml' : t + '.xml' }));
    this.noteRels = []; this.links = this.rels;
    this.notes = new Map(); this.defs = new Map(); this.images = imageMap(opts.images); this.nums = listNumbers(blocks); this.open = [];
  }

  // ── 註腳 ──
  collect(blocks) { walk(blocks, (b) => { const m = b.type === 'paragraph' && /^\[\^([^\s[\]^]+)\]:\s*/.exec(b.content); if (m) this.defs.set(m[1], b.content.slice(m[0].length)); }); }
  isNote(b) { return b.type === 'paragraph' && /^\[\^[^\s[\]^]+\]:/.test(b.content); }
  noteId(k) {
    const name = k.inline ? '\u0000' + this.notes.size : k.target;
    if (!this.notes.has(name)) this.notes.set(name, k.inline ? k.children || [] : inlineTokens(this.defs.get(name) ?? ''));
    return [...this.notes.keys()].indexOf(name) + 1;
  }
  finishNotes() { this.links = this.noteRels; this.inNote = true; const out = []; for (const tokens of this.notes.values()) out.push(this.runs(tokens)); return out; }

  // ── 行內 ──
  inline(content, base) { return this.runs(inlineTokens(content), base); }
  runs(tokens, base = {}) {
    let out = '', link = null, inner = '';
    const close = () => { if (link) out += `<w:hyperlink r:id="${this.rel('hyperlink', link)}" w:history="1">${inner}</w:hyperlink>`; else out += inner; inner = ''; };
    for (const r of inlineRuns(tokens)) {
      const l = r.marks.get('link')?.href || null, href = l && isSafeHref(l) && /^[a-z][\w+.-]*:/i.test(l) ? l : null;
      if (href !== link) { close(); link = href; }
      inner += this.leaf(r, { ...base, link: !!href });
    }
    close();
    return out;
  }
  rel(type, target) {
    let r = this.links.find((x) => x.type === type && x.target === target);
    if (!r) this.links.push(r = { id: 'rId' + (this.links.length + 1), type, target, external: type === 'hyperlink' });
    return r.id;
  }
  leaf(r, base) {
    const props = (extra) => runProps(r.marks, { ...base, ...extra });
    switch (r.t) {
      case 'text': return textRuns(r.text, props);
      case 'br': return '<w:r><w:br/></w:r>';
      case 'code': return textRuns(r.text, () => props({ style: 'ChizuCodeText' }));
      case 'math': return texToOmml(r.text);
      case 'footnote': return this.inNote ? '' : `<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteReference w:id="${this.noteId(r)}"/></w:r>`;
      case 'tag': return textRuns('#' + r.target, () => props({ style: 'ChizuTag' }));
      case 'image': case 'embed': { const pic = this.picture(/^chizu:blob\/(.+)$/.exec(r.src || '')?.[1] || r.src || r.target, { w: r.w ? r.w * 15 : 0, max: this.width / 2, alt: r.text }); return pic || textRuns(r.text || r.target || '', props); }
      case 'blockref': { let hit = ''; walk(this.blocks, (b) => { if (b.id === r.target) hit = inlineText(b.content).slice(0, 80); }); return textRuns(hit || '（引用的內容）', props); }
      case 'comment': return '';
      default: return textRuns(r.text || '', props);
    }
  }

  // ── 圖片：算好長寬、內容放進 word/media ──
  picture(key, { w = 0, percent = 0, max = this.width, alt = '', href = '' } = {}) {
    const img = this.images(key), mime = img && (sniffImage(img.bytes) || img.mime);
    if (!img || !docxImageOk(mime)) return '';
    let p = this.pics.get(key);
    if (!p) {
      const ext = extOfMime(mime), name = `image${this.pics.size + 1}.${ext}`;
      this.exts.add(ext); this.media['word/media/' + name] = img.bytes; this.pics.set(key, p = { target: 'media/' + name, size: imageSize(img.bytes) || { w: img.w || 600, h: img.h || 400 } });
    }
    const keep = this.links; this.links = this.rels;
    const id = this.rel('image', p.target), link = href && isSafeHref(href) ? this.rel('hyperlink', href) : '';
    this.links = keep;
    let wide = percent ? (max * percent) / 100 : w || Math.min(max, p.size.w * 15), high = (wide * p.size.h) / p.size.w;      // 96 dpi：1 像素＝15 twip
    if (wide > max) { high *= max / wide; wide = max; }
    if (high > this.height * 0.9) { wide *= (this.height * 0.9) / high; high = this.height * 0.9; }
    const cx = Math.max(1, Math.round(wide * EMU)), cy = Math.max(1, Math.round(high * EMU)), n = ++this.shapes, name = escapeXml(alt || '圖片 ' + n);
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Picture ${n}" descr="${name}">${link ? `<a:hlinkClick r:id="${link}"/>` : ''}</wp:docPr><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="${p.target.slice(6)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  }

  // ── 段落 ──
  p(style, runs, { left, hanging, align, num, keep, last } = {}) {
    const pr = (style ? `<w:pStyle w:val="${style}"/>` : '') + (keep ? '<w:keepNext/>' : '') + (num ? `<w:numPr><w:ilvl w:val="${num.level}"/><w:numId w:val="${num.id}"/></w:numPr>` : '') + (last ? '<w:spacing w:after="160"/>' : '') + (left ? `<w:ind w:left="${left}"${hanging ? ` w:hanging="${hanging}"` : ''}/>` : '') + (align && align !== 'left' ? `<w:jc w:val="${align === 'justify' ? 'both' : align}"/>` : '');
    return `<w:p>${pr ? `<w:pPr>${pr}</w:pPr>` : ''}${runs}</w:p>`;
  }
  run(list, from = 0, to = list.length, base = 0) {
    let out = '';
    for (let i = from; i < to;) {
      const b = list[i], end = b.type === 'callout' ? Math.min(to, childEnd(list, i)) : i + 1, depth = Math.max(0, b.indent - base);
      this.last = LIST_TYPES.has(b.type) && end < to && !LIST_TYPES.has(list[end].type);      // 清單最後一項和下一段之間多留一點空
      if (!this.isNote(b)) out += this.block(b, depth, end > i + 1 ? this.nested(list, i + 1, end, b.indent + 1) : '');
      i = end;
    }
    return out;
  }
  // 框框、分欄裡面的可用寬度比較小，圖片要跟著縮
  nested(list, from, to, base, width = this.width - 440) { const keep = [this.width, this.open]; this.width = width; this.open = []; const out = this.run(list, from, to, base); [this.width, this.open] = keep; return out; }

  block(b, depth, inner) {
    const left = depth * STEP, tint = PALETTE[b.color]?.text.slice(1), fill = PALETTE[b.bg]?.bg.slice(1), base = { tint, fill }, align = typeof b.align === 'string' ? b.align : '';
    if (b.type !== 'numbered') this.open.length = b.type === 'bullet' || b.type === 'checkbox' ? Math.min(this.open.length, b.indent) : Math.min(this.open.length, b.indent);
    if (PICTURES.has(b.type)) { const { width, alt } = this.images(b.id) || {}, pic = this.picture(b.id, { ...(width ? { w: width * 15 } : { percent: 100 }), alt: alt || b.title || '' }); if (pic) return this.p('', pic, { align: 'center' }); }
    switch (b.type) {
      case 'paragraph': return this.p('', this.inline(b.content, base), { left, align });
      case 'heading': return this.p('Heading' + b.level, this.inline(b.content, { ...base, bold: true, big: HEAD_SIZES[b.level - 1] }), { align });
      case 'bullet': return this.p('ListParagraph', this.inline(b.content, base), { num: { id: 1, level: Math.min(8, depth) }, last: this.last });
      case 'numbered': return this.p('ListParagraph', this.inline(b.content, base), { num: this.number(b, depth), last: this.last });
      case 'checkbox': return this.p('ListParagraph', box(b.checked) + '<w:r><w:tab/></w:r>' + this.inline(b.content, b.checked ? { ...base, tint: tint || '746859' } : base) + (b.due ? textRuns(`　${b.due}`, () => runProps(new Map(), { style: 'ChizuDue' })) : ''), { left: left + STEP, hanging: STEP, last: this.last });
      case 'toggle': return this.p('ChizuToggle', this.inline(b.content, base), { left });
      case 'quote': return paras(b.content).map((s) => this.p('Quote', this.inline(s, base), { left: depth ? left + 300 : 0 })).join('');
      case 'callout': return this.box('ChizuCallout' + (b.tone || 'note')[0].toUpperCase() + (b.tone || 'note').slice(1), paras(b.content).map((s) => this.p('', this.inline(s, base))).join('') + inner, left);
      case 'divider': return this.p('ChizuRule', '');
      case 'code': case 'json': return this.p('ChizuCode', lines(b.content), { left: depth ? left + 140 : 0 });
      case 'terminal': return this.p('ChizuTerminal', lines(b.content), { left: depth ? left + 140 : 0 });
      case 'math': return `<w:p>${depth ? `<w:pPr><w:ind w:left="${left}"/></w:pPr>` : ''}${texToOmml(b.content, { display: true })}</w:p>`;
      case 'table': return this.table(b, left);
      case 'image': return this.image(b, left);
      case 'gallery': return (b.items || []).map((x) => this.image({ ...x, w: 60 }, 0)).join('');
      case 'columns': return this.columns(b);
      case 'audio': case 'video': case 'file': { const name = b.title || b.name || { audio: '錄音', video: '影片', file: '附件' }[b.type]; return this.p('', this.runs(b.url ? [{ t: 'link', href: b.url, children: [{ t: 'text', text: name }] }] : [{ t: 'text', text: `附件：${name}` }]), { left }); }
      case 'embed': return b.url ? this.p('', this.runs([{ t: 'link', href: b.url, children: [{ t: 'text', text: b.title || hostOf(b.url) || b.url }] }]), { left }) : '';
      default: { const list = plainBlocks(b, this.o), keep = [this.nums, this.open]; this.nums = listNumbers(list); this.open = []; const out = list.map((x) => this.block(x, depth + x.indent, '')).join(''); [this.nums, this.open] = keep; return out; }
    }
  }
  // 接著上一項就用同一個編號，否則開新的一串
  number(b, depth) {
    const n = this.nums.get(b.id) ?? 1, level = Math.min(8, depth), at = this.open[b.indent];
    this.open.length = b.indent + 1;
    if (at && at.next === n && at.level === level) { at.next++; return { id: at.id, level }; }
    const id = this.lists.length + 2;
    this.lists.push({ id, level, start: n });
    this.open[b.indent] = { id, level, next: n + 1 };
    return { id, level };
  }
  image(b, left) {
    const src = b.blobId || b.url, cap = b.caption ? this.p('Caption', this.inline(b.caption)) : '', pic = this.picture(src, { percent: b.w > 0 && b.w < 100 ? b.w : 0, alt: b.alt || inlineText(b.caption || ''), href: b.href });
    if (pic) return this.p('', pic, { align: b.align || 'center', left, keep: !!cap }) + cap;
    const name = b.alt || inlineText(b.caption || '');
    return this.p('', b.url && /^https?:/i.test(b.url) ? this.runs([{ t: 'link', href: b.url, children: [{ t: 'text', text: `圖片：${name || b.url}` }] }]) : textRuns(`（圖片${name ? '：' + name : ''}）`, () => ''), { left });
  }
  table(b, left) {
    const rows = b.rows || [], n = Math.max(1, ...rows.map((r) => r.length)), given = (b.widths || []).length === n && b.widths.every((w) => w > 0), size = given ? b.widths : Array.from({ length: n }, (_, i) => Math.min(40, Math.max(6, ...rows.slice(0, 80).map((r) => Math.max(...inlineText(r[i] || '').split('\n').map(visual)))))), sum = size.reduce((a, x) => a + x, 0), full = this.width - left, cols = size.map((x) => Math.max(400, Math.round((x / sum) * full)));
    const cell = (c, i, head) => { const keep = this.width; this.width = cols[i] - 240; const runs = this.inline(c, head ? { bold: true } : {}); this.width = keep; return `<w:tc><w:tcPr><w:tcW w:w="${cols[i]}" w:type="dxa"/></w:tcPr>${this.p('', runs, { align: /^(?:center|right)$/.test(b.align?.[i] || '') ? b.align[i] : '' })}</w:tc>`; };
    const body = rows.map((r, y) => { const head = y === 0 && b.header !== false; return `<w:tr><w:trPr><w:cantSplit/>${head ? '<w:tblHeader/>' : ''}</w:trPr>${Array.from({ length: n }, (_, i) => cell(r[i] ?? '', i, head)).join('')}</w:tr>`; }).join('');
    return this.tbl('ChizuTable', cols, body, { left, head: b.header !== false }) + spacer();
  }
  tbl(style, cols, rows, { left = 0, head = false } = {}) { return `<w:tbl><w:tblPr><w:tblStyle w:val="${style}"/><w:tblW w:w="${cols.reduce((a, x) => a + x, 0)}" w:type="dxa"/>${left ? `<w:tblInd w:w="${left}" w:type="dxa"/>` : ''}<w:tblLayout w:type="fixed"/><w:tblLook w:val="${head ? '0020' : '0000'}" w:firstRow="${head ? 1 : 0}" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="1" w:noVBand="1"/></w:tblPr><w:tblGrid>${cols.map((c) => `<w:gridCol w:w="${c}"/>`).join('')}</w:tblGrid>${rows}</w:tbl>`; }
  box(style, body, left) { const w = this.width - left; return this.tbl(style, [w], `<w:tr><w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr>${closed(body)}</w:tc></w:tr>`, { left }) + spacer(); }
  columns(b) {
    const cols = b.cols || [], sum = cols.reduce((a, c) => a + (+c.w || 50), 0) || 1, wide = cols.map((c) => Math.round(((+c.w || 50) / sum) * this.width));
    return cols.length ? this.tbl('ChizuColumns', wide, `<w:tr>${cols.map((c, i) => { const list = c.blocks || [], keep = this.nums; this.nums = listNumbers(list); const inner = this.nested(list, 0, list.length, 0, wide[i] - 216); this.nums = keep; return `<w:tc><w:tcPr><w:tcW w:w="${wide[i]}" w:type="dxa"/></w:tcPr>${closed(inner)}</w:tc>`; }).join('')}</w:tr>`) + spacer() : '';
  }
}

// ── 小工具 ──
const closed = (body) => (!body || /<\/w:tbl>$/.test(body) ? body + '<w:p/>' : body);          // 儲存格的最後一定要是段落，不然 Word 打不開
const spacer = () => '<w:p><w:pPr><w:spacing w:after="0" w:line="200" w:lineRule="exact"/></w:pPr></w:p>';
const paras = (s) => { const list = String(s || '').split(/\n{2,}/).filter((x) => x.trim()); return list.length ? list : ['']; };
const visual = (s) => { let n = 0; for (const c of s) n += isCJK(c) ? 2 : 1; return n; };
const lines = (s) => String(s ?? '').split('\n').map((l) => (l ? textRuns(l, () => '') : '')).join('<w:r><w:br/></w:r>');
const box = (on) => `<w:sdt><w:sdtPr><w14:checkbox><w14:checked w14:val="${on ? 1 : 0}"/><w14:checkedState w14:val="2612" w14:font="MS Gothic"/><w14:uncheckedState w14:val="2610" w14:font="MS Gothic"/></w14:checkbox></w:sdtPr><w:sdtContent><w:r><w:rPr><w:rFonts w:ascii="MS Gothic" w:eastAsia="MS Gothic" w:hAnsi="MS Gothic" w:hint="eastAsia"/></w:rPr><w:t>${on ? '☒' : '☐'}</w:t></w:r></w:sdtContent></w:sdt>`;
// 樣式 → w:rPr。順序是 Word 規定的，排錯它會說檔案有問題
function runProps(marks, { style, tint, fill, bold, link, cjk, big = TEXT_SIZE } = {}) {
  const color = marks.has('color') ? PALETTE[marks.get('color')]?.text.slice(1) : link ? '' : tint, bg = marks.has('bg') ? PALETTE[marks.get('bg')]?.bg.slice(1) : fill, on = (k) => marks.has(k), kbd = on('kbd'), size = !kbd && isSize(marks.get('size')) && marks.get('size'), face = !kbd && isFace(marks.get('font')) && marks.get('font'), sz = size && Math.round(big * SIZES[size]);
  const s = [style || kbd || link || size ? `<w:rStyle w:val="${style || (kbd ? 'ChizuKey' : link ? 'Hyperlink' : sizeStyle(size))}"/>` : '', face ? faceXml(face, cjk ? ' w:hint="eastAsia"' : '') : cjk ? '<w:rFonts w:hint="eastAsia"/>' : '', on('bold') && !bold ? '<w:b/><w:bCs/>' : '', on('italic') ? '<w:i/><w:iCs/>' : '', on('strike') ? '<w:strike/>' : '', color ? `<w:color w:val="${color.toUpperCase()}"/>` : '', sz ? `<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>` : '', on('mark') ? '<w:highlight w:val="yellow"/>' : '', on('underline') ? '<w:u w:val="single"/>' : '', bg && !on('mark') ? `<w:shd w:val="clear" w:color="auto" w:fill="${bg.toUpperCase()}"/>` : '', on('sup') ? '<w:vertAlign w:val="superscript"/>' : on('sub') ? '<w:vertAlign w:val="subscript"/>' : ''].join('');
  return s ? `<w:rPr>${s}</w:rPr>` : '';
}
// 中文裡的 “ ” … — 要用中文字型，否則會變成窄窄的英文標點
function textRuns(text, props) {
  const s = String(text ?? ''), cjk = /[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/.test(s) && /[“”‘’…—·]/.test(s), pr = props({ cjk });
  return s.split('\t').map((part) => (part ? `<w:r>${pr}<w:t xml:space="preserve">${escapeXml(part)}</w:t></w:r>` : '')).join(`<w:r>${pr}<w:tab/></w:r>`);
}
const DATA = /^data:([^;,]+)[^,]*;base64,(.+)$/is;
function imageMap(images) {
  const map = new Map(images instanceof Map ? images : Array.isArray(images) ? images.map((x) => [x.id || x.name, x]) : Object.entries(images || {}));
  return (key) => {
    const v = map.get(key), d = !v && DATA.exec(key || '');
    if (d) { const bin = atob(d[2].replace(/\s/g, '')), bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0)); return { bytes, mime: d[1] }; }
    return v instanceof Uint8Array ? { bytes: v } : v?.bytes ? v : null;
  };
}
