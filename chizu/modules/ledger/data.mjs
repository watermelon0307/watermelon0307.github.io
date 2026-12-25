// 收支的資料與算法。expense 的 amount 一律是正數，方向看 type：out 支出、in 收入、move 轉帳（account → to）。
// 外幣那筆另外存當時的匯率 rate（1 外幣＝多少 rateTo），之後改匯率不會動到舊帳；沒有匯率的不算進總額，畫面會說有幾筆。
//   expense { type, amount, currency, rate?, rateTo?, category, account, to?, date, time?, title, note, receipt, projectId, fixId? }
//   account { type, start 期初餘額, currency, order, closed }　budget { cat:'all'|分類, amount }
//   sub     { type, amount, currency, category, account, to?, every:{ unit:'week'|'month'|'year', n }, start 第一次, next 下一次, end, times 共幾期, auto, remind 提前幾天, paused }
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today, hm, addDays, addMonths, endOfMonth, diffDays, daysOf } from '../../core/time.mjs';

// ── 分類 ── words：一句話裡出現這些就猜是這一類
const C = (id, name, icon, tint, words = '') => ({ id, name, icon, tint, words });
export const CATS = {
  out: [
    C('food', '餐飲', 'utensils', 'cheese', '早餐 早午餐 午餐 晚餐 宵夜 便當 吃飯 火鍋 拉麵 壽司 牛肉麵 餐廳 小吃 麥當勞 肯德基 披薩 漢堡 自助餐 飯糰 滷味 鹽酥雞 聚餐 燒肉 水餃 炒飯 麵包 小火鍋'),
    C('drink', '飲料點心', 'cup-soda', 'caramel', '咖啡 拿鐵 美式 飲料 奶茶 珍奶 手搖 果汁 茶飲 蛋糕 甜點 點心 零食 冰淇淋 餅乾 巧克力 星巴克 下午茶 甜甜圈'),
    C('daily', '日用', 'shopping-basket', 'matcha', '日用品 衛生紙 洗髮精 沐浴乳 洗衣精 牙膏 超市 全聯 家樂福 好市多 買菜 雜貨 水果 雞蛋 牛奶 蔬菜 便利商店 超商 垃圾袋'),
    C('move', '交通', 'bus', 'sea', '捷運 公車 計程車 小黃 高鐵 火車 台鐵 客運 加油 停車 悠遊卡 車票 車資 油錢 過路費 機車 騎車 共享單車 uber'),
    C('shop', '購物', 'shopping-bag', 'strawberry', '衣服 褲子 外套 鞋子 包包 帽子 耳機 手機殼 網購 蝦皮 化妝品 保養品 藥妝 飾品 手錶 相機 鍵盤 電腦'),
    C('fun', '娛樂', 'ticket', 'taro', '電影 演唱會 遊戲 課金 唱歌 展覽 門票 桌遊 音樂會 串流 樂園 公仔 扭蛋 密室 netflix spotify youtube disney'),
    C('home', '居家', 'home', 'cocoa', '房租 租金 房貸 水費 電費 水電 瓦斯 管理費 家具 家電 修理 維修 打掃'),
    C('phone', '通訊', 'smartphone', 'sea', '電話費 網路費 手機費 電信 月租 漫遊 儲值卡'),
    C('health', '醫療', 'stethoscope', 'strawberry', '看醫生 掛號 診所 牙醫 藥局 感冒藥 健身房 保健品 維他命 健檢 眼鏡 醫院'),
    C('study', '學習', 'book-open', 'taro', '課程 學費 文具 補習 教材 影印 報名費 買書 書店 考試費 筆記本'),
    C('gift', '人情', 'gift', 'strawberry', '禮物 請客 捐款 白包 包紅包 伴手禮 孝親 給媽媽 給爸爸 給家裡'),
    C('trip', '旅行', 'plane', 'sea', '機票 住宿 飯店 民宿 旅館 簽證 行李 旅遊'),
    C('pet', '寵物', 'paw-print', 'caramel', '貓砂 飼料 罐頭 獸醫 貓糧 狗糧 寵物'),
    C('other', '其他', 'shapes', 'gray')
  ],
  in: [
    C('pay', '薪水', 'banknote', 'matcha', '薪水 薪資 月薪 工資 發薪'), C('bonus', '獎金', 'sparkles', 'cheese', '獎金 年終 分紅 紅利 中獎 發票中獎'), C('side', '接案', 'briefcase', 'caramel', '接案 稿費 兼職 打工 外快 委託 賣掉 賣出'),
    C('pocket', '零用', 'hand-coins', 'strawberry', '零用錢 紅包 生活費 壓歲錢'), C('refund', '退款', 'undo-2', 'sea', '退款 退費 退稅 報帳 退貨 補助'), C('invest', '投資', 'trending-up', 'taro', '利息 股利 配息 股息'), C('gain', '其他', 'shapes', 'gray')
  ]
};
export const cats = (type = 'out') => settings.get('ledger.cats', {})[type === 'in' ? 'in' : 'out'] || CATS[type === 'in' ? 'in' : 'out'];
export const setCats = (type, list) => settings.set('ledger.cats', (o = {}) => { const n = { ...o }; if (list) n[type] = list; else delete n[type]; return Object.keys(n).length ? n : undefined; });
const NONE = { id: null, name: '未分類', icon: 'receipt', tint: 'gray' };
// 舊資料和自動化寫進來的可能是中文名稱
export const catOf = (id, type = 'out') => { if (!id) return NONE; const all = [...cats(type), ...cats(type === 'in' ? 'out' : 'in'), ...CATS.out, ...CATS.in]; return all.find((c) => c.id === id) || all.find((c) => c.name === id) || { ...NONE, id, name: String(id) }; };
const wordsOf = (c) => [c.name, ...(c.words || CATS.out.concat(CATS.in).find((x) => x.id === c.id)?.words || '').split(/[\s、,，]+/)].filter((w) => w.length > 1);
/** 從名稱猜分類：以前同一個名稱用過的先，再看關鍵字（比較長的字優先） */
export function guessCat(text, type = 'out') {
  const t = String(text || '').trim().toLowerCase(); if (!t) return null; const was = store.where('expense', (e) => e.type === type && e.category && (e.title || '').toLowerCase() === t).at(-1)?.category; if (was) return was;
  let best = null, n = 0; for (const c of cats(type)) for (const w of wordsOf(c)) if (w.length > n && t.includes(w.toLowerCase())) { best = c.id; n = w.length; } return best;
}

