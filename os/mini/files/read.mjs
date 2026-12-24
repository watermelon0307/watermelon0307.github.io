// 全螢幕看一個檔案：圖片可以放大、PDF 一頁一頁畫、文字和表格排好版、壓縮檔列出裡面有什麼。
// 內容都當成文字或圖片處理，網頁檔只看得到原始碼，不會執行。
import { h, icon, iconBtn, broken, chips, copy, empty, list, progress, row, time } from '../../social/kit.mjs';
import { cache } from '../../social/net.mjs';
import { save } from '../../social/media.mjs';
import { zipper } from '../notes/hand.mjs';
import { isNo, look, sheet, size } from './model.mjs';
import { whole, urlOf, thumbOf, takeOne } from './take.mjs';
import { openPDF, reader, listZip } from './probe.mjs';
import { zoomer } from './zoom.mjs';
import { mount, screen, tape } from './play.mjs';

/** 打開某一版。nav：左右滑還看得到哪些檔案（只有圖片用） */
export function open(app, f, v = f.v, nav = null) {
  const k = look(v.title, v.data.m); if (k.view === 'image') { pictures(app, f, v, nav); return; }
  const make = { pdf, text, note: text, word: text, table, zip, sound: play, film: play }[k.view]; if (!make) { app.toast('這種檔案要下載之後才能打開。'); return; } make(app, f, v, k);
}
const named = (f, v) => (v === f.v || v.id === f.v.id ? f.name : v.title);
/** 先拿檔案再畫：下載中有進度，壞了可以再試 */
function page(app, f, v, make) {
  app.push((w) => {
    w.el.classList.add('files-view', 'files-look'); let at = 0, of = 0, error = null, on = null; const stop = new AbortController(); w.on(() => stop.abort());
    w.title(h('bdi', { 'data-no-hans': '' }, named(f, v)), { sub: v.id === f.v.id ? '' : time.fullDate(v.made) + '的那一版' }); w.right(iconBtn('download', '下載', app.run(() => takeOne(app, f, v))));
    const go = async () => { error = null; on = null; w.redraw(); try { const b = await whole(v, (n, m) => { at = n; of = m; if (!on) w.redraw(); }, stop.signal); on = await make(w, b, stop.signal); } catch (e) { error = e; if (stop.signal.aborted) return; } if (w.alive) w.redraw(); };
    w.draw(() => (error ? broken(error, go) : on ? on() : h('div.files-fetch', { key: 'f' }, h('p', of > 1 ? '正在拿檔案，' + Math.round(at / of * 100) + '%' : '正在打開'), progress(at, of || 1, { label: '正在拿檔案' })))); go();
  });
}

// ---------- 圖片：一張燈箱，左右滑換張，兩指或點兩下放大 ----------
function pictures(app, f, v, nav) {
  const one = v.id !== f.v.id, all = one || !nav?.length ? [f] : nav.filter((x) => x.k.view === 'image'), start = Math.max(0, all.findIndex((x) => x.id === f.id)), of = (x) => (one ? v : x.v);
  app.push((w) => {
    w.el.classList.add('files-view', 'files-light'); let i = start, bare = false; const cells = [];
    const bar = () => { const x = all[i]; w.title(h('bdi', { 'data-no-hans': '' }, named(x, of(x))), { sub: all.length > 1 ? i + 1 + '／' + all.length : one ? time.fullDate(v.made) + '的那一版' : '' }); w.right(iconBtn('download', '下載', app.run(() => takeOne(app, x, of(x))))); };
    const lay = (n) => { const x = all[n], c = cells[n]; if (!c || c.got) return; c.got = true; const vv = of(x), img = c.img; let small = ''; img.onerror = () => { if (small && img.src !== small) img.src = small; else img.replaceWith(h('p.files-say', '這種圖片在這台裝置上打不開，下載之後再看。')); }; const u = vv.data.t && thumbOf({ v: vv }); u?.().then((s) => { small = s; if (!img.src) img.src = s; }, () => {}); urlOf(vv).then((s) => { img.src = s; }, (e) => { c.got = false; if (n === i) app.stage.fail(e); }); };
    const strip = h('div.files-strip', mount((el) => {
      for (const x of all) { const vv = of(x), r = vv.data.w ? vv.data.w / vv.data.h : 1, img = h('img', { alt: x.name, style: { aspectRatio: String(r) } }), inner = h('div.in', h('div.im', { style: { '--r': r } }, img)), c = h('div.files-cellbig', inner); el.append(c); cells.push({ img, z: zoomer(c, inner, { max: 6, ontap: () => { bare = !bare; w.el.classList.toggle('bare', bare); } }) }); }
      el.scrollLeft = start * el.clientWidth; for (const n of [i, i + 1, i - 1]) lay(n);
      el.addEventListener('scroll', () => { const n = Math.round(el.scrollLeft / el.clientWidth); if (n !== i && all[n]) { cells[i].z.set(1); i = n; bar(); w.redraw(); for (const m of [i, i + 1, i - 1]) lay(m); } }, { passive: true });
    }, { key: 'strip' }));
    bar(); w.on(() => cells.forEach((c) => c.z.stop()));
    w.draw(() => { const x = all[i], t = one ? '' : x.x.body.trim(); return [strip, t ? h('p.files-cap', { key: 'cap' }, t) : null]; });
  });
}

