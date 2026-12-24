// 閱讀清單的資料：一本書（book）、每個人讀到哪（標記 page）、分數（score）、想讀（want）。筆記在 notes.mjs。
//   book.title body   書名；body 是目錄，一行一章，前面寫頁碼
//   book.data   by 作者 · pages 一共幾頁 · u 'pct'＝沒有頁碼，用 % 算 · y 年份 · pub 出版社 · no 登錄號 · pic 封面照片 · dye 照片的顏色 · art 換過第幾種書封
//               from 哪天開始 · goal 哪天讀完 · meet 星期幾一起聊（0–6） · at 幾點 · cal 1＝放進共同日程了
//   page        { p 讀到第幾頁, see 筆記看得到第幾頁, me 我這一版的頁碼, of 我這一版的總頁數, d 讀完那天, h 每天讀到哪, off 1＝先停 }
//   score       { r 1–10, say 一句話 }
// 頁碼一律用這本書登記的那一版（共同頁碼）。手上的版本頁數不同的人，填自己的，存的時候換算，大家才比得起來。
// see 是伺服器拿來決定筆記要不要送給我的那個數字（warmth_link_talk_open）：平常等於 p，讀完或自己選了全部打開就是 ALL。
import { h, pic, time } from '../../social/kit.mjs';
import { blobURL } from '../../social/media.mjs';
import { pid } from '../../social/net.mjs';
import { marks } from '../store.mjs';
import { kin, readLog, writeLog } from './base.mjs';
import { binding } from './binding.mjs';
import { same } from './film.mjs';

export { readLog, same };
export const WHOLE = 99998, ALL = 99999, WEEK = ['日', '一', '二', '三', '四', '五', '六'];
const DAY = 864e5, no = (k) => Math.round(Date.parse(k) / DAY), key = (n) => new Date(n * DAY).toISOString().slice(0, 10), int = (v, most = 99997) => (Number.isFinite(+v) ? Math.max(0, Math.min(most, Math.round(+v))) : 0);
export const today = (app) => time.dayKey(app.store.now());
export const bookId = (room, title, by) => kin(room, 'book', same(title), same(String(by || '').split(/[、,，/／]/)[0]));
export const pct = (x) => x.data.u === 'pct';
/** 一共幾頁；不知道是 0 */
export const total = (x) => (pct(x) ? 100 : int(x.data.pages, 20000));
/** 「第 187 頁」「42%」 */
export const pageText = (x, n, after = '') => (pct(x) ? ' ' + n + '%' + (after && ' ') : '第 ' + n + ' 頁') + after;
export const unit = (x) => (pct(x) ? '%' : '頁');

/** 封面：照片，或照書名排的布面精裝 */
export const cover = (x, size) => (x.data.pic ? h('span.shelf-photo.books-cv', { key: 'ph' + x.data.pic, style: { width: size ? size + 'px' : null, aspectRatio: '2/3' } }, pic(() => blobURL(x.data.pic), { alt: '' })) : binding(x, { size }));

/** 一個人和這本書：s '' 還沒 | want 想讀 | doing 在讀 | off 先停 | done 讀完；n 讀到第幾頁 */
export function rec(x, who = pid()) {
  const m = marks(x, 'page').find((q) => q.p === who), v = m?.v || {}, c = marks(x, 'score').find((q) => q.p === who)?.v || {}, want = marks(x, 'want').some((q) => q.p === who);
  return { s: v.d ? 'done' : v.off ? 'off' : m ? 'doing' : want ? 'want' : '', n: int(v.p), me: int(v.me), of: int(v.of), d: typeof v.d === 'string' ? v.d : '', h: typeof v.h === 'string' ? v.h : '', see: Number.isInteger(v.see) ? v.see : 0, at: m?.at || 0, r: Math.min(10, int(c.r)), say: typeof c.say === 'string' ? c.say : '', want };
}
/** 這本書現在算哪一堆：now 有人在讀、done 讀完了、'' 還在抽屜裡 */
export function pile(x, me = pid(), day = time.dayKey(Date.now())) {
  let on = 0, mine = null, done = 0; for (const m of marks(x, 'page')) { const v = m.v || {}; if (v.d) done++; else if (!v.off) on++; if (m.p === me) mine = v; }
  if (mine?.d && mine.d < key(no(day) - 45)) return 'done';   // 我一個月半以前就讀完了，別人才開始：對我來說還是讀完的那一堆
  if (on || (x.data.from && !done)) return 'now'; return done ? 'done' : '';
}
export const lastMove = (x) => Math.max(x.made || 0, ...x.marks.filter((m) => m.k !== 'want').map((m) => m.at || 0));
export const doneOn = (x) => marks(x, 'page').map((m) => (typeof m.v?.d === 'string' ? m.v.d : '')).sort().pop() || '';
export const wants = (x) => marks(x, 'want').map((m) => m.p).filter((p) => rec(x, p).s === 'want');

