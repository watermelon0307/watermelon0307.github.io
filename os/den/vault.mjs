// 虛擬收藏：痛包、書櫃、票根簿、郵票冊。這裡是陳列牆和欣賞的頁面，編輯器在 goods/board.mjs。
import { h, iconBtn, btn, icon, pic, empty, waiting, broken, css, time } from '../social/kit.mjs';
import { rpc, uid } from '../social/net.mjs';
import { mediaURL } from '../social/media.mjs';
import { audienceText } from '../social/audience.mjs';
import { go } from '../social/go.mjs';
import { open, follow } from './goods/store.mjs';
import { edit, pageBody, render, snapshot, wash } from './goods/board.mjs';
import { album } from './goods/album.mjs';
import { art } from './goods/parts.mjs';
import { bytes, fonts } from './goods/ink.mjs';

/** 四種收藏 → [名字, 圖示, 量詞, 編輯器] */
const SORTS = { bag: ['痛包', 'shopping-bag', '件', () => import('./goods/bag.mjs')], shelf: ['書櫃', 'library', '件', () => import('./goods/shelf.mjs')], ticket: ['票根簿', 'ticket', '張', () => import('./goods/ticket.mjs')], stamp: ['郵票冊', 'stamp', '張', () => import('./goods/stamp.mjs')] };
export const kindOf = (k) => SORTS[k]?.[0] || '收藏';
const load = async (k) => (await SORTS[k][3]()).K, paged = (k) => k === 'ticket' || k === 'stamp';
/** 封面的寬高比 */
export const ratioOf = (p) => (p.kind === 'bag' ? .8 : p.kind === 'shelf' ? 1000 / (70 + (p.rows || 2) * 384) : 1000 / 1330);
/** 牆上掛的：痛包和書櫃一張一張，票根和郵票各自是一本 */
export function wall(list) { const out = [], books = new Map(); for (const p of [...list].sort((a, b) => (a.at < b.at ? 1 : -1))) { if (!paged(p.kind)) out.push({ ...p, pages: 1 }); else if (books.has(p.kind)) books.get(p.kind).pages++; else { const x = { ...p, pages: 1 }; books.set(p.kind, x); out.push(x); } } return out; }
const blank = (p) => art(160, Math.round(160 / ratioOf(p)), 'blank' + p.kind, async (g, w) => { const K = await load(p.kind), d = { ...K.blank(), rows: p.rows || 2 }; g.scale(w / K.W, w / K.W); K.back(g, d); K.front?.(g, d); });
export const cover = (p) => h('span.dg-cv', { class: [p.kind, p.pages > 1 && 'many'], style: { '--ar': ratioOf(p).toFixed(4) } }, p.cover ? pic(() => mediaURL(p.cover), { key: p.cover, ratio: ratioOf(p).toFixed(4) }) : blank(p));
const nameOf = (p) => p.title || kindOf(p.kind), count = (p) => (p.pages > 1 ? p.pages + ' 頁' : p.n ? p.n + ' ' + SORTS[p.kind][2] : '');

