// 帶出去：文字檔（一般的 Markdown，別的筆記軟體也讀得懂）、長圖、列印或存成 PDF；整本打包成一個 ZIP。
// 手機的分享面板一定要剛點完才叫得出來，所以都是先準備好，再給一顆按了就存的按鈕。
import { h, icon, btn, row, list, progress, time, copy } from '../../social/kit.mjs';
import { blobURL, save } from '../../social/media.mjs';
import { snap } from '../../social/snap.mjs';
import { book } from './tree.mjs';
import { read, fair, pics } from './md.mjs';
import { draw } from './look.mjs';
import { titleOf, tint } from './index.mjs';
import { type } from './page.mjs';

const safe = (t) => String(t || '').replace(/[\\/:*?"<>|#^[\]\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 80) || '沒有標題的一頁';
const size = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
const blobOf = async (id) => (await fetch(await blobURL(id))).blob();
const ext = (b) => ({ 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }[b.type] || 'jpg');
let loading = null;
const zipper = () => (window.fflate ? Promise.resolve(window.fflate) : (loading ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../../../vendor/fflate/fflate.umd.js', import.meta.url).href; s.onload = () => ok(window.fflate); s.onerror = () => { loading = null; no(new Error('打包的工具沒有載入，檢查網路再試一次。')); }; document.head.append(s); })));
const imagesOf = (x) => [...new Set([...(x.data.cover ? [x.data.cover] : []), ...pics(x.body)])];
/** 一頁的文字檔。圖片換成旁邊資料夾裡的檔名；up：這個檔案在第幾層資料夾裡 */
function textOf(x, files, up = 0) { const at = (id) => (files.has(id) ? '../'.repeat(up) + '圖片/' + files.get(id) : ''), body = fair(read(x.body)).replace(/\]\(mini:([0-9a-f-]{36})(?:#\d+x\d+)?\)/gi, (all, id) => '](' + at(id.toLowerCase()) + ')'); return '# ' + titleOf(x) + '\n\n' + (x.data.cover && files.has(x.data.cover) ? '![封面](' + at(x.data.cover) + ')\n\n' : '') + body + '\n'; }
/** 把圖片都拿齊：編號 → 檔名、內容。讀不到的那張跳過，字還是出得去 */
async function gather(ids, step) { const files = new Map(), data = {}; for (const [i, id] of ids.entries()) { step(i, ids.length); try { const b = await blobOf(id), n = id.slice(0, 8) + '.' + ext(b); files.set(id, n); data['圖片/' + n] = [new Uint8Array(await b.arrayBuffer()), { level: 0 }]; } catch { /* 被刪掉的圖 */ } } step(ids.length, ids.length); return { files, data }; }
const zip = async (tree) => { const F = await zipper(), out = {}; for (const k in tree) out[k] = typeof tree[k] === 'string' ? new TextEncoder().encode(tree[k]) : tree[k]; return new Blob([F.zipSync(out)], { type: 'application/zip' }); };

/** 先準備、再存。make(進度) → [Blob, 檔名] 的陣列 */
function hand(app, title, make) {
  let at = 0, of = 0, out = null, error = null, shut = false;
  const l = app.stage.sheet({ title, onClose: () => { shut = true; }, body: () => (error ? h('p.so-lead', error) : out ? h('div.notes-files', out.map(([b, n]) => h('p', { key: n }, icon(/image/.test(b.type) ? 'image' : 'file-text', 18), h('span.so-clip', n), h('small', size(b.size))))) : h('div.notes-files', h('p', of ? '正在拿圖片，' + at + '／' + of : '正在準備'), progress(of ? at : 0, of || 1, { label: '進度' }))) });
  (async () => { try { out = await make((a, b) => { at = a; of = b; if (!shut) l.redraw(); }); } catch (e) { error = e.message && /[\u4e00-\u9fff]/.test(e.message) ? e.message : '沒有做成，等一下再試。'; } if (shut) return; l.redraw();
    if (out) { const touch = matchMedia('(pointer:coarse)').matches, fs = out.map(([b, n]) => new File([b], n, { type: b.type })); l.foot(btn(touch ? '存到手機' : '下載', app.run(async () => { if (fs.length > 1 && touch && navigator.canShare?.({ files: fs })) { try { await navigator.share({ files: fs }); } catch (e) { if (e?.name !== 'AbortError') throw new Error('這台裝置沒辦法一次存這麼多張。'); return; } } else for (const [b, n] of out) await save(b, n, b.type); l.close(); }), { kind: 'main', icon: 'download' })); } })();
}

export function exportPage(app, id) {
  const x = app.store.get(id); if (!x) return; const name = safe(titleOf(x)), ids = imagesOf(x);
  const l = app.stage.sheet({ title: '匯出、列印', body: list(
    row({ key: 'md', icon: 'file-text', tone: 't0', title: ids.length ? '文字檔和圖片' : '文字檔', sub: ids.length ? 'Markdown 加上 ' + ids.length + ' 張圖，包成 ZIP' : 'Markdown，別的筆記軟體也能開', onclick: () => { l.close(); if (!ids.length) { save(textOf(x, new Map()), name + '.md', 'text/markdown').catch((e) => app.stage.fail(e)); return; } hand(app, '文字檔和圖片', async (step) => { const { files, data } = await gather(ids, step); return [[await zip({ [name + '.md']: textOf(x, files), ...data }), name + '.zip']]; }); } }),
    row({ key: 'img', icon: 'image', tone: 't2', title: '長圖', sub: '照現在的排版，太長會分成幾張', onclick: () => { l.close(); hand(app, '長圖', (step) => long(app, x, name, step)); } }),
    row({ key: 'print', icon: 'receipt', tone: 't5', title: '列印，或存成 PDF', onclick: async () => { l.close(); try { await printOut(app, [book(app.store).at(id)]); } catch (e) { app.stage.fail(e); } } }),
    row({ key: 'copy', icon: 'copy', tone: 't7', title: '複製全文', chevron: false, onclick: async () => { l.close(); if (await copy(textOf(x, new Map()))) app.toast('複製了'); } })) });
}
export function exportAll(app, name) {
  const l = app.stage.sheet({ title: '匯出整本', body: list(
    row({ key: 'zip', icon: 'package', tone: 't0', title: '全部的頁和圖片', sub: '一頁一個 Markdown 檔，照目次分資料夾', onclick: () => { l.close(); hand(app, '匯出整本', (step) => whole(app, name, step)); } }),
    row({ key: 'print', icon: 'receipt', tone: 't5', title: '列印整本，或存成 PDF', sub: '前面附目次', onclick: async () => { l.close(); try { await printOut(app, book(app.store).rows, name); } catch (e) { app.stage.fail(e); } } })) });
}
/** 檔名就是標題，[[連結]] 在別的軟體裡還是連得到；同一層撞名的加上編號 */
async function whole(app, name, step) {
  const b = book(app.store), ids = [...new Set(b.rows.flatMap((r) => imagesOf(r.x)))], { files, data } = await gather(ids, step), tree = {}, path = new Map(), toc = [];
  for (const r of b.rows) { const dir = r.up ? path.get(r.up) + '/' : '', base = safe(titleOf(r.x)); let n = base, k = 2; while (tree[dir + n + '.md']) n = base + ' ' + k++; path.set(r.x.id, dir + n); tree[dir + n + '.md'] = textOf(r.x, files, r.d); toc.push('    '.repeat(r.d) + '- [[' + n + ']]'); }
  return [[await zip({ '目次.md': '# ' + name + '\n\n' + toc.join('\n') + '\n', ...tree, ...data }), safe(name) + '-' + time.dayKey() + '.zip']];
}

/** 把圖片的網址先換好，畫出來的時候就是載入好的 */
async function ready(xs, step) { const ids = [...new Set(xs.flatMap(imagesOf))], map = new Map(); for (const [i, id] of ids.entries()) { step?.(i, ids.length); try { const u = await blobURL(id), im = new Image(); im.src = u; await im.decode(); map.set(id, u); } catch { /* 沒有這張就空著 */ } } if (ids.length) step?.(ids.length, ids.length); return map; }
const byline = (app, x) => app.room.nameOf(x.author) + (x.editor && x.editor !== x.author ? '、' + app.room.nameOf(x.editor) : '') + '，' + time.fullDate(x.changed);
const cover = (x, map) => (x.data.cover && map.has(x.data.cover) ? h('figure.notes-cover', h('img', { src: map.get(x.data.cover), alt: '' })) : null);

/** 長圖：先照 390 寬排好，一張最多這麼高，在段落中間切開 */
const TALL = 5200;
async function long(app, x, name, step) {
  const map = await ready([x], step), b = book(app.store), root = b.at(x.id)?.root, blocks = draw(read(x.body), { still: true, src: (id) => map.get(id) || '', find: (t) => b.find(t) && {} }), t = type(), out = [], stage = app.stage.root;
  const sheet = (kids, first, no) => h('article.notes-leaf.shot', { class: [t.face, root && tint(root.x, root.i)], style: { '--fs': t.size + 'px' } }, h('i.notes-ear'), first ? [cover(x, map), h('header.notes-top', x.data.icon ? icon(x.data.icon, 22) : null, h('h1', titleOf(x)), h('p.by', byline(app, x)))] : null, h('div.notes-text', kids), no ? h('footer.notes-end', h('p.folio', no)) : null);
  const box = h('div.notes-shots', { 'aria-hidden': 'true' }); stage.append(box); try {
    box.append(sheet(blocks, true)); for (const im of box.querySelectorAll('img')) { im.classList.add('ok'); await im.decode?.().catch(() => {}); } const text = box.querySelector('.notes-text'), els = [...text.children], y0 = text.offsetTop, runs = [[]]; let from = 0;
    for (const el of els) { const y = el.offsetTop - y0 + el.offsetHeight; if (y - from > TALL && runs.at(-1).length) { runs.push([]); from = el.offsetTop - y0; } runs.at(-1).push(el); }
    for (const [i, r] of runs.entries()) { box.replaceChildren(sheet(r, !i, runs.length > 1 ? i + 1 + '／' + runs.length : null)); for (const im of box.querySelectorAll('img')) im.classList.add('ok'); out.push([await snap(box, { scale: 2, bg: true, full: true, type: 'image/png' }), name + (runs.length > 1 ? ' ' + (i + 1) : '') + '.png']); }
  } finally { box.remove(); }
  return out;
}
/** 列印：另外排一份白底的，印完就拿掉。整本會先印目次 */
export async function printOut(app, rows, name) {
  const map = await ready(rows.map((r) => r.x)), c = { still: true, src: (id) => map.get(id) || '', find: (t) => { const r = book(app.store).find(t); return name && r ? { no: r.no } : r && {}; } };
  const root = h('div.notes-print', name ? h('section.toc', h('h1', name), h('ol', rows.map((r) => h('li', { style: { paddingLeft: r.d * 6 + 'mm' } }, h('b', titleOf(r.x)), h('i'), h('span', String(r.no)))))) : null, rows.map((r) => h('article', { class: type().face }, cover(r.x, map), h('h1', titleOf(r.x)), h('p.by', byline(app, r.x) + (name ? '　第 ' + r.no + ' 頁' : '')), h('div.notes-text', draw(read(r.x.body), c)))));
  document.body.append(root); document.documentElement.classList.add('notes-printing'); const end = () => { root.remove(); document.documentElement.classList.remove('notes-printing'); window.removeEventListener('afterprint', end); window.removeEventListener('pointerdown', end, true); };
  await Promise.all([...root.querySelectorAll('img')].map((im) => im.decode?.().catch(() => {}))); window.addEventListener('afterprint', end); window.print(); setTimeout(() => window.addEventListener('pointerdown', end, true), 400);   // 有些手機不會通知印完了：下一次碰畫面的時候收掉
}
