// 共同坑單的資料：一部作品（work）、每個人的進度（標記 mine）、想看（標記 want）、推坑傳單（pitch）、一起補的時間表（data.plan）。
//   work.data    kind y by alt total unit uname link art cover（這個聊天室的照片）· plan { d:[星期幾], n 一次幾集, from, at, base 從第幾集之後開始, skip:[停一次的日子] }
//   mine         { s doing|done|hold|drop, p 看到第幾集, r 0–10 半顆星一格, d 看完的那天, h 進度紀錄（base.mjs 的 readLog） }
//   pitch.data   work 作品 · to 推給誰（沒有＝大家）· warn 先說一聲的事 · like 像什麼 · 其餘是作品當時的樣子，作品刪掉了傳單還在
//   take         { a in|seen|no, say, done 看完了, r }
import { h, pic, time } from '../../social/kit.mjs';
import { blobURL } from '../../social/media.mjs';
import { cover as drawn, countable, keyOf, keysOf, progressText, stateName, unitName } from '../../den/lib/works.mjs';
import { marks } from '../store.mjs';
import { kin, readLog, writeLog } from './base.mjs';

/** 寫成「我的坑單」看得懂的樣子，封面、單位、念法都用同一套 */
export const asWork = (x, r) => ({ title: x.title, alt: x.data.alt, kind: x.data.kind || 'other', creator: x.data.by, year: x.data.y, art: x.data.art, total: +x.data.total || 0, unit: x.data.unit, unit_name: x.data.uname, ...(r ? { state: r.s || 'want', progress: r.p } : {}) });
export const workId = (room, title, kind) => kin(room, 'work', keyOf(title), kind || 'other');
/** 片單裡是不是已經有這一部（別名、繁簡、第二季的寫法都算） */
export const twin = (s, w) => { const keys = new Set(keysOf(w)); return s.list('work').find((x) => (x.data.kind || 'other') === (w.kind || 'other') && keysOf({ title: x.title, alt: x.data.alt }).some((k) => keys.has(k))) || null; };
const ratios = { film: .667, series: .72, music: 1, game: .75, drama: 1 };
/** 封面：這裡放的照片優先，沒有就是坑單那一套排字封面，同一部作品在哪裡都長一樣 */
export function cover(x, size, o = {}) {
  const d = x.data; if (!d.cover) return drawn(asWork(x), { size, ...o });
  return h('span.shelf-photo', { key: 'ph' + d.cover, class: o.class, style: { width: size ? size + 'px' : null, aspectRatio: String(ratios[d.kind] || .74) } }, pic(() => blobURL(d.cover), { alt: '' }));
}
/** 這個人的紀錄。沒開始的 s 是 want 或空的 */
export function rec(x, who) {
  const m = marks(x, 'mine').find((q) => q.p === who), v = m?.v, want = marks(x, 'want').some((q) => q.p === who);
  return v ? { s: v.s || 'doing', p: +v.p || 0, r: +v.r || 0, d: v.d || '', h: v.h || '', at: m.at, want } : { s: want ? 'want' : '', p: 0, r: 0, d: '', h: '', at: 0, want };
}
/** 進度的一句話：「12／28 集」「看完」「想看」「擱在 40 集」 */
export function saying(x, r) { if (!r.s) return ''; const w = asWork(x, r), name = stateName(r.s, w.kind); return r.s === 'doing' ? (countable(w) && r.p ? progressText(w) : name) : (r.s === 'hold' || r.s === 'drop') && r.p ? name + '在 ' + r.p + ' ' + unitName(w) : name; }
export const unitOf = (x) => unitName(asWork(x));
export const counts = (x) => countable({ ...asWork(x), progress: Math.max(0, ...marks(x, 'mine').map((m) => +m.v?.p || 0)) });
/** 一次加一集說得通的單位；頁數、百分比要自己打數字 */
export const byOne = (x) => counts(x) && x.data.unit !== 'page' && !(x.data.unit === 'custom' && x.data.uname === '%');

