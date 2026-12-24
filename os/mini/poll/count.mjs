// 投票的計算：有哪些選項、誰投了什麼、開票的結果。不碰畫面（單元測試：tools/link-test/m1.test.mjs）。
// 一個投票（kind 'poll'）的 data：
//   options 選項，位置就是編號，'' 是空位　pics 每個選項的照片　dates 每個選項的日期（'2027-01-09'、'2027-01-09T19:00'）
//   many＋max 可以選幾個　rank 排順序　secret 不記名　open 大家可以加選項　until 截止　quorum 至少幾個人投
//   show：不給＝隨時看得到、'voted' 投了才看得到、'closed' 截止才看得到
//   win 平手時抽出來的　nudged 提醒過了　event 放進日程的那個活動　　state 'done'＝提早開票
// 大家後來加的選項是子項目（kind 'option'），編號由伺服器給（data.i）。
export const PLACES = 12;
/** 截止了沒 */
export const over = (x, now) => x.state === 'done' || (!!x.data.until && Date.parse(x.data.until) <= now);
/** 票放在哪一種標記：記名又要截止才公開的放 late，伺服器截止前只給票數 */
export const box = (x) => (x.data.show === 'closed' && !x.data.secret ? 'late' : 'vote');
/** 所有選項：[{ i 編號, text, pic, day, by 誰加的, id }] */
export function choices(x, kids = []) {
  const d = x.data, out = [];
  (d.options || []).forEach((t, i) => { if (typeof t === 'string' && t.trim()) out.push({ i, text: t, pic: d.pics?.[i] || null, day: d.dates?.[i] || null, by: null, id: null }); });
  for (const k of kids) if (Number.isInteger(k.data.i) && !out.some((o) => o.i === k.data.i)) out.push({ i: k.data.i, text: k.title, pic: k.data.pic || null, day: k.data.day || null, by: k.author, id: k.id });
  return out;
}
/** 選項要留幾個空位：排順序的票一張要記「名次 × 12 ＋ 編號」，開放加選項的要留位子 */
export const pad = (list, { rank = false, open = false } = {}) => { const n = rank ? PLACES * PLACES : open ? PLACES : list.length; return [...list, ...Array.from({ length: Math.max(0, n - list.length) }, () => '')]; };
/** 我選的編號 → 選票；選票 → 我選的編號（照名次） */
export const ballot = (picks, rank) => ({ o: rank ? picks.map((i, r) => r * PLACES + i) : [...picks].sort((a, b) => a - b) });
export const unpack = (v, rank) => (Array.isArray(v?.o) ? v.o.map((c) => (rank ? c % PLACES : c)) : []);
/** 開票。回傳 { n 幾個人投, rows:[{…選項, votes 幾個人選, first 幾個人排第一, score, who:[{p,r}] }], best, top 最高的那幾個, voted 投過的人（不記名是 null）, sealed 還看不到 } */
export function count(x, opts) {
  const k = box(x), hush = x.hush?.[k], rank = !!x.data.rank, n = opts.length, at = new Map(opts.map((o) => [o.i, { ...o, votes: 0, first: 0, score: 0, who: [] }]));
  const hit = (code, c, p) => { const o = at.get(code % PLACES), r = rank ? Math.floor(code / PLACES) : 0; if (!o) return; o.votes += c; if (!r) o.first += c; o.score += rank ? Math.max(0, n - r) * c : c; if (p) o.who.push({ p, r }); };
  const open = hush ? null : (x.marks || []).filter((m) => m.k === k);
  if (hush) for (const [code, c] of Object.entries(hush.tally || {})) hit(+code, +c); else for (const m of open) for (const code of m.v?.o || []) hit(+code, 1, m.p);
  const rows = [...at.values()], best = Math.max(0, ...rows.map((r) => r.score));
  return { n: hush ? hush.n || 0 : open.length, rows, best, top: best ? rows.filter((r) => r.score === best) : [], voted: open && open.map((m) => m.p), sealed: !!hush && !hush.tally };
}
/** 截止之後怎麼說：win 有一個最高的、drawn 平手抽出來的、tie 平手、few 人數不夠、none 沒有人投 */
export function outcome(x, c) {
  if (!c.top.length) return { is: 'none' };
  if (c.n < (x.data.quorum || 0)) return { is: 'few' };
  if (c.top.length === 1) return { is: 'win', row: c.top[0] };
  const row = c.top.find((r) => r.i === x.data.win); return row ? { is: 'drawn', row } : { is: 'tie' };
}
/** 正字：11 → [5, 5, 1] */
export const strokes = (n) => [...Array.from({ length: Math.floor(n / 5) }, () => 5), ...(n % 5 ? [n % 5] : [])];
/** 直的寫得下嗎：全部是中文，而且夠短（長音「ー」直寫要換方向，不算） */
export const upright = (opts, most = 6) => opts.every((o) => [...o.text].length <= most && /^[\p{Script=Han}\u3041-\u30fb]+$/u.test(o.text));
