// 放進來之前先看一眼：縮圖、寬高、頁數、長度、波形、開頭幾行、指紋。全部在這台裝置上做，看不懂的就只留檔名和大小。
import { h } from '../../social/kit.mjs';
import { shrink } from '../../social/media.mjs';
import { zipper } from '../notes/hand.mjs';
import { look } from './model.mjs';

const here = (p) => new URL(p, import.meta.url).href;
const late = (p, ms, what) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(what || '等太久了')), ms); })]).finally(() => clearTimeout(t)); };
let pdfLib = null, docLib = null;
export const pdfjs = () => (pdfLib ||= import('../../../vendor/pdfjs/pdf.min.mjs').then((m) => { m.GlobalWorkerOptions.workerSrc = here('../../../vendor/pdfjs/pdf.worker.min.mjs'); return m; }, () => { pdfLib = null; throw new Error('看 PDF 的工具沒有載入，檢查網路再試一次。'); }));
/** 打開一份 PDF。這裡要畫得跟原稿一樣（不像 doc-read.js 只讀字），字型用檔案自己帶的，沒有帶的用這台裝置的 */
export async function openPDF(blob) {
  const m = await pdfjs(), data = new Uint8Array(await blob.arrayBuffer());
  try { return await m.getDocument({ data, cMapUrl: here('../../../vendor/pdfjs/cmaps/'), cMapPacked: true, isEvalSupported: false, useSystemFonts: true }).promise; } catch (e) { throw new Error(/password/i.test(e?.name + ' ' + e?.message) ? '這份 PDF 有密碼，下載之後再打開。' : '這份 PDF 打不開，可能壞掉了。下載之後用別的 App 試試。'); }
}
/** 把一頁畫進 canvas，寬 w（實際點數） */
export async function paintPage(page, canvas, w) { const v1 = page.getViewport({ scale: 1 }), v = page.getViewport({ scale: w / v1.width }); canvas.width = Math.round(v.width); canvas.height = Math.round(v.height); const g = canvas.getContext('2d', { alpha: false }); g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height); const t = page.render({ canvasContext: g, viewport: v }); canvas.__task = t; await t.promise; canvas.__task = null; return canvas; }   // lint-ok 內容美術：紙是白的
/** 讀 Word、Excel、文字檔（會認 Big5、GBK）的那一份 */
export const reader = () => (window.YWDocRead ? Promise.resolve(window.YWDocRead) : (docLib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = here('../../doc-read.js'); s.onload = () => ok(window.YWDocRead); s.onerror = () => { docLib = null; no(new Error('讀檔案的工具沒有載入，檢查網路再試一次。')); }; document.head.append(s); })));

export async function print(buf) { if (!window.crypto?.subtle) return ''; const d = new Uint8Array(await crypto.subtle.digest('SHA-256', buf)); return [...d.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join(''); }
const jpeg = (c, side = 480, q = .8) => { const k = Math.min(1, side / Math.max(c.width, c.height)), o = document.createElement('canvas'); o.width = Math.max(1, Math.round(c.width * k)); o.height = Math.max(1, Math.round(c.height * k)); const g = o.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, o.width, o.height); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, o.width, o.height); return o.toDataURL('image/jpeg', q); };   // lint-ok 內容美術：透明的地方墊白

async function image(file) { const u = URL.createObjectURL(file); try { const im = new Image(); im.src = u; await im.decode(); const s = await shrink(file, { side: 480, bytes: 110000 }); return { w: im.naturalWidth, h: im.naturalHeight, thumb: s.data }; } finally { URL.revokeObjectURL(u); } }
async function pdf(file) { const doc = await openPDF(file); try { const page = await doc.getPage(1), c = await paintPage(page, document.createElement('canvas'), 720); return { c: doc.numPages, w: c.width, h: c.height, thumb: jpeg(c, 560) }; } finally { doc.destroy?.(); } }
/** 影片抓一格當封面：開頭常常是黑的，往後一點點 */
async function film(file) {
  const u = URL.createObjectURL(file), v = h('video', { muted: true, playsInline: true, preload: 'auto', style: { position: 'fixed', left: '-99px', width: '2px', height: '2px' } }); v.muted = true; document.body.append(v);
  const on = (e) => new Promise((ok, no) => { v.addEventListener(e, ok, { once: true }); v.addEventListener('error', () => no(new Error('這個影片在這裡播不出來')), { once: true }); });
  try { const meta = on('loadeddata'); v.src = u; v.load(); await meta; const out = { d: Math.round(v.duration * 10) / 10, w: v.videoWidth, h: v.videoHeight }; if (!out.w) return { d: out.d }; const seek = on('seeked'); v.currentTime = Math.min(1, v.duration / 4 || 0); await seek; const c = document.createElement('canvas'); c.width = out.w; c.height = out.h; c.getContext('2d').drawImage(v, 0, 0); return { ...out, thumb: jpeg(c) }; } finally { v.remove(); URL.revokeObjectURL(u); }
}
/** 聲音：長度和 48 根波形 */
async function sound(buf) {
  const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!AC) return {};
  const a = await new Promise((ok, no) => { const c = new AC(1, 1, 44100), p = c.decodeAudioData(buf, ok, no); p?.then?.(ok, no); }), d = a.getChannelData(0), n = 48, v = [], step = Math.floor(d.length / n) || 1; let top = .01;
  for (let i = 0; i < n; i++) { let s = 0; const jump = Math.max(1, Math.floor(step / 400)); for (let k = i * step; k < (i + 1) * step && k < d.length; k += jump) s = Math.max(s, Math.abs(d[k])); v.push(s); top = Math.max(top, s); }
  return { d: Math.round(a.duration * 10) / 10, v: v.map((x) => Math.round(x / top * 100) / 100) };
}
const opening = (t) => { const s = t.replace(/\r\n?/g, '\n').replace(/^【工作表：[^】]*】\n/, '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n').trim().split('\n').slice(0, 14).map((x) => [...x].slice(0, 60).join('')).join('\n'); return [...s].slice(0, 420).join(''); };
/** 壓縮檔裡有哪些東西（只看清單，不解開） */
export async function listZip(u8) { const F = await zipper(), out = []; try { F.unzipSync(u8, { filter: (f) => { if (!f.name.endsWith('/') && !/^__MACOSX\//.test(f.name)) out.push({ name: f.name, size: f.originalSize }); return false; } }); } catch { throw new Error('這個壓縮檔打不開，可能壞掉了。'); } return out; }

/** 看一眼 → { meta, thumb }。哪一步不行就少那一樣，不會因此放不進來 */
export async function probe(file, name) {
  const k = look(name, file.type), buf = await file.arrayBuffer(), meta = { m: String(file.type || '').slice(0, 100), s: file.size, f: await print(buf) }; let got = {};
  try {
    if (k.view === 'image') got = await late(image(file), 20000); else if (k.view === 'pdf') got = await late(pdf(file), 25000); else if (k.view === 'film') got = await late(film(file), 12000); else if (k.view === 'sound') got = await late(sound(buf), 20000);
    else if (k.view === 'text' || k.view === 'note' || k.view === 'word' || k.view === 'table') got = { x: opening((await late((await reader()).text(new File([file], name, { type: file.type })), 15000)).text) };
    else if (k.view === 'zip') got = { c: (await listZip(new Uint8Array(buf))).length };
  } catch { got = {}; }
  const { thumb = null, ...rest } = got; for (const [key, v] of Object.entries(rest)) if (v != null && v !== '' && !(typeof v === 'number' && !Number.isFinite(v))) meta[key] = v;
  return { meta, thumb };
}
