// 坑單整理員手上的候選：從 parse.mjs／formats.mjs 認出來的作品 → 一筆一筆等本人確認 → 真的寫進坑單。純函式，沒有畫面。
//
//   const c = make(item)                        // 一筆候選。c.state 是 null（待確認）：只有本人按了才會變
//   join(list, [make…], have, kind)             // 併進手上這一批，同一部只留一筆；have＝坑單裡已經有的
//   await commit(den, 坑單編號, list, kind)       // → { added, changed, undo }。沒有選狀態的，進坑單還是「待確認」
//
// 一定要成立的事：c.said 只是他寫了什麼（「看過」「沒看過」），任何地方都不能自己把它變成 c.state；
// 能把 said 變成 state 的只有 follow()，而且只有「照原文」那顆按鈕會叫它。
import { norm, keyOf, baseKey, kin, find } from './works.mjs';
import { statesOf, kindOf, billOf } from './kinds.mjs';

let serial = 0;
const CN = '〇一二三四五六七八九十';
/** out：'' 要加進去；'off' 他自己寫沒看過／不想看；'skip' 本人略過；'had' 坑單裡已經有 */
export const make = (it, o = {}) => ({ id: 'c' + ++serial, title: it.title, work: it.work || null, maybe: it.maybe || [], cat: it.cat || it.work?.cat || '', ver: it.ver || (it.season ? '第' + (CN[it.season] || it.season) + '季' : ''), year: it.year || null, score: it.score ?? null, progress: it.progress || null, said: it.said || null, alt: it.alt || [], extra: it.extra || {}, state: null, out: it.said?.off ? 'off' : '', mate: null, mark: '', ...o });

/** 同一部：對照表編號一樣、分類一樣；或名字正規化後一樣，而且其中一邊沒有分類 */
export function same(a, b) {
  const x = baseKey(a.key || keyOf(a)), y = baseKey(b.key || keyOf(b)); if (!x || !y) return false;
  return (x === y || norm(a.title) === norm(b.title)) && (!a.cat || !b.cat || a.cat === b.cat);
}
/** 對一次坑單裡已經有的。本人已經選過狀態或決定合併的不動 */
export function settle(list, have) {
  const by = new Map(); for (const i of have) for (const k of [baseKey(i.key || keyOf(i)), 'n:' + norm(i.title)]) by.has(k) ? by.get(k).push(i) : by.set(k, [i]);
  const alive = new Map(have.map((i) => [i.id, i]));
  for (const c of list) {
    if (c.mate?.chosen) { if (!alive.has(c.mate.id)) { c.mate = null; } continue; }
    const hit = [baseKey(keyOf(c)), 'n:' + norm(c.title)].flatMap((k) => by.get(k) || []).find((i) => same(c, i) && (!c.bill || c.bill === billOf(i)));
    c.mate = hit ? { id: hit.id } : null; if (hit && !c.state && !c.out) c.out = 'had'; if (!hit && c.out === 'had') c.out = '';
  }
  return list;
}
/** 併進手上這一批。回傳真的多出來的那幾筆 */
export function join(list, more, have) {
  const at = new Map(), key = (c) => baseKey(keyOf(c)) + '|' + c.cat + '|' + c.ver + '|' + (c.bill || ''), fresh = []; for (const c of list) at.set(key(c), c);
  for (const c of more) { const old = at.get(key(c)) || (!c.work && c.maybe.length === 1 && /(?:…|⋯|\.\.)\s*$/.test(c.title) && list.find((x) => x.work === c.maybe[0])); if (!old) { at.set(key(c), c); list.push(c); fresh.push(c); continue; } if (c.said && !old.state) { old.said = c.said; old.out = c.out; } for (const k of ['year', 'score', 'progress']) old[k] = c[k] ?? old[k]; if (old.out === 'skip' && !c.mark) old.out = ''; }   // 同一部又說一次：後面說的算，但本人選過狀態的不動
  settle(list, have); return fresh;
}
export const live = (list) => list.filter((c) => !c.out);
/** 這份坑單選得到的狀態才算；聲優坑單沒有「棄坑」 */
export const hintOf = (c, kind) => (c.said?.state && !c.said.off && statesOf(kind).some(([s]) => s === c.said.state) ? c.said.state : null);
/** 本人按了「照原文」：把他寫的變成狀態。只動還沒選的 */
export function follow(list, kind) { const done = []; for (const c of live(list)) { const s = hintOf(c, kind); if (s && !c.state) { c.state = s; done.push(c); } } return done; }
/** 換成別部作品（選錯、同名、其實是漫畫版） */
export function become(c, w) { c.work = w; c.title = w.title; c.cat = w.cat; c.maybe = []; c.year = null; if (c.mate && !c.mate.chosen) c.mate = null; return c; }
/** 改名字：改成對照表認得的就接上，認不得就照打的 */
export function rename(c, title) { const w = find(title, c.cat); c.title = title; c.maybe = []; if (w?.exact && !w.season) { c.work = w.work; c.cat ||= w.work.cat; } else c.work = null; if (c.mate && !c.mate.chosen) c.mate = null; return c; }
export const siblings = (c) => (c.work ? kin(c.work.id) : []);