// ── 錢 ──
export const CURRENCIES = [['TWD', '新台幣', '$'], ['JPY', '日圓', '¥'], ['USD', '美元', 'US$'], ['EUR', '歐元', '€'], ['KRW', '韓元', '₩'], ['CNY', '人民幣', 'CN¥'], ['HKD', '港幣', 'HK$'], ['THB', '泰銖', '฿'], ['SGD', '新幣', 'S$'], ['MYR', '馬幣', 'RM'], ['VND', '越南盾', '₫'], ['GBP', '英鎊', '£'], ['AUD', '澳幣', 'A$'], ['CAD', '加幣', 'C$']].map(([id, name, sign]) => ({ id, name, sign }));
export const base = () => settings.get('ledger.currency', 'TWD'), curOf = (id) => CURRENCIES.find((c) => c.id === id) || { id, name: id, sign: id + ' ' }, whole = (cur) => /^(TWD|JPY|KRW|VND)$/.test(cur);
export const round = (n, cur = base()) => (whole(cur) ? Math.round(n) : Math.round(n * 100) / 100);
export const fmt = (n, cur = base()) => { const v = round(Math.abs(n || 0), cur); return `${round(n || 0, cur) < 0 ? '−' : ''}${curOf(cur).sign}${v.toLocaleString('en-US', { minimumFractionDigits: whole(cur) || Number.isInteger(v) ? 0 : 2 })}`; };
export const rateFor = (cur) => (cur === base() ? 1 : settings.get('ledger.rates', {})[cur]?.r || null);
export const setRate = (cur, r) => settings.set('ledger.rates', (o = {}) => { const n = { ...o }; if (r > 0) n[cur] = { r, at: today() }; else delete n[cur]; return Object.keys(n).length ? n : undefined; });
/** 換成主要幣別；沒有匯率回 null */
export function inBase(e) { const b = base(), c = e.currency || b; if (c === b) return e.amount || 0; const r = e.rate && e.rateTo === b ? e.rate : rateFor(c); return r ? (e.amount || 0) * r : null; }