// ---------- 做一個新的 ----------
const HUES = ['#8EA5BF', '#C78FA0', '#7FC4B0', '#C9A96B', '#9C93C9', '#C98F73', '#82AE95', '#6FA8AE'];
async function sampleOf(k) {
  const m = await SORTS[k][3](), { K } = m, d = K.blank(); let n = 0; const id = () => 's' + n++;
  if (k === 'bag') { d.bag = 'tote'; d.lp = 'pin'; d.lc = '#D8DEE6'; d.items = Array.from({ length: 11 }, (_, i) => ({ id: id(), t: 'badge', hue: HUES[i % 8], n: '', x: 500, y: 700, s: 1, r: 0 })); d.items.push({ id: id(), t: 'plush', hue: '#C9A96B', n: '', x: 500, y: 700, s: 1, r: 0 }); K.arrange(d, 'ring'); }
  if (k === 'shelf') { d.rows = 1; for (const [t, b, kind] of [['夏夜航線', '林知遠', 'novel'], ['潮間帶', '許禾', 'novel'], ['紙上星圖 1', '方小滿', 'manga'], ['紙上星圖 2', '方小滿', 'manga'], ['紙上星圖 3', '方小滿', 'manga'], ['長夜將盡', '', 'novel'], ['雨的圖鑑', '周以安', 'other'], ['河岸書簡', '', 'novel'], ['月台', '沈默', 'novel']]) K.place(d, { id: id(), k: 'book', t, b, kind }); K.place(d, { id: id(), k: 'obj', o: 'vase' }); K.place(d, { id: id(), k: 'obj', o: 'globe' }); d.items.at(-1).x = 850; d.items.at(-2).x = 690; K.freeze(d); }
  if (k === 'ticket') { const { sample } = m; d.items = [{ id: id(), k: 'ticket', ...sample('concert'), hold: 'corner', x: 520, y: 330, r: -.03, s: 1 }, { id: id(), k: 'ticket', ...sample('show'), hold: 'tape', x: 270, y: 850, r: .02, s: 1 }, { id: id(), k: 'ticket', ...sample('rail'), hold: 'none', x: 700, y: 640, r: .035, s: 1 }, { id: id(), k: 'ticket', ...sample('retro'), hold: 'corner', x: 690, y: 960, r: -.02, s: 1 }]; }
  if (k === 'stamp') { const list = [['engrave', 'aobuta'], ['full'], ['medal'], ['white'], ['full'], ['wide'], ['engrave'], ['medal']]; let i = 0; for (const [f] of list) { const t = { f, v: String([5, 12, 28, 15, 8, 32, 20, 6][i]), u: '元', year: '2026', name: ['山', '海', '星', '月', '花', '鳥', '風', '雪'][i], c: ['#2E4F48', '#2F4C6E', '#6A2F3E', '#7A3A36', '#5B4A6E', '#2F4C6E', '#8B6428', '#22324C'][i++] }; const { w, h: hh } = K.sprite(t, d); d.items.push({ ...t, id: id(), ...K.spot(d, w, hh), s: 1, r: 0 }); } }
  return { K, d };
}
const SAY = { bag: '把周邊別進透明窗', shelf: '坑單的作品變成書背', ticket: '票、照片和幾句話', stamp: '照片印成郵票，蓋上郵戳' }, CROP = { bag: [120, 440, 760], shelf: [20, 60, 960], ticket: [60, 150, 880], stamp: [40, 130, 900] };
const example = (k, w, hh) => art(w, hh, 'sample' + k, async (g) => { await fonts(); const { K, d } = await sampleOf(k), c = await render(K, d, w * 2.6 / CROP[k][2]), s = c.width / K.W, [x, y, wide] = CROP[k]; g.imageSmoothingQuality = 'high'; g.drawImage(c, x * s, y * s, wide * s, wide * s * hh / w, 0, 0, w, hh); });
/** 四種攤開來選：左右交錯，每一種都是真的畫出來的樣子 */
const choose = (pick) => h('div.dg-sorts', { key: 'sorts' }, Object.keys(SORTS).map((k) => h('button.dg-sort', { key: k, onclick: () => pick(k) }, example(k, 168, 132), h('span', h('b', SORTS[k][0]), h('small', SAY[k])))));
export async function begin(stage, k, o = {}) { const K = await load(k); return edit(stage, K, { body: K.blank(), title: '', ...o }); }
const fresh = (stage) => { const s = stage.sheet({ title: '做一個新的', body: () => choose((k) => { s.close(); begin(stage, k); }) }); };

