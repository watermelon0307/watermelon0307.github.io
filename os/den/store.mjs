// 坑單的資料層。坑單、推角圖鑑、周邊、虛擬收藏、辨識、共同坑單都從這裡拿資料，不要自己開資料庫。
//
//   import { den } from '../den/store.mjs';
//   await den.ready();                          // 讀完這台裝置上的，馬上可以用；沒登入、離線也可以
//   den.lists()                                 // 我的坑單 [list…]，動漫作品坑單在最前面。lists({ kind:'oshi' }) 只拿那一種
//   den.list(id)  den.item(id)  den.main()      // main＝動漫作品坑單，還沒有就是 null；await den.needMain() 會建一份
//   den.items(list, { state, cat, year, tag, score, q, sort })   // list 給 null＝全部坑單；state 可以是狀態、陣列或 done|doing|want|into
//   await den.put({ list, title, state, … })    // 新增（沒有 id）或改（有 id，只寫要改的欄位；null＝清空）。給陣列就一次存很多筆。回傳存好的
//   await den.putList({ kind, title, … })       // 新增或改一份坑單
//   await den.one('goods', { title, fields, … })// 那一種自動有一份的：有就拿，沒有才建。兩台各建了一份會自己合起來
//   const undo = await den.drop(id 或 [id…])    // 刪掉幾筆；await undo() 復原。den.dropList(id) 刪一整份
//   den.stats(list)                             // { n, three:[a,b,c], states, cats, years, scores, finish, wait }，都是算出來的
//   den.works('小圓')                           // 跨坑單找同一部：[{ key, title, items:[…] }]；den.twins(item) 這一部還在哪幾份坑單
//   await den.importItems(list, rows, { ask })  // rows＝[{ title, … }]；ask:true（預設）全部標成待確認，不會自己變成看過
//   await den.of(user)  await den.open({ id | code })  await den.same(user)     // 別人公開的、打開一份（自己的或別人的）、和他對照
//   await den.share(list, { see, ids, reveal, code })   // 公開權限；要連得上才能改
//   const off = den.on(fn)                      // 有變就叫 fn(改到的坑單編號 Set)
//   den.sync()  den.state                       // 'local'（沒登入或伺服器還沒更新）'busy' 'ok' 'offline'。den.waiting＝還有沒送出去的；den.fresh＝全新的裝置，帳號的資料還在路上
//   den.saveImage(dataURL) → 編號、den.imageURL(編號) → 網址：封面與圖片欄位。離線時先放這台，連上再補傳
//
// list＝{ id, kind, title, main, cover:{ tone, img }, note, fields:[{ id, name, type, options }], priv:[欄位], view:{ layout, sort }, rate:'five|ten|off', see, see_ids, reveal, code, hidden, n, at, born }
// item＝{ id, list, key, title, alt, cat, sub, topic, series, year, state, vers:[{ name, cat, sub, state, times, progress }], since, last, times, progress:{ n, of, unit },
//         score（0–100）, note, cover, tags, hide, ord, f:{ 自訂欄位 }, x:{ 別組的 }, at, born }
//
// 資料放哪：IndexedDB「warmth-den」（lists、items、img、kv）。這台的是主要那一份；登入就和伺服器（20270409）對，逐欄合併，規則在 merge.mjs。
// 每一列記著是哪個登入帳號的（who）；沒登入時寫的是 ''，第一次登入會併進那個帳號。所有寫入都在一個交易裡「讀出來再改」，
// 所以兩個視窗同時開著也不會互相蓋掉。
// 別組要放自己的收藏：putList({ kind:'oshi', … })、欄位用 x.名字（put({ list, title, 'x.role': {…} })），同步、公開權限、匯出都一起有。
import { edit, take, pack, settle, waits, isGone, resend, join, joinList, relink } from './merge.mjs';
import { uuid } from '../shared/uuid.mjs';
import { loadWorks, keyOf, norm, baseKey } from './works.mjs';
import { GROUPS, isKind, isState, trio, kindOf, billOf } from './kinds.mjs';

