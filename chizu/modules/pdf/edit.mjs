// 改 PDF 檔案本身：合併、拆分、排頁、頁碼、浮水印、壓縮、密碼。給位元組、回位元組，不碰畫面，Node 裡也能測。
//   每次都是做出一份新的檔案，原本那份不動。寫 PDF 的函式庫 600 KB，用到才載入。
let lib = null;
export const pdfLib = () => (lib ||= import('../../vendor/pdf-lib/pdf-lib.mjs').catch(() => { lib = null; throw new Error('改 PDF 的程式還沒下載到，連上網路後再試一次。'); }));
const oops = (m, code) => Object.assign(new Error(m), { code });

/** 打開來改。password 只在有密碼的檔案需要 */
export async function openDoc(bytes, password) {
  const { PDFDocument, PDFName: N } = await pdfLib();
  try {
    const doc = await PDFDocument.load(bytes, { password, updateMetadata: false, throwOnInvalidObject: false });
    // 加過密的檔案，舊的索引表和物件包會被當成一般物件留在新檔案裡，上面還寫著「有加密」，下次再改就會以為有密碼
    const stale = (o) => { const t = o?.dict?.get?.(N.of('Type')); return t ? t === N.of('XRef') || t === N.of('ObjStm') : !!o?.data?.subarray && /\/Type\s*\/XRef/.test(new TextDecoder('latin1').decode(o.data.subarray(0, 2000))); };
    for (const [ref, o] of doc.context.enumerateIndirectObjects()) if (stale(o)) doc.context.delete(ref); return doc;
  }
  catch (e) { const m = String(e?.message || ''); if (/password/i.test(m)) throw oops('密碼不對，再試一次。', 'wrong'); if (/encrypted/i.test(m)) { const free = password === undefined && await PDFDocument.load(bytes, { password: '', updateMetadata: false, throwOnInvalidObject: false }).then(() => true, () => false); throw free ? oops('這份 PDF 的作者設了限制，不能改檔案。還是可以閱讀、畫線、轉成文字。', 'limited') : oops('這份 PDF 有密碼，要先輸入密碼。', 'password'); } throw oops('這份 PDF 沒辦法修改，檔案可能壞了。', 'bad'); }
}
// 欄位的字可能是中文，讓函式庫自己重畫會失敗；維持原樣就好
export const saveDoc = (doc, password) => { if (password) doc.encrypt({ userPassword: password, ownerPassword: password }); return doc.save({ updateFieldAppearances: false, addDefaultPage: false }); };