// ---------- 陳列牆 ----------
export async function openVault(stage, o = {}) {
  await css(import.meta.url, './goods.css'); if (o.id) return openPage(stage, o); const theirs = o.user && o.user !== uid() ? o.user : null;
  return stage.push((v) => {
    let b = null, got = null, error = null; v.el.classList.add('dg-page'); const title = () => (theirs && got?.name ? got.name + '的收藏' : '虛擬收藏');
    const read = async () => { error = null; try { if (theirs) got = await rpc('vault_of', { p_user: theirs }); else { b = await open(); follow(v, b); } } catch (e) { error = e; } if (!v.alive) return; v.title(title(), { big: true }); if (!theirs) v.right(iconBtn('plus', '做一個新的', () => fresh(stage))); v.redraw(); };
    v.title(title(), { big: true }); read();
    v.draw(() => {
      if (error && !b?.ready) return broken(error, read); const list = theirs ? got?.rows : b?.pageList; if (!list) return waiting(); if (!list.length) return theirs ? empty({ icon: 'archive', title: '沒有擺出來的收藏' }) : choose((k) => begin(stage, k));
      const all = wall(list), n = document.documentElement.classList.contains('wos-wide') ? 3 : 2, cols = Array.from({ length: Math.min(n, Math.max(all.length, 2)) }, () => ({ h: 0, kids: [] })); for (const p of all) { const c = cols.reduce((m, x) => (x.h < m.h - .02 ? x : m)); c.kids.push(p); c.h += 1 / ratioOf(p) + .26; }
      return h('div.dg-wall', { key: 'wall' }, cols.map((c, i) => h('div', { key: i }, c.kids.map((p) => h('button.dg-hang', { key: p.id, onclick: () => openPage(stage, { id: p.id, user: theirs, list }) }, cover(p), h('b.so-clip', nameOf(p)), h('small', [p.title && kindOf(p.kind), count(p)].filter(Boolean).join('，')))))));
    });
  });
}