const DB = 'warmth-den', L = () => window.WarmthLink, uid = () => L()?.session?.()?.id || '';
const LISTED = ['title', 'note', 'cover', 'main', 'ord', 'fields', 'priv', 'view', 'rate'];
const ITEMED = ['title', 'alt', 'cat', 'sub', 'topic', 'series', 'year', 'state', 'vers', 'since', 'last', 'times', 'progress', 'score', 'note', 'cover', 'tags', 'hide', 'ord'];
const cut = (s, n) => [...String(s).replace(/[\u0000-\u0008\u000b-\u001f\u007f]+/g, '')].slice(0, n).join('');
const line = (s, n) => cut(String(s).replace(/\s+/g, ' ').trim(), n);
const int = (x, lo, hi) => { const n = Math.round(Number(x)); return Number.isFinite(n) && x !== '' && x != null ? Math.min(hi, Math.max(lo, n)) : null; };
const DAY = /^\d{4}(-\d{2}(-\d{2})?)?$/, UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** 存進去之前整理一次：長度與範圍和伺服器一致，不會這台看得到、別台變成空的 */
function clean(what, k, x) {
  if (x == null) return null;
  if (k.startsWith('x.')) return x;
  if (k.startsWith('f.')) return typeof x === 'string' ? cut(x.trim(), 1000) : Array.isArray(x) ? x.slice(0, 24) : x;
  if (what === 'list') return k === 'title' ? line(x, 40) : k === 'note' ? cut(String(x).trim(), 300) : k === 'fields' ? x.slice(0, 30) : x;
  switch (k) {
    case 'title': return line(x, 120); case 'series': return line(x, 80); case 'sub': case 'topic': return line(x, 40);
    case 'alt': return [...new Set([].concat(x).map((s) => line(s, 80)).filter(Boolean))].slice(0, 16);
    case 'tags': return [...new Set([].concat(x).map((s) => line(s, 20)).filter(Boolean))].slice(0, 16);
    case 'note': return cut(String(x).trim(), 1000); case 'state': return isState(x) ? x : null;
    case 'year': return x >= 1800 && x <= 2200 ? int(x, 1800, 2200) : null; case 'times': return int(x, 0, 99999); case 'score': return int(x, 0, 100);
    case 'since': case 'last': return DAY.test(x) ? x : null; case 'cover': return UUID.test(x) ? x : null;
    case 'vers': return x.slice(0, 24).map((v) => ({ ...v, name: line(v.name || '', 60) }));
    case 'progress': return x.n || x.of ? { n: int(x.n, 0, 99999) || 0, of: int(x.of, 0, 99999) || 0, unit: line(x.unit || '', 6) } : null;
    default: return x;
  }
}

// ---------- 這台裝置上的資料庫 ----------
let opening = null;
const openDB = () => (opening ||= new Promise((ok, no) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => { for (const s of ['lists', 'items']) r.result.createObjectStore(s, { keyPath: 'id' }); for (const s of ['img', 'kv']) r.result.createObjectStore(s); };
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opening = null; }; ok(r.result); };
  r.onerror = () => { opening = null; no(r.error); }; r.onblocked = () => no(new Error('blocked'));
}));
async function tx(stores, mode, fn) {
  const db = await openDB();
  return new Promise((ok, no) => { const t = db.transaction(stores, mode); let out; t.oncomplete = () => ok(out); t.onerror = t.onabort = () => no(t.error || new Error('存不進去')); out = fn(t); });
}
const got = (q) => new Promise((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });

const rows = { lists: new Map(), items: new Map() }, inside = new Map();   // inside：坑單編號 → 裡面的作品編號
const kv = { rev: 0, skew: 0, pid: '' }, subs = new Set(), shape = new WeakMap();
let who = '', booted = null, memoryOnly = false, status = 'local', began = 0;
const chan = typeof BroadcastChannel === 'function' ? new BroadcastChannel(DB) : null, now = () => Date.now() + kv.skew;
const kvKey = (k, u = who) => u + '|' + k;

function place(store, row, id = row?.id) {   // 記憶體裡的那一份跟著改
  const old = rows[store].get(id);
  if (store === 'items' && old && old.list !== row?.list) inside.get(old.list)?.delete(id);
  if (!row) { rows[store].delete(id); if (store === 'items' && old) inside.get(old.list)?.delete(id); return old?.list; }
  rows[store].set(id, row);
  if (store === 'items') { let s = inside.get(row.list); if (!s) inside.set(row.list, s = new Set()); s.add(id); }
  return store === 'items' ? row.list : id;
}
/** 讀出來、改、寫回去，全部在同一個交易。jobs＝[[store, id, (目前那一列或 null) → 新的一列 / null（刪掉）/ undefined（不動）]…] */
async function mutate(jobs, { quiet = false } = {}) {
  const done = [];
  const apply = (store, id, old, fn) => { const row = fn(old || null); if (row === undefined || row === old) return undefined; done.push([store, id, row]); return row; };
  if (memoryOnly) for (const [s, id, fn] of jobs) apply(s, id, rows[s].get(id), fn);
  else await tx(['lists', 'items'], 'readwrite', (t) => {
    for (const [s, id, fn] of jobs) { const o = t.objectStore(s), q = o.get(id); q.onsuccess = () => { const r = apply(s, id, q.result, fn); if (r) o.put(r); else if (r === null) o.delete(id); }; }
  }).catch((e) => { done.length = 0; throw Object.assign(new Error(e?.name === 'QuotaExceededError' ? '這台裝置的空間滿了，存不進去。先清出一些空間。' : '沒有存進這台裝置，再試一次。'), { code: 'LOCAL' }); });
  const hit = new Set(); for (const [s, id, row] of done) { const x = place(s, row, id); if (x) hit.add(x); if (row?.list) hit.add(row.list); }
  if (done.length) { chan?.postMessage({ who, ids: done.map(([s, id]) => [s, id]).slice(0, 4000), hit: [...hit] }); if (!quiet) tell(hit); }
  return done;
}
const tell = (hit) => { for (const fn of [...subs]) { try { fn(hit || new Set()); } catch (e) { console.warn('[den]', e); } } };
/** 名片開了「跟著坑單更新」：作品一改，「最近在看」就跟著換（沒開就什麼都不做） */
let nowT = 0; subs.add(() => { clearTimeout(nowT); nowT = setTimeout(() => import('../social/net.mjs').then(({ prefs }) => prefs.peek('cardnow')?.auto && import('../profile/now.mjs').then((m) => m.syncNow())).catch(() => {}), 1200); });
if (chan) chan.onmessage = async (e) => {   // 別的視窗改了：把那幾列重新讀一次
  const m = e.data; if (!booted || memoryOnly || m?.who !== who) return;
  try {
    const list = await tx(['lists', 'items'], 'readonly', (t) => Promise.all(m.ids.map(([s, id]) => got(t.objectStore(s).get(id)).then((r) => [s, id, r]))));
    for (const [s, id, r] of await list) place(s, r && (r.who === who) ? r : null, id); tell(new Set(m.hit));
  } catch { /* 下次開的時候會讀到 */ }
};

