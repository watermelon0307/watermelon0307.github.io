// 我的坑單在這台裝置上的那一份：打開馬上有，再補上別台改過的；沒有網路也能記，連上再送。
// 畫面看到的 ＝ 伺服器最後給的 ＋ 送出中的 ＋ 還沒送的。伺服器不收的改動會退回原樣，並且說為什麼。
import { rpc, uid, uuid, watch } from '../../social/net.mjs';
import { vault } from '../../social/media.mjs';
import { keysOf } from './key.mjs';

const subs = new Set(), bad = new Set(), empty = () => ({ who: 'friends', tags: [], people: [] });
const blank = (who) => ({ who, base: new Map(), wait: new Map(), fly: new Map(), moved: new Map(), seen: new Map(), out: new Set(), bin: new Map(), tossing: null, rev: 0, shelf: empty(), archive: null, boot: null, ready: false, synced: false, error: null, list: null, timer: 0, fails: 0, turn: null, save: 0 });
let box = blank(''), viewers = 0, eye = null;
/** 換了帳號就是另一份 */
const mine = () => { const u = uid(); if (box.who !== u) { clearTimeout(box.timer); clearTimeout(box.save); box = blank(u); } return box; };

export const state = () => { const b = mine(); return { ready: b.ready, synced: b.synced, error: b.error, waiting: b.wait.size + b.fly.size, shelf: b.shelf }; };
function view(id) {
  const b = mine(); let w = b.seen.get(id); if (w) return w; const base = b.base.get(id); if (!base || b.out.has(id)) return null;
  const more = { ...b.fly.get(id), ...b.wait.get(id) }; w = { ...base, ...more }; for (const k in more) if (more[k] == null || more[k] === '' || more[k] === false) delete w[k];
  if (w.total && w.progress > w.total) w.progress = w.total; if (b.moved.has(id)) w.moved = b.moved.get(id); b.seen.set(id, w); return w;
}
export const get = view;
/** 全部，最近動過的在前面 */
export function all() { const b = mine(); return (b.list ||= [...b.base.keys()].map(view).filter(Boolean).sort((x, y) => (x.moved < y.moved ? 1 : x.moved > y.moved ? -1 : 0))); }
/** 有變就叫 fn()；fail(訊息)＝有改動被退回 */
export function on(fn, fail) { subs.add(fn); if (fail) bad.add(fail); return () => { subs.delete(fn); bad.delete(fail); }; }
const tell = (id) => { const b = box; if (id) b.seen.delete(id); else b.seen.clear(); b.list = null; for (const fn of [...subs]) try { fn(id); } catch (e) { console.warn('[den]', e); } };

/* ---------- 存在這台 ---------- */
const key = (b) => 'library:' + b.who;
function keep(ms = 900) { const b = box; clearTimeout(b.save); b.save = setTimeout(() => { if (b.who) vault.set('kv', key(b), { rev: b.rev, shelf: b.shelf, works: [...b.base.values()].filter((w) => !w.local) }).catch(() => {}); }, ms); }
/** 還沒送出的改動另外存，而且馬上存：改完立刻關掉也不會丟 */
function hold() { const b = box, list = {}; for (const [id, p] of b.fly) list[id] = { ...p }; for (const [id, p] of b.wait) list[id] = { ...list[id], ...p }; const fresh = [...b.base.values()].filter((w) => w.local).map((w) => w.id); if (b.who) vault.set('kv', key(b) + ':wait', Object.keys(list).length ? { list, fresh } : null).catch(() => {}); }

