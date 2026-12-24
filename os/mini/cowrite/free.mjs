// 自由合寫：一本騎馬釘的小誌，一頁一頁橫著翻。四種頁面：文章、大字、圖、清單。誰都可以加一頁，也可以重新排頁。
import { h, paint, icon, iconBtn, btn, segmented } from '../../social/kit.mjs';
import { pid, uuid } from '../../social/net.mjs';
import { pickPhotos, putBlob, dropBlob, blobURL } from '../../social/media.mjs';
import { myMark, markCount } from '../store.mjs';
import { write } from './pen.mjs';
import { partSheet } from './margin.mjs';
import { partsOf, tally, words, pens, lastSeen, saw } from './book.mjs';
import { object, coverOf, inkVars, art, ARTS } from './cover.mjs';
import { paras, bits, plain, head, num, count, BREAK } from './words.mjs';
import { setup, coverPage } from './desk.mjs';
import { outBook } from './out.mjs';

export const PAGE = { text: ['文章', '標題和幾段話'], big: ['大字', '一句話放滿一頁'], pic: ['圖', '照片或畫，配一行字'], list: ['清單', '一行一個，會自己編號'] };
const kindOf = (p) => (PAGE[p.data.t] ? p.data.t : 'text'), sid = (id) => id.slice(0, 8), dice = (id, n) => parseInt(id.slice(0, 6), 16) % n, SPOT = Object.keys(ARTS).filter((k) => k !== 'plain');
const inline = (t) => bits(t).map((x) => (typeof x === 'string' ? x : x.em ? h('mark', x.em) : x.text)), photo = (id, alt) => h('img', { alt: alt || '', draggable: false, ref: (n) => queueMicrotask(() => { if (!n.isConnected || n.dataset.id === id) return; n.dataset.id = id; blobURL(id).then((u) => { n.src = u; }, () => { n.alt = '圖還沒載到'; }); }) });
/** 一頁裡面的東西。look＝三種排法輪著來，才不會每一頁都一樣 */
function inside(app, w, p, i) {
  const t = kindOf(p), look = dice(p.id, 3), by = h('small.wr', { 'data-no-hans': '' }, app.room.nameOf(p.author)), name = p.title && h('h2', { 'data-no-hans': '' }, p.title);
  if (t === 'big') return [h('p.huge', { 'data-no-hans': '', style: { '--s': Math.max(.1, Math.min(.2, .92 / Math.sqrt(Math.max(4, [...p.body].length)))) } }, inline(p.body)), by];
  if (t === 'pic') return [h('figure', { class: (p.data.r || 1) < .86 ? 'tall' : 'wide', style: { '--r': p.data.r || 1 } }, p.data.b ? photo(p.data.b, p.title || head(p.body, 30)) : null), h('div.cap', name, p.body ? h('p', { 'data-no-hans': '' }, inline(p.body)) : null, by)];
  const lines = paras(p.body); return h('div.flow', { style: { '--i': i } }, h('header', { class: 'l' + look }, look === 2 && t === 'text' ? h('span.spot', art({ ...coverOf(w), b: null, art: SPOT[dice(p.id, SPOT.length)], n: dice(p.id, 900) })) : null, name || h('h2.no', PAGE[t][0]), by), t === 'list' ? h('ol', lines.filter((x) => x !== BREAK).map((x, j) => h('li', { key: j, 'data-no-hans': '' }, inline(x)))) : lines.map((x, j) => (x === BREAK ? h('hr', { key: j }) : h('p', { key: j, 'data-no-hans': '' }, inline(x)))));
}
const thumb = (app, w, p, n) => h('span.cowrite-tn', { class: kindOf(p) }, kindOf(p) === 'pic' && p.data.b ? photo(p.data.b) : null, h('b', { 'data-no-hans': '' }, p.title || (kindOf(p) === 'pic' ? '' : head(p.body, 12))), h('i', String(n)));