async function boot() {
  who = uid(); status = who ? 'busy' : 'local';
  const load = loadWorks().catch((e) => console.warn('[den] 作品對照表', e));
  try {
    const [ls, is, saved] = await (await tx(['lists', 'items', 'kv'], 'readonly', (t) => Promise.all([got(t.objectStore('lists').getAll()), got(t.objectStore('items').getAll()), got(t.objectStore('kv').get(kvKey('sync')))])));
    for (const r of ls) if (r.who === who) place('lists', r); for (const r of is) if (r.who === who) place('items', r);
    Object.assign(kv, saved || {});
    if (who) await adopt(ls.filter((r) => r.who === ''), is.filter((r) => r.who === ''));
  } catch (e) { console.warn('[den] 這個瀏覽器不能存在裝置上，只留到關掉為止', e); memoryOnly = true; }
  await load;
  if (who) { began = Date.now(); if (api.fresh) setTimeout(() => tell(new Set()), 8100); listen(); sync().catch(() => {}); } else await tidy().catch((e) => console.warn('[den]', e));
  return true;
}
/** 沒登入時寫的，第一次登入就算這個帳號的 */
async function adopt(ls, is) {
  if (!ls.length && !is.length) return;
  const mine = (r) => (r && r.who === '' ? { ...resend(r), who } : undefined);
  await mutate([...ls.map((r) => ['lists', r.id, mine]), ...is.map((r) => ['items', r.id, mine])], { quiet: true });
}

// ---------- 給畫面用的樣子 ----------
const view = (row, make) => { let v = shape.get(row); if (!v) shape.set(row, v = make(row)); return v; };
const lastOf = (row) => { let n = row.born || 0; for (const k in row.t) if (k !== 'ord' && k !== 'view' && row.t[k] > n) n = row.t[k]; return n; };
export function asItem(r) {
  const o = { alt: [], tags: [], vers: [], f: {}, x: {} };
  for (const [k, x] of Object.entries(r.v)) if (k.startsWith('f.')) o.f[k.slice(2)] = x; else if (k.startsWith('x.')) o.x[k.slice(2)] = x; else if (k !== 'gone') o[k] = x;
  return Object.assign(o, { id: r.id, list: r.list, key: r.key || '', title: r.v.title || '沒有名字', state: r.v.state || 'wait', cat: r.v.cat || '', born: r.born || 0, at: r.at || lastOf(r) });
}
const asList = (r) => ({ kind: r.kind, title: kindOf(r.kind).name, main: false, note: '', cover: {}, fields: [], priv: [], view: {}, rate: 'five', ...Object.fromEntries(Object.entries(r.v).filter(([k]) => k !== 'gone')), id: r.id, see: r.see || 'me', see_ids: r.see_ids || [], reveal: r.reveal || [], code: r.code || '', hidden: r.hidden || '', born: r.born || 0, edited: lastOf(r), mine: true });
/** 併進別份的坑單（x.into）：還開著的那一頁、別台剛加的都還拿著舊的編號，一律當成併進去的那一份 */
const real = (id) => { for (let n = 0, r; n < 9 && (r = rows.lists.get(id)) && r.v['x.into'] && isGone(r); n++) id = r.v['x.into']; return id; };
const liveList = (id) => { const r = rows.lists.get(real(id)); return r && !isGone(r) ? r : null; };
const idsIn = function* (list) { if (list) { const l = liveList(list); if (l) yield* inside.get(l.id) || []; } else for (const [id, s] of inside) { const l = liveList(id); if (l && isKind(l.kind)) yield* s; } };
const listOut = (r) => { const base = view(r, asList); let n = 0, at = base.edited; for (const id of inside.get(r.id) || []) { const i = rows.items.get(id); if (i && !isGone(i)) { n++; const a = view(i, asItem).at; if (a > at) at = a; } } return { ...base, n, at }; };

