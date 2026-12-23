// 回憶冊帶出去：PDF（一頁一張圖，自己組，不用別的程式庫）、一個離線打得開的網頁、單頁圖片。
// 只有全員同意之後才走得到這裡：呼叫的人先看 book.state === 'done'。
import { h } from '../social/kit.mjs';
import { save, readData } from '../social/media.mjs';
import { snap } from '../social/snap.mjs';
import { face, leaves, span, W, H } from './yearbook-page.mjs';

const PT = [450, 600];   // PDF 一頁的大小（點）
const file = (t) => String(t || '').replace(/[\\/:*?"<>|\n]+/g, ' ').trim().slice(0, 40) || '回憶冊';
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** 一頁畫成 JPEG。跨頁分左右各畫一次 */
export async function shoot(l, x, signed, { scale = 1.4, type = 'image/jpeg', quality = .86, half } = {}) {
  const wait = [], el = face(l, x, { k: 1, big: true, wait, signed, half }), box = h('div.so.co-off', { 'aria-hidden': 'true', style: { width: W + 'px', height: H + 'px' } }, el); document.body.append(box);
  try { await Promise.all(wait); return await snap(el, { scale, width: W, height: H, type, quality, bg: '#FBF8F1' }); } finally { box.remove(); }
}
/** 跨頁的左半一定落在左頁（雙頁檢視時才接得起來），前面需要的話墊一張空白 */
const sheets = (x) => { const out = []; for (const l of leaves(x)) if (l.t === 'span') { if (out.length % 2 === 0) out.push({ l: { t: 'gap' } }); out.push({ l, half: 'l' }, { l, half: 'r' }); } else out.push({ l }); return out; };
async function all(x, signed, tick) { const list = sheets(x), out = []; for (let i = 0; i < list.length; i++) { if (tick(i, list.length) === false) return null; out.push({ ...list[i], b: await shoot(list[i].l, x, signed, { half: list[i].half }) }); } return out; }

/** JPEG 直接放進 PDF（DCTDecode）：不重新壓縮，也不用別的程式庫 */
async function toPDF(pages, title) {
  const enc = new TextEncoder(), parts = [], at = []; let size = 0; const put = (x) => { const u = typeof x === 'string' ? enc.encode(x) : x; parts.push(u); size += u.length; }, obj = (n, f) => { at[n] = size; put(n + ' 0 obj\n'); f(); put('\nendobj\n'); };
  put('%PDF-1.4\n'); put(new Uint8Array([37, 226, 227, 207, 211, 10]));
  const utf16 = '<FEFF' + [...title].flatMap((c) => c.split('')).map((c) => c.charCodeAt(0).toString(16).padStart(4, '0')).join('') + '>', n = pages.length;
  obj(1, () => put('<</Type/Catalog/Pages 2 0 R>>')); obj(2, () => put(`<</Type/Pages/Count ${n}/Kids[${pages.map((_, i) => 4 + i * 3 + ' 0 R').join(' ')}]>>`)); obj(3, () => put('<</Title ' + utf16 + '/Producer(WARMTH)>>'));
  for (let i = 0; i < n; i++) {
    const u = new Uint8Array(await pages[i].b.arrayBuffer()), [w, hh] = dims(u), body = `q ${PT[0]} 0 0 ${PT[1]} 0 0 cm /I Do Q`, k = 4 + i * 3;
    obj(k, () => put(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${PT[0]} ${PT[1]}]/Resources<</XObject<</I ${k + 2} 0 R>>>>/Contents ${k + 1} 0 R>>`)); obj(k + 1, () => put(`<</Length ${body.length}>>stream\n${body}\nendstream`));
    obj(k + 2, () => { put(`<</Type/XObject/Subtype/Image/Width ${w}/Height ${hh}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${u.length}>>stream\n`); put(u); put('\nendstream'); });
  }
  const top = size, count = 4 + n * 3; put(`xref\n0 ${count}\n0000000000 65535 f \n` + at.slice(1).map((x) => String(x).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<</Size ${count}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${top}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}
function dims(u) { for (let p = 2; p < u.length - 9;) { if (u[p] !== 255) break; const m = u[p + 1]; if (m >= 0xC0 && m <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(m)) return [u[p + 7] << 8 | u[p + 8], u[p + 5] << 8 | u[p + 6]]; p += 2 + (u[p + 2] << 8 | u[p + 3]); } return [W, H]; }
const words = (l, x) => [l.title, l.text, l.quote, l.say, ...(l.pics || []).map((p) => p.c), ...(l.rows || []).map((r) => r.join(' ')), l.t === 'cover' && x.title].filter(Boolean).join('。');

export async function asPDF(x, signed, tick) { const p = await all(x, signed, tick); if (p) { const b = await toPDF(p, x.title || '回憶冊'); return () => save(b, file(x.title) + '.pdf', 'application/pdf'); } return null; }
export async function asHTML(x, signed, tick) {
  const p = await all(x, signed, tick); if (!p) return null; const imgs = []; for (const q of p) imgs.push(`<img alt="${esc(q.half === 'r' ? '' : words(q.l, x))}" src="${await readData(q.b)}">`);
  // 封面、封底自己一面，其他兩頁一面；窄的畫面一次一頁
  const html = `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(x.title || '回憶冊')}</title><style>
*{box-sizing:border-box}html,body{height:100%;margin:0}body{background:#e6e4de;overflow:hidden}main{display:flex;height:100%;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none}main::-webkit-scrollbar{display:none}section{flex:none;width:100%;height:100%;display:flex;align-items:center;justify-content:center;scroll-snap-align:center;scroll-snap-stop:always;padding:3vmin}img{display:block;height:min(94vh,calc(47vw*4/3));aspect-ratio:3/4;box-shadow:0 2px 24px rgba(40,36,28,.18)}
@media(max-aspect-ratio:1/1){main{scroll-snap-type:x mandatory}section{display:contents}img{flex:none;height:auto;width:100vw;margin:auto 0;scroll-snap-align:center;scroll-snap-stop:always;box-shadow:none}}
@media print{@page{size:150mm 200mm;margin:0}html,body,main{height:auto;overflow:visible;display:block;background:none}section{display:contents}img{width:150mm;height:200mm;margin:0;box-shadow:none;break-after:page}}</style>
<main tabindex="0">${imgs.reduce((o, im, i) => { const solo = i === 0 || (i === imgs.length - 1); if (solo || i % 2 === 1) o.push([im]); else o[o.length - 1].push(im); return o; }, []).map((s) => '<section>' + s.join('') + '</section>').join('')}</main>
<script>addEventListener('keydown',function(e){var d=e.key==='ArrowRight'||e.key===' '?1:e.key==='ArrowLeft'?-1:0;if(d){e.preventDefault();var m=document.querySelector('main');m.scrollBy({left:d*m.clientWidth,behavior:'smooth'})}})</script></html>`;
  const b = new Blob([html], { type: 'text/html' }); return () => save(b, file(x.title) + '.html', 'text/html');
}
export async function asImage(l, x, signed) {
  if (l.t !== 'span') return save(await shoot(l, x, signed, { type: 'image/png' }), file(x.title) + ' ' + (l.no || '') + '.png', 'image/png');
  const [a, b] = [await shoot(l, x, signed, { half: 'l' }), await shoot(l, x, signed, { half: 'r' })], im = await Promise.all([a, b].map((q) => createImageBitmap(q))), c = document.createElement('canvas'); c.width = im[0].width * 2; c.height = im[0].height; const g = c.getContext('2d'); g.drawImage(im[0], 0, 0); g.drawImage(im[1], im[0].width, 0);
  return save(await new Promise((ok) => c.toBlob(ok, 'image/jpeg', .92)), file(x.title) + ' ' + (l.no || '') + '.jpg', 'image/jpeg');
}
/** 傳到朋友圈、聊天用的封面 */
export const coverOf = (x, signed) => shoot(leaves(x)[0], x, signed, { scale: 1.2 });
export { span };
