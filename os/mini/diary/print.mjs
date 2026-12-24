// 存出去：一頁存成圖片，整本（或一個月）印成 A5 的 PDF。長的一頁會自己分頁，不從字和照片中間切開。
import { h, btn, chips, progress } from '../../social/kit.mjs';
import { snap } from '../../social/snap.mjs';
import { blobURL, save } from '../../social/media.mjs';
import { zh } from '../keep.mjs';
import { dayOf } from './data.mjs';
import { W, paper, sheet, titlePage } from './page.mjs';
import { cover } from './look.mjs';
import { pdf } from './pdf.mjs';

const H = 519, TOP = 32;   // 紙寬 366 時 A5 的高；第二頁起上面空一行
const bytes = (canvas, q = .86) => new Promise((ok, no) => canvas.toBlob((b) => (b ? b.arrayBuffer().then((x) => ok(new Uint8Array(x)), no) : no(new Error('這一頁太大了，做不出來。'))), 'image/jpeg', q));

/** 在看不到的地方排好一頁，照片都讀好了才還回去 */
async function setUp(app, make) {
  const room = h('div.dia.dia-darkroom', { 'aria-hidden': 'true' }); room.inert = true; app.stage.root.append(room); const node = make(); room.append(node);
  await Promise.all([...room.querySelectorAll('img')].map((im) => im.decode?.().catch(() => {}))); return { node, off: () => room.remove() };
}
async function withPhotos(x) { const map = new Map(); for (const p of x.data.photos || []) map.set(p.id, await blobURL(p.id).catch(() => '')); return map; }
/** 從哪裡切：一行一行的邊界，避開照片、貼紙、批註和印章 */
function cuts(node) {
  const top = node.getBoundingClientRect().top, tall = node.offsetHeight, keep = [...node.querySelectorAll('.ph,.dia-end,.dia-note,.dia-form,.dia-stick > *')].map((el) => { const r = el.getBoundingClientRect(); return [r.top - top - 4, r.bottom - top + 4]; }), first = node.querySelector('.dia-text')?.getBoundingClientRect().top - top || 0, out = [0];
  while (tall - out.at(-1) > H + 24) { const from = out.at(-1), max = from + H - (from ? TOP + 16 : 16); let y = first + Math.floor((max - first) / 32) * 32; while (y > from + 160 && keep.some(([a, b]) => y > a && y < b)) y -= 32; out.push(y > from + 160 ? y : max); }
  return [...out, tall];
}
/** 一篇切成幾頁。blank 是同一種空白的紙：剩下半頁的地方也要有線 */
async function pagesOf(node, scale, blank) {
  let ys = cuts(node); node.style.minHeight = ys.at(-2) + H - (ys.length > 2 ? TOP : 0) + 'px'; ys = [...ys.slice(0, -1), node.offsetHeight];   // 最後一頁撐滿，日付印落在頁底
  const all = await snap(node, { scale, canvas: true }), k = all.width / node.offsetWidth, z = blank.width / W, out = [];
  for (let i = 0; i < ys.length - 1; i++) {
    const c = document.createElement('canvas'), g = c.getContext('2d'), y = ys[i], down = i ? TOP : 0, tall = Math.min(H - down, ys[i + 1] - y); c.width = Math.round(W * k); c.height = Math.round(H * k);
    g.drawImage(blank, 0, (i ? 80 : 0) * z, blank.width, H * z, 0, 0, c.width, c.height); g.drawImage(all, 0, y * k, all.width, tall * k, 0, down * k, c.width, tall * k); out.push({ jpeg: await bytes(c), w: c.width, h: c.height });
  }
  return out;
}