const collator = new Intl.Collator('zh-Hant', { numeric: true, sensitivity: 'base' });
const rank = { want: 3, doing: 0, hold: 1, again: 0, in: 2, done: 4, fade: 5, heard: 6, unsure: 7, drop: 8, out: 8, wait: -1 };
export const SORTS = { at: (a, b) => b.at - a.at || b.born - a.born, born: (a, b) => b.born - a.born || (a.ord ?? 0) - (b.ord ?? 0), title: (a, b) => collator.compare(a.title, b.title), score: (a, b) => (b.score ?? -1) - (a.score ?? -1) || b.at - a.at,
  year: (a, b) => (b.year || 0) - (a.year || 0) || collator.compare(a.title, b.title), since: (a, b) => String(b.since || '').localeCompare(String(a.since || '')) || b.at - a.at, state: (a, b) => (rank[a.state] ?? 9) - (rank[b.state] ?? 9) || b.at - a.at };
/** 篩選與排序：自己的、別人的都用這一支 */
export function sift(list, o = {}) {
  const st = o.state && (Array.isArray(o.state) ? o.state : GROUPS[o.state] || [o.state]), q = o.q ? norm(o.q) || o.q.toLowerCase() : '';
  const out = list.filter((i) => (!st || st.includes(i.state)) && (!o.cat || i.cat === o.cat) && (!o.year || i.year === o.year || (o.year === 'none' && !i.year)) && (!o.tag || i.tags.includes(o.tag)) && (!o.score || (i.score ?? -1) >= o.score)
    && (!q || [i.title, ...i.alt, i.series, i.topic, ...i.tags].some((s) => s && norm(s).includes(q))));
  return out.sort(typeof o.sort === 'function' ? o.sort : SORTS[o.sort] || SORTS.born);
}
/** 統計。給一串作品就能算，別人的也可以 */
export function count(list, kind = 'anime') {
  const s = { n: 0, wait: 0, states: {}, cats: {}, years: {}, scores: Array(10).fill(0), rated: 0, avg: 0, finish: 0, months: {} }, T = trio(kind).map((g) => new Set(g)); s.three = [0, 0, 0];
  let sum = 0, started = 0;
  for (const i of list) {
    if (i.state === 'wait') { s.wait++; continue; }
    s.n++; s.states[i.state] = (s.states[i.state] || 0) + 1; if (i.cat) s.cats[i.cat] = (s.cats[i.cat] || 0) + 1;
    T.forEach((g, k) => { if (g.has(i.state)) s.three[k]++; });
    if (['done', 'again', 'doing', 'hold', 'drop'].includes(i.state)) started++;
    if (i.year) s.years[i.year] = (s.years[i.year] || 0) + 1;
    const d = i.last || i.since; if (d) s.months[d.slice(0, 4)] = (s.months[d.slice(0, 4)] || 0) + 1;
    if (i.score != null) { s.rated++; sum += i.score; s.scores[Math.min(9, Math.max(0, Math.ceil(i.score / 10) - 1))]++; }
  }
  s.avg = s.rated ? sum / s.rated : 0; s.finish = started ? ((s.states.done || 0) + (s.states.again || 0)) / started : 0; s.started = started;
  return s;
}

// ---------- 改 ----------
const fresh = (id, extra) => ({ id, who, v: {}, t: {}, d: {}, born: now(), ...extra });
async function putList(p) {
  const id = p.id ? real(p.id) : uuid(), patch = {}; for (const k of LISTED) if (k in p) patch[k] = clean('list', k, p[k]);
  for (const k in p) if (k.startsWith('x.')) patch[k] = p[k];
  if (!p.id && !/^[a-z]{2,16}$/.test(p.kind || '')) throw new Error('沒有這種坑單');
  await mutate([['lists', id, (old) => (old || !p.id ? edit(old || fresh(id, { kind: p.kind }), patch, now()) : undefined)]]); later(); return api.list(id);
}
async function put(x) {
  const many = Array.isArray(x), at = now(), jobs = [], ids = [];
  for (const [nth, p] of (many ? x : [x]).entries()) {
    const id = p.id && rows.items.has(p.id) ? p.id : p.id || uuid(), patch = {}; ids.push(id);
    for (const k of ITEMED) if (k in p) patch[k] = clean('item', k, p[k]);
    for (const [k, val] of Object.entries(p.f || {})) patch['f.' + k] = clean('item', 'f.' + k, val);
    for (const k in p) if (/^[fx]\../.test(k)) patch[k] = clean('item', k, p[k]);
    if (p.list) patch.list = real(p.list);
    jobs.push(['items', id, (old) => {
      if (!old && (!p.list || !patch.title)) return undefined;
      let r = edit(old || { ...fresh(id, { list: '' }), born: p.born || at - nth }, patch, now());   // 一次放很多筆：第一筆排最上面
      if (r !== old && (patch.title || 'cat' in patch || !r.key)) r = { ...r, key: isKind((rows.lists.get(r.list) || {}).kind || 'anime') ? keyOf({ title: r.v.title, cat: r.v.cat || '' }) : '', kt: r.t.title };   // 小窩、OC、虛擬收藏不是作品：沒有比對鍵，就不會出現在和朋友的對照裡
      if (r !== old) r.no = undefined; return r;
    }]);
  }
  await mutate(jobs); later(); const out = ids.map((id) => api.item(id)); return many ? out : out[0];
}
async function drop(x) {
  const ids = new Set([].concat(x)), old = [...ids].map((id) => rows.items.get(id)).filter(Boolean);
  await mutate(old.map((r) => ['items', r.id, (c) => (c ? edit(c, { gone: true }, now()) : undefined)])); later(3000);
  return () => back([], old);
}
async function dropList(which) {
  const id = real(which), l = rows.lists.get(id); if (!l) return async () => {};
  const kids = [...inside.get(id) || []].map((i) => rows.items.get(i)).filter(Boolean);
  await mutate([['lists', id, (c) => (c ? edit(c, { gone: true, 'x.into': null }, now()) : undefined)]]); later(3000);
  return () => back([l], kids);
}
/** 復原：這台可能已經把那一列清掉了，所以拿刪掉之前的樣子整列放回去 */
async function back(ls, is) {
  const put1 = (r) => () => edit({ ...resend(r), v: { ...r.v, gone: true } }, { gone: false }, now());
  await mutate([...ls.map((r) => ['lists', r.id, put1(r)]), ...is.map((r) => ['items', r.id, ls.length ? (c) => c || resend(r) : put1(r)])]); later();
}
async function importItems(to, data, { ask = true, onpart } = {}) {
  const list = real(to), bill = rows.lists.get(list)?.kind === 'goods' ? (o) => '|' + billOf(o) : () => '', have = new Set(api.items(list).map((i) => i.key + '|' + norm(i.title) + bill(i))), add = [], from = now(); let skip = 0;
  for (const r of data) {
    const title = line(r.title || '', 120); if (!title) continue;
    const k = keyOf({ title, cat: r.cat || '' }) + '|' + norm(title) + bill(r); if (have.has(k)) { skip++; continue; } have.add(k);
    const { id: _, list: __, key: ___, ...rest } = r; add.push({ born: from - add.length, ...rest, title, list, state: ask ? 'wait' : isState(r.state) ? r.state : 'wait' });   // 幾百部分批存，順序還是照原來那一份
  }
  const out = []; for (let i = 0; i < add.length; i += 500) { out.push(...await put(add.slice(i, i + 500))); onpart?.(Math.min(1, (i + 500) / add.length)); }
  return { added: out, skipped: skip };
}

