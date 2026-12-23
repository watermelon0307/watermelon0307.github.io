// 匯出前的準備：圖片換成可以用的網址、圖表畫好、字體載好；要給別台電腦看的檔案還要把用到的字體切片放進去。
import { blobs } from '../../core/blobs.mjs';
import { ensureFont, fontOf } from '../../core/fonts.mjs';
import { sceneOf } from './scene.mjs';
import { chartSvg } from './chart.mjs';
import { stackOf, fontsIn } from './paint.mjs';
import { plain } from './measure.mjs';

export const scenesOf = (deck, { skipped = false } = {}) => deck.slides.map((s, i) => ({ s, i })).filter(({ s }) => skipped || !s.skip).map(({ i }) => sceneOf(deck, i));
const dataUrl = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
export const blobOf = async (src) => (String(src).startsWith('blob_') ? blobs.blob(src) : fetch(src).then((r) => (r.ok ? r.blob() : null)).catch(() => null));
/** 圖和圖表都準備好之後，畫的時候要用的兩個函式。embed：圖直接寫進檔案 */
export async function assetsOf(scenes, { embed = false } = {}) {
  const urls = new Map(), charts = new Map();
  for (const sc of scenes) for (const e of sc.els) { if (e.k === 'img' && e.src && !urls.has(e.src)) { urls.set(e.src, ''); const b = embed ? await blobOf(e.src) : null; urls.set(e.src, embed ? (b ? await dataUrl(b) : '') : e.src.startsWith('blob_') ? await blobs.url(e.src) : e.src); } if (e.k === 'chart') charts.set(e, await chartSvg(e, sc)); }
  await Promise.all([...new Set(scenes.flatMap(fontsIn))].map(ensureFont)); return { url: (src) => urls.get(src) || '', chart: (e) => charts.get(e) || '' };
}
/** 用到的字體樣式檔（列印視窗用連結就好） */
export const fontLinks = (scenes) => [...new Set(['noto', ...scenes.flatMap(fontsIn)].flatMap((id) => fontOf(id).css || []))].map((c) => `<link rel="stylesheet" href="${new URL('../../fonts/' + c, import.meta.url).href}">`).join('');

const parts = (r) => [...String(r || '').matchAll(/U\+([0-9A-F?]+)(?:-([0-9A-F]+))?/gi)].map(([, a, b]) => [parseInt(a.replace(/\?/g, '0'), 16), parseInt(b || a.replace(/\?/g, 'F'), 16)]);
function faces() { const out = []; for (const sheet of document.styleSheets) { let rules; try { rules = sheet.cssRules; } catch { continue; } const walk = (list, base) => { for (const r of list) { if (r.type === 5) { const g = (k) => r.style.getPropertyValue(k), src = /url\(["']?([^"')]+)/.exec(g('src')); if (src) out.push({ family: g('font-family').replace(/["']/g, '').trim(), weight: g('font-weight') || '400', style: g('font-style') || 'normal', range: g('unicode-range'), spans: parts(g('unicode-range')), url: new URL(src[1], base).href }); } else if (r.styleSheet) walk(r.styleSheet.cssRules, r.styleSheet.href || base); else if (r.cssRules) walk(r.cssRules, base); } }; walk(rules, sheet.href || location.href); } return out; }
/** 每個字找到第一個有它的字體，只把那幾片放進檔案 */
export async function fontCss(scenes) {
  const list = faces(), need = new Set(), used = new Map(), add = (id, t) => { if (t) used.set(id, (used.get(id) || '') + t); };
  for (const sc of scenes) for (const e of sc.els) { const id = sc.F[e.font || 'body'] || 'noto'; if (e.k === 'text') { add(id, e.paras.map((p) => plain(p.t) + (p.label || '')).join('')); add('mono', e.paras.filter((p) => /`/.test(p.t)).map((p) => p.t).join('')); } else if (e.k === 'shape' && e.t) add(sc.F.body, plain(e.t)); else if (e.rows) add(sc.F.body, e.rows.flat().map((v) => plain(String(v ?? ''))).join('') + '0123456789.,%-' + (e.chart?.unit || '')); }
  for (const [id, text] of used) { const names = stackOf(id).split(',').map((x) => x.replace(/["']/g, '').trim()); for (const ch of new Set(text)) { const c = ch.codePointAt(0); for (const n of names) { const hit = list.filter((f) => f.family === n && (!f.spans.length || f.spans.some(([a, b]) => c >= a && c <= b))); if (hit.length) { hit.forEach((f) => need.add(f)); break; } } } }
  return (await Promise.all([...need].map(async (f) => { const b = await blobOf(f.url); return b ? `@font-face{font-family:"${f.family}";font-weight:${f.weight};font-style:${f.style};${f.range ? `unicode-range:${f.range};` : ''}src:url(${await dataUrl(b)})}` : ''; }))).join('');
}