/** only：只存這幾篇（圖片）；不給就是整本 PDF */
export function openPrint(app, d, b, only = null) {
  const all = d.sorted(b).filter((x) => !x.sealed && !x.data.skip), name = b.title || '交換日記', cut = (n) => [...new Set(all.map((x) => dayOf(x).slice(0, n)))].sort().reverse(), spans = cut(7).length > 12 ? cut(4) : cut(7); let span = '', now = -1, total = 0, done = 0, stop = false; const touch = matchMedia('(pointer:coarse)').matches;
  const chosen = () => (only ? all.filter((x) => only.includes(x.id)) : span ? all.filter((x) => dayOf(x).startsWith(span)) : all);
  const l = app.stage.sheet({ title: only ? '存成圖片' : '印成 PDF', onClose: () => { stop = true; }, body: () => (done ? h('p.so-lead', '印好了，一共 ' + done + ' 頁。') : now >= 0 ? h('div.dia-making', progress(now, total, { label: '做到第幾頁' }), h('p', '第 ' + Math.min(now + 1, total) + ' 頁，一共 ' + total + ' 頁')) : [
    only ? null : spans.length > 1 && chips([['', '整本'], ...spans.map((m) => [m, m.slice(0, 4) + ' 年' + (m[5] ? ' ' + +m.slice(5) + ' 月' : '')])], span, (m) => { span = m; l.redraw(); }, { label: '哪一段' }),
    h('div.dia.dia-out', h('span.dia-book', cover(b.data.cover, name, { bare: true })), h('p', h('b', { 'data-no-hans': '' }, only ? zh(chosen().length, '張圖片') : name), h('span', only ? '照著紙的樣子存成圖片。' : 'A5 大小，' + zh(chosen().length, '篇，前面有封面和扉頁。'))))]) });
  const go = app.run(async () => {
    const list = chosen(), out = [], q = list.length > 80 ? 1.7 : 2.2; let blank = null; now = 0; total = list.length; l.foot(); l.redraw(); const step = async (x, no) => { const urls = await withPhotos(x), r = await setUp(app, () => sheet(app, d, b, x, { plain: true, urls, no, class: only ? '' : 'a5' })); try { return only ? await snap(r.node, { scale: 2.6, type: 'image/jpeg', quality: .92 }) : await pagesOf(r.node, q, blank); } finally { r.off(); } };
    try {
      if (!only) for (const make of [() => h('div.dia-a5', cover(b.data.cover, name)), () => titlePage(app, d, b, { class: 'a5' })]) { const r = await setUp(app, make); try { const c = await snap(r.node, { scale: q, canvas: true }); out.push({ jpeg: await bytes(c), w: c.width, h: c.height }); } finally { r.off(); } }
      if (!only) { const r = await setUp(app, () => paper(b.data.paper, { key: 'blank', class: 'a5' })); try { r.node.style.minHeight = H * 2 + 'px'; blank = await snap(r.node, { scale: q, canvas: true }); } finally { r.off(); } }
      for (const x of list) { if (stop) return; const r = await step(x, all.indexOf(x) + 1); if (only) out.push(r); else out.push(...r); now++; l.redraw(); await new Promise((ok) => setTimeout(ok)); }
      if (stop) return; const base = name.replace(/[\\/:*?"<>|]/g, ' ');
      const files = only ? out.map((o, i) => new File([o], base + ' ' + dayOf(list[i]) + (out.length > 1 ? ' ' + (i + 1) : '') + '.jpg', { type: 'image/jpeg' })) : [new File([pdf(out, { title: name })], base + (span ? ' ' + span : '') + '.pdf', { type: 'application/pdf' })];
      const keep = async () => { if (files.length > 1 && touch && navigator.canShare?.({ files })) await navigator.share({ files }).catch((e) => { if (e?.name !== 'AbortError') throw e; }); else for (const f of files) await save(f, f.name, f.type); l.close(); };
      // 手機存檔要跟著一次點擊，做太久就不算數了：做好之後讓人再按一下
      if (touch && !only) { done = out.length; l.redraw(); l.foot(btn('存起來', app.run(keep), { kind: 'main', icon: 'download' })); } else await keep();
    } catch (e) { now = -1; l.redraw(); foot(); throw e; }
  });
  const foot = () => l.foot(btn(only ? '儲存' : '開始印', go, { kind: 'main', icon: only ? 'download' : 'file-text' })); foot();
}
