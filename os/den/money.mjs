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
  let sum = 0; const miss = [];
  for (const r of rows) { if (r.cur === main) sum += Math.round(r.all * 100); else if (Number(rates[r.cur]) > 0) sum += Math.round(r.all * Number(rates[r.cur]) * 100); else miss.push(r.cur); }
  return { sum: sum / 100, miss };
}
/** 哪一種幣別當主要的：自己選過的；沒選就是筆數最多的那一種。每一頁都問這裡，不會一頁寫新臺幣、另一頁寫日圓 */
export const mainOf = (bud, list) => (isCur(bud?.cur) ? bud.cur : tally(list)[0]?.cur || 'TWD');
/** 記帳本還差多少（主要幣別的分）。k＝一單位原幣等於幾個主要幣別；沒有匯率、又有東西要記就回 null。
 *  沒記過＝整筆（轉讓賺了就是負的）；記過以後改了價錢、退了款＝只有差額；沒變＝0。匯率後來改了不算變 */
export function owing(g, k) {
  const all = paid(g) ? spent(g)?.all || 0 : 0, b = g.book; if (!b ? !all : b.a === all && (b.c || g.cur) === g.cur) return 0;
  if (!k) return null; return Math.round(all * k) - (b ? b.m ?? Math.round((Number(b.a) || 0) * k) : 0);
}
/** 帳目一列一列，匯出成試算表用。數字是純數字，最後每種幣別各一列合計 */
export function ledger(list, { span = '', main = 'TWD', rates = {}, who = (k) => k, state = (g) => g.state, place = () => '' } = {}) {
  const k = (c) => (c === main ? 1 : Number(rates[c]) || 0), money = (n) => Math.round(n) / 100, name = (c) => MONEY[c][1], sum = new Map();
  const rows = list.filter((g) => paid(g) && within(g, span)).sort((a, b) => String(a.since || '9').localeCompare(String(b.since || '9'))).map((g) => {
    const s = spent(g), cur = isCur(g.cur) ? g.cur : 'TWD', r = k(cur), t = sum.get(cur) || sum.set(cur, { num: 0, goods: 0, ship: 0, back: 0, all: 0 }).get(cur); t.num += pieces(g); if (s) for (const x of ['goods', 'ship', 'back', 'all']) t[x] += s[x];
    return [g.since || '', g.name, g.type || '', who(g.who || ''), g.series || '', state(g), g.cost ?? '', pieces(g), s ? money(s.goods) : '', name(cur), s ? money(s.ship) : '', s ? money(s.back) : '', s ? money(s.all) : '', s && r ? money(s.all * r) : '', [g.from, g.shop].filter(Boolean).join('・'), place(g), g.book ? '已記' : '', g.note || ''];
  });
  return [['購買日', '名稱', '種類', '推角', '作品', '狀態', '單價', '數量', '小計', '幣別', '運費', '退款', '實付', '換算' + name(main), '來源', '放在', '歲序簿', '備註'], ...rows, ...[...sum].map(([c, t]) => ['合計', '', '', '', '', '', '', t.num, money(t.goods), name(c), money(t.ship), money(t.back), money(t.all), k(c) ? money(t.all * k(c)) : '', '', '', '', ''])];
}
/** 預算用了多少：0–1 是還沒超過；沒有預算回 null */
export const used = (sum, cap) => (Number(cap) > 0 ? sum / Number(cap) : null);
