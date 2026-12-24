// 帶出去：純文字、Markdown、排好版的網頁（可以列印）、封面和書頁的圖、書摘；要公開得先問過每一個寫的人。
import { h, btn, row, list, switchRow, section, avatar, icon, time } from '../../social/kit.mjs';
import { pid } from '../../social/net.mjs';
import { save, blobURL } from '../../social/media.mjs';
import { snap } from '../../social/snap.mjs';
import { marks } from '../store.mjs';
import { outSheet, pack, toMoment } from '../collage/out.mjs';
import { TYPES, typeOf, partsOf, textOf, tally, crew, words, shut } from './book.mjs';
import { object, inkVars, coverOf } from './cover.mjs';
import { Pager } from './flow.mjs';
import { paras, plain, han, num, BREAK } from './words.mjs';

// ---------- 整本變成一塊一塊 ----------
/** { t: ch 章 | h 標題 | sub 小字 | p 一段 | big 大字 | br 換場 | li 一點 | img 圖 | kv 一格 | scene 場 | act 動作 | say 台詞 | by 誰寫的, text, no, k, id } */
export function blocks(app, w, { by = true } = {}) {
  const s = app.store, t = typeOf(w), nm = (p) => app.room.nameOf(p), out = [], body = (x) => paras(x).map((p) => (p === BREAK ? { t: 'br' } : { t: 'p', text: plain(p) }));
  if (t === 'novel') { let no = 0; for (const p of partsOf(app, w)) { if (p.title) out.push({ t: 'ch', no: ++no, text: p.title }); if (by) out.push({ t: 'by', text: nm(p.author) }); out.push(...body(textOf(app, p) || '')); } }
  if (t === 'free') for (const p of partsOf(app, w)) { if (p.title) out.push({ t: 'h', text: p.title }); if (by) out.push({ t: 'by', text: nm(p.author) }); if (p.data.b) out.push({ t: 'img', id: p.data.b, text: p.title }); if (p.data.t === 'list') out.push(...paras(p.body).filter((x) => x !== BREAK).map((x) => ({ t: 'li', text: plain(x) }))); else if (p.data.t === 'big') out.push({ t: 'big', text: plain(p.body) }); else out.push(...body(p.body)); }
  if (t === 'world') { const all = s.list('entry', { parent: w.id }), cats = [...(w.data.cats || []), { id: null, n: '其他' }], known = new Set((w.data.cats || []).map((c) => c.id)); for (const c of cats) { const l = all.filter((e) => (c.id ? e.data.cat === c.id : !known.has(e.data.cat))).sort((a, b) => a.title.localeCompare(b.title, 'zh-Hant')); if (l.length) out.push({ t: 'ch', text: c.n }); for (const e of l) out.push({ t: 'h', text: e.title }, e.data.say ? { t: 'sub', text: e.data.say } : null, e.data.b ? { t: 'img', id: e.data.b, text: e.title } : null, ...body(e.body)); } }
  if (t === 'oc') for (const e of s.list('entry', { parent: w.id })) { out.push({ t: 'ch', text: e.title }); if (e.data.b) out.push({ t: 'img', id: e.data.b, text: e.title }); if (e.data.say) out.push({ t: 'big', text: e.data.say }); for (const [k, x] of Object.entries(e.data)) if (k.startsWith('f:') && x) out.push({ t: 'kv', k: k.slice(2), text: x }); for (const [k, x] of Object.entries(e.data)) if (k.startsWith('r:') && x && s.get(k.slice(2))) out.push({ t: 'kv', k: s.get(k.slice(2)).title, text: x }); out.push(...body(e.body)); }
  if (t === 'script') { let no = 0; const role = (id) => s.get(id)?.title || '？'; for (const p of partsOf(app, w)) { const k = p.data.t; if (k === 'scene') out.push({ t: 'scene', no: ++no, text: [p.data.where, p.data.when].filter(Boolean).join('　') || p.title }); else if (k === 'say') out.push({ t: 'say', k: role(p.data.r), how: p.data.h || '', text: plain(p.body) }); else out.push({ t: 'act', text: plain(p.body) }); } }
  return out.filter(Boolean);
}
const people = (app, w) => crew(app, w).map((p) => app.room.nameOf(p)).join('、'), nameOf = (w) => w.title || TYPES[typeOf(w)].name;
export function asText(app, w, o) {
  const l = [nameOf(w), people(app, w), ...(w.body ? ['', w.body] : []), '']; for (const b of blocks(app, w, o)) l.push(...({ ch: () => ['', '', (b.no ? '第' + han(b.no) + '章　' : '') + b.text, ''], h: () => ['', '【' + b.text + '】'], sub: () => ['（' + b.text + '）'], by: () => ['〔' + b.text + '〕'], p: () => ['　　' + b.text], br: () => ['', '　　＊　＊　＊', ''], big: () => ['', b.text, ''], li: () => ['・' + b.text], img: () => (b.text ? [] : ['（圖）']), kv: () => [b.k + '：' + b.text], scene: () => ['', '第' + han(b.no) + '場　' + b.text, ''], act: () => ['△ ' + b.text], say: () => [b.k + (b.how ? '（' + b.how + '）' : '') + '：' + b.text] }[b.t]()));
  return l.join('\n').replace(/\n{4,}/g, '\n\n\n').trim() + '\n';
}
export function asMark(app, w, o) {
  const esc = (x) => x.replace(/([\\`*_#[\]<>])/g, '\\$1'), l = ['# ' + esc(nameOf(w)), '', '*' + esc(people(app, w)) + '*', ...(w.body ? ['', '> ' + esc(w.body).replace(/\n/g, '\n> ')] : [])];
  for (const b of blocks(app, w, o)) l.push(...({ ch: () => ['', '## ' + (b.no ? '第' + han(b.no) + '章　' : '') + esc(b.text)], h: () => ['', '### ' + esc(b.text)], sub: () => ['', '*' + esc(b.text) + '*'], by: () => ['', '*' + esc(b.text) + '*'], p: () => ['', esc(b.text)], br: () => ['', '* * *'], big: () => ['', '> ' + esc(b.text).replace(/\n/g, '\n> ')], li: () => ['- ' + esc(b.text)], img: () => ['', '*（圖：' + esc(b.text || '沒有標題') + '）*'], kv: () => ['- **' + esc(b.k) + '**　' + esc(b.text)], scene: () => ['', '## 第' + han(b.no) + '場　' + esc(b.text)], act: () => ['', '△ ' + esc(b.text)], say: () => ['', '**' + esc(b.k) + '**' + (b.how ? '（' + esc(b.how) + '）' : '') + '　' + esc(b.text)] }[b.t]()));
  return l.join('\n').trim() + '\n';
}

// ---------- 排好版的網頁：A5，章名另起一頁，最後是版權頁 ----------
const SHEET = '@page{size:A5;margin:20mm 16mm 18mm}*{box-sizing:border-box}html{font:11.5pt/1.95 "Songti TC","Noto Serif TC","Source Han Serif TC",serif;color:#24221f;background:#fff}body{max-width:34em;margin:0 auto;padding:3em 1.4em}header{display:flex;flex-direction:column;justify-content:center;min-height:70vh;text-align:center;break-after:page}h1{font-size:2.3em;font-weight:600;line-height:1.35;letter-spacing:.1em;margin:0 0 .5em}header p{margin:0 0 .4em;letter-spacing:.14em}header .s{max-width:20em;margin:2.4em auto 0;font-size:.92em;letter-spacing:0;color:#666}h2{font-size:1.5em;font-weight:600;line-height:1.5;letter-spacing:.06em;margin:4.4em 0 2.2em;break-before:page;break-after:avoid}h2 small{display:block;font-size:.56em;font-weight:400;letter-spacing:.2em;color:#777}h3{font-size:1.16em;line-height:1.6;margin:2em 0 .5em;break-after:avoid}p{margin:0;text-align:justify;orphans:2;widows:2}p.i{text-indent:2em}p.first{margin-top:1.4em}p.first::first-letter{font-size:2.9em;float:left;line-height:1.05;margin:.06em .12em 0 0}.by{margin:1.6em 0 .2em;font-size:.76em;color:#8a857c;break-after:avoid;text-align:left}.br{text-align:center;margin:1.6em 0;color:#8a857c}.big{font-size:1.5em;line-height:1.7;margin:1em 0;white-space:pre-line;text-align:left}.kv{display:flex;gap:1.4em;border-bottom:1px solid #ddd;padding:.3em 0;text-align:left}.kv b{flex:0 0 5em;font-weight:400;color:#777}ul{margin:.6em 0;padding-left:1.3em}img{display:block;max-width:100%;max-height:150mm;margin:1.2em auto}.act{margin:.7em 0 .7em 1.4em;text-indent:-1.4em}.say{display:grid;grid-template-columns:5.4em 1fr;margin:.45em 0}.say b{font-weight:600}footer{break-before:page;padding-top:45vh;font-size:.88em}footer p{display:flex;gap:1.4em;border-top:1px solid #bbb;padding:.35em 0}footer p span{flex:0 0 4em;color:#777}';
async function page(app, w, o) {
  const d = document.implementation.createHTMLDocument(nameOf(w)), H = (tag, attrs, ...k) => { const n = d.createElement(tag); for (const [a, x] of Object.entries(attrs || {})) n.setAttribute(a, x); n.append(...k.flat().filter((x) => x != null)); return n; }, root = d.body; d.documentElement.lang = 'zh-Hant';
  d.head.append(H('meta', { charset: 'utf-8' }), H('meta', { name: 'viewport', content: 'width=device-width,initial-scale=1' }), H('style', null, SHEET)); root.append(H('header', null, H('h1', null, nameOf(w)), H('p', null, people(app, w)), w.body ? H('p', { class: 's' }, w.body) : null)); let ul = null, first = false;
  for (const b of blocks(app, w, o)) {
    if (b.t !== 'li') ul = null; if (b.t === 'li') { if (!ul) root.append(ul = H('ul')); ul.append(H('li', null, b.text)); continue; }
    if (b.t === 'img') { try { const f = await (await fetch(await blobURL(b.id))).blob(), src = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); }); root.append(H('img', { src, alt: b.text || '' })); } catch { /* 圖拿不到就只留文字 */ } continue; }
    if (b.t === 'ch' || b.t === 'scene') { root.append(H('h2', null, b.no ? H('small', null, '第' + han(b.no) + (b.t === 'ch' ? '章' : '場')) : null, b.text)); first = b.t === 'ch' && typeOf(w) === 'novel'; continue; }
    if (b.t === 'p') { root.append(H('p', { class: first ? 'first' : 'i' }, b.text)); first = false; continue; } root.append({ h: () => H('h3', null, b.text), sub: () => H('p', { class: 'by' }, b.text), by: () => H('p', { class: 'by' }, b.text), br: () => H('p', { class: 'br' }, '＊　＊　＊'), big: () => H('p', { class: 'big' }, b.text), kv: () => H('p', { class: 'kv' }, H('b', null, b.k), H('span', null, b.text)), act: () => H('p', { class: 'act' }, '△ ' + b.text), say: () => H('p', { class: 'say' }, H('b', null, b.k), H('span', null, (b.how ? '（' + b.how + '）' : '') + b.text)) }[b.t]());
  }
  root.append(H('footer', null, colo(app, w).map(([k, x]) => H('p', null, H('span', null, k), x)))); return d;
}
const asHTML = async (app, w, o) => '<!DOCTYPE html>\n' + new XMLSerializer().serializeToString((await page(app, w, o)).documentElement);
async function print(app, w, o) {
  const f = h('iframe', { style: { position: 'fixed', width: '0', height: '0', border: '0', visibility: 'hidden' }, title: '列印' }); document.body.append(f); const d = await page(app, w, o), to = f.contentDocument; to.replaceChild(to.adoptNode(d.documentElement), to.documentElement);
  await Promise.all([...to.images].map((i) => i.decode().catch(() => {}))); const end = () => setTimeout(() => f.remove(), 400); f.contentWindow.addEventListener('afterprint', end); f.contentWindow.focus(); f.contentWindow.print(); setTimeout(end, 120000);
}

// ---------- 圖 ----------
const bench = (app, node) => { const b = h('div.cowrite-bench', { 'aria-hidden': 'true' }, node); app.stage.el.append(b); return b; };
const pics = (n) => Promise.all([...n.querySelectorAll('img')].map((i) => new Promise((ok) => { if (i.complete && i.naturalWidth) ok(); else { i.addEventListener('load', ok, { once: true }); i.addEventListener('error', ok, { once: true }); setTimeout(ok, 6000); } })));
export async function coverShot(app, w) { const n = h('div.cowrite-shot', { style: inkVars(coverOf(w).ink) }, object(app, w, { w: typeOf(w) === 'free' ? 236 : 220 })), b = bench(app, n); try { await new Promise((r) => setTimeout(r, 40)); await pics(n); return await snap(n, { scale: 3, canvas: true }); } finally { b.remove(); } }
/** 前幾頁：跟書裡看到的同一套排版 */
async function pageShots(app, w, max = 8) {
  const { chapters, titlePage } = await import('./novel.mjs'), P = new Pager(), b = bench(app, h('div.cowrite-paper', P.el)), out = []; P.look({ dir: 'v', size: 17 }); P.load(chapters(app, w, partsOf(app, w), { by: false, leadPage: () => titlePage(app, w), tailPage: w.state === 'done' ? () => colophon(app, w) : null }), { c: 0, p: 0 }); P.fit(true);
  try { for (let i = 0; i < max; i++) { out.push(await snap(P.el, { scale: 3, canvas: true, bg: true })); if (P.state.end) break; P.go(1); } return out; } finally { P.close(); b.remove(); }
}
/** 書摘：一段字，配封面的顏色 */
export function excerpt(app, w, p, i) {
  const l = paras(textOf(app, p) || '').filter((x) => x !== BREAK), t = plain(l[Math.min(i || 0, l.length - 1)] || ''); if (!t) { app.toast('這一段沒有字'); return; } const c = [...t], text = c.length > 168 ? c.slice(0, 167).join('') + '…' : t, k = coverOf(w);
  outSheet(app, { title: '書摘', name: nameOf(w) + ' 書摘', make: async () => { const n = h('div.cowrite-shot.quote', { style: inkVars(k.ink) }, h('i.bar'), h('p', { style: { fontSize: (c.length > 110 ? 17 : c.length > 60 ? 20 : 24) + 'px' } }, text), h('div', h('b', nameOf(w)), h('small', app.room.nameOf(p.author)))), b = bench(app, n); try { await new Promise((r) => setTimeout(r, 40)); return await snap(n, { scale: 3, canvas: true }); } finally { b.remove(); } } });
}

// ---------- 版權頁 ----------
const day = (t) => { const d = new Date(t); return [...String(d.getFullYear())].map((c) => han(+c)).join('') + '年' + han(d.getMonth() + 1) + '月' + han(d.getDate()) + '日'; };
const colo = (app, w) => [...tally(app, w).map(([p, n]) => [app.room.nameOf(p), num(n) + ' 字']), ['全書', num(words(app, w)) + ' 字'], ['開始', time.fullDate(w.made)], ...(w.data.ended ? [['寫完', time.fullDate(w.data.ended)]] : [])];
export const colophon = (app, w) => h('div.cowrite-colo', h('h3', { 'data-no-hans': '' }, w.title || '還沒有書名'), h('dl', tally(app, w).map(([p, n]) => h('div', { key: p }, h('dt', { 'data-no-hans': '' }, app.room.nameOf(p)), h('dd', han(n).length > 7 ? num(n) + '字' : han(n) + '字'))), h('div', h('dt', '開始'), h('dd', day(w.made))), w.data.ended ? h('div', h('dt', '寫完'), h('dd', day(w.data.ended))) : null));

// ---------- 選要怎麼帶走 ----------
export function outBook(app, id) {
  const { store: s, stage } = app; let by = true; const get = () => s.get(id);
  const l = stage.sheet({ title: '匯出和發表', onClose: () => off(), body: () => {
    const w = get(); if (!w) return null; if (shut(w)) return h('p.cowrite-fine', '寫完打開之後才能帶出去，現在還有蓋著的。'); const name = nameOf(w), t = typeOf(w), o = { by }, writers = tally(app, w).map((x) => x[0]).filter((p) => app.room.map?.has(p)), yes = new Set(marks(w, 'out').map((m) => m.p)), others = writers.filter((p) => p !== pid()), mine = writers.includes(pid()), ready = others.every((p) => yes.has(p));
    const put = (fn) => app.run(async () => { if (!words(app, w)) { app.toast('裡面還沒有字'); return; } await fn(); });
    return [list(row({ icon: 'image', title: '封面的圖', sub: '存起來，或傳到聊天', onclick: () => { l.close(); outSheet(app, { title: '封面', name, item: w, make: () => coverShot(app, w), card: '點了就翻開這一本' }); } }), row({ icon: 'file-text', title: '純文字', chevron: false, onclick: put(() => save(asText(app, w, o), name + '.txt', 'text/plain')) }), row({ icon: 'hash', title: 'Markdown', chevron: false, onclick: put(() => save(asMark(app, w, o), name + '.md', 'text/markdown')) }), row({ icon: 'globe', title: '排好版的網頁', sub: '用瀏覽器打開，可以存成 PDF', chevron: false, onclick: put(async () => save(await asHTML(app, w, o), name + '.html', 'text/html')) }), row({ icon: 'printer', title: '列印', chevron: false, onclick: put(() => print(app, w, o)) }), ['novel', 'free'].includes(t) ? switchRow({ title: '標出是誰寫的', on: by, onchange: (on) => { by = on; } }) : null),
      section('發到朋友圈', { key: 'pub' }, others.length ? h('div.cowrite-agree', [...(mine ? [pid()] : []), ...others].map((p) => h('div', { key: p }, avatar(app.room.person(p), 34), h('b', { 'data-no-hans': '' }, app.room.nameOf(p)), yes.has(p) ? h('span.ok', icon('check'), '同意公開') : h('span', '還沒同意')))) : null,
        h('div.cowrite-set', others.length && mine && !yes.has(pid()) ? btn('我同意公開', app.run(() => s.mark(id, 'out', true)), { kind: 'main', block: true }) : ready ? btn('帶去朋友圈', app.run(async () => { app.toast('正在排成圖片…'); const shots = [await coverShot(app, w), ...(t === 'novel' ? await pageShots(app, w) : [])], media = pack(shots); l.close(); await toMoment(app, media, '《' + name + '》'); }), { kind: 'main', block: true }) : h('p.cowrite-fine', '寫過的人都同意了，才能拿出去。'), yes.has(pid()) && others.length ? btn('收回同意', app.run(() => s.mark(id, 'out', null)), { kind: 'text' }) : null))];
  } }); const off = s.on(() => { if (l.open) { if (get()) l.redraw(); else l.close(); } }); return l;
}