// ── 排頁 ──
const INHERIT = ['Resources', 'MediaBox', 'CropBox', 'Rotate'];
/** 把頁面照新的順序重新掛起來。放在上層、讓頁面共用的設定要先抄到每一頁自己身上 */
function rebuild(doc, L, pages) {
  const { PDFName: N } = L, ctx = doc.context, root = ctx.nextRef();
  for (const p of pages) { for (const k of INHERIT) { const v = p.node.getInheritableAttribute(N.of(k)); if (v && !p.node.get(N.of(k))) p.node.set(N.of(k), v); } p.node.set(N.of('Parent'), root); }
  ctx.assign(root, ctx.obj({ Type: 'Pages', Kids: pages.map((p) => p.ref), Count: pages.length })); doc.catalog.set(N.of('Pages'), root); doc.pageCache?.invalidate?.(); doc.pageCount = undefined;
}
/** 沒有人用到的東西真的清掉：刪掉的那一頁不能還藏在檔案裡 */
function sweep(doc, L, gone) {
  const { PDFRef, PDFArray, PDFDict, PDFStream } = L, ctx = doc.context, dead = new Set(gone.map(String)), seen = new Set(), todo = [ctx.trailerInfo.Root, ctx.trailerInfo.Info, ctx.trailerInfo.Encrypt, ctx.trailerInfo.ID].filter(Boolean);
  while (todo.length) { const o = todo.pop(); if (o instanceof PDFRef) { const k = String(o); if (dead.has(k) || seen.has(k)) continue; seen.add(k); const v = ctx.lookup(o); if (v) todo.push(v); } else if (o instanceof PDFArray) todo.push(...o.asArray()); else if (o instanceof PDFDict) todo.push(...o.values()); else if (o instanceof PDFStream) todo.push(...o.dict.values()); }
  for (const [ref] of ctx.enumerateIndirectObjects()) if (!seen.has(String(ref))) ctx.delete(ref);
}
/** 目錄裡指到已經刪掉的頁面的那幾項拿掉，不然標題還會留在檔案裡 */
function pruneOutline(doc, L, gone) {
  const { PDFName: N, PDFRef, PDFArray, PDFDict } = L, ctx = doc.context, at = (o, k) => ctx.lookup(o?.get?.(N.of(k))), dead = new Set(gone.map(String)), named = new Map();
  const text = (v) => v?.decodeText?.() ?? String(v ?? ''), walk = (d) => { if (!(d instanceof PDFDict)) return; const list = at(d, 'Names'); if (list instanceof PDFArray) for (let i = 0; i + 1 < list.size(); i += 2) named.set(text(ctx.lookup(list.get(i))), ctx.lookup(list.get(i + 1))); const kids = at(d, 'Kids'); if (kids instanceof PDFArray) kids.asArray().forEach((k) => walk(ctx.lookup(k))); };
  walk(at(at(doc.catalog, 'Names'), 'Dests')); const old = at(doc.catalog, 'Dests'); if (old instanceof PDFDict) for (const [k, v] of old.entries()) named.set(k.decodeText?.() ?? String(k).slice(1), ctx.lookup(v));
  const pageOf = (item) => { let d = at(item, 'Dest') ?? at(at(item, 'A'), 'D'); if (d && !(d instanceof PDFArray) && !(d instanceof PDFDict)) d = named.get(d instanceof N ? d.decodeText?.() : text(d)); if (d instanceof PDFDict) d = at(d, 'D'); const r = d instanceof PDFArray ? d.get(0) : null; return r instanceof PDFRef ? String(r) : ''; };
  const clean = (parent) => {
    const keep = []; for (let ref = parent.get(N.of('First')), n = 0; ref instanceof PDFRef && n < 20000; n++) { const it = ctx.lookup(ref), next = it?.get(N.of('Next')); if (!it) break; const kids = it.get(N.of('First')) ? clean(it) : 0; if (kids || !dead.has(pageOf(it))) keep.push([ref, it]); ref = next; }
    keep.forEach(([, it], i) => { for (const [k, o] of [['Prev', keep[i - 1]], ['Next', keep[i + 1]]]) o ? it.set(N.of(k), o[0]) : it.delete(N.of(k)); if (dead.has(pageOf(it))) { it.delete(N.of('Dest')); it.delete(N.of('A')); } });
    if (keep.length) { parent.set(N.of('First'), keep[0][0]); parent.set(N.of('Last'), keep.at(-1)[0]); parent.set(N.of('Count'), ctx.obj(keep.length)); } else for (const k of ['First', 'Last', 'Count']) parent.delete(N.of(k)); return keep.length;
  };
  const root = at(doc.catalog, 'Outlines'); if (root instanceof PDFDict && !clean(root)) doc.catalog.delete(N.of('Outlines'));
}
/** plan：新的每一頁 [{ from: 原本第幾頁（0 起算） } | { blank:true, size:[w,h] } | { file: 第幾個檔案, from }]，turn 是再轉幾度。→ { bytes, map }，map[新頁] = 舊頁或 -1 */
export async function arrange(bytes, plan, { password, files = [] } = {}) {
  if (!plan.length) throw oops('至少要留一頁。'); const L = await pdfLib(), doc = await openDoc(bytes, password), old = doc.getPages(), used = new Set(), pages = [], docs = await Promise.all(files.map((f) => openDoc(f.bytes || f, f.password)));
  for (const p of plan) {
    let page; if (p.blank) { const near = pages.at(-1) || old[0]; page = doc.addPage(p.size || [near.getWidth(), near.getHeight()]); }
    else if (p.file !== undefined) { [page] = await doc.copyPages(docs[p.file], [p.from]); page = doc.addPage(page); } else if (used.has(p.from)) { [page] = await doc.copyPages(doc, [p.from]); page = doc.addPage(page); } else { page = old[p.from]; if (!page) throw oops(`沒有第 ${p.from + 1} 頁。`); used.add(p.from); }
    if (p.turn) page.setRotation(L.degrees((((page.getRotation().angle + p.turn) % 360) + 360) % 360)); pages.push(page);
  }
  rebuild(doc, L, pages); const gone = old.filter((_, i) => !used.has(i)).map((p) => p.ref); if (gone.length) { const { PDFName: N } = L; doc.catalog.delete(N.of('StructTreeRoot')); doc.catalog.delete(N.of('MarkInfo')); try { pruneOutline(doc, L, gone); } catch { doc.catalog.delete(N.of('Outlines')); } sweep(doc, L, gone); }
  return { bytes: await saveDoc(doc, password), map: plan.map((p) => (p.blank || p.file !== undefined ? -1 : p.from)) };
}

