// 把檔案、貼上的東西放進畫布。看不懂的要說清楚是哪一種，不能默默沒反應。
import { blobs } from '../../core/blobs.mjs';
import { toast } from '../../core/ui.mjs';
import { imageSize } from '../../canvas/surface.mjs';
import { convert, detect, tame } from './convert.mjs';
import { readText, isMermaid, hasArrow, toDoc, isEmptyDiagram, mindDoc } from './diagram/index.mjs';

const BIG = 60 * 1024 * 1024, name = (f) => f.name.replace(/\.[^.]+$/, '');
const friendly = (text) => Object.assign(new Error(text), { friendly: text });
export async function dataBlob(url) { return (await fetch(url)).blob(); }                 // 只用在 data: 網址，不會連出去

/** 專案檔、別的白板、Mermaid 文字 → { title, doc, notes }，圖片已經存好 */
export async function readFile(file) {
  if (file.size > BIG) throw friendly('這個檔案超過 60 MB，太大了');
  const text = await file.text(), json = /^\s*[{[]/.test(text) ? (() => { try { return JSON.parse(text); } catch { return null; } })() : null;
  if (!json) { const got = readAny(text); if (got) return { title: name(file), ...got }; throw friendly(/\.(json|excalidraw|tldr|canvas)$/i.test(file.name) ? '這個檔案壞掉了，或不是白板檔' : `「${file.name}」裡看不出流程或圖`); }
  const kind = detect(json), got = kind === 'chizu' ? fromProject(json) : convert(json), doc = await settle(got);
  return { title: got.title || name(file), mode: got.mode, doc, notes: got.notes || [] };
}
/** Mermaid、箭頭文字、縮排大綱 → { doc, notes }；都不像就回 null */
export function readAny(text) {
  if (isMermaid(text) || (hasArrow(text) && text.length < 20000)) { const d = readText(text); if (!isEmptyDiagram(d)) return { doc: toDoc(d), notes: d.notes || [] }; }
  if (/^\s*[-*]\s/m.test(text) || /^#+\s/m.test(text)) return { doc: mindDoc(outline(text)), notes: [] };
  return null;
}
/** Markdown 大綱（# 標題、- 清單）→ 心智圖的樹 */
export function outline(text) {
  const root = { text: '', children: [] }, stack = [[-1, root]]; let head = 0;
  for (const raw of String(text).split('\n')) { const h = /^(#+)\s+(.+)$/.exec(raw), l = /^(\s*)(?:[-*+]|\d+[.)])\s+(.+)$/.exec(raw), depth = h ? h[1].length : l ? 10 + head + l[1].replace(/\t/g, '  ').length / 2 : raw.trim() ? 60 : -1; if (depth < 0) continue; if (h) head = depth; const node = { text: (h ? h[2] : l ? l[2] : raw.trim()).replace(/^\[[ x]\]\s*/i, '').replace(/\*\*|__|`/g, '').slice(0, 200), children: [] }; while (stack.at(-1)[0] >= depth) stack.pop(); stack.at(-1)[1].children.push(node); stack.push([depth, node]); }
  return root.children.length === 1 ? root.children[0] : { ...root, text: '中心主題' };
}
const fromProject = (json) => { if (!Array.isArray(json.doc?.nodes)) throw friendly('這個專案檔裡沒有畫布的內容'); return { title: json.title || '', mode: json.mode, doc: { nodes: json.doc.nodes, edges: json.doc.edges || [] }, files: json.files || {}, notes: [], own: true }; };
async function settle({ doc: raw, files, own }) {
  const doc = tame(raw);
  const ids = new Map(); for (const [key, url] of Object.entries(files)) { if (!/^data:/.test(url)) continue; try { ids.set(key, await blobs.put(await dataBlob(url), { name: '圖片' })); } catch (e) { console.warn('圖片讀不出來', e); } }
  // 專案檔裡存的是原本的檔案代號，換成這台裝置上新存的
  const swap = (v) => (typeof v === 'string' ? ids.get(v) || v : Array.isArray(v) ? v.map(swap) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x)])) : v);
  return { nodes: doc.nodes.map((n) => (own ? { ...n, data: swap(n.data) } : n.data?.file ? { ...n, data: { ...n.data, file: undefined, blobId: ids.get(n.data.file) } } : n)), edges: doc.edges };
}

// ── 檔案 ──
const wait = (el, name) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('太久')), 8000); el.addEventListener(name, () => { clearTimeout(t); ok(); }, { once: true }); el.addEventListener('error', () => { clearTimeout(t); no(new Error('讀不了')); }, { once: true }); });
async function videoInfo(file) {
  const v = document.createElement('video'), url = URL.createObjectURL(file); Object.assign(v, { muted: true, playsInline: true, preload: 'auto', src: url });
  try { await wait(v, 'loadeddata'); v.currentTime = Math.min(0.5, (v.duration || 1) / 3); await wait(v, 'seeked').catch(() => 0); const k = Math.min(1, 960 / v.videoWidth), c = Object.assign(document.createElement('canvas'), { width: Math.round(v.videoWidth * k), height: Math.round(v.videoHeight * k) }); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); const pic = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.82)); return { w: v.videoWidth, h: v.videoHeight, seconds: v.duration, poster: pic && await blobs.put(pic, { name: '影片封面' }) }; } finally { URL.revokeObjectURL(url); v.removeAttribute('src'); v.load(); }
}
async function toNode(f) {
  if (f.type.startsWith('image/')) { const s = await imageSize(f), w = s.w || s.width, h = s.h || s.height, k = Math.min(1, 420 / w, 420 / h); return { type: 'image', w: Math.round(w * k), h: Math.round(h * k), data: { blobId: await blobs.put(f, { name: f.name }), alt: name(f) } }; }
  if (f.type.startsWith('video/')) { const v = await videoInfo(f), k = 420 / v.w; return { type: 'video', w: 420, h: Math.round(v.h * k), data: { blobId: await blobs.put(f, { name: f.name }), poster: v.poster, title: name(f), seconds: v.seconds } }; }
  if (f.type.startsWith('audio/')) return { type: 'audio', w: 300, h: 76, data: { blobId: await blobs.put(f, { name: f.name }), title: name(f) } };
  return null;
}
/** 一次放好幾個檔案：排成一格一格，不會疊成一堆 */
export async function addFiles(s, files, at = null) {
  const made = [], bad = []; let notes = [];
  s.busy.value = files.length > 1 ? `正在放 ${files.length} 個檔案` : '正在放進畫布';
  try {
    for (const f of files) {
      try { const n = await toNode(f); if (n) { made.push(n); continue; } if (/^text\/|json|xml/.test(f.type) || /\.(json|excalidraw|tldr|canvas|mmd|mermaid|md|txt)$/i.test(f.name)) { const got = await readFile(f); s.putDoc(got.doc, { at, label: '匯入' + f.name, fit: true }); notes = notes.concat(got.notes); } else bad.push(f.name); } catch (e) { console.warn(e); bad.push(e.friendly || f.name); }
    }
    if (made.length) {
      const cols = Math.ceil(Math.sqrt(made.length)), W = 440, rows = []; for (let i = 0; i < made.length; i += cols) rows.push(made.slice(i, i + cols)); let y = 0; const total = rows.map((r) => Math.max(...r.map((n) => n.h)) + 24), H = total.reduce((a, b) => a + b, 0) - 24, wide = Math.min(cols, made.length) * W - 20, c = at || s.spot(wide, H), x0 = at ? at.x - wide / 2 : c.x, y0 = at ? at.y - H / 2 : c.y;
      const list = rows.flatMap((r, i) => { const top = y; y += total[i]; return r.map((n, k) => ({ ...n, x: Math.round(x0 + k * W + (420 - n.w) / 2), y: Math.round(y0 + top) })); }); s.surface.setTool('select'); s.surface.add(list, { select: true, adopt: true, label: made.length > 1 ? `放 ${made.length} 個檔案` : '放進畫布' });
    }
  } finally { s.busy.value = ''; }
  if (bad.length) toast(bad.length === 1 ? (bad[0].includes('，') || bad[0].includes('。') ? bad[0] : `「${bad[0]}」放不進畫布`) : `有 ${bad.length} 個檔案放不進來`, { tone: 'warn' }); else if (notes.length) toast(notes[0], { tone: 'warn' });
}
const URLISH = /^https?:\/\/\S+$/i;
/** 拖進來或貼上的：檔案、網址、白板的剪貼簿、Mermaid、一般文字 */
export async function dropInto(s, { files, text, url }, at) {
  if (files.length) return addFiles(s, files, at);
  const t = (text || url || '').trim(); if (!t) return;
  if (URLISH.test(t)) { s.put({ type: 'web', w: 320, h: 132, data: { url: t } }, { at, label: '放一個網頁' }); return; }
  if (/^\s*\{/.test(t)) { try { const json = JSON.parse(t); if (detect(json)) { const got = convert(json); s.putDoc(await settle(got), { at, label: '貼上' }); return; } } catch { /* 不是白板的資料，當一般文字 */ } }
  if (isMermaid(t)) { const got = readAny(t); if (got) { s.putDoc(got.doc, { at, label: '貼上圖' }); return; } }
  const lines = t.split('\n').length; s.put({ type: 'text', w: Math.min(460, 60 + Math.max(...t.split('\n').map((l) => l.length)) * 15), h: lines * 23, data: { text: t.slice(0, 20000) } }, { at, label: '貼上文字' });
}
