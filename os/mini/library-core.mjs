// 共同坑單的算法：只有計算，不碰畫面。work＝MiniStore 裡的作品，標記 mine 的值是 { s 狀態, n 看到第幾集, of 總集數, r 評分 0–100 }。
//   入坑＝看過、在看、擱置、棄坑、重刷、已入坑、淡坑、退坑；想看、聽過不算。
const NOT_YET = new Set(['want', 'heard', 'unsure', 'wait']);
export const into = (s) => !!s && !NOT_YET.has(s);
export const val = (w, p) => (w.marks || []).find((m) => m.k === 'mine' && m.p === p)?.v || null;
export const st = (w, p) => val(w, p)?.s || '';
export const holders = (w) => (w.marks || []).filter((m) => m.k === 'mine');
const recent = (w) => Math.max(w.made || 0, ...holders(w).map((m) => m.at || 0));
const byRecent = (a, b) => recent(b) - recent(a) || (a.id < b.id ? -1 : 1);

/** 這個聊天室分享的作品一次算好。people＝還在這裡的人的編號 */
export function shelf(works, people) {
  const here = new Set(people), sharers = new Set(); for (const w of works) for (const m of holders(w)) if (here.has(m.p)) sharers.add(m.p);
  const n = sharers.size, rows = works.map((w) => { const h = holders(w).filter((m) => here.has(m.p)); return { w, all: h.length, into: h.filter((m) => into(m.v?.s)).map((m) => m.p), want: h.filter((m) => m.v?.s === 'want').map((m) => m.p) }; }).filter((r) => r.all).sort((a, b) => byRecent(a.w, b.w));
  const pick = (f, key) => rows.filter(f).sort((a, b) => key ? b[key].length - a[key].length : 0).map((r) => r.w);
  return {
    sharers: people.filter((p) => sharers.has(p)), all: rows.map((r) => r.w),
    // 所有分享的人都入坑；人多又一部都沒有的時候，改看最多人入坑的
    both: n > 1 ? pick((r) => r.into.length === n) : [], most: n > 2 ? pick((r) => r.into.length > 1, 'into') : [],
    want: n > 1 ? pick((r) => r.want.length === n) : [], wants: n > 2 ? pick((r) => r.want.length > 1, 'want') : [],
    solo: n > 1 ? pick((r) => r.into.length === 1) : [],
    cold: n > 2 ? pick((r) => r.into.length > 0 && (n > 5 ? r.into.length / n < .2 : r.into.length === 1)) : []   // 冷門：不到兩成的人看過；五個人以內就是只有一個人看過
  };
}

/** 反向安利挑得出手的狀態，沒打分數時照這個排；棄坑、退坑的不拿去推薦 */
const LIKE = { again: 80, in: 70, done: 60, doing: 50, hold: 30, fade: 30 };
/** 能一起看的（動畫、電影、影集、舞台劇）；沒寫分類的也算 */
export const SHOWS = (w) => !w.data.cat || ['anime', 'film', 'live', 'stage'].includes(w.data.cat);
/** 我拿得出手、這些人裡有人完全沒碰過的，有幾部 */
export const gems = (works, a, others) => works.filter((w) => LIKE[val(w, a)?.s] && others.some((p) => !val(w, p))).length;
/** 兩個人的對照：各自才有的、都入坑的、都想看的、一個看完一個想看的、b 沒碰過的（rev）、評分差最多的 */
export function pair(works, a, b) {
  const o = { left: [], both: [], right: [], want: [], fromMe: [], fromYou: [], rev: [], gap: [], close: [], a: 0, b: 0 };
  for (const w of [...works].sort(byRecent)) {
    const x = val(w, a), y = val(w, b), i = into(x?.s), j = into(y?.s); if (x) o.a++; if (y) o.b++;
    if (i && j) { o.both.push(w); if (x.r != null && y.r != null) (Math.abs(x.r - y.r) >= 30 ? o.gap : o.close).push({ w, x: x.r, y: y.r, d: Math.abs(x.r - y.r) }); }
    else if (i) { o.left.push(w); if (y?.s === 'want') o.fromMe.push(w); else if (!y && LIKE[x.s]) o.rev.push(w); } else if (j) { o.right.push(w); if (x?.s === 'want') o.fromYou.push(w); }
    if (x?.s === 'want' && y?.s === 'want') o.want.push(w);
  }
  const like = (w) => val(w, a).r ?? LIKE[val(w, a).s]; o.rev.sort((p, q) => like(q) - like(p));
  o.gap.sort((p, q) => q.d - p.d); o.close.sort((p, q) => q.x + q.y - p.x - p.y); return o;
}

/** 帶去聊天問 AI 的一段話：先說要什麼，再列作品名。AI 一則最多讀 300 字，放不下的作品就不列 */
export function askAI(kind, S, name) {
  const both = S.both.length ? ['都入坑', S.both] : ['最多人入坑', S.most], want = S.want.length ? ['都想看', S.want] : ['最多人想看', S.wants], rest = ['坑單上有', S.all];   // 跟畫面上的說法一樣
  const lists = kind === 'next' ? (both[1].length + want[1].length ? [both, want] : [rest]) : [both[1].length ? both : rest];
  let out = '@' + name + ' ' + { next: '推薦下一部適合我們一起看的，說一下為什麼。', talk: '挑一部跟我們聊聊，先不要劇透。', quiz: '挑一部出一題猜番，給三個線索，先別說答案。' }[kind];
  lists.forEach(([label, l], i) => { const room = Math.floor((300 - out.length) / (lists.length - i)); let part = '\n' + label + '：', n = 0; for (const w of l) { const t = '《' + w.title + '》'; if (part.length + t.length > room) break; part += t; n++; } if (n) out += part; });
  return out;
}

/** 我坑單裡的一筆 → 分享出去的樣子。評分只有打開「附上評分」才給 */
export const packItem = (i, rated) => ({ k: i.key, t: i.title, c: i.cat || undefined, s: i.state, ...(i.progress?.n || i.progress?.of ? { n: i.progress.n || 0, ...(i.progress.of ? { of: i.progress.of } : {}) } : {}), ...(rated && i.score != null ? { r: i.score } : {}) });
/** 已經分享的跟坑單現在的差在哪：{ put:[…], off:[鍵…] }。坑單裡刪掉、收起來的就一起收回 */
export function drift(works, me, items) {
  const by = new Map(); for (const i of items) if (i.key && !by.has(i.key)) by.set(i.key, i); const put = [], off = [];
  const mine = works.filter((w) => val(w, me)), rated = mine.some((w) => val(w, me).r != null);
  for (const w of mine) { const i = by.get(w.data.key), v = val(w, me); if (!i) { off.push(w.data.key); continue; } const p = packItem(i, rated); if (p.s !== v.s || (p.n ?? 0) !== (v.n ?? 0) || (p.of ?? 0) !== (v.of ?? 0) || (p.r ?? null) !== (v.r ?? null)) put.push(p); }
  return { put, off, rated };
}
/** 進度 */
export const pass = (x, p) => (x?.marks || []).find((m) => m.k === 'pass' && m.p === p)?.v?.n ?? null;
export const riders = (plan) => (plan.marks || []).filter((m) => m.k === 'pass').map((m) => m.p);
/** 每天留一次的進度 → [{ t 毫秒, n }]。伺服器存的是 2020-01-01（台北）起算的天數 */
export const steps = (plan, p) => ((plan.marks || []).find((m) => m.k === 'pass' && m.p === p)?.v?.h || []).map(([d, n]) => ({ t: new Date(2020, 0, 1 + d).getTime(), n }));
