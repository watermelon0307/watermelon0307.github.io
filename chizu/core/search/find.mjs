// 用一句想得起來的話找東西。先聽懂條件（sense.mjs），再全文搜尋，然後一件一件對照條件（facts.mjs）。
// 條件是參考、不是門檻：全部符合的排前面，差一點的也列出來並說差在哪，免得記錯一件小事就找不到。
//
//   find('之前那個紫色特效的角色模型', { off:[], limit, kinds, forAI, filter })
//     → { sense:{ words, chips, order }, best:[item], near:[item], fixed, relaxed }
//        item = { id, object, score, hits, by, full, miss:['不是 3D 模型'] }；fixed 是替打錯的字換成了什麼；relaxed：'words' 沒有寫到那些字、'chips' 沒有完全符合的
import { store } from '../store.mjs';
import { fold } from '../../text/hans.mjs';
import { askIndex, findable } from '../search.mjs';
import { sense } from './sense.mjs';
import { differs, factsOf, meets } from './facts.mjs';

const COST = { kind: 0, state: 0, time: 1, has: 2, color: 3, who: 4 }, WEIGHT = { kind: 1, who: 1, has: 0.8, state: 0.8, color: 0.7, time: 0.5 }, DAY = 86400000;
const weigh = (list) => list.reduce((a, c) => a + WEIGHT[c.type], 0);
// 顏色和人名也留在要找的字裡；拿掉它們之後還剩下什麼，剩空的就只是在講條件
const restOf = (s) => s.chips.filter((c) => c.type === 'color' || c.type === 'who').reduce((w, c) => w.replace(c.word.replace(/的$/, ''), ' '), s.words).trim();
export const peopleNames = () => store.all('person').flatMap((p) => [p.title, p.nick]).filter((n) => typeof n === 'string' && n.trim().length > 1);
export const understand = (text, off = []) => sense(text, { people: peopleNames(), off });
const fresh = (o) => Math.max(0, 1 - (Date.now() - Date.parse(o.updatedAt)) / (90 * DAY)) * 0.05;
const dateFor = (o) => o.takenAt || o.startAt || o.date || o.createdAt || '';

export async function find(text, { off = [], kinds: only, limit = 40, forAI = false, filter } = {}) {
  const s = understand(text, off), chips = [...s.chips].sort((a, b) => COST[a.type] - COST[b.type]), ok = (o) => findable(o, { forAI }) && (!only || only.includes(o.kind)) && (!filter || filter(o)), out = { sense: s, best: [], near: [], fixed: '', relaxed: '' };
  const rest = restOf(s), head = fold(s.words.split(' ').at(-1) || ''); let items = [];
  if (s.words) { const r = await askIndex('search', [s.words, { kinds: only, limit: chips.length ? 400 : limit * 3 }], { whole: false }), top = r.hits[0]?.score || 1; out.fixed = r.fixed; items = r.hits.map((h) => ({ ...h, object: store.peek(h.id), text: h.score / top })).filter((x) => ok(x.object)); }
  if (chips.length && (!rest || !items.length)) { const had = new Set(items.map((x) => x.id)), more = byChips(chips, ok).filter((o) => !had.has(o.id)); if (rest && more.length) out.relaxed = 'words'; items.push(...more.map((o) => ({ id: o.id, object: o, hits: [], text: 0.5 }))); }
  // 一句話的最後一個詞是主角：「紫色特效的角色模型」要的是角色模型
  for (const x of items) { const f = chips.length ? factsOf(x.object) : null, bad = chips.filter((c) => !meets(f, c, true)), named = head.length > 1 && fold(x.object.title || '').includes(head); x.full = !bad.length; x.miss = bad.map((c) => differs(f, c)); x.score = x.text * 0.6 + (chips.length ? (weigh(chips) - weigh(bad)) / weigh(chips) * 0.5 : 0) + (named ? 0.3 : 0) + fresh(x.object); }
  items.sort((a, b) => b.score - a.score);
  if (s.order) { const d = s.order === 'new' ? -1 : 1; items = [...items.filter((x) => x.text >= 0.35).sort((a, b) => (dateFor(a.object) < dateFor(b.object) ? -d : d)), ...items.filter((x) => x.text < 0.35)]; }
  out.best = items.filter((x) => x.full && (!chips.length || !rest || x.text > 0.12)).slice(0, limit);
  const had = new Set(out.best.map((x) => x.id)); out.near = chips.length ? items.filter((x) => !had.has(x.id) && (x.text > 0.16 || x.miss.length < chips.length)).slice(0, Math.max(8, limit - out.best.length)) : [];
  // 字對不上、可是顏色和種類都對：圖片常常沒有字，列幾張在後面
  if (rest && out.relaxed !== 'words' && chips.some((c) => c.type === 'color' || c.type === 'who') && chips.length > 1) for (const o of byChips(chips, ok, true).slice(0, 8)) if (!had.has(o.id) && !out.near.some((x) => x.id === o.id)) out.near.push({ id: o.id, object: o, hits: [], score: 0.2, text: 0, full: false, miss: [`沒寫到「${rest}」`] });
  if (chips.length && !out.best.length && out.near.length) out.relaxed ||= 'chips';
  return out;
}
// 只有條件、沒有字：從全部裡挑。一件都不符合就放寬成符合最多的
function byChips(chips, ok, strict = false) {
  const all = store.everything().filter(ok), full = all.filter((o) => { const f = factsOf(o); return chips.every((c) => meets(f, c)); }), newest = (a, b) => (dateFor(a) < dateFor(b) ? 1 : -1);
  if (full.length || strict || chips.length < 2) return full.sort(newest).slice(0, 200);
  const scored = all.map((o) => [chips.filter((c) => meets(factsOf(o), c)).length, o]), most = Math.max(0, ...scored.map((x) => x[0]));
  return most ? scored.filter((x) => x[0] === most).map((x) => x[1]).sort(newest).slice(0, 60) : [];
}
