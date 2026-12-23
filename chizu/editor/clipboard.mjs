// 複製、剪下、貼上、把檔案拖進來。
// 複製同時給三份：網頁格式、Markdown 純文字、自己的格式（貼回來一模一樣）。
import { listen } from './surface.mjs';
import * as M from './model.mjs';
import { isTextType, createBlock, blockType } from './registry.mjs';
import { readableOf, textRun, joinRuns, NONE, marksOf, lenOf } from './inline.mjs';
import { mdToBlocks, blocksToMd } from '../fmt/md.mjs';
import { htmlToBlocks, blocksToHtml } from '../fmt/html.mjs';
import { mediaKind, mimeOf } from '../fmt/media.mjs';
import { blobs } from '../core/blobs.mjs';
import { toast } from '../core/ui/overlay.mjs';
import { newBlockId } from '../fmt/blocks.mjs';
import { foreign, eraseSelection, removePicked, typeText } from './input.mjs';
import { insertBlocks } from './api.mjs';
import { normalHref, setMark, linkHere } from './format.mjs';
import { openPopup } from './popups.mjs';
import { dropAt } from './drag.mjs';

const OWN = 'application/x-chizu-blocks', SLICE = 'data-chizu-slice';

export function bindClipboard(s) {
  const stops = [
    listen(s.root, 'copy', (e) => onCopy(s, e, false)), listen(s.root, 'cut', (e) => onCopy(s, e, !s.readOnly)),
    listen(s.root, 'paste', (e) => { if (!foreign(s, e)) onPaste(s, e); }),
    listen(s.root, 'dragover', (e) => { if (canDrop(s, e)) { e.preventDefault(); s.dropping = dropAt(s, e.clientX, e.clientY, true); } }),
    listen(s.root, 'dragleave', (e) => { if (!s.root.contains(e.relatedTarget)) dropAt(s); }),
    listen(s.root, 'drop', (e) => onDrop(s, e))
  ];
  return () => stops.forEach((f) => f());
}

// ── 複製 ──
function onCopy(s, e, cut) {
  if (foreign(s, e)) return;
  s.refresh();
  const picked = s.picked.peek(), sel = s.sel || s.readSelection();
  if (!picked && (!sel || M.isCaret(sel))) return;
  e.preventDefault();
  const slice = picked ? { blocks: s.withHidden(picked), inline: false } : M.sliceOf(s.doc, sel);
  writeSlice(e.clipboardData, slice, cut);
  if (!cut) return;
  if (picked) removePicked(s, '剪下'); else if (slice.blocks[0]?.id === M.ordered(s.doc, sel).from.id && !slice.inline) cutWhole(s); else eraseSelection(s, '剪下');
}
// 整塊剪走後留下的那一行換新編號，原本的編號跟著內容走，貼回來時連結才對得上
function cutWhole(s) {
  if (s.refuseLocked()) return;
  const r = M.deleteRange(s.doc, s.sel), id = r.sel.focus.id, b = r.blocks.find((x) => x.id === id);
  if (!isTextType(b.type) || !M.isBlank(b)) return void s.apply(r.blocks, { sel: r.sel, label: '剪下' });
  const left = M.paragraph({ indent: b.indent || 0 });
  s.apply(r.blocks.map((x) => (x === b ? left : x)), { sel: M.at(left.id), label: '剪下' });
}
// 手機上選了整塊之後的「複製內容」：讓瀏覽器送一次 copy 事件，走跟 ⌘C 一樣的路
export function copyPicked(s, ids) {
  s.pick(ids, { focus: true, quiet: true });
  const ok = document.execCommand('copy');
  if (s.opts.touch) s.pick(ids, { focus: false, quiet: true });
  toast(ok ? '已複製' : '複製不了，請改用長按選字', { icon: 'copy' });
}
export function writeSlice(to, slice, cut = false) {
  const base = Math.min(...slice.blocks.map((b) => b.indent || 0)), blocks = base ? slice.blocks.map((b) => ({ ...b, indent: b.indent - base })) : slice.blocks;
  const own = JSON.stringify({ v: 1, cut, inline: slice.inline, blocks });
  to.setData(OWN, own);
  to.setData('text/html', `<div ${SLICE}="${encodeURIComponent(own)}">${blocksToHtml({ blocks })}</div>`);
  to.setData('text/plain', slice.inline ? readableOf(M.runsOf(blocks[0])) : blocksToMd({ blocks }, { frontmatter: false, title: false }).replace(/\n$/, ''));
}