// ---------- PDF ----------
function pdf(app, f, v) {
  page(app, f, v, async (w, blob, signal) => {
    const doc = await openPDF(blob); w.on(() => doc.destroy?.()); if (signal.aborted) return () => null; const n = doc.numPages, first = (await doc.getPage(1)).getViewport({ scale: 1 }), leaves = []; let cur = 1, z = null, timer = 0;
    w.el.classList.add('files-pdf'); const tools = () => w.foot(h('button.files-at', { onclick: go, 'aria-label': '第 ' + cur + ' 頁，一共 ' + n + ' 頁，跳到某一頁' }, h('b', String(cur)), '／' + n), iconBtn('zoom-out', '縮小', () => z?.set(z.z / 1.5), { disabled: !z || z.z <= 1 }), iconBtn('zoom-in', '放大', () => z?.set(z.z * 1.5), { disabled: !!z && z.z >= 4 }), iconBtn('copy', '複製這一頁的字', app.run(words)));
    async function go() { if (n < 2) return; const t = await app.stage.ask({ title: '跳到第幾頁', placeholder: '1–' + n, mode: 'numeric', max: 5, ok: '過去', check: (x) => (+x >= 1 && +x <= n ? '' : '這份只有 ' + n + ' 頁。') }); if (t) leaves[+t - 1].el.scrollIntoView({ block: 'start' }); }
    async function words() { const c = await (await doc.getPage(cur)).getTextContent(), t = c.items.map((x) => x.str + (x.hasEOL ? '\n' : '')).join('').trim(); if (!t) { app.toast('這一頁是圖片，沒有可以複製的字。'); return; } if (await copy(t)) app.toast('第 ' + cur + ' 頁的字複製了'); }
    /** 看得到的才畫，離開很遠的收掉：手機的記憶體放不下整份 */
    const paint = async (l) => { const k = w.body.getBoundingClientRect().width / w.body.offsetWidth || 1, want = l.el.clientWidth * k * Math.min(devicePixelRatio || 1, 2.5); if (!l.near || l.busy || (l.c && Math.abs(l.c.width - want) < want * .06)) return; l.busy = true; try { const p = await doc.getPage(l.no), a = p.getViewport({ scale: 1 }), r = a.width / a.height; if (Math.abs(r - l.r) > .001) { l.r = r; l.el.style.aspectRatio = String(r); } const c = document.createElement('canvas'), s = Math.min(want / a.width, Math.sqrt(14e6 / (a.width * a.height))), vp = p.getViewport({ scale: s }); c.width = Math.round(vp.width); c.height = Math.round(vp.height); const g = c.getContext('2d', { alpha: false }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await p.render({ canvasContext: g, viewport: vp }).promise; if (l.near) { drop(l); l.c = c; l.el.append(c); } } catch (e) { console.warn('[files]', e); } finally { l.busy = false; } };   // lint-ok 內容美術：紙是白的
    const drop = (l) => { if (l.c) { l.c.width = l.c.height = 0; l.c.remove(); l.c = null; } };
    const lay = (el) => {
      for (let i = 1; i <= n; i++) { const l = { no: i, r: first.width / first.height, el: h('div.files-leaf', { style: { aspectRatio: String(first.width / first.height) }, 'aria-label': '第 ' + i + ' 頁', role: 'img' }) }; l.el.__l = l; leaves.push(l); el.append(l.el); }
      const io = new IntersectionObserver((es) => { for (const e of es) { const l = e.target.__l; l.near = e.isIntersecting; if (l.near) paint(l); else drop(l); } }, { root: w.body, rootMargin: '90% 0px' }); leaves.forEach((l) => io.observe(l.el)); w.on(() => { io.disconnect(); leaves.forEach(drop); });
      z = zoomer(w.body, w.inner, { max: 4, onzoom: () => { tools(); clearTimeout(timer); timer = setTimeout(() => leaves.forEach((l) => l.near && paint(l)), 160); } }); w.on(() => { z.stop(); clearTimeout(timer); });
      w.body.addEventListener('scroll', () => { const mid = w.body.getBoundingClientRect(), y = mid.top + mid.height * .4, at = leaves.findIndex((l) => l.el.getBoundingClientRect().bottom > y); if (at >= 0 && at + 1 !== cur) { cur = at + 1; tools(); } }, { passive: true }); tools();
    };
    return () => h('div.files-book', mount(lay, { key: 'book' }));
  });
}

// ---------- 文字：文章用明朝，程式和設定檔用等寬 ----------
const SIZES = [14, 15.5, 17, 19, 21.5], fontAt = cache('files.font');
const letters = (w, redraw) => { const n = fontAt.get() ?? 2; w.foot(h('button.files-aa', { disabled: n <= 0, 'aria-label': '字小一點', onclick: () => { fontAt.set(n - 1); letters(w, redraw); redraw(); } }, h('small', '字')), h('button.files-aa', { disabled: n >= SIZES.length - 1, 'aria-label': '字大一點', onclick: () => { fontAt.set(n + 1); letters(w, redraw); redraw(); } }, h('b', '字'))); w.f.classList.add('files-tools'); };
/** 很長的一份分段放：捲到底再放下一段 */
const flow = (w, items, draw, step) => { let n = step; return () => [items.slice(0, n).map(draw), n < items.length ? h('i.files-more', mount((el) => { const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { io.disconnect(); n += step; w.redraw(); } }, { root: w.body, rootMargin: '900px' }); io.observe(el); }, { key: 'more' + n })) : null]; };
function text(app, f, v, k) {
  page(app, f, v, async (w, blob) => {
    const t = (await (await reader()).text(new File([blob], v.title, { type: '' }))).text.replace(/\r\n?/g, '\n'); if (!t.trim()) return () => h('p.files-say', '這個檔案裡沒有字。'); letters(w, () => w.redraw());
    w.right(iconBtn('copy', '複製全文', async () => { if (await copy(t)) app.toast('複製了'); }), iconBtn('download', '下載', app.run(() => takeOne(app, f, v)))); const px = () => ({ '--fs': SIZES[fontAt.get() ?? 2] + 'px' });
    if (k.view === 'note') { const [{ read }, { draw }] = await Promise.all([import('../notes/md.mjs'), import('../notes/look.mjs'), notesCSS()]), all = draw(read(t), { still: true }), part = flow(w, all, (x) => x, 120); return () => h('article.files-paper', { key: 'p', style: px() }, h('div.notes-text', { style: { '--face': 'var(--serif)' } }, part())); }
    if (k.view === 'word') try {
      const [{ word }, { draw }] = await Promise.all([import('./word.mjs'), import('../notes/look.mjs'), notesCSS()]), W = await word(new Uint8Array(await blob.arrayBuffer())); w.on(() => W.done());
      const all = draw(W.blocks.map((b) => (b.t === 'img' ? { t: 'p', s: '' } : b)), { still: true }); W.blocks.forEach((b, i) => { if (b.t === 'img') all[i] = h('figure.files-fig', { key: 'im' + i }, h('img', { src: W.url(b.id), alt: '文件裡的圖', style: b.w ? { width: b.w + 'px' } : null })); });
      if (all.length) { const part = flow(w, all, (x) => x, 120); return () => [h('article.files-paper', { key: 'p', style: px() }, h('div.notes-text', { style: { '--face': 'var(--serif)' } }, part())), h('p.files-say', { key: 'way' }, '這裡只排內容。原本的版面，下載之後看得到。')]; }
    } catch (e) { console.warn('[files]', e); }
    const code = k.view === 'text' && !/^(txt|log|srt|ass|vtt|tex)$/.test(k.ext), lines = t.split('\n'); if (code) { const part = flow(w, lines, (x, i) => h('p', { key: i }, x || ' '), 400); return () => h('article.files-paper.code', { key: 'p', 'data-no-hans': '', style: px() }, part()); }
    const part = flow(w, lines, (x, i) => h('p', { key: i, class: !x.trim() && 'gap' }, x.replace(/^[\t \u3000]+/, (m) => '\u3000'.repeat(Math.min(2, m.length))) || ' '), 240); return () => h('article.files-paper', { key: 'p', style: px() }, part());
  });
}
const notesCSS = () => import('../../social/kit.mjs').then((m) => m.css(import.meta.url, '../notes.css'));