const uniq = (a, not) => { const seen = new Set([norm(not)]); return a.filter((x) => { const k = norm(x); if (!k || seen.has(k)) return false; seen.add(k); return true; }).slice(0, 8); };
const verOf = (c) => ({ name: c.ver, cat: c.cat || null, state: c.state || 'wait', times: c.state === 'done' ? 1 : 0 });
/** 候選 → 坑單的一筆 */
export function toRow(c, kind = 'anime') {
  const w = c.work, x = c.extra || {}, sameCat = w && (!c.cat || c.cat === w.cat), known = (s) => (statesOf(kind).some(([k]) => k === s) ? s : null);
  const o = { ...x, title: c.title, alt: uniq([...(c.alt || []), w?.ja], c.title), cat: c.cat || w?.cat || '', sub: x.sub || (sameCat ? w?.sub : '') || '', topic: x.topic || w?.topic || '', year: c.year || (sameCat && !c.ver ? w?.year : null) || null, series: x.series || w?.series || null, state: known(c.state) || 'wait', score: c.score ?? null, progress: c.progress || null };
  if (!o.times && ['done', 'again'].includes(o.state) && kindOf(kind).prog) o.times = c.said?.times || 1; else if (o.state === 'wait') delete o.times;
  const vs = [...(Array.isArray(x.vers) ? x.vers : []), ...(c.ver ? [verOf(c)] : [])]; if (vs.length) o.vers = vs; else delete o.vers;
  return o;
}
/** 併進坑單裡已經有的那一筆：狀態照本人選的，名字記成別名，空的才補 */
export function toPatch(c, it, kind = 'anime') {
  const p = {}, r = toRow(c, kind); if (c.state && c.state !== it.state) p.state = r.state;
  const alt = uniq([...it.alt, c.title, ...(c.alt || [])], it.title); if (alt.join('\n') !== it.alt.join('\n')) p.alt = alt;
  if (c.ver && !it.vers.some((v) => norm(v.name) === norm(c.ver))) p.vers = [...it.vers, verOf(c)];
  for (const k of ['score', 'progress', 'year']) if (it[k] == null && c[k] != null) p[k] = c[k]; for (const k of ['note', 'since', 'last']) if (!it[k] && c.extra?.[k]) p[k] = c.extra[k];
  if (p.state && ['done', 'again'].includes(p.state) && !it.times && r.times) p.times = r.times; return p;
}
export async function commit(den, listId, list, kind, onpart) {
  const go = live(list), news = go.filter((c) => !c.mate), olds = go.filter((c) => c.mate), before = [], patch = [];
  for (const c of olds) { const it = den.item(c.mate.id); if (!it) { news.push(c); continue; } const p = toPatch(c, it, kind); if (!Object.keys(p).length) continue; before.push({ id: it.id, ...Object.fromEntries(Object.keys(p).map((k) => [k, it[k] ?? null])) }); patch.push({ id: it.id, ...p }); }
  const r = news.length ? await den.importItems(listId, news.map((c) => toRow(c, kind)), { ask: false, onpart }) : { added: [], skipped: 0 };
  if (patch.length) await den.put(patch);
  return { added: r.added, changed: patch.map((p) => den.item(p.id)).filter(Boolean), skipped: r.skipped, undo: async () => { if (r.added.length) await den.drop(r.added.map((x) => x.id)); if (before.length) await den.put(before); } };
}
