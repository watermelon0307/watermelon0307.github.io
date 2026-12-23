// 一整本的順序：哪一頁在哪一頁底下、是第幾頁；還有用手拖著換位置。
//   book(store) → { rows:[{ x, d, no, root, kids, up }], find(標題), at(編號) }
import { key } from './md.mjs';
import { myMark } from '../store.mjs';

export const LEVELS = 4;
/** 兩個人同時把對方的頁搬進自己底下，會繞成一圈，誰都看不到：找出來從最小的那一頁剪開 */
export function loops(all) {
  const by = new Map(all.map((x) => [x.id, x])), done = new Set(), cut = new Set();
  for (const x of all) { const path = []; let n = x; while (n && !done.has(n.id) && !path.includes(n.id)) { path.push(n.id); n = by.get(n.parent); } if (n && !done.has(n.id)) cut.add(path.slice(path.indexOf(n.id)).sort()[0]); path.forEach((id) => done.add(id)); }
  return cut;
}
export function book(store) {
  const all = store.list('page'), cut = loops(all), by = new Map(all.map((x) => [x.id, x])), under = new Map();
  for (const x of all) { const up = x.parent && by.has(x.parent) && !cut.has(x.id) ? x.parent : null; if (!under.has(up)) under.set(up, []); under.get(up).push(x); }
  const rows = [], walk = (up, d, root) => (under.get(up) || []).forEach((x, i) => { const r = { x, d, no: rows.length + 1, up, i, root: null }; r.root = root || r; rows.push(r); r.kids = under.get(x.id)?.length || 0; walk(x.id, d + 1, r.root); });
  walk(null, 0, null); const at = new Map(rows.map((r) => [r.x.id, r])), names = new Map(); for (const r of rows) { const k = key(r.x.title); if (k && !names.has(k)) names.set(k, r); }
  return { rows, cut, at: (id) => at.get(id) || null, find: (title) => names.get(key(title)) || null, kids: (id) => (under.get(id || null) || []).map((x) => at.get(x.id)), below: (id) => { const out = [], go = (i) => (under.get(i) || []).forEach((x) => { out.push(at.get(x.id)); go(x.id); }); go(id); return out; } };
}
/** 這一頁底下最深還有幾層（自己算 0） */
export const reach = (b, id) => { const r = b.at(id); return Math.max(0, ...b.below(id).map((k) => k.d - r.d)); };
export const starred = (x) => !!myMark(x, 'star');

/** 放到 up 底下、排在 before 前面（null＝最後）。位置擠到分不開就把這一層重新排一次 */
export async function place(store, id, up, before) {
  const b = book(store), sibs = b.kids(up).map((r) => r.x).filter((x) => x.id !== id), i = before ? sibs.findIndex((x) => x.id === before) : sibs.length, at = i < 0 ? sibs.length : i, a = sibs[at - 1], z = sibs[at];
  let pos = store.between(a, z);
  if (a && z && !(pos > a.pos && pos < z.pos)) { const list = [...sibs.slice(0, at), { id }, ...sibs.slice(at)]; await Promise.all(list.map((x, k) => (x.id === id ? null : store.save(x.id, { pos: (k + 1) * 1024 }, { force: true })))); pos = (at + 1) * 1024; }
  return store.save(id, { parent: up || null, pos }, { force: true });
}

/** 拖著換位置。box 裡每一列是 [data-id]；按住一下（或抓著把手）就拿起來，左右移動是進一層、退一層。
    o：{ rows():現在畫面上的列, step:一層縮幾點, may(id, 層), drop(id, up, before), lift(on) } */