// ---------- 兩種版本的頁碼 ----------
/** 共同頁碼 → 我這一版的頁碼 */
export const mine = (x, r, n) => { const T = total(x); return r.of && T ? Math.round(n / T * r.of) : n; };
/** 我這一版的頁碼 → 共同頁碼 */
export const common = (x, of, n) => { const T = total(x); return of && T ? Math.min(T, Math.round(n / of * T)) : n; };

/**
 * 改我讀到哪。o：{ n 我這一版的頁碼, of 我這一版的總頁數（0 就是同一版）, done 讀完了, off 先停, see 'all' 全部打開 | 'page' 照讀到哪, day 記在哪一天 }
 * 讀到最後一頁就算讀完；往回翻就不算。
 */
export async function setPage(app, x, o) {
  const y = app.store.get(x.id) || x, r = rec(y, app.me), T = total(y), day = o.day || today(app), v = {}, of = 'of' in o ? (o.of && o.of !== T && T ? int(o.of, 20000) : 0) : r.of; let n = r.n, me = r.me;
  if ('n' in o) { me = of ? Math.min(of, int(o.n, 20000)) : 0; n = of ? common(y, of, me) : int(o.n); if (T) n = Math.min(T, n); } else if ('of' in o) me = of ? mine(y, { of }, n) : 0;
  let d = r.d; if (o.done) { d = day; if (T) { n = T; me = of; } } else if ('n' in o) d = T && n >= T ? (r.d || day) : '';
  const all = 'see' in o ? o.see === 'all' : r.see >= ALL && !r.d;
  v.p = n; v.see = d || all ? ALL : n; if (of) { v.of = of; v.me = me; } if (d) v.d = d; if (o.off) v.off = 1; else if (!('n' in o) && !('off' in o) && r.s === 'off') v.off = 1;
  const log = n !== r.n || !r.h ? writeLog(r.h, day, n) : r.h; if (log) v.h = log;
  await app.store.mark(x.id, 'page', v); return rec(app.store.get(x.id) || y, app.me);
}
/** 退回改之前的樣子 */
export const undoPage = (app, x, was) => app.store.mark(x.id, 'page', was);
export const rawPage = (x, who) => marks(x, 'page').find((m) => m.p === who)?.v ?? null;

// ---------- 目錄 ----------
const memo = new WeakMap();
/** 目錄的字 → { list:[{ n 頁碼, t 章名 }], bad:[看不懂的行] }。頁碼寫在前面或後面都可以 */
export function readToc(text) {
  const out = [], bad = []; for (const raw of String(text || '').split('\n')) {
    const l = raw.replace(/\s+/g, ' ').trim(); if (!l) continue; const a = l.match(/^(?:p\.?|第)?\s*(\d{1,5})\s*(?:頁|[.、:：,，\-–]|\s)\s*(.+)$/i), b = l.match(/^(.+?)[\s.…·‧:：,，]+(?:p\.?|第)?\s*(\d{1,5})\s*頁?$/i), n = a ? +a[1] : b ? +b[2] : NaN, t = (a ? a[2] : b ? b[1] : '').replace(/[\s.…·‧]+$/, '').trim();
    if (Number.isFinite(n) && t) out.push({ n, t: t.slice(0, 60) }); else bad.push(l);
  }
  return { list: out.sort((p, q) => p.n - q.n), bad };
}
export function toc(x) { const hit = memo.get(x); if (hit && hit.body === x.body) return hit.list; const T = total(x), list = readToc(x.body).list.filter((c) => !T || c.n <= T); memo.set(x, { body: x.body, list }); return list; }
/** 這一頁在哪一章；沒有目錄回 null */
export const chapter = (x, n) => { let hit = null; for (const c of toc(x)) { if (c.n > n) break; hit = c; } return hit; };