// ---------- 表格 ----------
function table(app, f, v, k) {
  page(app, f, v, async (w, blob) => {
    const R = await reader(), plain = k.ext === 'csv' || k.ext === 'tsv', t = plain ? R.decode(new Uint8Array(await blob.arrayBuffer())).replace(/\r\n?/g, '\n') : (await R.text(new File([blob], v.title, { type: '' }))).text;
    const tabs = plain ? [{ name: '', rows: sheet(t) }] : t.split(/(?=【工作表：)/).map((s) => { const m = /^【工作表：([^】]*)】\n?/.exec(s); return m && { name: m[1], rows: s.slice(m[0].length).replace(/\n+$/, '').split('\n').map((r) => r.split('\t')) }; }).filter(Boolean); if (!tabs.length || !tabs.some((x) => x.rows.length)) return () => h('p.files-say', '這份表格是空的。');
    let at = 0, part = null; w.el.classList.add('files-sheet'); const pick = (i) => { at = i; const s = tabs[i], wide = Math.max(1, ...s.rows.map((r) => r.length)), nos = Array.from({ length: wide }, (_, c) => { const l = s.rows.slice(1, 40).map((r) => r[c] || '').filter((x) => x.trim()); return l.length > 0 && l.filter(isNo).length >= l.length * .7; }); s.wide = wide; part = flow(w, s.rows.slice(1), (r, n) => h('tr', { key: n }, h('th', String(n + 2)), Array.from({ length: wide }, (_, c) => h('td', { class: nos[c] && 'no' }, r[c] || ''))), 150); }; pick(0);
    return () => { const s = tabs[at]; return [tabs.length > 1 ? h('div.files-tabs', { key: 'tabs' }, chips(tabs.map((x, i) => [String(i), x.name || '工作表 ' + (i + 1)]), String(at), (i) => { pick(+i); w.body.scrollTop = 0; w.redraw(); }, { line: true, label: '工作表' })) : null, h('div.files-grid', { key: 'g' + at, tabindex: '0', role: 'region', 'aria-label': '表格' }, h('table', h('thead', h('tr', h('th', '1'), Array.from({ length: s.wide }, (_, c) => h('th', s.rows[0]?.[c] || '')))), h('tbody', part())))]; };
  });
}

