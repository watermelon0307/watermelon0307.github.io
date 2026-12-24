// 周邊的帳：純計算，沒有畫面、沒有資料庫，Node 也能跑（tools/den-test/money.test.mjs）。
//
//   一件周邊 g：{ cost 單價, num 數量, cur 幣別, ship 運費, back 退款或轉讓收入, since 購買日, state, who 推角, series 作品 }
//   · 金額一律換成「分」（最小單位的整數）再加，0.1＋0.2 不會變成 0.30000000000000004
//   · 每種幣別各算各的；只有使用者自己填了匯率，才另外給一個換算後的合計，沒填的列出來，不猜
//   · 花了多少＝單價 × 數量 ＋ 運費 − 退款。願望清單、不收了＝還沒花錢，不算
//   · 沒填價格的不當作 0 元算進平均，另外數出來
//   · 轉讓、退款＝花掉的減去收回來的；整件退回也留著紀錄，運費沒退就還是花了運費
export const MONEY = { TWD: ['NT$', '新臺幣', 0], JPY: ['¥', '日圓', 0], CNY: ['CN¥', '人民幣', 2], HKD: ['HK$', '港幣', 2], KRW: ['₩', '韓元', 0], USD: ['US$', '美元', 2], EUR: ['€', '歐元', 2], GBP: ['£', '英鎊', 2], THB: ['฿', '泰銖', 2], SGD: ['S$', '新加坡幣', 2], MYR: ['RM', '馬幣', 2] };
export const isCur = (c) => Object.hasOwn(MONEY, c);
/** 新臺幣、日圓平常不寫小數，但有人會記 12.5 元的運費：一律留到兩位，顯示時沒有就不寫 */
const cents = (x) => { if (x == null || x === '') return null; const n = Number(String(x).replace(/[,\s]/g, '')); return Number.isFinite(n) ? Math.round((n + Math.sign(n) * 1e-9) * 100) : null; };
/** 使用者打的字 → 可以存的數字；空的是 null，不是金額是 NaN。上限九千九百九十九萬 */
export function readMoney(text) {
  const t = String(text ?? '').normalize('NFKC').replace(/[,\s$¥₩€£฿]|NT|HK|US|CN|RM/gi, ''); if (!t) return null;
  if (!/^\d+(\.\d+)?$/.test(t)) return NaN; const c = cents(t); return c > 9999999900 ? NaN : c / 100;
}
export function show(n, cur = 'TWD', { sign = true } = {}) {
  const c = Math.round((Number(n) || 0) * 100), neg = c < 0, abs = Math.abs(c), whole = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ','), rest = abs % 100;
  return (neg ? '−' : '') + (sign ? (MONEY[cur] || [cur])[0] + ' ' : '') + whole + (rest ? '.' + String(rest).padStart(2, '0').replace(/0$/, '') : '');
}
export const paid = (g) => !['want', 'drop', 'wait'].includes(g.state);
export const pieces = (g) => Math.max(1, Math.min(9999, Math.round(Number(g.num) || 1)));
/** 這一件花了多少（分）。沒填價格、也沒有運費和退款 → null */
export function spent(g) {
  const cost = cents(g.cost), ship = cents(g.ship), back = cents(g.back); if (cost == null && ship == null && back == null) return null;
  const num = pieces(g); return { goods: (cost || 0) * num, ship: ship || 0, back: back || 0, all: (cost || 0) * num + (ship || 0) - (back || 0) };
}
const add = (map, key, n) => map.set(key, (map.get(key) || 0) + n);
/** 一段時間：'2026'、'2026-12'、''（全部） */
export const within = (g, span) => !span || String(g.since || '').startsWith(span);
/** 加總。回傳每種幣別一份：[{ cur, all, goods, ship, back, n 筆, num 件, who:[[名字,金額]…], series:[…], months:Map }]，花最多的在前面 */
export function tally(list, span = '') {
  const by = new Map(); let blank = 0, undated = 0;
  for (const g of list) {
    if (!paid(g)) continue; if (span && !g.since) { undated++; continue; } if (!within(g, span)) continue;
    const s = spent(g); if (!s) { blank++; continue; }
    const cur = isCur(g.cur) ? g.cur : 'TWD'; let b = by.get(cur); if (!b) by.set(cur, b = { cur, all: 0, goods: 0, ship: 0, back: 0, n: 0, num: 0, who: new Map(), series: new Map(), type: new Map(), months: new Map() });
    b.all += s.all; b.goods += s.goods; b.ship += s.ship; b.back += s.back; b.n++; b.num += pieces(g);
    add(b.who, g.who || '', s.all); add(b.series, g.series || '', s.all); add(b.type, g.type || '', s.all); add(b.months, String(g.since || '').slice(0, 7), s.all);
  }
  const top = (m) => [...m].map(([k, n]) => [k, n / 100]).sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
  const out = [...by.values()].map((b) => ({ ...b, all: b.all / 100, goods: b.goods / 100, ship: b.ship / 100, back: b.back / 100, who: top(b.who), series: top(b.series), type: top(b.type), months: new Map([...b.months].map(([k, n]) => [k, n / 100])) })).sort((a, b) => b.n - a.n || b.all - a.all);
  return Object.assign(out, { blank, undated });
}
/** 換成同一種幣別。rates＝{ JPY: 0.21 }：一日圓等於幾個 main。回傳 { sum, miss:[沒填匯率的幣別] } */
export function into(rows, main, rates = {}) {
  let sum = 0; const miss = [], unit = 10 ** (2 - (MONEY[main]?.[2] ?? 2));   // 換算出來的照那種幣別的習慣：新臺幣、日圓沒有小數；本來就是這種幣別的照填的算
  for (const r of rows) { const k = rateOf(r.cur, main, rates); if (k) sum += r.cur === main ? Math.round(r.all * 100) : Math.round(r.all * k * 100 / unit) * unit; else miss.push(r.cur); }
  return { sum: sum / 100, miss };
}
/** 哪一種幣別當主要的：自己選過的；沒選就是筆數最多的那一種。每一頁都問這裡，不會一頁寫新臺幣、另一頁寫日圓 */
export const mainOf = (bud, list) => (isCur(bud?.cur) ? bud.cur : tally(list)[0]?.cur || 'TWD');
/** 一行寫完花了多少：換算得了的合在一起，沒填匯率的各寫各的 */
export const total = (rows, main, rates) => { const one = into(rows, main, rates || {}); return [one.sum && show(one.sum, main), ...rows.filter((r) => one.miss.includes(r.cur)).map((r) => show(r.all, r.cur))].filter(Boolean).join('＋'); };
/** 一單位這種幣別等於幾個主要幣別；沒填匯率是 0 */
export const rateOf = (cur, main, rates) => (cur === main ? 1 : Number(rates?.[cur]) || 0);
/** 主要幣別換了，填過的匯率跟著換算：原本「1 美元＝32 新臺幣、1 日圓＝0.2 新臺幣」，改用日圓就是「1 美元＝160 日圓、1 新臺幣＝5 日圓」。
 *  不知道新舊兩種之間的匯率就清空重填——舊數字留著會被當成新幣別，整頁的合計都錯 */