// ---------- 看一頁 ----------
async function openPage(stage, o) {
  const theirs = o.user && o.user !== uid() ? o.user : null; await css(import.meta.url, './goods.css');
  return stage.push((v) => {
    v.el.classList.add('dg-page'); const bodies = new Map(); let b = null, id = o.id, meta = null, K = null, body = null, error = null, turner = null, tip = null, owner = null, stagebox = h('div.dg-show');
    const metaOf = (x) => (theirs || !b ? o.list?.find((p) => p.id === x) || (meta?.id === x ? meta : null) : b.pages.get(x)), ids = () => { const all = (theirs || !b ? o.list || [] : b.pageList).filter((p) => p.kind === K.key).sort((p, q) => (p.pos ?? 0) - (q.pos ?? 0)).map((p) => p.id); return all.includes(o.id) ? all : [o.id]; };
    const read = async (x) => { const m = metaOf(x), old = bodies.get(x); if (old && old.ver === m?.ver) return old.body; let r; if (theirs || !b?.pages.has(x)) { r = await rpc('vault_one', { p_id: x }); owner = { id: r.user, name: r.name }; if (!metaOf(x)) meta = r.row; r = { body: r.row.body, ver: r.row.ver }; } else r = await pageBody(x, m); const d = wash(K, r.body); bodies.set(x, { body: d, ver: m?.ver ?? r.ver }); return d; };
    const head = () => { const m = metaOf(id) || meta; v.title(m ? nameOf(m) : ''); v.right(iconBtn('more', '更多', (e) => more(e.currentTarget))); foot(); };
    const foot = () => { if (theirs || !b?.pages.has(id)) { v.foot(null); return; } v.foot(btn('編輯', () => edit(stage, K, { id }), { kind: 'main', icon: 'pencil', class: 'grow' }), btn('發動態', post, { icon: 'send' })); };
    const post = stage.run(async () => { const c = await render(K, body, 1.5), w = c.width, hh = c.height, f = await bytes(c, 'image/jpeg', .9), data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(f); }); go(stage, 'compose', { media: [{ data, w, h: hh }] }); });
    const more = (a) => stage.menu(a, [{ icon: 'image', label: '存成圖片', run: stage.run(() => snapshot(stage, K, body, metaOf(id)?.title)) }, ...(theirs || !b?.pages.has(id) ? [{ icon: 'flag', label: '檢舉', run: () => go(stage, 'report', { kind: 'user', ref: theirs || owner?.id, user: theirs || owner?.id, name: owner?.name }) }] : [paged(K.key) && { icon: 'plus', label: '加一頁', run: () => begin(stage, K.key) }, { icon: 'trash', label: '刪掉這一頁', bad: true, run: stage.run(async () => { const was = id; await b.drop('page', [was]); stage.toast('刪掉了', { action: { label: '復原', run: stage.run(() => b.drop('page', [was], true)) } }); v.close(); }) }]).filter(Boolean)]);
    /** 點一下：說那是什麼 */
    const hit = (e) => { const c = stagebox.querySelector('canvas'); if (!c || !body) return; const r = (e.currentTarget === stagebox ? c : e.target).getBoundingClientRect(), x = (e.clientX - r.left) / r.width * K.W, y = (e.clientY - r.top) / r.height * K.size(body), at = K.pose ? K.pose(body) : new Map(body.items.map((it) => [it.id, it])); tip = null; for (let i = body.items.length - 1; i >= 0; i--) { const it = body.items[i], p = at.get(it.id); if (!p) continue; const s = K.sprite(it, body), t = -(p.r || 0), dx = x - p.x, dy = y - p.y, u = (dx * Math.cos(t) - dy * Math.sin(t)) / (p.s || 1), w = (dx * Math.sin(t) + dy * Math.cos(t)) / (p.s || 1); if (Math.abs(u) <= s.w / 2 && Math.abs(w) <= s.h / 2) { tip = it; break; } } v.redraw(); };
    const show = async () => {
      try { if (!theirs) { b = await open(); if (!K) follow(v, b, () => { if (!b.pages.has(id) && !meta) return; head(); if (bodies.get(id)?.ver !== metaOf(id)?.ver) paintArt(); }); } if (!metaOf(id)) { const r = await rpc('vault_one', { p_id: id }); meta = r.row; owner = { id: r.user, name: r.name }; } K ||= await load((metaOf(id) || meta).kind); body = await read(id); await fonts(); error = null; } catch (e) { error = e; } if (!v.alive) return; if (error) { v.redraw(); return; } head(); paintArt(); v.redraw();
    };
    const paintArt = async () => {
      if (paged(K.key)) { const all = ids(); turner = album({ K, ids: all, at: all.indexOf(id), read, ontap: hit, onturn: async (i) => { id = all[i]; tip = null; body = await read(id); if (v.alive) { head(); v.redraw(); } } }); stagebox.replaceChildren(turner.el); stagebox.classList.add('turn'); body = await read(id); if (v.alive) v.redraw(); return; }
      body = await read(id); const w = Math.min(760, stagebox.clientWidth || 390), d = Math.min(3, window.devicePixelRatio || 1) * (document.documentElement.classList.contains('wos-wide') ? 1.35 : 1), c = await render(K, body, Math.min(2.6, w * d / K.W)); if (!v.alive) return; c.setAttribute('role', 'img'); c.setAttribute('aria-label', (metaOf(id)?.title || K.name) + '，' + body.items.length + ' 件'); stagebox.replaceChildren(c); stagebox.onclick = hit; v.redraw();
    };
    v.onShow(() => { if (K && !theirs && b.pages.has(id) && bodies.get(id)?.ver !== b.pages.get(id).ver) paintArt(); }); show();
    v.draw(() => {
      if (error) return broken(error, show); if (!K) return waiting(); const m = metaOf(id) || meta || {}, all = paged(K.key) ? ids() : [], i = all.indexOf(id), bagged = K.key === 'bag' && body ? [...new Map(body.items.filter((x) => x.n || x.g).map((x) => [x.g || x.n, x])).values()] : [];
      return [stagebox, h('div.dg-cap', { key: 'cap' },
        all.length > 1 && h('div.dg-turns', { key: 'turns' }, iconBtn('chevron-left', '上一頁', () => turner?.go(-1), { disabled: i <= 0 }), h('span', `${i + 1}／${all.length}`), iconBtn('chevron-right', '下一頁', () => turner?.go(1), { disabled: i >= all.length - 1 })),
        h('h2', { key: 'h' }, nameOf(m)), h('p', { key: 'p' }, [theirs ? '' : audienceText(m), m.at && time.date(m.at)].filter(Boolean).join('，')), tip && h('p.dg-tip', { key: 'tip', role: 'status' }, icon('pin', 14), h('span', K.label(tip)), tip.g && b?.goods.has(tip.g) && h('button.so-tb', { onclick: () => go(stage, 'goods', { id: tip.g }) }, '看這件'))),
        bagged.length > 0 && h('section.dg-inside', { key: 'in' }, h('h3', '別在上面的'), h('ul', bagged.map((x, j) => { const mine = x.g && b?.goods.has(x.g), name = x.n || K.label(x); return h('li', { key: x.g || x.n || j }, mine ? h('button', { onclick: () => go(stage, 'goods', { id: x.g }) }, name) : name); })))];
    });
  });
}
