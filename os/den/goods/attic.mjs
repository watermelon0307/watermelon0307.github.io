// 舊的次元小窩（os/Anima.html）留在這台裝置的展示櫃、OC、推し：挑幾件搬進來。
// 只讀，舊的一件都不改、不刪。編號由舊編號算出來，搬兩次也不會變成兩件；中間斷了，下次接著搬。
import { h, btn, icon, textBtn, css } from '../../social/kit.mjs';
import { uid, prefs } from '../../social/net.mjs';
import { putMedia, shrink } from '../../social/media.mjs';
import { open } from './store.mjs';
import { thing, typeName } from './things.mjs';
import { money } from './money.mjs';
import { face, hue } from './plate.mjs';

const TYPE = { 吧唧: 'badge', 立牌: 'stand', 小卡: 'postcard', 色紙: 'board', 掛件: 'key', 玩偶: 'plush', 海報: 'postcard' }, STATE = { 已收藏: 'own', 願望清單: 'want', 預購中: 'pre', 待到貨: 'way', 已交換: 'own', 已轉讓: 'own' }, LEFT = ['已交換', '已轉讓'];
const cut = (t, n) => [...String(t ?? '').replace(/\s+/g, ' ').trim()].slice(0, n).join(''), long = (t, n) => [...String(t ?? '').trim()].slice(0, n).join(''), day = (t) => (/^\d{4}-\d{2}-\d{2}$/.test(t || '') ? t : null), list = (x) => (Array.isArray(x) ? x : []);

// ---------- 讀舊的 ----------
function connect() {
  return new Promise((ok) => {
    if (!('indexedDB' in window)) { ok(null); return; } let rq; try { rq = indexedDB.open('anima'); } catch { ok(null); return; }
    rq.onupgradeneeded = () => { try { rq.transaction.abort(); } catch { /* 已經停了 */ } };   // 沒有用過舊版：不要替它建一個空的
    rq.onsuccess = () => ok(rq.result); rq.onerror = (e) => { e.preventDefault?.(); ok(null); }; rq.onblocked = () => ok(null);
  });
}
const read = (db, store, key) => new Promise((ok) => { try { const q = db.transaction(store, 'readonly').objectStore(store).get(key); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); } catch { ok(null); } });
/** 有沒有舊的東西 → { items, ocs, oshi } 或 null */
export async function peek() {
  const db = await connect(); if (!db) return null; let got; try { got = await Promise.all(['profile', 'items', 'ocs'].map((k) => read(db, 'kv', k))); } finally { db.close(); }
  const [p, items, ocs] = got, out = { items: list(items).filter((x) => x?.id && x.name), ocs: list(ocs).filter((x) => x?.id && x.name), oshi: list(p?.oshi).filter((x) => x?.name) }; return out.items.length + out.ocs.length + out.oshi.length ? out : null;
}
async function picture(id) { const db = await connect(); if (!db) return null; try { const x = await read(db, 'img', id); return typeof x === 'string' && x.startsWith('data:image') ? x : null; } finally { db.close(); } }
/** 舊編號＋帳號 → 固定的新編號 */
async function idOf(kind, old) { const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(['warmth', 'anima', uid(), kind, old].join('/')))).slice(0, 16); b[6] = (b[6] & 15) | 80; b[8] = (b[8] & 63) | 128; const s = [...b].map((x) => x.toString(16).padStart(2, '0')).join(''); return [s.slice(0, 8), s.slice(8, 12), s.slice(12, 16), s.slice(16, 20), s.slice(20)].join('-'); }