// ── 合併與拆分 ──
/** 內建字型只有英文字母。表單裡寫了中文，就把那一格畫成圖貼上去，別的軟體打開才看得到（格子裡的值還是文字） */
const LATIN = /^[\x00-\xff\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026\u20ac]*$/;
async function fieldPng(text, w, h, many) {
  const k = 4, c = document.createElement('canvas'), g = c.getContext('2d'), room = (w - 4) * k, family = getComputedStyle(document.body).fontFamily; c.width = Math.ceil(w * k); c.height = Math.ceil(h * k); let px = Math.max(6, Math.min(many ? 12 : 14, h * .66)) * k; const use = () => { g.font = `${px}px ${family}`; };
  use(); try { await document.fonts.load(g.font, text); } catch { /* 用系統的字也可以 */ } g.fillStyle = '#1d1a17'; g.textBaseline = 'middle'; if (!many) { const wide = g.measureText(text).width; if (wide > room) { px = Math.max(5 * k, (px * room) / wide); use(); } g.fillText(text, 2 * k, c.height / 2); }
  else { let y = px * .8, line = ''; const put = () => { g.fillText(line, 2 * k, y); y += px * 1.35; line = ''; }; for (const ch of text) { if (ch === '\n') { put(); continue; } if (g.measureText(line + ch).width > room) put(); line += ch; } if (line) put(); }
  return new Uint8Array(await (await new Promise((ok) => c.toBlob(ok, 'image/png'))).arrayBuffer());
}
async function paint(doc, L, d, text) {
  if (typeof document === 'undefined') return; const { PDFName: N } = L, ctx = doc.context, r = d.lookup(N.of('Rect'))?.asRectangle?.(); if (!r || r.width < 2 || r.height < 2) return; const flag = d.lookup(N.of('Ff')) || d.lookup(N.of('Parent'))?.lookup?.(N.of('Ff')), im = await doc.embedPng(await fieldPng(text, r.width, r.height, !!((flag?.asNumber?.() || 0) & 4096)));
  d.set(N.of('AP'), ctx.obj({ N: ctx.register(ctx.formXObject([L.pushGraphicsState(), L.concatTransformationMatrix(r.width, 0, 0, r.height, 0, 0), L.drawObject('Im'), L.popGraphicsState()], { BBox: ctx.obj([0, 0, r.width, r.height]), Resources: ctx.obj({ XObject: { Im: im.ref } }) })) }));
}
/** form：{ 批註編號（像 12R）: { value } } */
export async function paintFields(bytes, form, { password } = {}) {
  const list = Object.entries(form).filter(([, v]) => typeof v?.value === 'string' && !LATIN.test(v.value)); if (!list.length) return bytes; const L = await pdfLib(), doc = await openDoc(bytes, password);
  for (const [id, v] of list) { const d = doc.context.lookup(L.PDFRef.of(parseInt(id, 10), +(id.split('R')[1] || 0))); if (d?.lookup) await paint(doc, L, d, v.value); }
  // 「請軟體自己重畫」的記號會蓋掉剛畫好的中文；每一格都有樣子了才拿掉它
  const key = L.PDFName.of('NeedAppearances'), af = doc.catalog.lookup(L.PDFName.of('AcroForm')); if (af?.has?.(key)) { const blank = doc.getForm().getFields().some((x) => x.acroField.dict.has(L.PDFName.of('V')) && x.acroField.getWidgets().some((w) => { try { return !w.getNormalAppearance(); } catch { return true; } })); if (!blank) af.delete(key); }
  return saveDoc(doc, password);
}
/** 表單先壓平：抄到另一份檔案後欄位會失效，至少填好的字要留著 */
async function flatten(doc, L) {
  const drawn = (x) => x.acroField.getWidgets().every((w) => { try { return !!w.getNormalAppearance(); } catch { return false; } });
  try {
    const f = doc.getForm(), all = f.getFields(); if (!all.length) return;
    // 有些欄位沒有存「長什麼樣子」：補得出來就補，補不出來（多半是空的）就拿掉，不讓它害其他欄位也壓不平
    for (const x of all) { if (drawn(x)) continue; const t = x.getText?.() || '', w = x.acroField.getWidgets(); if (t && !LATIN.test(t)) { for (const i of w) await paint(doc, L, i.dict, t); if (drawn(x)) continue; } try { x.defaultUpdateAppearances(f.getDefaultFont()); } catch { /* 內建字型寫不出中文 */ } if (!drawn(x)) f.removeField(x); }
    if (f.getFields().length) f.flatten({ updateFieldAppearances: false });
  } catch { /* 壞掉的表單就照原樣抄 */ }
}
/** 目錄（書籤）：[{ title, page, items }]，page 從 0 起算 */
function setOutline(doc, L, items) {
  const { PDFHexString, PDFName: N } = L, ctx = doc.context, pages = doc.getPages(), build = (list, parent) => {
    const refs = list.map(() => ctx.nextRef()); list.forEach((it, i) => { const d = ctx.obj({ Parent: parent, Dest: [pages[Math.min(it.page, pages.length - 1)].ref, 'XYZ', null, null, null], ...(i > 0 && { Prev: refs[i - 1] }), ...(i < refs.length - 1 && { Next: refs[i + 1] }) }); d.set(N.of('Title'), PDFHexString.fromText(it.title)); if (it.items?.length) { const r = build(it.items, refs[i]); d.set(N.of('First'), r[0]); d.set(N.of('Last'), r.at(-1)); d.set(N.of('Count'), ctx.obj(-r.length)); } ctx.assign(refs[i], d); }); return refs;
  };
  if (!items.length) return; const root = ctx.nextRef(), refs = build(items, root); ctx.assign(root, ctx.obj({ Type: 'Outlines', First: refs[0], Last: refs.at(-1), Count: refs.length })); doc.catalog.set(N.of('Outlines'), root);
}
/** files：[{ bytes, title, pages:[第幾頁…]（不給就全部）, password }] → { bytes, pages, parts:[{ title, start, count }] } */
export async function merge(files, { title = '', outline = true, onStep } = {}) {
  const L = await pdfLib(), out = await L.PDFDocument.create(), parts = [];
  for (const [i, f] of files.entries()) { onStep?.(i, files.length); let doc; try { doc = await openDoc(f.bytes, f.password); } catch (e) { throw Object.assign(new Error(`「${f.title}」：${e.message}`), { code: e.code, at: i }); } await flatten(doc, L); const want = f.pages || doc.getPageIndices(), start = out.getPageCount(); for (const p of await out.copyPages(doc, want.filter((n) => n >= 0 && n < doc.getPageCount()))) out.addPage(p); parts.push({ title: f.title, start, count: out.getPageCount() - start }); }
  if (!out.getPageCount()) throw oops('選到的檔案裡沒有頁面。'); if (title) out.setTitle(title); if (outline && files.length > 1) setOutline(out, L, parts.map((p) => ({ title: p.title, page: p.start }))); return { bytes: await saveDoc(out), pages: out.getPageCount(), parts };
}
/** groups：[[第幾頁…]…] → 每組一份 */
export async function split(bytes, groups, { password, onStep } = {}) {
  const L = await pdfLib(), doc = await openDoc(bytes, password), out = []; await flatten(doc, L);
  for (const [i, g] of groups.entries()) { onStep?.(i, groups.length); const d = await L.PDFDocument.create(); for (const p of await d.copyPages(doc, g.filter((n) => n >= 0 && n < doc.getPageCount()))) d.addPage(p); if (d.getPageCount()) out.push(await saveDoc(d)); }
  return out;
}
/** 「1-3, 5, 8-」→ [[0,1,2],[4],[7,…]]。寫錯就說哪裡錯 */
export function parseRanges(text, total) {
  const parts = String(text || '').replace(/[，、；;\s]+/g, ',').replace(/[~～—–到至]/g, '-').split(',').filter(Boolean); if (!parts.length) throw oops('寫要哪幾頁，例如 1-3, 5');
  return parts.map((p) => { const m = /^(\d+)?(-)?(\d+)?$/.exec(p); if (!m || (!m[1] && !m[3])) throw oops(`看不懂「${p}」，像這樣寫：1-3, 5`); const a = +(m[1] || 1), b = m[2] ? +(m[3] || total) : a; if (a < 1 || b > total || a > b) throw oops(`「${p}」超過範圍，這份有 ${total} 頁。`); return Array.from({ length: b - a + 1 }, (_, i) => a - 1 + i); });
}
export const everyN = (total, n) => Array.from({ length: Math.ceil(total / n) }, (_, i) => Array.from({ length: Math.min(n, total - i * n) }, (_, k) => i * n + k));