// ---------- 和伺服器對 ----------
const rpc = (n, a) => (L() ? L().rpc(n, a || {}) : Promise.reject(Object.assign(new Error('offline'), { code: 'NET' })));
let timer = 0, running = null, again = false, ear = null, fails = 0, online = 0;
const later = (ms = 1200) => { if (!who) return; clearTimeout(timer); timer = setTimeout(() => sync().catch(() => {}), ms); };
function listen() {
  if (ear) return;
  ear = L()?.listen?.((topic, net) => { if (topic === 'den' && !net) later(200); if (topic === 'sync') later(600); }) || true;
  addEventListener('online', () => { fails = 0; online = Date.now(); later(300); }); document.addEventListener('visibilitychange', () => { if (!document.hidden) later(500); else if (dirty()) sync().catch(() => {}); });
}
const dirty = () => { for (const s of ['lists', 'items']) for (const r of rows[s].values()) if (!r.no && waits(r)) return true; return false; };
const saveKv = () => (memoryOnly ? null : tx(['kv'], 'readwrite', (t) => { t.objectStore('kv').put({ ...kv }, kvKey('sync')); }).catch(() => {}));
const setStatus = (s) => { if (status !== s) { status = s; tell(new Set()); } };
/** 對一次。同時只跑一個；別的視窗在跑就讓它跑 */
function sync() {
  if (!who) return Promise.resolve(false);
  if (running) { again = true; return running; }
  const go = async () => {
    try {
      const gate = await L().ready(); if (gate.state === 'offline') throw Object.assign(new Error('offline'), { code: 'NET' });
      if (gate.state !== 'ok') { setStatus('local'); return false; }
      if (uid() !== who) return false;
      setStatus(status === 'ok' ? 'ok' : 'busy'); if (kv.pid && kv.pid !== gate.me.id) { kv.rev = 0; } kv.pid = gate.me.id;
      await pull(); await uploads(); await push(); if (await tidy()) await push(); fails = 0; setStatus('ok'); return true;
    } catch (e) {
      const off = e?.code === 'NET'; setStatus(e?.code === 'MISSING' || e?.code === 'AUTH' || e?.code === 'LINK_AUTH' ? 'local' : 'offline');
      if (!off && e?.code !== 'MISSING') console.warn('[den] 同步', e?.code || '', e?.message || e);
      if (off && Date.now() - online < 8000) later(4100);   // 剛恢復連線：ready() 會把「連不上」記住 4 秒，這次可能還是舊答案，不算一次失敗
      else if (e?.code !== 'MISSING' && ++fails < 8) later(Math.min(120000, 2300 * 2 ** fails)); return false;
    }
  };
  const one = navigator.locks ? () => navigator.locks.request('warmth-den-sync', { ifAvailable: true }, (lock) => (lock ? go() : (later(4000), false))) : go;
  running = one().finally(() => { running = null; if (again) { again = false; later(300); } }); return running;
}
const mark = (r) => ({ ...r, who });
async function pull() {
  let since = kv.rev, full = since <= 0, seen = full ? new Set() : null;
  for (let n = 0; n < 200; n++) {
    const r = await rpc('den_pull', { p_since: since, p_full: full && since > 0 }); kv.skew = Math.abs(r.now - Date.now()) > 1500 ? r.now - Date.now() : 0;
    if (r.reset) {
      if (r.rev < since) { kv.rev = 0; await mutate([...rows.lists.keys()].map((id) => ['lists', id, (c) => c && resend(c)]).concat([...rows.items.keys()].map((id) => ['items', id, (c) => c && resend(c)])), { quiet: true }); }   // 伺服器那一份不見了：這台的才是真的
      since = 0; full = true; seen = new Set(); if (r.rev === 0) { kv.rev = 0; break; } continue;
    }
    const jobs = []; seen && [...r.lists, ...r.items].forEach((x) => seen.add(x.id));
    for (const [s, list] of [['lists', r.lists], ['items', r.items]]) for (const x of list) jobs.push([s, x.id, (c) => {
      const next = take(c && c.who === who ? c : null, mark(x)); return x.dead && !waits(next) && !next.v['x.into'] ? null : next;
    }]);
    await mutate(jobs); since = r.rev;
    if (!r.more) {
      if (seen) {   // 從頭對了一次：伺服器沒有、這台也沒有在等送出的，就是在別台刪掉了
        const gone = [], busy = new Set(); for (const r of rows.items.values()) if (waits(r)) busy.add(r.list);   // 裡面還有沒送出去的：那一份坑單也要留著，不然東西沒有地方放
        for (const s of ['lists', 'items']) for (const [id, x] of rows[s]) if (x.rev && !seen.has(id) && !(x.v['x.into'] && isGone(x))) gone.push([s, id, (c) => c && (waits(c) || (s === 'lists' && busy.has(id)) ? resend(c) : null)]);
        await mutate(gone);
      }
      break;
    }
  }
  if (kv.rev !== since) { kv.rev = since; } await saveKv();
}
async function push() {
  for (let round = 0; round < 60; round++) {
    const ls = [...rows.lists.values()].filter((r) => waits(r) && !r.no).slice(0, 100), is = []; let size = JSON.stringify(ls.map(pack)).length;
    for (const r of rows.items.values()) { if (!waits(r) || r.no || !r.list) continue; const n = JSON.stringify(pack(r)).length; if (is.length >= 600 || size + n > 420000) break; size += n; is.push(r); }
    if (!ls.length && !is.length) return;
    const A = ls.map(pack), B = is.map(pack), r = await rpc('den_push', { p_lists: A, p_items: B }), no = new Set(r.no || []);
    const after = (sent) => (c) => { if (!c) return undefined; if (no.has(sent.id)) return { ...c, no: 1 }; const x = settle(c, sent); if (!x.rev) x.rev = r.rev; return spent(x) ? null : x; };
    await mutate([...A.map((x) => ['lists', x.id, after(x)]), ...B.map((x) => ['items', x.id, after(x)])], { quiet: true });
    const fix = []; for (const s of ['lists', 'items']) for (const x of r.fix?.[s] || []) fix.push([s, x.id, (c) => take(c && c.who === who ? c : null, mark(x))]);
    if (fix.length) await mutate(fix);
    if (r.base === kv.rev) { kv.rev = r.rev; await saveKv(); } else await pull();
  }
}
/** 刪掉也送出去了：這台不用再留。併進別份的要留著，才知道併到哪裡 */
const spent = (r) => isGone(r) && !waits(r) && !r.v['x.into'];
/** 兩份合起來時哪兩筆是同一個：坑單看作品，推角看名字和作品，小窩看是哪一塊。周邊、收藏、OC 每一筆都是獨立的，只有從舊小窩搬了兩次的才算同一個 */
const src = (r) => r.v['x.src'] || '', TWIN = { oshi: (r) => [norm(r.v.title || ''), norm(String(r.v['f.work'] || '')), r.v['x.k'] || ''].join('|'), nest: (r) => r.v['x.t'] || '', goods: src, vault: src, oc: src, ocpast: src };
/** 要合的：[留下的, 併進去的]。全新的裝置、還沒登入時先自動建了一份，帳號裡本來就有一份。留已經給別人看的，再來是比較早的；自己按「新增坑單」多開的不動 */
function doubles() {
  const by = new Map(), open = (r) => ((r.see && r.see !== 'me') || r.code ? 1 : 0), out = [];
  for (const r of rows.lists.values()) if (!isGone(r) && (r.kind !== 'anime' || r.v.main)) by.set(r.kind, [...(by.get(r.kind) || []), r]);
  for (const l of by.values()) { l.sort((a, b) => open(b) - open(a) || a.born - b.born || (a.id < b.id ? -1 : 1)); const [k] = l; for (const r of l.slice(1)) if (r.kind === 'anime' || (r.v['x.home'] && (k.v['x.home'] || k.born <= r.born))) out.push([k, r]); }
  for (const [id, set] of inside) { const r = rows.lists.get(id), to = r && isGone(r) && r.v['x.into'] && liveList(id); if (to && [...set].some((i) => { const x = rows.items.get(i); return x && !isGone(x); })) out.push([to, r]); }   // 別台併掉之後，這台才把東西送進舊的那一份
  return out;
}
/** 同一種多出來的合成一份；已經刪掉的坑單，裡面的也清掉。有合就回傳 true（要再送一次） */
async function tidy() {
  for (const r of [...rows.lists.values()]) { const b = isGone(r) && r.v['x.into'] && rows.lists.get(r.v['x.into']); if (b && isGone(b) && b.v['x.into'] === r.id && r.id < b.id) await mutate([['lists', r.id, (c) => c && edit(c, { gone: null, 'x.into': null }, now())]]); }   // 兩台同時合、各留了一份：留編號小的
  let todo = doubles(); if (todo.length && who) { await pull(); todo = doubles(); }   // 合之前再拿一次，兩台才會留同一份
  for (const [keep, extra] of todo) {
    const live = (id) => [...inside.get(id) || []].map((i) => rows.items.get(i)).filter((r) => r && !isGone(r)), j = join(live(keep.id), live(extra.id), TWIN[keep.kind]), t = now(), over = isGone(extra);
    await mutate([...j.move.map((r) => ['items', r.id, (c) => c && edit(c, { list: keep.id }, t)]), ...j.fill.map(([r, p]) => ['items', r.id, (c) => c && edit(c, p, t)]), ...j.drop.map((r) => ['items', r.id, (c) => c && edit(c, { gone: true }, t)]),
      ...(over ? [] : [['lists', keep.id, (c) => c && edit(c, { ...joinList(c, extra), 'x.into': null }, t)], ['lists', extra.id, (c) => c && edit(c, { gone: true, 'x.into': keep.id }, t)]])]);
    if (j.as.size) await mutate([...rows.items.values()].filter((r) => !isGone(r) && Object.keys(relink(r, j.as)).length).map((r) => ['items', r.id, (c) => c && edit(c, relink(c, j.as), t)]));   // 周邊記的是哪一位推角、痛包裡放的是哪一個…
  }
  const clear = []; for (const r of rows.lists.values()) if (spent(r)) clear.push(['lists', r.id, (c) => (c && spent(c) ? null : undefined)]);
  for (const [id, set] of inside) { const l = rows.lists.get(id); if (!l || spent(l)) for (const i of set) { const r = rows.items.get(i); if (r && !waits(r)) clear.push(['items', i, (c) => (c && !waits(c) ? null : undefined)]); } }
  if (clear.length) await mutate(clear, { quiet: true }); return todo.length > 0;
}
/** 第一次對完了沒。全新的裝置先等帳號的資料下來，再決定要不要建一份；連不上就先建，之後會合起來 */
async function settled() {
  if (status !== 'busy') return;
  const run = async () => { for (let n = 0; n < 3 && status === 'busy'; n++) { await (running || sync()); if (status === 'busy' && navigator.locks) await navigator.locks.request('warmth-den-sync', () => {}); } };   // 別的視窗在對：等它對完，自己再對一次
  await Promise.race([run(), new Promise((r) => { setTimeout(r, kv.rev ? 2500 : 8000); })]);
}
const making = {};
/** 自動會有一份的那幾種。x.home＝自動建的，不是自己按「新增坑單」開的 */
const one = (kind, make = {}) => (making[kind] ||= (async () => { await api.ready(); const has = () => (kind === 'anime' ? api.main() : api.lists({ kind })[0]); if (!has()) await settled(); return has() || putList({ ...make, kind, 'x.home': 1 }); })().finally(() => { delete making[kind]; }));