/** 改我自己的紀錄。patch 可以給 s、p、r、d；看到最後一集就是看完了，進度也記一筆 */
export async function setMine(app, x, patch) {
  const s = app.store, now = time.dayKey(s.now()), cur = rec(x, app.me), total = +x.data.total || 0;
  if (patch.s === 'want' || patch.s === '') { if (cur.at) await s.mark(x.id, 'mine', null); await s.mark(x.id, 'want', patch.s === 'want' ? true : null); return cur; }
  const n = { s: cur.s === 'want' || !cur.s ? 'doing' : cur.s, p: cur.p, r: cur.r, d: cur.d, h: cur.h, ...patch };
  if ('p' in patch) { n.p = Math.max(0, Math.round((+patch.p || 0) * 10) / 10); if (total) n.p = Math.min(total, n.p); if (!patch.s) { if (total && n.p >= total) n.s = 'done'; else if (n.s === 'done' || n.s === 'want') n.s = 'doing'; } }
  if (n.s === 'done') { if (total && patch.s === 'done') n.p = total; n.d ||= now; } else n.d = '';
  if (n.p !== cur.p || (!cur.h && n.p)) n.h = writeLog(cur.h || (cur.p ? writeLog('', time.dayKey(cur.at || s.now()), cur.p) : ''), now, n.p);
  await s.mark(x.id, 'mine', { s: n.s, ...(n.p ? { p: n.p } : {}), ...(n.r ? { r: n.r } : {}), ...(n.d ? { d: n.d } : {}), ...(n.h ? { h: n.h } : {}) }); return cur;
}
/** 把紀錄放回原來的樣子（復原用） */
export const putBack = (app, x, r) => (r.at ? app.store.mark(x.id, 'mine', { s: r.s, ...(r.p ? { p: r.p } : {}), ...(r.r ? { r: r.r } : {}), ...(r.d ? { d: r.d } : {}), ...(r.h ? { h: r.h } : {}) }) : app.store.mark(x.id, 'mine', null));

// ---------- 分類：每一格都回答一個「接下來看什麼」的問題 ----------
export function shelves(app) {
  const all = app.room.people.map((p) => p.id), me = app.me, rest = all.filter((p) => p !== me), r = (x, p) => rec(x, p), done = (x, p) => r(x, p).s === 'done', out = app.room.direct ? app.room.nameOf(rest[0]) : '';
  return [
    ['all', '全部', () => true],
    ['dig', '在補', (x) => all.some((p) => ['doing', 'hold'].includes(r(x, p).s))],
    ['both', rest.length > 1 ? '大家都想看' : '都想看', (x) => rest.length && all.every((p) => r(x, p).s === 'want')],
    ['none', '都沒看過', (x) => all.every((p) => ['', 'want'].includes(r(x, p).s))],
    ['solo', '只有我看過', (x) => rest.length && done(x, me) && !rest.some((p) => done(x, p))],
    ['miss', out ? '只有' + out + '看過' : '我還沒看', (x) => !done(x, me) && rest.some((p) => done(x, p))],
    ['done', '都看完了', (x) => all.every((p) => done(x, p))]
  ];
}
export const digging = (x, app) => counts(x) && app.room.people.some((p) => { const r = rec(x, p.id); return ['doing', 'hold'].includes(r.s); });
/** 最近一次有人動過這部的時間 */
export const lastMove = (x) => Math.max(x.made, ...marks(x, 'mine').map((m) => m.at || 0));

// ---------- 一起補 ----------
const plus = (k, n) => new Date(Date.parse(k) + n * 864e5).toISOString().slice(0, 10), dow = (k) => new Date(Date.parse(k)).getUTCDay();
/** 時間表攤開成一次一次：[{ day, a, b }]，a 到 b 是那天看的集數。沒有總數最多排 26 次 */
export function sessions(x, most = 400) {
  const p = x.data.plan, out = []; if (!p?.d?.length || !p.from) return out; const total = +x.data.total || 0, n = Math.max(1, +p.n || 1), skip = new Set(p.skip || []); let at = +p.base || 0, k = p.from;
  for (let i = 0; i < 3000 && out.length < (total ? most : 26); i++, k = plus(k, 1)) { if (!p.d.includes(dow(k)) || skip.has(k)) continue; if (total && at >= total) break; const b = total ? Math.min(total, at + n) : at + n; out.push({ day: k, a: at + 1, b }); at = b; }
  return out;
}
/** 到這一天為止，照計畫該看到第幾集 */
export const planAt = (x, day) => { let n = null; for (const s of sessions(x)) { if (s.day > day) break; n = s.b; } return n ?? (x.data.plan ? +x.data.plan.base || 0 : null); };
/** 我現在該看的那一次：最近一次還沒跟上的，沒有就是下一次 */
export function turn(x, who, day) { const l = sessions(x), p = rec(x, who).p, late = l.filter((s) => s.day <= day && s.b > p), next = l.find((s) => s.day > day && s.b > p); return late.length ? { ...late[late.length - 1], a: Math.max(1, Math.min(late[0].a, p + 1)), late: late[late.length - 1].day < day } : next || null; }
export const span = (x, a, b) => '第 ' + (a === b ? a : a + (b === a + 1 ? '、' : '–') + b) + ' ' + unitOf(x);
export const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
/** 「每週五 2 集」「每週二、五各 1 集」「每天 1 集」 */
export const rhythm = (x) => { const p = x.data.plan, d = [...(p.d || [])].sort((a, b) => (a || 7) - (b || 7)), n = p.n + ' ' + unitOf(x); return d.length === 7 ? '每天 ' + n : '每週' + d.map((i) => WEEK[i]).join('、') + (d.length > 1 ? '各 ' : ' ') + n; };
export { readLog, unitName };