// ── 一筆 ──
export const byNew = (a, b) => b.date.localeCompare(a.date) || (b.time || '').localeCompare(a.time || '') || b.createdAt.localeCompare(a.createdAt);
export const nameOf = (e) => e.title || (e.type === 'move' ? '轉帳' : catOf(e.category, e.type).name);
export function pick({ from, to, type, cat, account, project, q } = {}) {
  const s = q?.trim().toLowerCase(); return store.where('expense', (e) => e.date && (!from || e.date >= from) && (!to || e.date <= to) && (!type || e.type === type) && (!cat || catOf(e.category, e.type).id === cat) && (!account || e.account === account || e.to === account) && (!project || e.projectId === project) && (!s || [e.title, e.shop, e.note, catOf(e.category, e.type).name].some((x) => String(x || '').toLowerCase().includes(s))), { archived: false }).sort(byNew);
}
export function total(list) { const r = { out: 0, in: 0, net: 0, miss: 0, n: list.length }; for (const e of list) { if (e.type === 'move') continue; const v = inBase(e); if (v == null) { r.miss++; continue; } r[e.type === 'in' ? 'in' : 'out'] += v; } r.net = r.in - r.out; return r; }
export function byCat(list, type = 'out') { const m = new Map(); let all = 0; for (const e of list) { if (e.type !== type) continue; const v = inBase(e); if (v == null) continue; const c = catOf(e.category, type), g = m.get(c.name) || { cat: c, amount: 0, n: 0 }; g.amount += v; g.n++; all += v; m.set(c.name, g); } return [...m.values()].map((g) => ({ ...g, part: all ? g.amount / all : 0 })).sort((a, b) => b.amount - a.amount); }
export const byDay = (list) => { const m = new Map(); for (const e of list) m.set(e.date, [...(m.get(e.date) || []), e]); return [...m]; };
const clean = (v) => { const { id, ...o } = v, cur = o.currency || base(), r = cur === base() ? null : o.rate || rateFor(cur); return { ...o, currency: cur, amount: round(o.amount, cur), rate: r, rateTo: r ? base() : null, title: (o.title || '').trim(), note: (o.note || '').trim(), ...(o.type === 'move' ? { category: null } : { to: null }) }; };
export function save(v) {
  const o = clean({ type: 'out', date: today(), ...v }); if (v.id) { store.update(v.id, o, { label: `改「${nameOf(o)}」` }); return store.peek(v.id); }
  if (o.account) settings.set('ledger.last', o.account); return store.create('expense', { time: o.date === today() ? hm() : null, ...o }, { label: `${o.type === 'in' ? '收入' : o.type === 'move' ? '轉帳' : '支出'} ${fmt(o.amount, o.currency)}` });
}
export const drop = (e) => store.remove(e.id, { label: `刪除「${nameOf(e)}」` });

// ── 期間 ── 每個月可以從發薪日那天算起
export const first = () => Math.min(28, Math.max(1, settings.get('ledger.first', 1)));
export const monthKey = (d = today()) => (+d.slice(8) >= first() ? d.slice(0, 7) : addMonths(d.slice(0, 8) + '01', -1).slice(0, 7));
export const monthSpan = (key) => { const f = String(first()).padStart(2, '0'), from = `${key}-${f}`; return [from, addDays(addMonths(from, 1), -1)]; };
export const stepMonth = (key, n) => addMonths(key + '-01', n).slice(0, 7);
export const monthName = (key) => `${+key.slice(0, 4) !== +today().slice(0, 4) ? key.slice(0, 4) + '年' : ''}${+key.slice(5)}月`;