// ---------- 進度表 ----------
/** 每次一起聊之前該讀到哪：[{ d 日期, n 頁, t 章名 }]。有目錄就停在一章的結尾 */
export function steps(x) {
  const { from, goal, meet } = x.data, T = total(x); if (!from || !goal || !T || goal < from) return []; const a = no(from), z = no(goal), out = [], ends = toc(x).map((c, i, l) => ({ n: (l[i + 1]?.n ?? T + 1) - 1, t: c.t })).filter((e) => e.n > 0 && e.n < T);
  if (Number.isInteger(meet)) { const days = []; for (let d = a + 1; d < z; d++) if (new Date(d * DAY).getUTCDay() === meet) days.push(d); const each = T / (days.length + 1); let low = 0;
    for (const d of days) { const raw = T * (d - a + 1) / (z - a + 1), near = ends.filter((e) => e.n > low).sort((p, q) => Math.abs(p.n - raw) - Math.abs(q.n - raw))[0], hit = near && Math.abs(near.n - raw) <= each * .62 ? near : { n: Math.max(low + 1, Math.round(raw)), t: '' }; if (hit.n >= T) break; out.push({ d: key(d), n: hit.n, t: hit.t }); low = hit.n; } }
  out.push({ d: goal, n: T, t: '' }); return out;
}
/** 照進度，那天晚上該讀到第幾頁；沒有進度表回 null */
export function target(x, day) {
  const l = steps(x); if (!l.length || day < x.data.from) return null; if (day >= x.data.goal) return total(x);
  let d0 = no(x.data.from) - 1, n0 = 0; for (const s of l) { const d1 = no(s.d); if (no(day) <= d1) return Math.max(1, Math.round(n0 + (s.n - n0) * (no(day) - d0) / Math.max(1, d1 - d0))); d0 = d1; n0 = s.n; } return total(x);
}
/** 從現在讀到的地方，一天要幾頁才來得及 */
export function perDay(x, n, day) { const T = total(x), g = x.data.goal; if (!T || !g || n >= T || g < day) return 0; return Math.ceil((T - n) / (no(g) - Math.max(no(day), no(x.data.from || day)) + 1)); }
export const rhythm = (x) => (Number.isInteger(x.data.meet) ? '每週' + WEEK[x.data.meet] + (x.data.at ? ' ' + x.data.at : '') + '一起聊' : '');

// ---------- 紀錄 ----------
/** 借閱卡上的每一筆：[{ d 日期, n 頁, p 人 }]，新的在前 */
export const slips = (x) => marks(x, 'page').flatMap((m) => readLog(m.v?.h).filter((q) => q.n > 0).map((q) => ({ ...q, p: m.p }))).sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : b.n - a.n));
/** 這本有多厚（公分）：一張紙約 0.1 公釐，加上封面 */
export const thick = (x) => (pct(x) || !total(x) ? 1.8 : Math.max(.6, total(x) / 200 + .3));
export const cm = (n) => (n < 100 ? (Math.round(n * 10) / 10).toString() : String(Math.round(n)));
/** 新書的登錄號：年份加上第幾本 */
export const nextNo = (app) => { const y = today(app).slice(0, 4), n = Math.max(0, ...app.store.list('book').map((b) => (String(b.data.no || '').startsWith(y + '-') ? +b.data.no.slice(5) || 0 : 0))); return y + '-' + String(n + 1).padStart(2, '0'); };
export const facts = (d) => [d.by, d.u !== 'pct' && +d.pages && d.pages + ' 頁', d.pub, d.y].filter(Boolean);