export function free(app, id, { part } = {}) {
  const { store: s, stage } = app;
  return app.push((v) => {
    const w0 = s.get(id), get = () => s.get(id) || w0, sizes = new Map(), seen = lastSeen(id); let P = [], at = 0, geo = null, tick = 0; v.el.classList.add('cowrite-zine');
    const strip = h('div.strip', { keep: true, tabindex: '0', role: 'group', 'aria-label': '內頁', onscroll: () => { if (!tick) tick = requestAnimationFrame(() => { tick = 0; if (!geo) return; const i = Math.round(strip.scrollLeft / geo.step) * geo.up; if (i !== at) { at = i; draw(); } }); }, onkeydown: (e) => { const d = { ArrowRight: 1, ArrowLeft: -1, PageDown: 1, PageUp: -1 }[e.key]; if (d) { e.preventDefault(); show(at + d * geo.up, true); } } }), ghost = h('div.pg.ghost', { keep: true, 'aria-hidden': 'true' });
    const measure = () => { const W = strip.clientWidth, H = strip.clientHeight; if (!W || !H) return false; const up = W >= 700 ? 2 : 1, pw = Math.floor(Math.min(up === 2 ? (W - 80) / 2 : W - 28, 470)), ph = Math.floor(Math.min(H - 18, pw * 1.6)); if (geo && geo.pw === pw && geo.ph === ph && geo.W === W) return true; geo = { W, H, up, pw, ph, step: W }; sizes.clear(); strip.style.setProperty('--pgw', pw + 'px'); strip.style.setProperty('--pgh', ph + 'px'); return true; };
    /** 一篇要幾頁：短的一定一頁，長的真的排一次再數 */
    const sheets = (w, p) => { const t = kindOf(p); if (t === 'big' || t === 'pic' || (count(p.body) < 130 && paras(p.body).length < 5)) return 1; const k = p.id + p.ver; if (!sizes.has(k)) { strip.append(ghost); ghost.replaceChildren(...[inside(app, w, p, 0)].flat()); const f = ghost.querySelector('.flow'); sizes.set(k, Math.max(1, Math.round((f.scrollWidth + 52) / (geo.pw)))); ghost.replaceChildren(); ghost.remove(); } return sizes.get(k); };
    const show = (i, slide) => { const k = Math.max(0, Math.min(P.length - 1, i)); at = k - (k % geo.up); strip.scrollTo({ left: Math.floor(at / geo.up) * geo.step, behavior: slide && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant' }); draw(); };
    const find = (pt) => P.findIndex((x) => x.p?.id === pt);

    // ---------- 加、改 ----------
    const edit = (p, t, after) => {
      const old = p?.data || {}, d = { t, ...(after ? { after } : {}) }; let shot = old.b ? { b: old.b, r: old.r } : null; const pickOne = app.run(async (vv) => { const [f] = await pickPhotos({ multi: false, side: 1500 }); if (!f) return; shot = { r: Math.round((f.w / f.h) * 100) / 100, b: await putBlob(app.room.id, f.data, '小誌') }; vv.redraw(); });
      write(app, { key: (p ? 'e.' + p.id.slice(0, 12) : id.slice(0, 8) + '.new.' + t), w: get(), look: t === 'big' ? 'big' : 'zine', title: (p ? '改' : '加') + PAGE[t][0], value: p?.body || '', name: t === 'big' ? null : { value: p?.title || '', hint: t === 'pic' ? '標題，可以不寫' : '標題' }, hint: { text: '寫什麼都可以', big: '一句話', pic: '圖說，可以不寫', list: '一行一個' }[t], max: t === 'big' ? 60 : 0, bare: t === 'pic', marks: t === 'text', ok: p ? '存起來' : '放進去',
        check: () => (t === 'pic' && !shot ? '先選一張圖' : null), after: t === 'pic' ? (vv) => h('button.cowrite-drop', { onclick: () => pickOne(vv), 'aria-label': shot ? '換一張圖' : '選一張圖' }, shot ? photo(shot.b) : [icon('image-plus'), h('span', '選一張圖')]) : null,
        save: async (body, title) => { const data = { ...d, ...(shot || {}) }; if (p) { await s.save(p.id, { title, body, data }); if (old.b && shot && shot.b !== old.b) dropBlob(old.b).catch(() => {}); } else { const nid = uuid(); await s.add('part', { parent: id, title, body, data, pos: s.after(s.list('part', { parent: id })) }, nid); draw(); const i = find(nid); if (i >= 0) show(i); } } });
    };
    const add = () => { const cur = P[at]?.p || P[at + 1]?.p, ps = partsOf(app, get()), mid = cur && ps.at(-1) !== cur; let here = false; const l = stage.sheet({ title: '加一頁', body: () => [h('div.cowrite-kinds', Object.entries(PAGE).map(([k, x]) => h('button', { key: k, onclick: () => { l.close(); edit(null, k, here && cur ? sid(cur.id) : null); } }, h('span.cowrite-tn', { class: k, 'aria-hidden': 'true' }, h('b', { text: '標題', big: '晚安', pic: '', list: '' }[k]), h('i')), h('span', h('b', x[0]), h('small', x[1]))))), mid ? h('div.cowrite-set', { style: { marginTop: '18px' } }, segmented([[false, '放最後'], [true, '插在這一頁後面']], here, (x) => { here = x; l.redraw(); }, { label: '放在哪裡' })) : null] }); };
    const tap = (p) => partSheet(app, p, { label: p.title || PAGE[kindOf(p)][0], edit: get().state === 'done' ? null : () => edit(s.get(p.id) || p, kindOf(p)) });

    // ---------- 畫 ----------
    const cover = (w) => h('div.face', object(app, w, { w: Math.min(geo.pw * .86, geo.ph / 1.42) }));
    const toc = (w, ps) => h('div.toc', h('h2', '目錄'), h('ol', ps.slice(0, 40).map((p, i) => h('li', { key: p.id }, h('button', { onclick: () => show(find(p.id), true) }, h('i', String(P[find(p.id)]?.no || i + 1)), h('b', { 'data-no-hans': '' }, p.title || head(p.body, 14) || PAGE[kindOf(p)][0]), h('small', { 'data-no-hans': '' }, app.room.nameOf(p.author)))))));
    const last = (w) => (w.state === 'done' ? h('div.end', h('h2', { 'data-no-hans': '' }, w.title || '還沒有名字'), h('dl', tally(app, w).map(([p, n]) => h('div', { key: p }, h('dt', { 'data-no-hans': '' }, app.room.nameOf(p)), h('dd', num(n) + ' 字'))))) : h('button.blank', { onclick: add }, icon('plus'), h('b', '這一頁還空著'), h('small', '寫一段、貼張圖，或列個清單')));
    const draw = () => {
      if (!v.alive || !measure()) return; const w = get(), ps = partsOf(app, w), key = P[at]?.key; P = []; if (geo.up === 2) P.push({ key: 'void', k: 'void' }); P.push({ key: 'cover', k: 'cover' }, { key: 'toc', k: 'toc' }); let no = 1; for (const p of ps) for (let i = 0, n = sheets(w, p); i < n; i++) P.push({ key: p.id + '.' + i, k: 'part', p, i, no: ++no }); P.push({ key: 'end', k: 'end' }); if (geo.up === 2 && P.length % 2) P.push({ key: 'void2', k: 'void' });
      const moved = key ? P.findIndex((x) => x.key === key) : -1; if (moved >= 0 && moved !== at) { at = moved - (moved % geo.up); requestAnimationFrame(() => { strip.scrollLeft = Math.floor(at / geo.up) * geo.step; }); } at = Math.min(at, P.length - 1);
      const noteN = new Map(); for (const x of s.list('note')) noteN.set(x.parent, (noteN.get(x.parent) || 0) + 1);
      const page = (x, i) => { const near = Math.abs(i - at) <= geo.up + 1, side = i % 2 ? 'r' : 'l'; if (x.k === 'void') return h('div.pg.void', { key: x.key }); const p = x.p, n = p && noteN.get(p.id), hearts = p && markCount(p, 'like'); return h('article.pg', { key: x.key, class: [side, x.k, p && kindOf(p), !near && 'far'], 'aria-hidden': i < at || i >= at + geo.up ? 'true' : null }, !near ? null : x.k === 'cover' ? cover(w) : x.k === 'toc' ? toc(w, ps) : x.k === 'end' ? last(w) : [h('button.hit', { onclick: () => tap(p), 'aria-label': (p.title || PAGE[kindOf(p)][0]) + '，看註記' }), inside(app, w, p, x.i), h('span.fo', String(x.no)), hearts || n ? h('span.mk', hearts ? [icon('heart', myMark(p, 'like') ? 'fill' : undefined), hearts] : null, n ? [icon('message'), n] : null) : null]); };
      const rows = []; for (let i = 0; i < P.length; i += geo.up) rows.push(h('div.spread', { key: P[i].key }, P.slice(i, i + geo.up).map((x, j) => page(x, i + j)))); paint(strip, rows); const cur = P[at]?.p || P[at + 1]?.p, busy = pens(app, w)[0]; v.title(w.title || '自由合寫', { sub: busy ? app.room.nameOf(busy) + '正在寫' : P[at]?.k === 'cover' || P[at + 1]?.k === 'cover' ? null : cur ? '第 ' + (P[at].no || P[at + 1]?.no) + ' 頁' : null });
      v.foot(h('div.cowrite-foot', iconBtn('list', '目錄', () => show(P.findIndex((x) => x.k === 'toc'), true)), w.state === 'done' ? h('span.st', ps.length + ' 篇，' + num(words(app, w)) + ' 字') : btn('加一頁', add, { kind: 'main', icon: 'plus' }), iconBtn('layers', '排頁', () => order(app, id), { disabled: ps.length < 2 || w.state === 'done' || (w.author !== pid() && !app.lead) })));
      for (const [k, x] of Object.entries(inkVars(coverOf(w).ink))) v.el.style.setProperty(k, x);
    };
    v.draw(() => strip); const ro = new ResizeObserver(() => { const k = P[at]?.key; draw(); const i = P.findIndex((x) => x.key === k); if (i >= 0) show(i); }); ro.observe(strip); v.on(() => ro.disconnect());
    v.right(iconBtn('more', '更多', (e) => { const w = get(), own = w.author === pid() || app.lead; stage.menu(e.currentTarget, [{ icon: 'send', label: '發到聊天', run: () => app.share(w, w.title || '自由合寫').catch((x) => stage.fail(x)) }, { icon: 'share', label: '匯出和發表', run: () => outBook(app, id) }, own && { icon: 'image', label: '封面', run: () => coverPage(app, id) }, { icon: 'settings', label: '設定', run: () => setup(app, id, { gone: () => { v.gone = true; v.close(); } }) }].filter(Boolean)); }));
    v.on(s.on(() => { if (!v.alive || v.gone) return; if (!s.get(id)) { if (s.loaded === true) { app.toast('這一本已經被刪掉了'); v.close(); } return; } draw(); saw(id, s.now()); })); v.on(() => saw(id, s.now()));
    queueMicrotask(() => { draw(); const ps = partsOf(app, get()), to = part || ps.find((p) => p.author !== pid() && seen && p.made > seen)?.id; if (to && find(to) >= 0) show(find(to)); saw(id, s.now()); });
  });
}

/** 排頁：先拿起一張，再點要放在誰前面 */
function order(app, id) {
  const { store: s } = app; let up = null;
  return app.page((v) => {
    v.title('排頁'); v.el.classList.add('cowrite-order2');
    const drop = app.run(async (before) => { const w = s.get(id), l = partsOf(app, w).map((p) => sid(p.id)).filter((k) => k !== up); l.splice(before ? l.indexOf(before) : l.length, 0, up); up = null; v.redraw(); await s.save(id, { data: { ord: l } }, { force: true }); });
    v.draw(() => {
      const w = s.get(id); if (!w) { v.close(); return null; } const ps = partsOf(app, w); for (const [k, x] of Object.entries(inkVars(coverOf(w).ink))) v.el.style.setProperty(k, x); if (up && !ps.some((p) => sid(p.id) === up)) up = null;
      v.foot(h('p.cowrite-say', { role: 'status' }, up ? '點一頁，放在它前面' : '點一頁把它拿起來'), up ? btn('放最後', () => drop(null), { kind: 'ghost' }) : null);
      return h('div.cowrite-pages', { key: 'p', class: up && 'up' }, ps.map((p, i) => { const k = sid(p.id); return h('button', { key: p.id, 'aria-pressed': up === k, 'aria-label': (p.title || PAGE[kindOf(p)][0]) + '，第 ' + (i + 1) + ' 篇', onclick: () => { if (!up) { up = k; v.redraw(); } else if (up === k) { up = null; v.redraw(); } else drop(k); } }, thumb(app, w, p, i + 1)); }));
    });
  });
}