/* ---------- 打開、補差額 ---------- */
/** 打開坑單：這台有就立刻好，再去問伺服器。第一次要等伺服器；連不上又沒有舊資料才會丟錯 */
export function boot() {
  const b = mine(); if (b.boot) return b.boot;
  b.boot = (async () => {
    const [old, left] = await Promise.all([vault.get('kv', key(b)).catch(() => null), vault.get('kv', key(b) + ':wait').catch(() => null)]); if (b !== box) return;
    if (old?.works) { b.rev = old.rev || 0; b.shelf = { ...empty(), ...old.shelf }; for (const w of old.works) b.base.set(w.id, w); b.ready = true; }
    if (left?.list) for (const [id, p] of Object.entries(left.list)) { if (left.fresh?.includes(id)) b.base.set(id, { id, local: true, title: '', kind: 'other', state: 'want', added: new Date().toISOString(), moved: new Date().toISOString() }); if (b.base.has(id)) b.wait.set(id, p); }
    if (b.ready) { tell(); pull().then(() => b.wait.size && flush(), () => {}); return; }
    await pull(); if (b.wait.size) flush();
  })().catch((e) => { b.boot = null; b.error = e; tell(); throw e; });
  return b.boot;
}
let pulling = null;
/** 問伺服器上次之後變了什麼 */
export function pull() {
  const b = mine(); if (pulling?.b === b) return pulling.p;
  const p = (async () => {
    let since = b.rev, more = false, clean = true;
    do {
      const r = await rpc('works', { p_since: since, p_all: more }); if (b !== box) return;
      if (r.reset) for (const [id, w] of b.base) if (!w.local) b.base.delete(id);
      for (const w of r.works) take(w); if (r.works.length || r.reset) clean = false; since = r.rev; more = r.more; b.shelf = r.shelf; b.rev = since; if (more) { b.ready = true; tell(); }
    } while (more);
    const first = !b.ready || !b.synced; b.ready = b.synced = true; b.error = null; if (!clean || first) tell(); if (!clean) keep();
  })().catch((e) => { if (b === box) { b.error = e; if (!b.ready) tell(); } throw e; }).finally(() => { if (pulling?.p === p) pulling = null; });
  pulling = { b, p }; return p;
}
/** 收下伺服器給的一部；比手上舊的不要 */
function take(w) { const b = box, old = b.base.get(w.id); if (old && !old.local && old.rev > w.rev) return; if (w.gone) { b.base.delete(w.id); b.wait.delete(w.id); b.out.delete(w.id); } else b.base.set(w.id, w); b.seen.delete(w.id); if (!b.wait.has(w.id) && !b.fly.has(w.id)) b.moved.delete(w.id); }
/** 有畫面在看坑單的時候才盯著變化 */
export function use(v, paint, fail) {
  v.on(on(paint, fail)); viewers++; eye ||= watch(['home'], () => (mine().boot ? pull() : null)); v.on(() => { if (--viewers <= 0) { viewers = 0; eye?.stop(); eye = null; } });
  return boot();
}