// ── 印在頁面上的東西 ──
/** 頁面看起來的樣子（轉過、裁過都算進去）→ 怎麼把「從左下角算的位置」換回檔案裡的座標 */
export function seenBox(page) {
  const b = page.getCropBox(), r = ((page.getRotation().angle % 360) + 360) % 360, side = r % 180 !== 0, w = side ? b.height : b.width, h = side ? b.width : b.height;
  const at = (x, y) => (r === 90 ? [b.x + b.width - y, b.y + x] : r === 180 ? [b.x + b.width - x, b.y + b.height - y] : r === 270 ? [b.x + y, b.y + b.height - x] : [b.x + x, b.y + y]); return { w, h, r, at };
}
const POS = { 'bottom-center': [.5, 0], 'bottom-right': [1, 0], 'bottom-left': [0, 0], 'top-center': [.5, 1], 'top-right': [1, 1], 'top-left': [0, 1] };
/** format 只能有數字和基本符號：{n} 是頁碼、{total} 是總頁數。中文的「第 3 頁」要用圖片印，走 stampImages */
export async function pageNumbers(bytes, { format = '{n}', start = 1, skip = 0, pos = 'bottom-center', size = 10, margin = 28, password } = {}) {
  const L = await pdfLib(), doc = await openDoc(bytes, password), font = await doc.embedFont(L.StandardFonts.Helvetica), pages = doc.getPages(), total = pages.length - skip + start - 1, [px, py] = POS[pos] || POS['bottom-center'];
  pages.forEach((p, i) => { if (i < skip) return; const t = format.replace('{n}', i - skip + start).replace('{total}', total), v = seenBox(p), w = font.widthOfTextAtSize(t, size), [x, y] = v.at(px === .5 ? (v.w - w) / 2 : px ? v.w - margin - w : margin, py ? v.h - margin - size * .7 : margin - size * .3); p.drawText(t, { x, y, size, font, color: L.rgb(.25, .23, .21), rotate: L.degrees(v.r) }); });
  return { bytes: await saveDoc(doc, password) };
}
/** 每一頁印一張透明圖（浮水印、中文頁碼）。imageOf(第幾頁) → { png, w, h, x, y, angle, opacity }，x、y 是中心點，用頁面寬高的比例 */
export async function stampImages(bytes, imageOf, { password } = {}) {
  const L = await pdfLib(), doc = await openDoc(bytes, password), had = new Map(), pages = doc.getPages();
  for (const [i, p] of pages.entries()) for (const it of [].concat(await imageOf(i, pages.length, seenBox(p)) || [])) {
    let img = had.get(it.png); if (!img) had.set(it.png, img = await doc.embedPng(it.png)); const v = seenBox(p), turn = v.r + (it.angle || 0), rad = (turn * Math.PI) / 180, [cx, cy] = v.at(it.x * v.w, it.y * v.h);
    p.drawImage(img, { width: it.w, height: it.h, x: cx - (it.w / 2) * Math.cos(rad) + (it.h / 2) * Math.sin(rad), y: cy - (it.w / 2) * Math.sin(rad) - (it.h / 2) * Math.cos(rad), rotate: L.degrees(turn), opacity: it.opacity ?? 1 });
  }
  return { bytes: await saveDoc(doc, password) };
}