export function rebase(rates, from, to) {
  if (from === to) return { ...rates }; const k = rateOf(to, from, rates), out = {}; if (!k) return out;
  for (const c in rates) if (c !== to && c !== from && Number(rates[c]) > 0) out[c] = Number((Number(rates[c]) / k).toPrecision(6));
  out[from] = Number((1 / k).toPrecision(6)); return out;
}
/** 歲序簿還差多少（主要幣別的分）。沒有匯率、又有東西要記就回 null。
 *  沒記過＝整筆（轉讓賺了就是負的）；記過以後改了價錢、退了款＝只有差額；沒變＝0。匯率後來改了不算變。
 *  記過的 g.book＝{ t 哪一筆, n 第幾筆, a 當時的原幣（分）, c 當時的幣別, m 記進去多少（分）, u 記的是哪一種主要幣別 } */
export function owing(g, main, rates) {
  const all = paid(g) ? spent(g)?.all || 0 : 0, b = g.book, k = rateOf(g.cur, main, rates); if (!b ? !all : b.a === all && (b.c || g.cur) === g.cur) return 0;
  if (!k) return null; return Math.round(all * k) - (!b ? 0 : b.m != null && (b.u || main) === main ? b.m : Math.round((Number(b.a) || 0) * k));
}
/** 其中 n 件另外成一筆（退貨、轉讓一部分）：記過的帳照單價分成兩份 [留下的, 拿走的]，加起來還是原本那一筆。運費留在原本的 */
export function partBook(g, n) {
  const b = g.book; if (!b) return [null, null]; const a = (cents(g.cost) || 0) * n, m = b.m == null ? null : b.a ? Math.round(b.m * a / b.a) : 0;
  return [{ ...b, a: b.a - a, ...(m == null ? {} : { m: b.m - m }) }, { ...b, a, ...(m == null ? {} : { m }) }];
}
/** 帳目一列一列，匯出成試算表用。數字是純數字，最後每種幣別各一列合計。every＝願望、不收了也列出來（不算進合計） */
export function ledger(list, { span = '', every = false, main = 'TWD', rates = {}, who = (k) => k, state = (g) => g.state, place = () => '' } = {}) {
  const k = (c) => rateOf(c, main, rates), money = (n) => Math.round(n) / 100, name = (c) => MONEY[c][1], sum = new Map();
  const rows = list.filter((g) => (every || paid(g)) && within(g, span)).sort((a, b) => String(a.since || '9').localeCompare(String(b.since || '9'))).map((g) => {
    const cur = isCur(g.cur) ? g.cur : 'TWD', r = k(cur), on = paid(g), s = on && spent(g), t = !on ? {} : sum.get(cur) || sum.set(cur, { num: 0, goods: 0, ship: 0, back: 0, all: 0 }).get(cur); t.num += pieces(g); if (s) for (const x of ['goods', 'ship', 'back', 'all']) t[x] += s[x];
    return [g.since || '', g.name, g.type || '', who(g.who || ''), g.series || '', state(g), g.cost ?? '', pieces(g), s ? money(s.goods) : '', name(cur), s ? money(s.ship) : '', s ? money(s.back) : '', s ? money(s.all) : '', s && r ? money(s.all * r) : '', [g.from, g.shop].filter(Boolean).join('・'), place(g), g.book ? '已記' : '', g.note || ''];
  });
  return [['購買日', '名稱', '種類', '推角', '作品', '狀態', '單價', '數量', '小計', '幣別', '運費', '退款與轉讓', '實付', '換算' + name(main), '來源', '放在', '歲序簿', '備註'], ...rows, ...[...sum].map(([c, t]) => ['合計', '', '', '', '', '', '', t.num, money(t.goods), name(c), money(t.ship), money(t.back), money(t.all), k(c) ? money(t.all * k(c)) : '', '', '', '', ''])];
}
/** 預算用了多少：0–1 是還沒超過；沒有預算回 null */
export const used = (sum, cap) => (Number(cap) > 0 ? sum / Number(cap) : null);