// ── 帳戶 ──
export const ACC = [{ id: 'cash', name: '現金', icon: 'banknote' }, { id: 'bank', name: '銀行', icon: 'landmark' }, { id: 'card', name: '信用卡', icon: 'credit-card' }, { id: 'epay', name: '電子支付', icon: 'qr-code' }, { id: 'save', name: '儲蓄', icon: 'piggy-bank' }];
export const accounts = (all) => store.all('account', { archived: false }).filter((a) => all || !a.closed).sort((a, b) => (a.order || 0) - (b.order || 0) || a.createdAt.localeCompare(b.createdAt));
export const accOf = (id) => (id && store.get(id)) || null, accIcon = (a) => ACC.find((x) => x.id === a?.type)?.icon || 'wallet';
export const useAcc = () => { const l = accounts(), want = settings.get('ledger.account') || settings.get('ledger.last'); return l.find((a) => a.id === want)?.id || l[0]?.id || null; };
const flows = (id, cur) => { let n = 0; for (const e of store.where('expense', (x) => x.account === id || x.to === id)) { const v = (e.currency || base()) === cur ? e.amount : cur === base() ? inBase(e) : null; if (v == null) continue; if (e.type === 'move') n += (e.to === id ? v : 0) - (e.account === id ? v : 0); else if (e.account === id) n += e.type === 'in' ? v : -v; } return n; };
export const balance = (a) => (a.start || 0) + flows(a.id, a.currency || base());
export function saveAcc(id, { now, ...v }) { const cur = v.currency || base(), o = { ...v, title: v.title.trim(), ...(now != null && { start: round(now - (id ? flows(id, cur) : 0), cur) }) }; if (id) { store.update(id, o, { label: `改帳戶「${o.title}」` }); return store.peek(id); } return store.create('account', { ...o, order: accounts(true).length }, { label: `加帳戶「${o.title}」` }); }
export function worth() { let n = 0, miss = 0; for (const a of accounts()) { const v = inBase({ amount: balance(a), currency: a.currency }); if (v == null) miss++; else n += v; } return { n, miss }; }

// ── 預算 ──
export const budgets = () => new Map(store.all('budget').map((b) => [b.cat, b]));
export function setBudget(cat, amount) { const b = store.where('budget', (x) => x.cat === cat)[0], n = Math.round(amount || 0); if (n > 0) return b ? store.update(b.id, { amount: n }, { label: '改預算' }) : store.create('budget', { cat, amount: n }, { label: '設預算' }); if (b) store.remove(b.id, { label: '拿掉預算' }); }
/** 這個月用了多少、還剩多少、照剩下的天數一天可以花多少；pace 是這個月過了幾成 */
export function budgetOf(cat, key = monthKey()) {
  const b = budgets().get(cat); if (!b) return null; const [from, to] = monthSpan(key), T = today(), list = pick({ from, to, type: 'out', ...(cat !== 'all' && { cat }) }), used = total(list).out, days = diffDays(from, to) + 1, gone = T < from ? 0 : T > to ? days : diffDays(from, T) + 1, left = b.amount - used;
  return { cat, amount: b.amount, used, left, pace: gone / days, days: Math.max(0, days - gone + 1), day: gone >= days || left <= 0 ? null : left / (days - gone + 1), over: left < 0 };
}
/** 最近三個有紀錄的月份平均；都沒有就回 null，不猜 */
export function average(cat, key = monthKey()) { const v = []; for (let i = 1; i <= 3; i++) { const [from, to] = monthSpan(stepMonth(key, -i)); if (pick({ from, to, type: 'out' }).length) v.push(total(pick({ from, to, type: 'out', ...(cat !== 'all' && { cat }) })).out); } return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; }