// ── 圖片壓縮 ──
/** recode({ bytes, mime, w, h, pixels, channels }) → { jpeg, w, h } 或 null（不動）。→ { bytes, before, after, images, done } */
export async function shrink(bytes, recode, { password, onStep } = {}) {
  const L = await pdfLib(), { PDFName: N, PDFRawStream, PDFArray, decodePDFRawStream } = L, doc = await openDoc(bytes, password), ctx = doc.context, list = []; let done = 0;
  for (const [ref, o] of ctx.enumerateIndirectObjects()) if (o instanceof PDFRawStream && o.dict.get(N.of('Subtype')) === N.of('Image')) list.push([ref, o]);
  const name = (v) => { const x = v && ctx.lookup(v) ; return x instanceof PDFArray ? (x.size() === 1 ? name(x.get(0)) : x.get(0) === N.of('ICCBased') ? 'ICC' + (ctx.lookup(x.get(1))?.dict?.get(N.of('N')) ?? '') : 'x') : String(x ?? '').replace('/', ''); };
  for (const [i, [ref, o]] of list.entries()) {
    onStep?.(i, list.length); const d = o.dict, num = (k) => +String(ctx.lookup(d.get(N.of(k))) ?? 0), w = num('Width'), h = num('Height'), filter = name(d.get(N.of('Filter'))), space = name(d.get(N.of('ColorSpace'))), gray = space === 'DeviceGray' || space === 'ICC1', color = space === 'DeviceRGB' || space === 'ICC3' || space === 'CalRGB';
    if (w * h < 40000 || (!gray && !color) || d.get(N.of('ImageMask')) || d.get(N.of('Decode')) || num('BitsPerComponent') !== 8) continue; let r = null;
    try { if (filter === 'DCTDecode') r = await recode({ bytes: o.contents, mime: 'image/jpeg', w, h }); else if (filter === 'FlateDecode') { const pixels = decodePDFRawStream(o).decode(), channels = gray ? 1 : 3; if (pixels.length >= w * h * channels) r = await recode({ pixels, channels, w, h }); } } catch { r = null; }
    if (!r || r.jpeg.length > o.contents.length * .92) continue; const dict = d.clone(ctx); for (const k of ['DecodeParms', 'Length']) dict.delete(N.of(k)); dict.set(N.of('Filter'), N.of('DCTDecode')); dict.set(N.of('ColorSpace'), N.of(r.gray ? 'DeviceGray' : 'DeviceRGB')); dict.set(N.of('Width'), ctx.obj(r.w)); dict.set(N.of('Height'), ctx.obj(r.h)); ctx.assign(ref, PDFRawStream.of(dict, r.jpeg)); done++;
  }
  const out = await saveDoc(doc, password); return { bytes: out, before: bytes.length, after: out.length, images: list.length, done };
}

