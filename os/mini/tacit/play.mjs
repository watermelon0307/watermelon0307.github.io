// 問答的規則：怎麼出題、誰還沒寫、兩個人答得多像。畫面在 pages.mjs 和 ask.mjs。
//
// round  一回合：data { set 哪一本, mode 'same' 各答各的／'guess' 猜對方／'star' 大家猜一個人, qs 題目原文, ix 第幾題, people, who 主角, day 每天一題的日期 }
// answer 一個人的答案：data { a 自己的答案, g 猜的答案, skip 只看不答 }。伺服器會蓋住，等我也交了才看得到對方的
import { time } from '../../social/kit.mjs';
import { minor } from '../../social/net.mjs';
import { marks } from '../store.mjs';
import { SETS, DAILY, shape, ask, guess } from './sets.mjs';

export const hash = (s) => { let v = 2166136261; for (const c of String(s)) v = Math.imul(v ^ c.codePointAt(0), 16777619) >>> 0; return v; };
const dice = (seed) => { let a = seed >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export const mix = (list, seed) => { const a = [...list], q = dice(seed); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(q() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const idOf = (s) => { const q = [1, 2, 3, 4].map((n) => hash(n + s + n).toString(16).padStart(8, '0')).join(''); return q.slice(0, 8) + '-' + q.slice(8, 12) + '-4' + q.slice(13, 16) + '-a' + q.slice(17, 20) + '-' + q.slice(20, 32); };

// ---------- 題目 ----------
const text = (x) => shape(x).q;
/** 這一本在這個聊天室能不能用（戀人那本只給兩個人，也不給未成年的） */
export const fits = (app, s) => (s.love ? app.room.direct && !minor() : true);
/** 這種玩法用得到哪幾題：大家一起答的時候，問「某一個人」的題目不適用 */
export const usable = (s, mode) => s.q.map((x, i) => i).filter((i) => mode !== 'same' || s.about || !s.group || !text(s.q[i]).includes('{他}'));
/** 可以怎麼玩：[[mode, 名稱, 說明]] */
export function modes(app, s) {
  if (app.room.direct) return s.about ? [['same', '寫對方', '你寫' + app.room.title + '，' + app.room.title + '寫你']] : [['same', '各答各的', '看看有幾題一樣'], ['guess', '猜對方', '先寫自己的，再猜對方怎麼答']];
  return s.about ? [['star', '寫一個人', '選一位主角，大家寫他']] : [['same', '大家一起答', '看看誰跟誰最像'], ['star', '猜一個人', '主角自己答，其他人猜']];
}
/** 出題：先出沒出過的，選擇題和自己寫的穿插 */
export function deal(app, s, mode, n) {
  const g = { ...s, group: !app.room.direct }, all = usable(g, mode === 'star' && !s.about ? 'star' : mode), used = new Map(); for (const r of app.store.list('round', { where: (x) => x.data.set === s.key })) (r.data.ix || []).forEach((i) => used.set(i, r.made));
  const order = mix(all, hash(app.room.id + s.key + app.store.list('round').length)).sort((a, b) => (used.get(a) || 0) - (used.get(b) || 0)).slice(0, n), pick = order.filter((i) => shape(s.q[i]).t !== 'text'), write = order.filter((i) => shape(s.q[i]).t === 'text'), out = [];
  while (pick.length || write.length) { if (pick.length && (pick.length >= write.length || !write.length)) out.push(pick.shift()); else out.push(write.shift()); } return { qs: out.map((i) => s.q[i]), ix: out };
}
/** 自己做的那本：每題一個鍵，兩個人可以同時加 */
export const ownSet = (b) => ({ key: 'own', id: b.id, name: b.title, sub: b.body, q: ownList(b).map((x) => x.v) });
export const ownList = (b) => Object.entries(b.data).filter(([k, v]) => k.startsWith('q:') && v?.v).map(([k, v]) => ({ id: k, n: v.n || 0, v: v.v, by: v.b })).sort((x, y) => x.n - y.n || (x.id < y.id ? -1 : 1));

// ---------- 每天一題 ----------
const POOL = DAILY.flatMap((k) => SETS[k].q.map((_, i) => [k, i]));
/** 同一個聊天室、同一天，兩個人看到的一定是同一題 */
export const dayQ = (room, key) => { const n = Math.round(time.fromKey(key) / 864e5), l = mix(POOL, hash(room)), [k, i] = l[((n % l.length) + l.length) % l.length]; return { set: k, i, q: SETS[k].q[i] }; };
export const dayId = (room, key) => idOf('tacit' + room + key);
export async function openDay(app, key) { const id = dayId(app.room.id, key); if (!app.store.get(id)) { const d = dayQ(app.room.id, key); await app.store.add('round', { title: '每天一題', data: { set: d.set, mode: 'same', qs: [d.q], ix: [d.i], day: key, people: app.room.people.map((p) => p.id) } }, id); } return id; }

// ---------- 誰寫了 ----------
export const answers = (app, r) => new Map(app.store.list('answer', { parent: r.id }).map((x) => [x.author, x]));
/** { mine 我的那份, left 還沒寫的人, all 都寫完了（或已經公布）, open 我看得到別人的 } */
export function status(app, r) { const a = answers(app, r), people = (r.data.people || []).filter((p) => app.room.map?.has(p)), left = people.filter((p) => !a.has(p)), mine = a.get(app.me) || null, shut = r.state === 'done'; return { a, people, left, mine, all: shut || !left.length, open: shut || !!mine, shut }; }
/** 輪到我寫的、等別人的 */
export const pending = (app) => app.store.list('round', { where: (r) => !r.data.day && r.state !== 'done' }).map((r) => ({ r, s: status(app, r) })).filter(({ s }) => s.people.includes(app.me) && s.left.length).sort((x, y) => !!x.s.mine - !!y.s.mine || y.r.made - x.r.made);
export const finished = (app) => app.store.list('round', { where: (r) => status(app, r).all && status(app, r).a.size > 0 }).sort((a, b) => b.made - a.made);

// ---------- 題目唸給誰聽 ----------
/** 對面那個人：兩人聊天是對方，群組是主角 */
export const target = (app, r) => (app.room.direct ? app.room.others[0]?.id : r.data.who || null);
/** 我作答時看到的題目（step 'a' 自己、'g' 猜） */
export function question(app, r, i, step = 'a') {
  const q = shape(r.data.qs[i]), t = target(app, r), who = t ? app.room.nameOf(t) : '大家', star = r.data.mode === 'star' && !SETS[r.data.set]?.about;
  return { ...q, q: step === 'g' || (star && t !== app.me) ? guess(q.q, who) : ask(q.q, who) };
}
/** 結果頁的題目：不偏任何一邊 */
export const neutral = (app, r, i) => { const q = shape(r.data.qs[i]), s = SETS[r.data.set], t = target(app, r); return r.data.mode === 'star' ? (s?.about ? ask(q.q, app.room.nameOf(t)) : guess(q.q, app.room.nameOf(t))) : s?.about ? ask(q.q, '對方') : ask(q.q, '對方'); };
/** 答案寫成字。me＝誰在看 */
export function wording(app, q, v) {
  if (v == null || v === '') return ''; if (q.t === 'who') return v === app.me ? '我' : app.room.nameOf(v); if (q.t === 'pick') return q.o[v] ?? ''; if (q.t === 'scale') return [q.o[0], '比較' + q.o[0], '剛好在中間', '比較' + q.o[1], q.o[1]][v - 1] ?? ''; return String(v);
}

// ---------- 像不像 ----------
const tidy = (s) => String(s).toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
/** true 一樣、false 不一樣、null 沒辦法比（自己寫的題目，字不一樣不代表想的不一樣） */
export const alike = (q, a, b) => (a == null || b == null || a === '' || b === '' ? null : q.t === 'text' ? (tidy(a) && tidy(a) === tidy(b) ? true : null) : a === b);
/** 猜的那一格算不算對：true、false，null＝要等被猜的人說（自己寫的題目），undefined＝有一邊沒寫 */
export function judged(r, i, guesser, owner) {
  const q = shape(r.data.qs[i]), g = (r.data.mode === 'star' ? guesser?.data.a : guesser?.data.g)?.[i], a = owner?.data.a?.[i], x = alike(q, g, a); if (g == null || a == null || g === '' || a === '') return undefined; if (q.t !== 'text' || x) return !!x;
  const j = marks(guesser, 'judge').find((m) => m.p === owner.author)?.v?.j?.[i]; return j === 'o' ? true : j === 'x' ? false : null;
}
const tally = (l) => ({ hit: l.filter((x) => x === true).length, of: l.filter((x) => x != null).length, wait: l.filter((x) => x === null).length, list: l });
export const ratio = (t) => (t.of ? t.hit / t.of : null);
/** 兩個人各答各的：幾題一樣 */
export const together = (r, x, y) => tally(r.data.qs.map((q, i) => alike(shape(q), x?.data.a?.[i], y?.data.a?.[i])));
/** guesser 猜 owner：中了幾題 */
export const knows = (r, guesser, owner) => tally(r.data.qs.map((_, i) => judged(r, i, guesser, owner)));
/** 這一回合的重疊有多少（0–1，沒得比是 null）：兩人聊天用 */
export function overlap(app, r) { const s = status(app, r), you = s.a.get(app.room.others[0]?.id); if (!s.mine || !you || s.mine.data.skip || you.data.skip) return null; if (r.data.mode !== 'guess') return ratio(together(r, s.mine, you)); const a = knows(r, s.mine, you), b = knows(r, you, s.mine), of = a.of + b.of + a.wait + b.wait; return of ? (a.hit + b.hit) / of : null; }
/** 群組：誰跟誰最像，由高到低 */
export function pairs(app, r) { const s = status(app, r), l = [...s.a.values()].filter((x) => !x.data.skip && x.data.a), out = []; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const t = together(r, l[i], l[j]); if (t.of) out.push({ a: l[i].author, b: l[j].author, ...t, k: t.hit / t.of }); } return out.sort((x, y) => y.k - x.k || y.hit - x.hit); }
/** 誰認識誰：所有「猜一個人」的回合加起來。→ Map('猜的人>主角' → { hit, of }) */
export function atlas(app) {
  const m = new Map(); for (const r of app.store.list('round', { where: (x) => (x.data.mode === 'star' && !SETS[x.data.set]?.about) || x.data.mode === 'guess' })) { const s = status(app, r); if (!s.open) continue; for (const x of s.a.values()) for (const y of s.a.values()) { if (x === y || (r.data.mode === 'star' && y.author !== r.data.who) || x.sealed || y.sealed) continue; const t = knows(r, x, y), k = x.author + '>' + y.author, o = m.get(k) || { hit: 0, of: 0 }; o.hit += t.hit; o.of += t.of; if (o.of) m.set(k, o); } } return m;
}