// ---------- 挑、搬 ----------
export async function unpack(stage, b, old) {
  await css(import.meta.url, '../goods.css'); b ||= await open(); old ||= await peek(); if (!old) { stage.toast('這台裝置沒有舊的資料'); return 0; }
  const names = new Set(b.oshiList.map((o) => o.name)), rows = [];
  for (const o of old.ocs) rows.push({ kind: 'oc', id: await idOf('oc', o.id), x: o, name: cut(o.name, 40), sub: [o.age, o.species, o.world].filter(Boolean).join('，'), img: o.img });
  for (const o of old.oshi) if (!rows.some((r) => r.name === cut(o.name, 40) && r.kind !== 'item')) rows.push({ kind: 'char', id: await idOf('oshi', o.name + '/' + (o.work || '')), x: o, name: cut(o.name, 40), sub: cut(o.work, 60) });
  for (const x of old.items) rows.push({ kind: 'item', id: await idOf('item', x.id), x, name: cut(x.name, 60), type: TYPE[x.cat] || 'other', state: STATE[x.status] || 'own', left: LEFT.includes(x.status), img: list(x.imgs)[0], sub: [x.status !== '已收藏' && x.status, x.price > 0 && money(Math.round(x.price * 100), 'TWD')].filter(Boolean).join('，') });
  const had = (r) => (r.kind === 'item' ? b.goods.has(r.id) : b.oshi.has(r.id) || names.has(r.name)), sel = new Set(rows.filter((r) => !had(r) && !r.left).map((r) => r.id)), pics = new Map(); let run = null, n = 0;
  const v = stage.push((v) => {
    v.el.classList.add('dg-page', 'dg-attic'); v.title('搬舊的次元小窩', { sub: '' }); v.guard(async () => { if (!run) return true; const ok = await stage.confirm({ title: '停在這裡？', text: '搬好的會留著，剩下的下次再搬。', ok: '先停', cancel: '繼續搬' }); if (ok) run.stop = true; return ok; });
    const all = () => rows.filter((r) => !had(r)), bar = () => v.right(!run && all().length > 1 && textBtn(sel.size === all().length ? '全部不選' : '全選', () => { if (sel.size === all().length) sel.clear(); else all().forEach((r) => sel.add(r.id)); paint(); }, { key: 'all' })), foot = () => v.foot(run ? h('div.dg-moving', { key: 'run', role: 'status' }, h('span', run.stop ? '停下來了' : '搬到第 ' + Math.min(run.at + 1, run.all) + ' 件，共 ' + run.all + ' 件'), h('i', { style: { '--w': run.at / run.all } }), btn('停', () => { run.stop = true; foot(); }, { small: true, key: 'stop', disabled: run.stop })) : btn(sel.size ? '搬 ' + sel.size + ' 件' : '挑要搬的', move, { kind: 'main', block: true, disabled: !sel.size, key: 'go' })), paint = () => { if (v.alive) { bar(); foot(); v.redraw(); } };
    const move = stage.run(async () => {
      const todo = rows.filter((r) => sel.has(r.id)).sort((p, q) => (p.kind === 'item') - (q.kind === 'item')); run = { at: 0, all: todo.length, stop: false }; paint(); const byName = () => new Map(b.oshiList.map((o) => [o.name, o]));
      try {
        for (const r of todo) { if (run.stop) break; await (r.kind === 'item' ? moveItem(b, r, byName()) : moveOshi(b, r)); sel.delete(r.id); n++; run.at++; if (v.alive) { foot(); v.redraw(); } }
        for (const r of todo) if (r.kind === 'oc' && list(r.x.rel).length && b.oshi.has(r.id)) { const who = byName(), rel = list(r.x.rel).slice(0, 24).map((y) => ({ to: who.get(cut(y.to, 40))?.id, name: cut(y.to, 40), kind: cut(y.kind, 24) })); if (rel.some((y) => y.to)) await b.putOshi({ id: r.id, oc: { ...b.oshi.get(r.id).oc, rel } }); }
      } finally { const done = !run.stop && run.at === run.all; run = null; prefs.set('goods:attic', 'done'); if (done && v.alive) { v.guard(null); stage.toast('搬好 ' + n + ' 件，舊的還留在原本的地方'); v.close(n); } else paint(); }
    });
    const thumb = (r) => { if (r.img && !pics.has(r.img)) { pics.set(r.img, null); picture(r.img).then((p) => { pics.set(r.img, p); if (v.alive) v.redraw(); }); } return r.img ? pics.get(r.img) : null; };
    const cell = (r) => { const was = had(r), on = sel.has(r.id), p = thumb(r); return h('button', { key: r.id, role: 'checkbox', 'aria-checked': on, 'aria-label': r.name + (was ? '，搬過了' : ''), disabled: was || !!run, onclick: () => { if (on) sel.delete(r.id); else sel.add(r.id); paint(); } }, h('span.p', r.kind === 'item' ? thing({ id: r.id, type: r.type, name: r.name, photos: p ? [p] : [] }, { key: 'o' + (p ? 1 : 0), box: 84, u: 1 }) : p ? h('span.dg-face', h('img', { src: p, alt: '' })) : h('span.dg-hue', { style: hue({}) }, face({ name: r.name }))), h('b.so-clip', { 'data-no-hans': '' }, r.name), h('small.so-clip', was ? '搬過了' : r.sub || (r.kind === 'item' ? typeName(r.type) : '')), on && h('i.dg-on', icon('check', 14))); };
    paint(); v.draw(() => [['oc', '原創角色'], ['char', '推角'], ['item', '周邊']].map(([k, t]) => { const some = rows.filter((r) => r.kind === k); return some.length > 0 && h('section', { key: k }, h('h2', t, h('small', some.length)), h('div.dg-crate', { class: k !== 'item' && 'tall' }, some.map(cell))); }));
  });
  await v.done; return n;
}
async function moveItem(b, r, who) {
  const x = r.x, photos = []; for (const id of list(x.imgs).slice(0, 6)) { const p = await picture(id); if (p) photos.push(await store(p, x.name)); } const o = who.get(cut(x.chara, 40)), note = [long(x.note, 120), long(x.story, 300), ['小卡', '海報'].includes(x.cat) && !String(x.name).includes(x.cat) && '原本分在「' + x.cat + '」', r.left && '舊的紀錄寫著' + x.status].filter(Boolean).join('\n');
  await b.putGoods([{ id: r.id, name: r.name, type: r.type, state: r.state, oshi: o?.id || null, chara: o ? '' : cut(x.chara, 40), work: cut(x.work, 60), series: cut(x.series, 60), qty: Math.min(999, Math.max(1, Math.round(+x.qty || 1))), price: +x.price > 0 ? Math.round(+x.price * 100) : null, cur: 'TWD', bought: day(x.date), note: long(note, 300), fav: !!x.fav, photos }]);
}
async function moveOshi(b, r) {
  const x = r.x; if (r.kind === 'char') { await b.putOshi({ id: r.id, kind: 'char', name: r.name, work: cut(x.work, 60) }); return; }
  const p = x.img && (await picture(x.img)), cover = p ? await store(p, x.name) : null, line = list(x.timeline).filter((t) => t?.text).map((t) => [cut(t.date, 30), cut(t.text, 120)].filter(Boolean).join('　')), story = [long(x.story, 1200), line.join('\n')].filter(Boolean).join('\n\n');
  await b.putOshi({ id: r.id, kind: 'oc', name: r.name, work: cut(x.world, 60), cover, oc: { age: cut(x.age, 80), species: cut(x.species, 80), world: cut(x.world, 80), personality: long(x.personality, 1200), likes: cut(x.likes, 80), dislikes: cut(x.dislikes, 80), look: long(x.outfits, 1200), story: long(story, 1200), rel: list(x.rel).slice(0, 24).filter((y) => y?.to).map((y) => ({ name: cut(y.to, 40), kind: cut(y.kind, 24) })) } });
}
async function store(data, name) { const p = await shrink(data, { side: 1600, bytes: 900000, alpha: /^data:image\/(png|webp)/.test(data) }); return putMedia(p.data, { name: cut(name, 60), w: p.w, h: p.h }); }