// ── 密碼 ──
export async function protect(bytes, { password, open, owner, print = true, copy = true } = {}) {
  if (!open) throw oops('先寫一組密碼。'); const doc = await openDoc(bytes, password); doc.encrypt({ userPassword: open, ownerPassword: owner || open + '#' + Math.random().toString(36).slice(2), permissions: { printing: print ? 'highResolution' : false, copying: copy, contentAccessibility: true, modifying: false, annotating: false, fillingForms: true, documentAssembly: false } }); return { bytes: await doc.save({ updateFieldAppearances: false }) };
}
export async function unprotect(bytes, password) { const doc = await openDoc(bytes, password); return { bytes: await saveDoc(doc) }; }

// ── 圖片 → PDF ──
/** images：[{ bytes, kind:'jpg'|'png', w, h }]；size 'fit' 照圖片大小、'a4' 放進 A4（自己轉直橫） */
export async function fromImages(images, { size = 'fit', margin = 0, title = '' } = {}) {
  const L = await pdfLib(), doc = await L.PDFDocument.create(); if (title) doc.setTitle(title);
  for (const it of images) {
    const img = it.kind === 'png' ? await doc.embedPng(it.bytes) : await doc.embedJpg(it.bytes), w = it.w || img.width, h = it.h || img.height; if (size === 'fit') { const k = Math.min(1, 1600 / Math.max(w, h)) * .75, p = doc.addPage([w * k + margin * 2, h * k + margin * 2]); p.drawImage(img, { x: margin, y: margin, width: w * k, height: h * k }); continue; }
    const [pw, ph] = w > h ? [841.89, 595.28] : [595.28, 841.89], k = Math.min((pw - margin * 2) / w, (ph - margin * 2) / h), p = doc.addPage([pw, ph]); p.drawImage(img, { x: (pw - w * k) / 2, y: (ph - h * k) / 2, width: w * k, height: h * k });
  }
  if (!doc.getPageCount()) throw oops('先選幾張圖片。'); return { bytes: await saveDoc(doc), pages: doc.getPageCount() };
}