// ── 固定收支 ──
export const UNITS = [{ v: 'week', label: '週' }, { v: 'month', label: '個月' }, { v: 'year', label: '年' }];
export const everyText = ({ unit, n = 1 }) => (n === 1 ? { week: '每週', month: '每月', year: '每年' }[unit] : `每 ${n} ${{ week: '週', month: '個月', year: '年' }[unit]}`);
/** 從第一次起的第 i 次是哪一天；月底的日子遇到短的月份用月底 */
export function nth(s, i) { const { unit, n = 1 } = s.every; if (unit === 'week') return addDays(s.start, 7 * n * i); const m = s.start.slice(0, 8) + '01', a = addMonths(m, (unit === 'year' ? 12 : 1) * n * i), e = endOfMonth(a); const d = a.slice(0, 8) + s.start.slice(8); return d > e ? e : d; }
export function after(s, date) { for (let i = 0; i < 2000; i++) { const d = nth(s, i); if (d > date) return s.end && d > s.end ? null : d; } return null; }
export const subs = () => store.all('sub', { archived: false });
export const live = (s) => !s.paused && !!s.next && (!s.end || s.next <= s.end);
export const dueSubs = (T = today()) => subs().filter((s) => live(s) && s.next <= T).sort((a, b) => a.next.localeCompare(b.next));
/** 接下來這段日子會有哪些 */
export function ahead(from, to) { const out = []; for (const s of subs()) { if (!live(s)) continue; let d = s.next; for (let i = 0; d && d <= to && i < 400; i++) { if (d >= from) out.push({ sub: s, date: d }); d = after(s, d); } } return out.sort((a, b) => a.date.localeCompare(b.date)); }
export const perMonth = (s) => { const v = inBase(s); return v == null ? null : v * ({ week: 52 / 12, month: 1, year: 1 / 12 }[s.every.unit] / (s.every.n || 1)); };
export function saveSub(id, v) {
  const o = clean(v), start = v.start, s = { ...o, every: v.every, start, times: v.times || null, end: v.times ? nth({ ...v, start }, v.times - 1) : v.end || null, auto: !!v.auto, remind: v.remind ?? 1, paused: !!v.paused };
  const was = id && store.peek(id), same = was && was.start === start && JSON.stringify(was.every) === JSON.stringify(v.every); s.next = same ? (was.next && (!s.end || was.next <= s.end) ? was.next : after(s, was.last || addDays(start, -1))) : start >= today() ? start : after(s, addDays(today(), -1));
  if (id) { store.update(id, s, { label: `改「${nameOf(s)}」` }); return store.peek(id); } return store.create('sub', s, { label: `加「${nameOf(s)}」` });
}
/** 這一次記下來（或跳過），排到下一次。id 照日期固定，兩個分頁同時開也只會有一筆 */
export function settle(id, { skip, amount, date } = {}) {
  const s = store.peek(id); if (!s?.next) return null; const on = s.next, key = `expense_${id.slice(-10)}_${on.replace(/-/g, '')}`; let e = null;
  store.tx(skip ? `跳過「${nameOf(s)}」` : `記下「${nameOf(s)}」`, () => { if (!skip && !store.has(key)) e = store.create('expense', { id: key, type: s.type, amount: amount ?? s.amount, currency: s.currency, rate: s.currency === base() ? null : rateFor(s.currency), rateTo: s.currency === base() ? null : base(), category: s.category, account: s.account, to: s.to, title: s.title, note: s.note || '', date: date || on, fixId: id }); store.update(id, { next: after(s, on), last: on }); }); return e;
}
export function runAuto() { let n = 0; for (const s of dueSubs()) { if (!s.auto) continue; for (let i = 0; i < 60; i++) { const x = store.peek(s.id); if (!x?.next || x.next > today()) break; if (settle(s.id)) n++; } } return n; }
export const countOf = (s) => (s.times ? { at: Math.min(s.times, store.where('expense', (e) => e.fixId === s.id).length), all: s.times } : null);
export { daysOf };