// ---------- 壓縮檔 ----------
function zip(app, f, v) {
  page(app, f, v, async (w, blob) => {
    const u8 = new Uint8Array(await blob.arrayBuffer()), all = await listZip(u8), dirs = new Map(); for (const x of all) { const i = x.name.lastIndexOf('/'), d = i < 0 ? '' : x.name.slice(0, i); if (!dirs.has(d)) dirs.set(d, []); dirs.get(d).push({ ...x, base: x.name.slice(i + 1) }); }
    const take = async (x) => { if (x.size > 1e8) throw new Error('這個檔案太大，下載整包再解開。'); const F = await zipper(); let b; try { b = F.unzipSync(u8, { filter: (y) => y.name === x.name })[x.name]; } catch { b = null; } if (!b) throw new Error('這一個拿不出來，可能有密碼。下載整包再試。'); await save(new Blob([b], { type: 'application/octet-stream' }), x.base, 'application/octet-stream'); };
    if (!all.length) return () => empty({ icon: 'package', title: '裡面是空的', small: true });
    return () => [h('p.files-say.left', { key: 's' }, '裡面有 ' + all.length + ' 個檔案，解開是 ' + size(all.reduce((n, x) => n + x.size, 0)) + '。'), [...dirs].slice(0, 80).map(([d, xs]) => h('section.files-zip', { key: 'd' + d }, d ? h('h3', { 'data-no-hans': '' }, d.split('/').join(' / ')) : null, list(xs.slice(0, 200).map((x) => row({ key: x.name, icon: { image: 'image', sound: 'music', film: 'film', doc: 'file-text' }[look(x.base).group] || 'file', tone: look(x.base).tone, title: h('span.so-clip', { 'data-no-hans': '' }, x.base), value: size(x.size), chevron: false, end: icon('download', 18), onclick: app.run(() => take(x)) }))))) ];
  });
}

// ---------- 舊的一版：聲音、影片 ----------
function play(app, f, v, k) { app.push((w) => { w.el.classList.add('files-view'); w.title(h('bdi', { 'data-no-hans': '' }, named(f, v)), { sub: time.fullDate(v.made) + '的那一版' }); w.right(iconBtn('download', '下載', app.run(() => takeOne(app, f, v)))); w.draw(() => h('div.files-stage', { key: 's' }, k.view === 'sound' ? tape(app, v, w) : screen(app, v, w))); }); }