// ---------- 圖片 ----------
const shown = new Map(), media = () => import('../social/media.mjs');
const imgStore = (mode, fn) => tx(['img'], mode, (t) => fn(t.objectStore('img')));
/** 放一張圖（data URL，先縮好）。連得上就傳上去；連不上先留在這台，下次同步再補傳 */
async function saveImage(data) {
  if (who && (await L().ready()).state === 'ok') { try { return await (await media()).putMedia(data); } catch (e) { if (e?.code !== 'NET' && e?.code !== 'MISSING') throw e; } }
  const id = uuid(); await imgStore('readwrite', (o) => { o.put({ data, who, at: Date.now() }, id); }); shown.set(id, Promise.resolve(data)); return id;
}
function imageURL(id) {
  if (!id) return Promise.reject(new Error('沒有圖片'));
  if (!shown.has(id)) {
    const p = (async () => { const x = memoryOnly ? null : await imgStore('readonly', (o) => got(o.get(id))).then((q) => q).catch(() => null); return x?.data || (await media()).mediaURL(id); })();
    shown.set(id, p); p.catch(() => shown.delete(id)); if (shown.size > 300) shown.delete(shown.keys().next().value);
  }
  return shown.get(id);
}
async function uploads() {
  if (memoryOnly) return;
  const [keys, vals] = await (await tx(['img'], 'readonly', (t) => Promise.all([got(t.objectStore('img').getAllKeys()), got(t.objectStore('img').getAll())])));
  for (const [n, id] of keys.entries()) {
    if (vals[n].who && vals[n].who !== who) continue;
    const used = []; for (const s of ['lists', 'items']) for (const r of rows[s].values()) if (!isGone(r) && JSON.stringify(r.v).includes(id)) used.push([s, r.id]);   // 刪掉的不算：改了它的圖，等於把它救回來
    if (used.length) { const { putMedia } = await media(), as = new Map([[id, await putMedia(vals[n].data)]]); await mutate(used.map(([s, r]) => [s, r, (c) => c && edit(c, relink(c, as), now())])); }
    else if (Date.now() - (vals[n].at || 0) < 864e5) continue;   // 還沒按儲存，或剛刪掉可能會復原
    await imgStore('readwrite', (o) => { o.delete(id); }); shown.delete(id);
  }
}
// ---------- 別人的 ----------
/** 伺服器給的一份 → 和自己的一樣的樣子，多了 owner、mine:false、by（code＝拿分享碼進來的） */
const foreign = (r) => ({ id: r.id, kind: isKind(r.kind) ? r.kind : 'custom', raw: r.kind, title: r.title || kindOf(r.kind).name, note: r.note || '', cover: r.cover || {}, main: r.main, fields: r.fields || [], priv: [], view: {}, rate: r.rate || 'five', reveal: r.reveal || [], at: Date.parse(r.at) || 0, n: r.n, sum: r, peek: r.peek || [], owner: r.owner || null, by: r.by, pub: r.pub, mine: false });
async function open({ id, code }) {
  if (id && liveList(id)) return { list: api.list(id), items: api.items(id) };
  let after = 0, first = null; const items = [];
  for (let n = 0; n < 80; n++) {
    const r = await rpc('den_open', { p_id: id || null, p_code: code || null, p_after: after }); if (r.none) return null;
    first ||= r; items.push(...r.items); after += r.items.length; if (!r.more || !r.items.length) break;
  }
  if (first.owner?.mine && liveList(first.id)) return { list: api.list(first.id), items: api.items(first.id) };
  return { list: { ...foreign(first), code: code || '' }, items: items.map((x) => asItem({ ...x, list: first.id })) };
}
async function share(of, { see, ids, reveal, code } = {}) {
  const list = real(of);
  if (!who) throw Object.assign(new Error('先登入 WARMTH 帳號，才能給別人看。'), { code: 'LOCAL' });
  const row = rows.lists.get(list); if (row && (waits(row) || !row.rev)) await sync();
  const r = await rpc('den_share', { p_list: list, p_see: see ?? null, p_ids: ids ?? null, p_reveal: reveal ?? null, p_code: code ?? null });
  await mutate([['lists', list, (c) => take(c, mark(r.list))]]); if (r.base === kv.rev) { kv.rev = r.rev; await saveKv(); } return api.list(list);
}