// ── 貼上 ──
function onPaste(s, e) {
  e.preventDefault();
  if (s.readOnly || s.refuseLocked()) return;
  s.refresh();
  const plain = s.plainPaste && e.timeStamp - s.plainPaste < 1200;
  s.plainPaste = 0;
  paste(s, e.clipboardData, { plain });
}
// Safari 的 ⌘Shift+V 不會送出貼上事件，等一下沒有等到就自己讀剪貼簿
export function pastePlain(s) {
  setTimeout(async () => {
    if (!s.plainPaste) return;
    s.plainPaste = 0;
    const text = await navigator.clipboard?.readText?.().catch(() => '');
    if (text && !s.readOnly && !s.refuseLocked()) paste(s, { files: [], getData: (t) => (t === 'text/plain' ? text : '') }, { plain: true });
  }, 60);
}
export function paste(s, data, { plain } = {}) {
  const text = data.getData('text/plain').replace(/\r\n?/g, '\n'), html = plain ? '' : data.getData('text/html'), files = plain ? [] : [...data.files];
  const own = !plain && readOwn(data, html);
  if (s.opts.single) return pasteInline(s, own ? own.blocks : html ? htmlToBlocks(html) : null, text);
  if (own) return drop(s, { blocks: fresh(s, own), inline: own.inline });
  if (files.length && (!html || onlyPicture(html))) return pasteFiles(s, files);
  if (!plain && pasteCode(s, data, text)) return undefined;
  if (!plain && pasteUrl(s, text)) return undefined;
  if (html && !looksPlain(html)) { const blocks = tidy(htmlToBlocks(html)); if (blocks.length) return drop(s, { blocks, inline: blocks.length === 1 && blocks[0].type === 'paragraph' }); }
  if (!text) return undefined;
  if (!plain && looksMarkdown(text)) { const blocks = mdToBlocks(text, { keepTitle: true }).blocks; return drop(s, { blocks, inline: blocks.length === 1 && blocks[0].type === 'paragraph' }); }
  const blocks = plainBlocks(text);
  return drop(s, { blocks, inline: blocks.length === 1 });
}
function readOwn(data, html) {
  let raw = data.getData(OWN);
  if (!raw) { const m = new RegExp(SLICE + '="([^"]+)"').exec(html || ''); try { raw = m ? decodeURIComponent(m[1]) : ''; } catch { raw = ''; } }
  try { const got = raw && JSON.parse(raw); return Array.isArray(got?.blocks) && got.blocks.length ? got : null; } catch { return null; }
}
// 剪下再貼回來保留原本的編號，指向它的連結才不會斷；複製的就換新的
function fresh(s, own) {
  return own.blocks.map((b) => { const made = createBlock(b.type, { ...b, id: own.cut && !s.rows.has(b.id) ? b.id : newBlockId() }); if (!own.cut) delete made.taskId; return made; });
}
function drop(s, slice) {
  const picked = s.picked.peek();
  if (picked) return insertBlocks(s, slice.blocks, { after: picked[picked.length - 1], label: '貼上' });
  if (!s.sel) s.api.focus();
  const r = M.insertSlice(s.doc, s.sel, slice), end = s.block(r.sel.focus.id) || r.blocks.find((b) => b.id === r.sel.focus.id);
  return isTextType(end.type) ? s.apply(r.blocks, { sel: r.sel, label: '貼上' }) : s.apply(r.blocks, { pick: end.id, label: '貼上' });
}
const tidy = (blocks) => { const list = blocks.slice(); while (list.length > 1 && M.isBlank(list[list.length - 1])) list.pop(); while (list.length > 1 && M.isBlank(list[0])) list.shift(); return list; };
function pasteInline(s, blocks, text) {
  if (!blocks) return typeText(s, s.opts.singleLine ? text.replace(/\s*\n\s*/g, ' ').trim() : text);
  const gap = s.opts.singleLine ? ' ' : '\n', runs = joinRuns(tidy(blocks).flatMap((b, i) => [...(i ? [{ text: gap, marks: NONE }] : []), ...(isTextType(b.type) ? M.runsOf(b) : textRun(String(b.content || ''), NONE))]));
  const r = M.insertText(s.doc, s.sel, runs);
  return s.apply(r.blocks, { sel: r.sel, label: '貼上' });
}
export function plainBlocks(text) {
  const clean = text.replace(/^\n+|\n+$/g, ''), parts = /\n[ \t]*\n/.test(clean) ? clean.split(/\n[ \t]*\n+/) : clean.split('\n');
  return parts.filter((p) => p.trim() || parts.length === 1).map((p) => M.withRuns(M.paragraph(), textRun(p.replace(/\s+$/, ''), NONE)));
}
const MD = [/^#{1,6} \S/m, /^\s*[-*+] (?:\[[ xX]\] )?\S/m, /^\s*\d{1,3}[.)] \S.*\n\s*\d{1,3}[.)] \S/m, /^(?:```|~~~)/m, /^> ?\S/m, /^\|.+\|\s*\n\|?\s*:?-{2,}/m, /\*\*[^\s*][^*\n]*\*\*/, /(?:^|[^`])`[^`\n]+`/, /\[[^\]\n]+\]\([^)\s]+\)/, /\[\[[^\]\n]+\]\]/, /^\$\$/m, /~~[^~\n]+~~/, /==[^=\n]+==/];
export const looksMarkdown = (text) => MD.some((re) => re.test(text));
// 有些程式的「網頁格式」只是把純文字包一層，照純文字處理比較準
const TAGGED = /<(?:h[1-6]|ul|ol|li|table|a|img|b|strong|i|em|u|s|del|code|pre|blockquote|hr|input|mark|sub|sup)\b/i;
const STYLED = /font-weight:\s*(?:bold|[6-9]00)|font-style:\s*italic|text-decoration[^;"]*(?:underline|line-through)|background-color:\s*(?!transparent|rgba?\(\s*(?:0,\s*0,\s*0,\s*0|255,\s*255,\s*255))/i;
const looksPlain = (html) => !TAGGED.test(html) && !STYLED.test(html);
const onlyPicture = (html) => { const body = html.replace(/<!--[\s\S]*?-->|<(?:style|script|head|title)[\s\S]*?<\/(?:style|script|head|title)>/gi, ''); return (body.match(/<img\b/gi) || []).length === 1 && !body.replace(/<[^>]+>/g, '').replace(/&nbsp;|\s/g, ''); };

// 從程式編輯器複製的多行程式碼
function pasteCode(s, data, text) {
  const raw = data.getData('vscode-editor-data');
  if (!raw || !text.includes('\n') || !blockType('code')) return false;
  let lang = '';
  try { lang = JSON.parse(raw).mode || ''; } catch { /* 沒有寫語言就算了 */ }
  if (/^(?:markdown|plaintext)$/.test(lang)) return false;
  insertBlocks(s, [createBlock('code', { lang, content: text.replace(/\n$/, '') })], { label: '貼上程式碼' });
  return true;
}
// 一個網址：貼在選取的字上就變成連結；貼在空白行就問要不要變成嵌入卡片
function pasteUrl(s, text) {
  const t = text.trim(), href = /\s/.test(t) ? '' : normalHref(t);
  if (!href || s.picked.peek() || !/^(?:https?:|mailto:)/.test(href)) return false;
  const r = M.ordered(s.doc, s.sel);
  if (!M.isCaret(s.sel) && r.i === r.j && isTextType(s.doc[r.i].type)) { setMark(s, 'link', { href }); return true; }
  const blank = M.isBlank(s.block(s.sel.focus.id)) && s.block(s.sel.focus.id).type === 'paragraph', bare = /^(?:https?:|www\.|[^@\s]+@)/i.test(t);
  const res = M.insertText(s.doc, s.sel, bare ? textRun(t, NONE) : [{ text: t, marks: marksOf({ link: { href } }) }], NONE);
  s.apply(res.blocks, { sel: res.sel, label: '貼上網址' });
  if (blank && blockType('embed') && /^https?:/.test(href)) openPopup(s, 'url', { from: 0, block: s.block(res.sel.focus.id) });
  return true;
}

// ── 檔案 ──
export async function pasteFiles(s, files, at = {}) {
  const here = s.sel && !s.picked.peek() ? s.sel.focus.id : s.targets().pop();
  let made;
  try { made = await Promise.all([...files].map(asBlock)); } catch (err) {
    console.warn(err);
    return toast(/quota/i.test(err?.name || err?.message) ? '這台裝置的空間不夠，放不進來' : '這個檔案放不進來，再試一次', { tone: 'bad' });
  }
  if (!s.rows.size) return undefined;
  if ('to' in at) { const next = s.doc.slice(); next.splice(at.to, 0, ...made.map((b) => ({ ...b, indent: at.indent || 0 }))); return s.apply(next, { pick: made.map((b) => b.id), label: '放進檔案' }); }
  const blank = s.block(here) && M.isBlank(s.block(here));
  insertBlocks(s, made, { ...(s.rows.has(here) ? { after: here, over: blank } : {}), label: made.length > 1 ? `放進 ${made.length} 個檔案` : '放進' + (made[0].type === 'image' ? '圖片' : '檔案') });
  return made;
}
async function asBlock(file) {
  const name = file.name || '貼上的圖片.png', mime = file.type || mimeOf(name), kind = /^image\//.test(mime) ? 'image' : /^audio\//.test(mime) ? 'audio' : /^video\//.test(mime) ? 'video' : mediaKind(name), blobId = await blobs.put(file, { name });
  if (kind === 'image') return createBlock('image', { blobId });
  if (kind === 'audio' || kind === 'video') return createBlock(kind, { blobId, title: name });
  return createBlock('file', { blobId, name, size: file.size, mime });
}
const canDrop = (s, e) => !s.readOnly && !s.opts.single && [...(e.dataTransfer?.types || [])].some((t) => t === 'Files' || t === 'text/uri-list' || t === 'text/html' || t === 'text/plain') && !foreign(s, e);
function onDrop(s, e) {
  if (!canDrop(s, e)) return;
  e.preventDefault();
  const at = s.dropping || dropAt(s, e.clientX, e.clientY, true), data = e.dataTransfer;
  dropAt(s);
  s.dropping = null;
  if (data.files.length) { pasteFiles(s, data.files, at); return; }
  const html = data.getData('text/html'), text = data.getData('text/uri-list') || data.getData('text/plain'), blocks = html ? tidy(htmlToBlocks(html)) : plainBlocks(text), next = s.doc.slice();
  if (!blocks.length) return;
  next.splice(at.to, 0, ...blocks.map((b) => ({ ...b, indent: (b.indent || 0) + at.indent })));
  s.apply(next, { pick: blocks.map((b) => b.id), label: '拖進來' });
}
export { lenOf, linkHere };