export function drag(box, o) {
  let t = 0, from = null, live = null, ended = 0;
  const scroller = () => box.closest('.so-body'), zoom = () => { const r = box.getBoundingClientRect(); return r.width / box.offsetWidth || 1; };
  const clear = () => { clearTimeout(t); t = 0; from = null; };
  const start = (row, x, y) => {
    clear(); const id = row.dataset.id, all = o.rows(), me = all.find((r) => r.x.id === id); if (!me) return; const k = zoom();
    const mine = new Set([id]); let end = all.indexOf(me) + 1; while (end < all.length && all[end].d > me.d) mine.add(all[end++].x.id);
    const els = [...box.querySelectorAll('[data-id]')].filter((e) => !mine.has(e.dataset.id)), tall = Math.max(0, ...all.filter((r) => mine.has(r.x.id)).map((r) => r.d - me.d));
    live = { id, me, k, x, y, tall, els, mine, row, bar: document.createElement('i'), to: null, top: scroller().scrollTop }; live.bar.className = 'notes-drop'; box.append(live.bar);
    for (const e of box.querySelectorAll('[data-id]')) if (mine.has(e.dataset.id)) e.classList.add('up'); box.classList.add('drag'); navigator.vibrate?.(12); o.lift?.(true); move(x, y);
  };
  const move = (x, y) => {
    const L = live, s = scroller(), r = box.getBoundingClientRect(), dy = (y - L.y) / L.k + (s.scrollTop - L.top), dx = (x - L.x) / L.k;
    for (const e of box.querySelectorAll('.up')) e.style.transform = 'translate3d(' + Math.max(-20, Math.min(60, dx)) + 'px,' + dy + 'px,0)';
    const list = o.rows().filter((q) => !L.mine.has(q.x.id)); let n = 0; for (const e of L.els) { const q = e.getBoundingClientRect(); if (y > q.top + q.height / 2) n++; else break; }
    const a = list[n - 1], z = list[n], most = a ? Math.min(a.d + 1, LEVELS - 1 - L.tall) : 0, least = z ? Math.min(z.d, most) : 0, d = Math.max(least, Math.min(most, L.me.d + Math.round(dx / o.step)));
    let up = null; for (let i = n - 1, want = d; i >= 0 && want > 0; i--) if (list[i].d === want - 1) { up = list[i].x.id; break; }
    let before = null; for (let i = n; i < list.length; i++) { if (list[i].d < d) break; if (list[i].d === d) { before = list[i].x.id; break; } }
    L.to = o.may && !o.may(L.id, up) ? null : { up, before }; const ref = L.els[n] || null, last = L.els.at(-1), yy = ref ? ref.getBoundingClientRect().top : last ? last.getBoundingClientRect().bottom : r.top;
    L.bar.style.transform = 'translate3d(' + d * o.step + 'px,' + ((yy - r.top) / L.k - 1) + 'px,0)'; L.bar.hidden = !L.to;
    const w = s.getBoundingClientRect(), edge = 56 * L.k, v = y < w.top + edge ? -6 : y > w.bottom - edge ? 6 : 0; cancelAnimationFrame(L.roll);
    if (v) L.roll = requestAnimationFrame(() => { const was = s.scrollTop; s.scrollTop += v; if (live === L && s.scrollTop !== was) move(x, y); });   // 拖到上下邊緣就慢慢捲
  };
  const end = (ok) => {
    clear(); const L = live; if (!L) return; live = null; ended = performance.now(); cancelAnimationFrame(L.roll); L.bar.remove(); box.classList.remove('drag'); for (const e of box.querySelectorAll('.up')) { e.classList.remove('up'); e.style.transform = ''; }
    o.lift?.(false); if (ok && L.to && (L.to.up !== L.me.up || L.to.before !== L.id)) o.drop(L.id, L.to.up, L.to.before);
  };
  const down = (e) => {
    const row = e.target.closest?.('[data-id]'); if (!row || e.button || !e.isPrimary) return; const grip = !!e.target.closest('.notes-grip'); from = { x: e.clientX, y: e.clientY, id: e.pointerId };
    if (grip) { e.preventDefault(); try { row.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } start(row, e.clientX, e.clientY); } else if (e.pointerType !== 'mouse') t = setTimeout(() => from && start(row, from.x, from.y), 420);
  };
  const go = (e) => { if (live) { move(e.clientX, e.clientY); return; } if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 9) clear(); };
  const hold = (e) => { if (live && e.cancelable) e.preventDefault(); }, up = () => end(true), stop = () => end(false);
  box.addEventListener('click', (e) => { if (performance.now() - ended < 350) { e.stopPropagation(); e.preventDefault(); } }, true);   // 放開的那一下不算點開
  box.addEventListener('pointerdown', down); box.addEventListener('pointermove', go); box.addEventListener('pointerup', up); box.addEventListener('pointercancel', stop); box.addEventListener('touchmove', hold, { passive: false }); box.addEventListener('contextmenu', (e) => { if (live || t) e.preventDefault(); });
  return () => end(false);
}