const api = {
  ready: () => (booted ||= boot()),
  get state() { return status; }, get signedIn() { return !!who; },
  lists({ kind } = {}) { const out = []; for (const r of rows.lists.values()) if (!isGone(r) && (kind ? r.kind === kind : isKind(r.kind))) out.push(listOut(r)); return out.sort((a, b) => (b.main ? 1 : 0) - (a.main ? 1 : 0) || (a.ord ?? 1e15) - (b.ord ?? 1e15) || a.born - b.born); },
  list(id) { const r = liveList(id); return r ? listOut(r) : null; },
  main() { return api.lists().find((l) => l.main) || null; },
  needMain: () => one('anime', { title: '我的二次元坑單', main: true }), one,
  get waiting() { return dirty(); },
  /** 全新的裝置，帳號的資料還在路上：畫面先等一下，不要說「還沒有」 */
  get fresh() { return status === 'busy' && !kv.rev && !rows.lists.size && Date.now() - began < 8000; },
  item(id) { const r = rows.items.get(id); return r && !isGone(r) ? view(r, asItem) : null; },
  items(list, filter) { const out = []; for (const id of idsIn(list)) { const r = rows.items.get(id); if (r && !isGone(r)) out.push(view(r, asItem)); } return sift(out, filter); },
  twins(it) { const k = baseKey(it.key); return k ? api.items(null).filter((x) => x.id !== it.id && baseKey(x.key) === k) : []; },
  works(q) { const m = new Map(); for (const i of api.items(null, { q })) { const k = baseKey(i.key) || i.id; if (!m.has(k)) m.set(k, { key: k, title: i.title, items: [] }); m.get(k).items.push(i); } return [...m.values()]; },
  stats(list) { return count(api.items(list), list ? liveList(list)?.kind : 'anime'); },
  /** 把剛放進去的整批拿掉：給「復原」用 */
  undoOf: (ids) => async () => { await drop(ids); },
  put, putList, drop, dropList, importItems, open, share, saveImage, imageURL,
  sync: () => { clearTimeout(timer); return sync(); },
  of: (user) => rpc('den_of', { p_user: user }).then((r) => r.lists.map(foreign)),
  same: (user) => rpc('den_same', { p_user: user }),
  report: (id, reason, note, code) => rpc('den_report', { p_id: id, p_reason: reason, p_note: note || '', p_code: code || null }),
  on(fn) { subs.add(fn); return () => subs.delete(fn); }
};
export const den = api;
