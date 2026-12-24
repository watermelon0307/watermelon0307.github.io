// Word（.docx）→ 區塊
//
//   docxToBlocks(bytes, { newId, keepTitle }) → { title, blocks, images:[{ id, name, mime, bytes, w, h }], meta, warnings }
//     圖片區塊的 blobId 就是 images 裡的 id，存檔時用同一個 id：blobs.put(new Blob([bytes], { type: mime }), { name, id })
//     title：用「標題（Title）」樣式的那一行，會從內文拿掉（keepTitle:true 就留著當第一個大標題）
// 讀不懂的東西不會讓整份失敗：跳過並在 warnings 說明。檔案本身打不開才丟 DocxError（訊息可以直接給使用者看）。
import { newBlock, listNumbers, MAX_INDENT } from './blocks.mjs';
import { tokensToInline } from './inline-write.mjs';
import { tokensText } from './inline.mjs';
import { wrap } from './html-read.mjs';
import { find, findAll } from './html-parse.mjs';
import { unzip, toBytes, ZipError } from './zip.mjs';
import { parseXml, xmlText, child, children, joinPath, fileFinder } from './xml.mjs';
import { Styles, Numbering, val, runFlags, indentOf } from './docx-styles.mjs';
import { sizeOfStyle } from './letters.mjs';
import { ommlToTex } from './omml.mjs';
import { safeUrl } from './sanitize.mjs';
import { sniffImage, mimeOf, imageSize, fileName } from './media.mjs';
import { randomUlid } from './chars.mjs';

export class DocxError extends Error { constructor(m) { super(m); this.name = 'DocxError'; } }
const BROWSER_OK = /^image\/(?:png|jpeg|gif|webp|avif|bmp|svg\+xml|x-icon)$/;
const SYMBOL = { F0FC: '✓', F0FB: '✗', F0FE: '☑', F0FD: '☒', F0A8: '☐', F06F: '☐', F071: '☐', F072: '☐', F0E0: '→', F0DF: '←', F0E1: '↑', F0E2: '↓', F0E8: '➔', F0F0: '⇨', F0D8: '➢', F0B7: '•', F06C: '●', F06E: '■', F0A7: '▪', F075: '◆', F076: '❖', F0B2: '★', F0AB: '★', F04A: '☺', F04C: '☹', F028: '☎', F02A: '✉', F061: 'α', F062: 'β', F06D: 'μ', F070: 'π', F0B0: '°', F0B1: '±', F0B4: '×', F0B8: '÷', F0A3: '≤', F0B3: '≥', F0B9: '≠', F0A5: '∞', F044: 'Δ', F053: 'Σ', F057: 'Ω', F022: '✂', F046: '☞', F0AE: '→' };
const SYMBOL2 = { F052: '☑', F0A3: '☐', F051: '☒', F050: '✓', F04F: '✗', F02A: '☐' };          // Wingdings 2