/* ---------- 改 ---------- */
const plan = (ms) => { const b = box; clearTimeout(b.timer); b.timer = setTimeout(() => flush(), ms); };
const later = (b) => { if (!b.turn) { b.turn = {}; b.turn.p = new Promise((ok, no) => Object.assign(b.turn, { ok, no })); b.turn.p.catch(() => {}); } return b.turn.p; };
/** 改一部（只寫有變的欄位，null＝清掉）。畫面馬上變，連續改會合成一次送；回傳「伺服器收下了」 */
export function change(id, patch, ms = 500) {
  const b = mine(), old = view(id); if (!old) return Promise.resolve(null);
  b.wait.set(id, { ...b.wait.get(id), ...patch }); if (('state' in patch && patch.state !== old.state) || ('progress' in patch && patch.progress !== (old.progress || 0))) b.moved.set(id, new Date().toISOString());
  const p = later(b); hold(); tell(id); plan(ms); return p;
}
/** 新的一部；回傳它（編號在這裡就定了，送兩次也只有一部） */
export function add(w, ms = 60) {
  const b = mine(), id = w.id || uuid(), at = new Date().toISOString(); b.base.set(id, { id, local: true, title: w.title, kind: 'other', state: 'want', added: at, moved: at }); b.moved.set(id, at);
  const { id: _, ...rest } = w; b.wait.set(id, rest); later(b); hold(); tell(id); plan(ms); return view(id);
}
const wire = ([id, p]) => ({ id, ...p });
/** 把還沒送的送出去。連不上就先留著，等一下再試；伺服器不收的那一部退回原樣 */
export async function flush() {
  const b = mine(); clearTimeout(b.timer); if (b.fly.size) return b.sending; if (!b.wait.size) return null;
  const turn = b.turn; b.turn = null; b.fly = b.wait; b.wait = new Map();
  b.sending = (async () => {
    const parts = [...b.fly.entries()], lost = []; let net = null;
    for (let i = 0; i < parts.length && !net; i += 200) {
      const some = parts.slice(i, i + 200); try { got(b, await rpc('works_put', { p_items: some.map(wire) }), some); } catch (e) {
        if (!/^LINK_/.test(e.code || '')) { net = e; break; }
        if (some.length === 1) { lost.push([some[0][0], e]); continue; }
        for (const one of some) try { got(b, await rpc('works_put', { p_items: [wire(one)] }), [one]); } catch (x) { if (!/^LINK_/.test(x.code || '')) { net = x; break; } lost.push([one[0], x]); }   // 一起送被退：一部一部送，找出是哪一部
      }
    }
    if (b !== box) return;
    for (const [id, e] of lost) { b.fly.delete(id); b.moved.delete(id); if (b.base.get(id)?.local) { b.base.delete(id); b.wait.delete(id); } b.seen.delete(id); e.work = id; }
    if (net) { for (const [id, p] of b.fly) b.wait.set(id, { ...p, ...b.wait.get(id) }); b.fly = new Map(); b.fails++; b.error = net; if (turn) { if (b.turn) b.turn.p.then(turn.ok, turn.no); else b.turn = turn; } if (net.code !== 'AUTH') plan(Math.min(60000, 2500 * 2 ** Math.min(5, b.fails))); }
    else { b.fly = new Map(); b.fails = 0; b.error = null; if (lost.length) { turn?.no(lost[0][1]); for (const fn of [...bad]) fn(lost[0][1]); } else turn?.ok(true); }
    hold(); keep(); tell(); if (b.wait.size && !net) plan(120);
  })().finally(() => { b.sending = null; });
  return b.sending;
}
function got(b, r, some) {
  if (b !== box) return; for (const [id] of some) b.fly.delete(id);
  const tight = r.rev === b.rev + r.works.filter((w) => !w.gone).length; for (const w of r.works) take(w); if (tight) b.rev = r.rev; else setTimeout(() => pull().catch(() => {}), 50);   // 中間有別台改的：去補齊
}
/** 刪掉幾部；undrop 放回來 */
export function drop(ids) { const b = mine(), p = toss(b, ids); b.tossing = p.catch(() => {}); return p; }
async function toss(b, ids) {
  for (const id of ids) b.out.add(id); tell(); if (ids.some((id) => b.fly.has(id))) await b.sending;   // 正在送的等它送完再刪，不然會自己跑回來
  const real = ids.filter((id) => !b.base.get(id)?.local); for (const id of ids) if (b.base.get(id)?.local) { b.bin.set(id, b.wait.get(id)); b.base.delete(id); b.wait.delete(id); b.out.delete(id); } hold(); tell();
  if (real.length) try { await rpc('work_drop', { p_ids: real }); } catch (e) { for (const id of real) b.out.delete(id); tell(); throw e; }
  await pull().catch(() => {});
}
export async function undrop(ids) {
  const b = mine(); await b.tossing;   // 復原按得比刪除快的時候，順序不能反過來
  const real = ids.filter((id) => !b.bin.has(id)); for (const id of ids) if (b.bin.has(id)) { add({ ...b.bin.get(id), id }); b.bin.delete(id); }   // 還沒送過的：再加一次
  if (real.length) { await rpc('work_drop', { p_ids: real, p_undo: true }); for (const id of real) b.out.delete(id); await pull(); } tell();
}
/** 一次加很多（辨識、匯入、收下清單）：200 部一批，同一個 batch 送幾次都一樣；回傳 { n, same } */
export async function addMany(rows, { batch = uuid(), source = '', onpart } = {}) {
  const b = mine(); await boot().catch(() => {}); const same = []; let n = 0;
  for (let i = 0; i < rows.length; i += 200) { const r = await rpc('works_put', { p_items: rows.slice(i, i + 200), p_batch: batch, p_source: source }); if (b !== box) return { n, same, batch }; same.push(...r.same); n += r.works.length; for (const w of r.works) take(w); onpart?.(Math.min(rows.length, i + 200), rows.length); }
  await pull().catch(() => {}); keep(); tell(); return { n, same, batch };
}
export async function undoMany(batch) { const r = await rpc('works_undo', { p_batch: batch }); await pull().catch(() => {}); return r; }
/** 誰看得到整份坑單、興趣檔案的設定 */
export async function setShelf(set) { const b = mine(), r = await rpc('library_set', { p_set: set }); b.shelf = { who: r.who, tags: r.tags, people: r.people }; b.archive = r.archive; keep(); tell(); return r; }

/* ---------- 找同一部 ---------- */
let index = null;
/** 名字（任何一個別名）對得上的作品 */
export function find(w) {
  const list = all(); if (index?.list !== list) { index = { list, map: new Map() }; for (const x of list) for (const k of keysOf(x)) { const a = index.map.get(k); if (a) a.push(x); else index.map.set(k, [x]); } }
  const out = []; for (const k of keysOf(w)) for (const x of index.map.get(k) || []) if (!out.includes(x)) out.push(x); return out;
}
if (typeof window !== 'undefined') { window.addEventListener('online', () => box.wait.size && flush()); window.addEventListener('pagehide', () => box.wait.size && flush()); }