export function docxToBlocks(bytes, opts = {}) {
  const b = toBytes(bytes), warnings = [];
  if (b[0] === 0xD0 && b[1] === 0xCF && b[2] === 0x11 && b[3] === 0xE0) throw new DocxError('這個檔案是舊版的 .doc，或是有設密碼。請用 Word 打開，另存成 .docx（不要設密碼）再匯入一次。');
  if (b[0] === 0x7B && b[1] === 0x5C && b[2] === 0x72) throw new DocxError('這個檔案其實是 RTF 格式。請用 Word 打開，另存成 .docx 再匯入一次。');
  let files;
  try { files = unzip(b, { filter: (e) => !e.dir && /\.(?:xml|rels)$|(?:^|\/)media\//i.test(e.name), onError: (m) => warnings.push(m) }); } catch (e) { throw new DocxError(e instanceof ZipError ? (/不是 ZIP/.test(e.message) ? '這不是 Word 的 .docx 檔案。' : e.message + '。') : '這個 Word 檔打不開，可能壞了。'); }
  const get = fileFinder(files), top = parseXml(get('_rels/.rels') || ''), rel = findAll(top, (x) => /officeDocument$/.test(x.attrs.Type || ''))[0], main = rel ? joinPath('', rel.attrs.Target) : 'word/document.xml', doc = get(main) || get('word/document.xml');
  if (!doc) throw new DocxError(get('xl/workbook.xml') ? '這是 Excel 檔，不是 Word 檔。' : get('ppt/presentation.xml') ? '這是 PowerPoint 檔，不是 Word 檔。' : '這個檔案裡找不到 Word 的內文，可能不是 .docx。');
  return new DocxReader({ get, main: get(main) ? main : 'word/document.xml', warnings }, opts).read(parseXml(doc));
}

class DocxReader {
  constructor(pkg, opts) {
    this.o = opts; this.pkg = pkg; this.out = []; this.title = ''; this.warnings = new Set(pkg.warnings);
    this.rels = this.relsOf(pkg.main); this.base = pkg.main;
    const part = (type) => { const r = [...this.rels.values()].find((x) => x.type === type); return parseXml((r && pkg.get(joinPath(pkg.main, r.target))) || pkg.get(joinPath(pkg.main, type + '.xml')) || ''); };
    this.styles = new Styles(part('styles')); this.num = new Numbering(part('numbering'), this.styles); this.part = part;
    this.images = new Map(); this.notes = []; this.noteDocs = {}; this.ours = this.styles.map.has('ChizuCode'); this.fields = []; this.flat = 0; this.list = null; this.stack = []; this.buf = []; this.parts = [];
  }
  relsOf(path) {
    const cut = path.lastIndexOf('/') + 1, root = parseXml(this.pkg.get(path.slice(0, cut) + '_rels/' + path.slice(cut) + '.rels') || '');
    return new Map(findAll(root, 'Relationship').map((r) => [r.attrs.Id, { type: (r.attrs.Type || '').split('/').pop(), target: r.attrs.Target || '', external: /^external$/i.test(r.attrs.TargetMode || '') }]));
  }
  read(root) {
    const body = find(root, 'w:body');
    if (!body) throw new DocxError('這個 Word 檔的內文讀不出來，可能壞了。');
    this.width = pageWidth(findAll(body, 'w:sectPr').pop());
    this.body(body.children);
    this.footnotes();
    const core = parseXml(this.pkg.get('docProps/core.xml') || ''), prop = (tag) => xmlText(find(core, tag)).trim();
    const images = [...this.images.values()], odd = images.filter((x) => !BROWSER_OK.test(x.mime)).length;
    if (odd) this.warnings.add(`有 ${odd} 張圖是瀏覽器不能顯示的格式（例如 EMF、TIFF），先當成附件留著。`);
    return { title: this.title, blocks: this.out, images, meta: { title: prop('dc:title'), author: prop('dc:creator'), created: prop('dcterms:created'), modified: prop('dcterms:modified') }, warnings: [...this.warnings] };
  }
  push(type, fields = {}) { const b = newBlock(type, { ...fields, indent: Math.min(MAX_INDENT, fields.indent || 0) }); this.out.push(b); return b; }

  // ── 內文的一層：段落、表格、包著它們的容器 ──
  body(nodes) {
    for (const n of nodes) {
      switch (n.tag) {
        case 'w:p': this.para(n); break;
        case 'w:tbl': this.table(n); break;
        case 'w:sdt': if (!/table of contents|目錄|bibliograph/i.test(val(find(n, 'w:docPartObj'), 'w:docPartGallery') || '')) this.body(children(child(n, 'w:sdtContent'))); break;
        case 'w:customXml': case 'w:smartTag': case 'w:ins': case 'w:moveTo': this.body(n.children); break;
        case 'w:del': case 'w:moveFrom': this.edited(); break;
        case 'mc:AlternateContent': this.body(children(child(n, 'mc:Choice') || child(n, 'mc:Fallback'))); break;
        case 'm:oMathPara': this.push('math', { content: ommlToTex(n) }); break;
        case 'w:altChunk': this.warnings.add('文件裡有一段是從別的檔案嵌進來的，沒辦法讀。'); break;
        default:
      }
    }
  }
  edited() { this.warnings.add('文件有追蹤修訂，匯入的是修改後的版本。'); }

  // ── 段落 ──
  para(p) {
    const pr = child(p, 'w:pPr'), st = this.styles.para(val(pr, 'w:pStyle')), at = this.out.length;
    this.buf = []; this.parts = []; this.after = []; this.box = null; this.whole = st.marks;
    this.inline(p.children, {});
    const code = /^(?:code|chizucode|chizuterminal)$/.test(st.role) && !this.parts.length && [...this.buf];
    if (st.role === 'toc' || this.fields.some((f) => f.toc) || this.wasToc) { this.wasToc = false; return; }
    this.blankLeft = undefined;
    const item = this.listItem(pr, st);
    this.near = this.under(pr, st);
    const parts = [...this.parts, trim(this.buf)].filter((x) => !Array.isArray(x) || x.length), texts = parts.filter(Array.isArray), align = alignOf(val(pr, 'w:jc') ?? st.jc), after = this.after;
    if (!parts.length) { if (ruled(pr) || st.role === 'chizurule' || /^horizontal line$/i.test(st.name)) this.push('divider'); this.gap = true; if (item && item.kind !== 'text') this.gap = false; this.extras(after); return; }
    // 一段裡夾著圖片：拆成文字、圖片、文字
    if (!texts.length) for (const x of parts) this.media(x, align); else {
      let first = true;
      for (const x of parts) { if (!Array.isArray(x)) { this.media(x, align); continue; } if (first) this.textBlock(code || x, { pr, st, item, align }); else this.push('paragraph', { content: tokensToInline(x), indent: this.under(pr, st) }); first = false; }
    }
    if (this.out.length > at) this.gap = false;
    this.extras(after);
  }
  extras(list) { for (const box of list) { const keep = [this.list, this.stack]; this.list = null; this.stack = []; this.body(box.children); [this.list, this.stack] = keep; } }        // 文字方塊
  // 清單下面縮排一樣深的段落，是那一項的延伸內容
  under(pr, st) {
    const own = indentOf(child(pr, 'w:ind')) ?? this.blankLeft, left = own ?? st.left ?? 0;
    if (left <= 0) return 0;
    if (this.list && !this.cut) for (let i = this.stack.length - 1; i >= 0; i--) if (left >= this.stack[i].left - 90) return this.stack[i].indent + 1;
    return this.ours && own ? Math.floor(own / 420) : 0;
  }
  listItem(pr, st) {
    const n = child(pr, 'w:numPr'), id = n ? val(n, 'w:numId') : st.num?.id, lvl = n && val(n, 'w:ilvl') !== undefined ? val(n, 'w:ilvl') : st.num?.lvl;
    if (id === undefined && st.list) { const k = (+st.list[2] || 1) - 1; return { kind: /bullet|符號/i.test(st.list[1]) ? 'bullet' : 'numbered', k, id: 'style:' + st.list[1], left: 420 * (k + 1), label: '' }; }
    if (id === undefined || id === '0') return null;
    const x = this.num.next(id, lvl, st.num?.style);
    if (x?.kind === 'blank') { this.blankLeft = x.left; return null; }
    return x && { ...x, id, left: indentOf(child(pr, 'w:ind')) ?? (st.num && !n ? st.left : null) ?? x.left };
  }
  textBlock(tokens, { pr, st, item, align }) {
    const line = val(pr, 'w:outlineLvl'), level = st.role === 'heading' ? st.level : line !== undefined && +line < 9 && st.role !== 'title' ? +line + 1 : 0, label = item && item.kind !== 'bullet' && item.kind !== 'checkbox' ? item.label : '';
    const near = this.gap ? null : this.out[this.out.length - 1], extra = align ? { align } : {};
    if (st.role === 'title' && !this.out.length && !this.title && !this.o.keepTitle) { this.title = tokensText(tokens).replace(/\s+/g, ' ').trim(); return; }
    if (level || st.role === 'title') {
      this.list = null; this.stack.length = 0;
      this.push('heading', { level: Math.min(6, level || 1), content: tokensToInline([...(label ? [{ t: 'text', text: label + ' ' }] : []), ...unbold(tokens)]).replace(/\s*\n\s*/g, ' '), ...extra });
      return;
    }
    if (st.role === 'code' || st.role === 'chizucode' || st.role === 'chizuterminal') {
      const text = tokensText(tokens);
      if (near?.type === 'code' && near.word) near.content += '\n' + text; else { const b = this.push(st.role === 'chizuterminal' ? 'terminal' : 'code', { content: text, indent: this.under(pr, st) }); Object.defineProperty(b, 'word', { value: true }); }
      return;
    }
    if (st.role === 'quote') {
      const content = tokensToInline(allItalic(tokens) ? unmark(tokens, 'italic') : tokens);
      if (near?.type === 'quote') near.content += '\n\n' + content; else this.push('quote', { content, indent: this.under(pr, st) });
      return;
    }
    const prev = this.out[this.out.length - 1];
    if (st.role === 'caption' && prev?.type === 'image' && !prev.caption) { prev.caption = tokensToInline(tokens).replace(/\s*\n\s*/g, ' '); if (prev.alt === tokensText(tokens)) delete prev.alt; return; }
    const due = this.due; this.due = '';
    const box = this.box || lead(tokens);
    if (box || item?.kind === 'checkbox') { this.item('checkbox', { checked: box ? box.on : !!item?.on, ...(due ? { due } : {}) }, box?.rest || tokens, item || { k: 0, left: indentOf(child(pr, 'w:ind')) ?? 0 }); return; }
    if (st.role === 'chizutoggle') { const b = this.push('toggle', { content: tokensToInline(unbold(tokens)), indent: this.under(pr, st) }); this.list = { indent: b.indent, left: 420 * (b.indent + 1) }; this.stack = [{ k: 0, ...this.list }]; this.cut = false; return; }
    if (item?.kind === 'bullet') { this.item('bullet', {}, tokens, item); return; }
    if (item?.kind === 'numbered') { this.item('numbered', {}, tokens, item); return; }
    const indent = item ? this.place(item) : this.under(pr, st);          // 一、（一）第一條：保留原本的字
    if (!item && !indent) { this.list = null; this.cut = true; }
    this.push('paragraph', { content: tokensToInline(label ? [{ t: 'text', text: label + (/[、.．)）]$/.test(label) ? '' : '　') }, ...tokens] : tokens), indent, ...extra });
  }
  item(type, fields, tokens, x) {
    const b = this.push(type, { ...fields, content: tokensToInline(tokens), indent: this.place(x) });
    if (type !== 'numbered' || !x.n) return;
    const want = listNumbers(this.out).get(b.id);
    if (want !== x.n) b.start = x.n;
  }
  // 這一項在第幾層。同一個清單看層級；不同清單（「項目符號 2」樣式各有各的編號）看左邊縮排
  place(x) {
    const st = this.stack, near = (a, c) => Math.abs(a - c) <= 100;
    if (this.cut && st.length && !st.some((s) => s.id === x.id)) st.length = 0;
    this.cut = false;
    let indent = 0;
    while (st.length) {
      const top = st[st.length - 1], same = top.id !== undefined && top.id === x.id;
      if (same ? x.k > top.k : x.left > top.left && !near(x.left, top.left)) { indent = top.indent + 1; break; }
      st.pop();
      indent = top.indent;
      if (same ? x.k === top.k : near(x.left, top.left)) break;
    }
    indent = Math.min(MAX_INDENT, indent);
    st.push({ id: x.id, k: x.k, left: x.left, indent });
    this.list = { indent, left: x.left };
    return indent;
  }

  // ── 行內 ──
  inline(nodes, m) {
    for (const n of nodes) {
      switch (n.tag) {
        case 'w:r': this.run(n, m); break;
        case 'w:hyperlink': this.inline(n.children, { ...m, ...this.linkOf(n) }); break;
        case 'w:sdt': if (find(child(n, 'w:sdtPr'), 'w14:checkbox')) this.checkbox(n, m); else this.inline(children(child(n, 'w:sdtContent')), m); break;
        case 'w:ins': case 'w:moveTo': this.edited(); this.inline(n.children, m); break;
        case 'w:del': case 'w:moveFrom': this.edited(); break;
        case 'w:smartTag': case 'w:customXml': case 'w:bdo': case 'w:dir': this.inline(n.children, m); break;
        case 'w:fldSimple': { const f = fieldOf(n.attrs['w:instr'] || ''); this.inline(n.children, f.link ? { ...m, link: f.link } : m); break; }
        case 'm:oMathPara': this.math(ommlToTex(n), true); break;
        case 'm:oMath': this.math(ommlToTex(n), false); break;
        case 'mc:AlternateContent': this.inline(children(this.choice(n)), m); break;
        default:
      }
    }
  }
  choice(n) { const c = child(n, 'mc:Choice'), f = child(n, 'mc:Fallback'); return c && (find(c, 'pic:pic') || find(c, 'w:txbxContent') || find(c, 'w:t') || !f) ? c : f || c; }
  linkOf(n) {
    const r = this.rels.get(n.attrs['r:id']), href = r?.external || /^[a-z][\w+.-]*:/i.test(r?.target || '') ? safeUrl(r.target + (n.attrs['w:anchor'] ? '#' + n.attrs['w:anchor'] : ''), '') : '';
    return href ? { link: { href } } : {};             // 只連到文件裡別處的（目錄、交互參照）留文字就好
  }
  run(r, m) {
    const pr = child(r, 'w:rPr'), cs = val(pr, 'w:rStyle'), st = cs ? this.styles.char(cs) : {}, own = runFlags(pr), f = this.fields[this.fields.length - 1], link = m.link || f?.link, marks = { ...m, link };
    for (const k of ['bold', 'italic', 'strike', 'underline', 'sup', 'sub', 'mark', 'bg', 'color', 'font', 'code', 'kbd']) { const v = own[k] ?? st[k] ?? this.whole?.[k]; if (v) marks[k] = v; }
    const size = sizeOfStyle(cs);
    if (size) marks.size = size;
    if (link || st.link) { delete marks.underline; delete marks.color; }
    if (own.hidden ?? st.hidden) return;
    if (marks.kbd) delete marks.code;
    if (cs === 'ChizuDue') { this.due = find(r, 'w:t') ? xmlText(r).trim() : ''; return; }
    if (cs === 'ChizuTag') { this.buf.push(wrap({ t: 'tag', target: xmlText(r).slice(1) }, { ...marks, color: null })); return; }
    for (const c of r.children) {
      if (c.tag === 'w:fldChar') { this.field(c); continue; }
      const now = this.fields[this.fields.length - 1];
      if (now && !now.shown) { if (c.tag === 'w:instrText') now.instr += xmlText(c); continue; }
      if (now?.box || this.fields.some((x) => x.toc)) continue;
      this.leaf(c, marks);
    }
  }
  leaf(c, m) {
    switch (c.tag) {
      case 'w:t': { const t = xmlText(c); this.text(c.attrs['xml:space'] === 'preserve' ? t : t.replace(/^[ \t\n\r]+|[ \t\n\r]+$/g, ''), m); break; }
      case 'w:tab': case 'w:ptab': this.text(this.buf.length ? '\t' : '', m); break;
      case 'w:br': if (!/^(?:page|column)$/.test(c.attrs['w:type'] || '')) this.buf.push({ t: 'text', text: '\n' }); break;
      case 'w:cr': this.buf.push({ t: 'text', text: '\n' }); break;
      case 'w:noBreakHyphen': this.text('-', m); break;
      case 'w:sym': { const code = (c.attrs['w:char'] || '').toUpperCase(), s = (/wingdings 2/i.test(c.attrs['w:font'] || '') && SYMBOL2[code]) || SYMBOL[code] || ''; this.text(s || (/^F0/.test(code) ? '' : String.fromCodePoint(parseInt(code, 16) || 0x20)), m); break; }
      case 'w:ruby': { const rt = findAll(child(c, 'w:rt'), 'w:t').map(xmlText).join(''); this.inline(children(child(c, 'w:rubyBase')), m); if (rt.trim()) this.text(`（${rt.trim()}）`, m); break; }
      case 'w:footnoteReference': case 'w:endnoteReference': this.note(c.tag === 'w:footnoteReference' ? 'footnotes' : 'endnotes', c.attrs['w:id']); break;
      case 'w:commentReference': this.warnings.add('文件裡的註解（留言）沒有匯入。'); break;
      case 'mc:AlternateContent': for (const x of children(this.choice(c))) this.leaf(x, m); break;
      case 'w:drawing': case 'w:pict': case 'w:object': this.drawing(c); break;
      case 'm:oMath': this.math(ommlToTex(c), false); break;
      default:
    }
  }
  text(s, m) { if (s) this.buf.push(wrap(m.code ? { t: 'code', text: s } : { t: 'text', text: s }, m)); }
  math(tex, display) { if (!tex) return; if (display && !this.flat) { this.parts.push(trim(this.buf), { math: tex }); this.buf = []; } else this.buf.push({ t: 'math', text: tex, display: false }); }
  // 欄位：begin … 指令 … separate … 看得到的結果 … end
  field(c) {
    const type = c.attrs['w:fldCharType'], now = this.fields[this.fields.length - 1];
    if (type === 'begin') { const box = find(c, 'w:checkBox'); this.fields.push({ instr: '', shown: false, form: box, link: now?.link }); return; }
    if (!now) return;
    const f = fieldOf(now.instr);
    if (type === 'separate') { Object.assign(now, { shown: true, link: f.link || now.link, toc: f.toc, box: !!now.form && f.check }); return; }
    if (type !== 'end') return;
    this.fields.pop();
    if (now.toc || f.toc) this.wasToc = true;
    if (now.form && f.check) this.tick((flagOf(now.form, 'w:checked') ?? flagOf(now.form, 'w:default')) === true);
    else if (!now.shown && f.symbol) this.text(f.symbol, {});
  }
  checkbox(sdt, m) { const on = flagOf(find(sdt, 'w14:checkbox'), 'w14:checked') === true; if (!this.tick(on)) this.inline(children(child(sdt, 'w:sdtContent')), m); }
  tick(on) { if (this.flat || this.buf.length || this.parts.length || this.box) { this.text(on ? '☑' : '☐', {}); return true; } this.box = { on }; return true; }
  note(kind, id) {
    const node = findAll(this.noteDocs[kind] ||= this.part(kind), kind === 'footnotes' ? 'w:footnote' : 'w:endnote').find((x) => x.attrs['w:id'] === id);
    if (!node || this.inNote) return;
    this.notes.push({ node, kind }); this.buf.push({ t: 'footnote', target: String(this.notes.length) });
  }
  footnotes() {
    this.list = null; this.gap = true;
    for (let i = 0; i < this.notes.length; i++) {
      const { node, kind } = this.notes[i], rels = this.rels;
      this.rels = this.relsOf(joinPath(this.base, kind + '.xml')); this.inNote = true;
      const text = this.cellText(node).trim();
      this.inNote = false; this.rels = rels;
      this.push('paragraph', { content: `[^${i + 1}]: ${text}` });
    }
  }

  // ── 圖片、圖表、文字方塊 ──
  drawing(c) {
    const add = (x) => { if (this.flat) this.buf.push(x.id && BROWSER_OK.test(x.image.mime) ? { t: 'image', src: 'chizu:blob/' + x.id, text: x.alt || '', ...(x.cx ? { w: Math.max(8, Math.round(x.cx / 9525)) } : {}) } : { t: 'text', text: x.image ? `（圖片 ${x.image.name}）` : x.text || '' }); else { this.parts.push(trim(this.buf), x); this.buf = []; } };
    const size = find(c, 'wp:extent')?.attrs, alt = find(c, 'wp:docPr')?.attrs, click = this.rels.get(find(c, 'a:hlinkClick')?.attrs['r:id']), href = click?.external ? safeUrl(click.target, '') : '';
    for (const pic of findAll(c, 'a:blip')) this.picture(pic.attrs['r:embed'] || pic.attrs['r:link'], { cx: +size?.cx || 0, alt: alt?.descr || '', href }, add);
    for (const v of findAll(c, 'v:imagedata')) { const css = up(v, 'v:shape')?.attrs.style || '', w = /(?:^|;)\s*width:\s*([\d.]+)(pt|in|px|cm)?/i.exec(css); this.picture(v.attrs['r:id'], { cx: w ? +w[1] * ({ in: 914400, px: 9525, cm: 360000 }[w[2]] || 12700) : 0, alt: v.attrs['o:title'] || '', href }, add); }
    const chart = find(c, 'c:chart'); if (chart) { const x = this.chart(chart.attrs['r:id']); if (x) add(x); else this.warnings.add('有一張圖表讀不出資料，沒有匯入。'); }
    if (find(c, (x) => /relIds$/.test(x.tag))) this.warnings.add('有一張 SmartArt 沒辦法匯入，請在 Word 裡把它存成圖片再貼過來。');
    if (find(c, (x) => x.tag === 'v:rect' && /^(?:t|true)$/.test(x.attrs['o:hr'] || ''))) add({ rule: true });
    const boxes = findAll(c, 'w:txbxContent').filter((b) => !up(b.parent, 'w:txbxContent'));
    if (this.flat) for (const b of boxes) { const keep = this.buf, t = this.cellText(b); this.buf = keep; if (t) this.buf.push({ t: 'text', text: t }); } else if (this.after) this.after.push(...boxes);
  }
  picture(rid, info, add) {
    const r = this.rels.get(rid);
    if (!r) return;
    if (r.external) { const url = safeUrl(r.target, ''); if (/^https?:/i.test(url)) add(this.flat ? { text: '' } : { url, ...info }); return; }
    const path = joinPath(this.base, r.target), bytes = this.pkg.get(path);
    if (!bytes) { this.warnings.add('有圖片在檔案裡找不到，已經略過。'); return; }
    let x = this.images.get(path);
    if (!x) { const size = imageSize(bytes); this.images.set(path, x = { id: this.o.newId?.('blob') || 'blob_' + randomUlid(), name: fileName(path), mime: sniffImage(bytes) || mimeOf(path), bytes, w: size?.w || 0, h: size?.h || 0 }); }
    add({ ...info, id: x.id, image: x });
  }
  media(x, align) {
    const indent = this.near;
    if (x.math) this.push('math', { content: x.math, indent: 0 });
    else if (x.rule) this.push('divider');
    else if (x.chart) this.push('chart', x.chart);
    else if (x.image && !BROWSER_OK.test(x.image.mime)) this.push('file', { blobId: x.id, name: x.image.name, mime: x.image.mime, size: x.image.bytes.length, indent });
    else {
      const w = x.cx ? Math.round((x.cx / this.width) * 100) : 0;
      this.push('image', { ...(x.id ? { blobId: x.id } : { url: x.url }), w: w >= 97 || !w ? 100 : Math.max(5, w), indent, ...(x.alt && !/^(?:一張含有|A (?:picture|close)|Image|圖片|Picture) ?\d*/i.test(x.alt) ? { alt: x.alt } : {}), ...(x.href ? { href: x.href } : {}), ...(align && align !== 'center' ? { align } : {}) });
    }
  }
  // Word 圖表：文件裡存著一份最後的數字，讀出來變成可以改的圖表區塊
  chart(rid) {
    const r = this.rels.get(rid), bytes = r && this.pkg.get(joinPath(this.base, r.target));
    if (!bytes) return null;
    const root = parseXml(bytes), kind = [['c:pieChart', 'donut'], ['c:pie3DChart', 'donut'], ['c:doughnutChart', 'donut'], ['c:lineChart', 'line'], ['c:areaChart', 'area'], ['c:barChart', 'bar'], ['c:bar3DChart', 'bar']].find(([t]) => find(root, t)), points = (n) => { const out = []; for (const p of findAll(n, 'c:pt')) out[+p.attrs.idx || 0] = xmlText(child(p, 'c:v')); return out; };
    const series = findAll(root, 'c:ser').map((s, i) => ({ name: points(child(s, 'c:tx'))[0] || `數列 ${i + 1}`, cat: points(child(s, 'c:cat')), val: points(child(s, 'c:val')) })).filter((s) => s.val.length);
    if (!kind || !series.length) return null;
    const cat = series.find((s) => s.cat.length)?.cat || [], n = Math.max(...series.map((s) => s.val.length));
    return { chart: { chartType: kind[1], data: Array.from({ length: n }, (_, i) => ({ 項目: cat[i] ?? String(i + 1), ...Object.fromEntries(series.map((s) => [s.name, s.val[i] === undefined ? null : +s.val[i]])) })) } };
  }

  // ── 表格 ──
  table(t) {
    const pr = child(t, 'w:tblPr'), style = val(pr, 'w:tblStyle') || '', rows = rowsOf(t);
    this.gap = true;
    const own = /^ChizuCallout(\w+)$/i.exec(style);
    if (own || (rows.length === 1 && cellsOf(rows[0]).length === 1)) { this.boxed(cellsOf(rows[0])[0], own?.[1].toLowerCase()); return; }
    if (/^ChizuColumns$/i.test(style) && rows.length === 1) { this.columns(cellsOf(rows[0]), t); return; }
    this.list = null; this.cut = true;
    const grid = [], sides = [], span = [];
    const sideOf = (c) => { const p = child(children(c, 'w:p')[0], 'w:pPr'); return alignOf(val(p, 'w:jc') ?? this.styles.para(val(p, 'w:pStyle')).jc) || 'left'; };
    for (const r of rows) {
      const line = [], side = []; let col = +val(child(r, 'w:trPr'), 'w:gridBefore') || 0;
      for (let k = 0; k < col; k++) line[k] = '';
      for (const c of cellsOf(r)) {
        const cp = child(c, 'w:tcPr'), wide = Math.max(1, +val(cp, 'w:gridSpan') || 1), merge = child(cp, 'w:vMerge'), follow = merge && !/^restart$/.test(merge.attrs['w:val'] || '');
        line[col] = follow ? span[col] ?? '' : this.cellText(c).trim();            // 直向合併的格子：每一列都填同樣的字，表格才看得懂
        span[col] = line[col];
        if (line[col]) side[col] = sideOf(c);
        for (let k = 1; k < wide; k++) line[col + k] = '';
        col += wide;
      }
      grid.push(line); sides.push(side);
    }
    if (!grid.length || grid.every((l) => l.every((c) => !c))) return;
    const width = Math.max(...grid.map((l) => l.length)), full = grid.map((l) => Array.from({ length: width }, (_, i) => l[i] ?? '')), head = headerRow(rows, pr, style, full);
    const aligns = Array.from({ length: width }, (_, i) => { const list = sides.slice(head ? 1 : 0).map((s) => s[i]).filter(Boolean); return ['center', 'right'].find((a) => list.filter((x) => x === a).length * 2 > list.length) || null; });      // 那一欄有字的格子過半數都這樣才算
    if (head) full[0] = full[0].map((c) => c.replace(/^\*\*((?:(?!\*\*)[\s\S])+)\*\*$/, '$1'));
    this.push('table', { rows: full, header: head, align: aligns.some(Boolean) ? aligns : [] });
  }
  // 只有一格的表格是「框起來的一段話」
  boxed(cell, tone) {
    const keep = [this.out, this.list, this.stack], inner = this.out = [];
    this.list = null; this.stack = []; this.gap = true; this.body(children(cell)); [this.out, this.list, this.stack] = keep; this.gap = true;
    if (!inner.length) return;
    let content = '';
    while (inner.length && inner[0].type === 'paragraph' && inner[0].indent === 0) content += (content ? '\n\n' : '') + inner.shift().content;
    const only = !content && inner.length === 1 && /^(?:code|image|table)$/.test(inner[0].type);
    if (only) { this.out.push(inner[0]); return; }
    this.push('callout', { tone: tone || 'note', content });
    for (const b of inner) { b.indent = Math.min(MAX_INDENT, b.indent + 1); this.out.push(b); }
  }
  columns(cells, t) {
    const w = children(child(t, 'w:tblGrid'), 'w:gridCol').map((c) => +c.attrs['w:w'] || 1), sum = w.reduce((a, b) => a + b, 0) || 1, keep = [this.out, this.list, this.stack], full = this.width;
    const cols = cells.map((c, i) => { this.out = []; this.width = Math.max(1, (full * (w[i] || sum / cells.length)) / sum - 216 * 635); this.list = null; this.stack = []; this.gap = true; this.body(children(c)); return { w: Math.round(((w[i] || sum / cells.length) / sum) * 100), blocks: this.out }; });
    [this.out, this.list, this.stack] = keep; this.gap = true; this.width = full;
    this.push('columns', { cols });
  }
  cellText(cell) {
    const lines = [], keep = [this.buf, this.parts, this.box, this.after];
    this.flat++;
    const run = (nodes) => {
      for (const n of nodes) {
        if (n.tag === 'w:p') {
          const pr = child(n, 'w:pPr'), item = this.listItem(pr, this.styles.para(val(pr, 'w:pStyle')));
          this.buf = []; this.box = null; this.inline(n.children, {});
          const s = tokensToInline(trim(this.buf));
          if (s) lines.push((item ? '　'.repeat(item.k) + (item.kind === 'bullet' ? '• ' : item.kind === 'checkbox' ? '☐ ' : item.label + ' ') : '') + s);
        } else if (n.tag === 'w:tbl') for (const r of rowsOf(n)) lines.push(cellsOf(r).map((c) => this.cellText(c).replace(/\n/g, ' ')).join('　'));
        else if (n.tag === 'w:sdt') run(children(child(n, 'w:sdtContent'))); else if (/^w:(?:ins|moveTo|customXml|smartTag)$/.test(n.tag || '')) run(n.children);
      }
    };
    run(cell.children);
    this.flat--; [this.buf, this.parts, this.box, this.after] = keep;
    return lines.join('\n');
  }
}

// ── 小工具 ──
const flagOf = (n, tag) => { const el = child(n, tag); return el ? !/^(?:0|false|off)$/i.test(el.attrs['w14:val'] ?? el.attrs['w:val'] ?? '1') : undefined; };
const up = (n, tag) => { let x = n; while (x && x.tag !== tag) x = x.parent; return x; };
const alignOf = (jc) => (jc === 'center' ? 'center' : jc === 'right' || jc === 'end' ? 'right' : null);
const unwrapRows = (n, tag) => n.children.flatMap((c) => (c.tag === tag ? [c] : c.tag === 'w:sdt' ? unwrapRows(child(c, 'w:sdtContent') || c, tag) : /^w:(?:ins|customXml|moveTo)$/.test(c.tag || '') ? unwrapRows(c, tag) : []));
const rowsOf = (t) => unwrapRows(t, 'w:tr').filter((r) => !child(child(r, 'w:trPr'), 'w:del'));
const cellsOf = (r) => unwrapRows(r, 'w:tc');
const ruled = (pr) => { const b = child(pr, 'w:pBdr'), k = b && children(b).filter((x) => x.attrs['w:val'] && !/^(?:nil|none)$/.test(x.attrs['w:val'])); return !!k?.length && k.every((x) => x.tag === 'w:bottom' || x.tag === 'w:top'); };
function pageWidth(sect) {
  const w = +child(sect, 'w:pgSz')?.attrs['w:w'] || 11906, m = child(sect, 'w:pgMar')?.attrs || {}, cols = +child(sect, 'w:cols')?.attrs['w:num'] || 1, inner = w - (+m['w:left'] || 1440) - (+m['w:right'] || 1440);
  return Math.max(1440, inner / Math.max(1, cols)) * 635;
}
function headerRow(rows, pr, style, grid) {
  if (grid.length < 2) return false;
  const first = rows[0], look = child(pr, 'w:tblLook')?.attrs, on = look && (look['w:firstRow'] === '1' || (look['w:firstRow'] === undefined && (parseInt(look['w:val'] || '0', 16) & 0x20) > 0)), full = grid[0].every((c) => c);
  if (child(child(first, 'w:trPr'), 'w:tblHeader')) return true;
  if (cellsOf(first).every((c) => { const f = child(child(c, 'w:tcPr'), 'w:shd')?.attrs['w:fill']; return f && !/^(?:auto|ffffff)$/i.test(f); })) return true;
  return full && (on || grid[0].every((c) => /^\*\*[\s\S]+\*\*$/.test(c)));
}
function fieldOf(instr) {
  const s = instr.trim(), link = /^HYPERLINK\s+(?:"([^"]*)"|(\S+))(?:.*?\\l\s+"([^"]*)")?/i.exec(s), sym = /^SYMBOL\s+(\d+|0x[\da-f]+)(?:.*\\f\s+"?([^"\\]+))?/i.exec(s);
  if (link && !/^\\/.test(link[1] ?? link[2])) { const href = safeUrl((link[1] ?? link[2]) + (link[3] ? '#' + link[3] : ''), ''); return href && !/^#/.test(href) ? { link: { href } } : {}; }
  if (sym) { const code = ('F0' + (+sym[1]).toString(16).padStart(2, '0')).toUpperCase(); return { symbol: (/wingdings 2/i.test(sym[2] || '') && SYMBOL2[code]) || (/wingdings|symbol/i.test(sym[2] || '') && SYMBOL[code]) || (+sym[1] > 31 ? String.fromCodePoint(+sym[1]) : '') }; }
  return { toc: /^TOC(?:\s|$)/i.test(s), check: /^FORMCHECKBOX/i.test(s) };
}
const blank = (k) => k.t === 'text' && !k.text.trim();
function trim(list) {
  const out = [...list];
  while (out.length && blank(out[0]) && !/　/.test(out[0].text)) out.shift();
  while (out.length && blank(out[out.length - 1])) out.pop();
  if (out[0]?.t === 'text') out[0] = { ...out[0], text: out[0].text.replace(/^[ \t\n]+/, '') };
  const last = out[out.length - 1];
  if (last?.t === 'text') out[out.length - 1] = { ...last, text: last.text.replace(/\s+$/, '') };
  return out.filter((k) => k.t !== 'text' || k.text);
}
const every = (list, type) => list.length > 0 && list.every((k) => k.t === type || (k.t === 'text' && !k.text.trim()) || (k.children && k.t !== 'link' && every(k.children, type)));
const allItalic = (list) => every(list, 'italic');
const unmark = (list, type) => list.flatMap((k) => (k.t === type ? unmark(k.children || [], type) : [k.children ? { ...k, children: unmark(k.children, type) } : k]));
const unbold = (list) => (every(list, 'bold') ? unmark(list, 'bold') : list);
// 開頭是方框符號的段落 → 待辦
function lead(tokens) {
  const m = tokens[0]?.t === 'text' && /^([☐□☑☒✅✔])(?:[ \t　]+|$)/.exec(tokens[0].text);
  return m ? { on: !/[☐□]/.test(m[1]), rest: trim([{ t: 'text', text: tokens[0].text.slice(m[0].length) }, ...tokens.slice(1)]) } : null;
}
