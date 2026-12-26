// 收支的資料與算法。expense 的 amount 一律是正數，方向看 type：out 支出、in 收入、move 轉帳（account → to）。
// 外幣那筆另外存當時的匯率 rate（1 外幣＝多少 rateTo），之後改匯率不會動到舊帳；沒有匯率的不算進總額，畫面會說有幾筆。
//   expense { type, amount, currency, rate?, rateTo?, category, account, to?, date, time?, title, note, receipt, projectId, fixId? }
//           shop 店家, tags, need 這筆是不是必要（沒寫就看分類）, refundOf 退哪一筆（從支出扣掉，不算收入）, invoice 發票號碼, items 明細, split／payer／settle／bookId 見 split.mjs
//   account { type, start 期初餘額, currency（點數是 'pt:單位'）, order, closed, group, look 封面, hide 藏餘額, limit／close／due 信用卡額度與結帳繳款日, checks 對帳紀錄 }　budget { cat:'all'|分類, amount }
//   sub     { as:'fixed'|'sub'|'plan', type, amount, currency, category, account, to?, every:{ unit:'week'|'month'|'year', n }, start 第一次, next 下一次, end, times 共幾期, auto, remind 提前幾天, paused }
//           訂閱另有 grp trial url prices ended share uses alt；分期另有 total paid0 firstAmt
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today, hm, addDays, addMonths, endOfMonth, diffDays, daysOf } from '../../core/time.mjs';
import { mine, paidByMe, bookOf, meOf, sharesOf } from './split.mjs';
import { shut } from './lock.mjs';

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
/** 這筆算必要還是想要：自己標過的先，再看分類 */
const NEED = new Set(['food', 'daily', 'move', 'home', 'phone', 'health', 'study', 'pet']);
export const catNeed = (c) => c.need ?? NEED.has(c.id), needOf = (e) => e.need ?? catNeed(catOf(e.category, 'out'));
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
export const isPoint = (cur) => String(cur || '').startsWith('pt:');
export const base = () => settings.get('ledger.currency', 'TWD'), curOf = (id) => CURRENCIES.find((c) => c.id === id) || (isPoint(id) ? { id, name: id.slice(3), sign: '' } : { id, name: id, sign: id + ' ' }), whole = (cur) => /^(TWD|JPY|KRW|VND)$/.test(cur) || isPoint(cur);
/** 金額遮起來：畫面上的數字換成圓點，真正的數字不動 */
export const veiled = () => settings.get('ledger.veil', false) || shut();
export const round = (n, cur = base()) => (whole(cur) ? Math.round(n) : Math.round(n * 100) / 100);
export const plain = (n, cur = base()) => { const v = round(Math.abs(n || 0), cur); return `${round(n || 0, cur) < 0 ? '−' : ''}${curOf(cur).sign}${v.toLocaleString('en-US', { minimumFractionDigits: whole(cur) || Number.isInteger(v) ? 0 : 2 })}${isPoint(cur) ? ' ' + curOf(cur).name : ''}`; };
export const fmt = (n, cur = base()) => (veiled() ? `${curOf(cur).sign}••••` : plain(n, cur));
export const rateFor = (cur) => (cur === base() ? 1 : settings.get('ledger.rates', {})[cur]?.r || null);
export const setRate = (cur, r) => settings.set('ledger.rates', (o = {}) => { const n = { ...o }; if (r > 0) n[cur] = { r, at: today() }; else delete n[cur]; return Object.keys(n).length ? n : undefined; });
/** 換成主要幣別；沒有匯率回 null */
export function toBase(e, n) { const b = base(), c = e.currency || b; if (c === b) return n; const r = e.rate && e.rateTo === b ? e.rate : rateFor(c); return r ? n * r : null; }
/** 這筆算在我身上的錢。分帳只算自己那份 */
export const inBase = (e) => toBase(e, mine(e));
/** 換成某個幣別（共同帳本用），換不了回 null */
export function inCur(e, n, cur) { if ((e.currency || base()) === cur) return n; const v = toBase(e, n), r = cur === base() ? 1 : rateFor(cur); return v == null || !r ? null : v / r; }

// ── 一筆 ──
export const byNew = (a, b) => b.date.localeCompare(a.date) || (b.time || '').localeCompare(a.time || '') || b.createdAt.localeCompare(a.createdAt);
export const nameOf = (e) => e.title || (e.settle ? '還錢' : e.type === 'move' ? '轉帳' : catOf(e.category, e.type).name);
// 共同帳本裡和我有關的也算進自己的收支；帳本可以關掉
const personal = (e) => { if (isPoint(e.currency)) return false; if (!e.bookId) return true; const b = bookOf(e.bookId); if (!b || b.deletedAt || b.count === false) return false; return e.settle ? e.settle.from === b.me || e.settle.to === b.me : mine(e) > 0; };
/** 挑出一段時間的紀錄。book 給 id 只看那一本，沒給就是自己的收支 */
export function pick({ from, to, type, cat, account, project, q, book, tag, shop, need, fixed } = {}) {
  const s = q?.trim().toLowerCase(); return store.where('expense', (e) => e.date && (book ? e.bookId === book : account ? !e.bookId || e.account === account || e.to === account : personal(e)) && (!tag || e.tags?.includes(tag)) && (!shop || e.shop === shop) && (need == null || (e.type === 'out' && needOf(e) === need)) && (fixed == null || (e.type === 'out' && !!e.fixId === fixed)) && (!from || e.date >= from) && (!to || e.date <= to) && (!type || e.type === type) && (!cat || catOf(e.category, e.type).id === cat) && (!account || e.account === account || e.to === account) && (!project || e.projectId === project) && (!s || [e.title, e.shop, e.note, e.invoice, catOf(e.category, e.type).name, ...(e.tags || [])].some((x) => String(x || '').toLowerCase().includes(s))), { archived: false }).sort(byNew);
}
export function total(list) { const r = { out: 0, in: 0, net: 0, miss: 0, n: list.length }; for (const e of list) { if (e.type === 'move') continue; const v = inBase(e); if (v == null) { r.miss++; continue; } if (e.refundOf) r.out -= v; else r[e.type === 'in' ? 'in' : 'out'] += v; } r.net = r.in - r.out; return r; }
export function byCat(list, type = 'out') { const m = new Map(); let all = 0; for (const e of list) { const back = !!e.refundOf; if ((back ? 'out' : e.type) !== type) continue; const v = inBase(e); if (v == null) continue; const c = catOf(e.category, type), g = m.get(c.name) || { cat: c, amount: 0, n: 0 }; g.amount += back ? -v : v; if (!back) g.n++; all += back ? -v : v; m.set(c.name, g); } return [...m.values()].filter((g) => g.amount > 0).map((g) => ({ ...g, part: all > 0 ? Math.min(1, g.amount / all) : 0 })).sort((a, b) => b.amount - a.amount); }
export const byDay = (list) => { const m = new Map(); for (const e of list) m.set(e.date, [...(m.get(e.date) || []), e]); return [...m]; };
const clean = (v) => { const { id, ...o } = v, cur = o.currency || base(), r = cur === base() ? null : o.rate || rateFor(cur); return { ...o, currency: cur, amount: round(o.amount, cur), rate: r, rateTo: r ? base() : null, title: (o.title || '').trim(), note: (o.note || '').trim(), ...(o.type === 'move' ? { category: null } : { to: null }), ...(o.shop != null && { shop: String(o.shop).trim().slice(0, 40) }) }; };
export function save(v) {
  const o = clean({ type: 'out', date: today(), ...v }); if (v.id) { store.update(v.id, o, { label: `改「${nameOf(o)}」` }); return store.peek(v.id); }
  if (o.account && !isPoint(o.currency)) settings.set('ledger.last', o.account); return store.create('expense', { time: o.date === today() ? hm() : null, ...o }, { label: `${o.type === 'in' ? '收入' : o.type === 'move' ? '轉帳' : '支出'} ${fmt(o.amount, o.currency)}` });
}
/** 這筆已經退了多少 */
export const refundsOf = (id) => store.where('expense', (e) => e.refundOf === id);
export const refunded = (id) => refundsOf(id).reduce((n, e) => n + e.amount, 0);
/** 退款：算在原來那一類，從支出扣掉 */
export const refund = (e, { amount, date = today(), account = e.account, note = '' }) => save({ type: 'in', refundOf: e.id, amount, currency: e.currency, rate: e.rate, category: e.category, account, date, note, shop: e.shop || '', title: `退款：${nameOf(e)}`.slice(0, 60), ...(e.bookId && { bookId: e.bookId }), ...(e.split && { split: e.split, payer: e.payer }) });
/** 看起來是同一筆：同一天、同金額、同名稱；有發票號碼就只看號碼 */
export const twin = (o) => store.where('expense', (e) => e.id !== o.id && (o.invoice ? e.invoice === o.invoice : e.type === (o.type || 'out') && e.date === o.date && e.amount === o.amount && (e.title || '') === (o.title || '') && !e.fixId), { archived: false })[0] || null;
export const drop = (e) => store.remove(e.id, { label: `刪除「${nameOf(e)}」` });

// ── 期間 ── 每個月可以從發薪日那天算起
export const first = () => Math.min(28, Math.max(1, settings.get('ledger.first', 1)));
export const monthKey = (d = today()) => (+d.slice(8) >= first() ? d.slice(0, 7) : addMonths(d.slice(0, 8) + '01', -1).slice(0, 7));
export const monthSpan = (key) => { const f = String(first()).padStart(2, '0'), from = `${key}-${f}`; return [from, addDays(addMonths(from, 1), -1)]; };
export const stepMonth = (key, n) => addMonths(key + '-01', n).slice(0, 7);
export const monthName = (key) => `${+key.slice(0, 4) !== +today().slice(0, 4) ? key.slice(0, 4) + '年' : ''}${+key.slice(5)}月`;

// ── 帳戶 ──
export const ACC = [{ id: 'cash', name: '現金', icon: 'banknote' }, { id: 'bank', name: '銀行', icon: 'landmark' }, { id: 'card', name: '信用卡', icon: 'credit-card' }, { id: 'epay', name: '電子支付', icon: 'qr-code' }, { id: 'save', name: '儲蓄', icon: 'piggy-bank' }, { id: 'fx', name: '外幣', icon: 'globe' }, { id: 'due', name: '借貸', icon: 'hand-coins' }, { id: 'point', name: '點數', icon: 'coins' }];
export const accounts = (all) => store.all('account', { archived: false }).filter((a) => all || !a.closed).sort((a, b) => (a.order || 0) - (b.order || 0) || a.createdAt.localeCompare(b.createdAt));
export const accOf = (id) => (id && store.get(id)) || null, accIcon = (a) => ACC.find((x) => x.id === a?.type)?.icon || 'wallet';
export const useAcc = () => { const l = accounts(), want = settings.get('ledger.account') || settings.get('ledger.last'); return l.find((a) => a.id === want)?.id || l[0]?.id || null; };
const flows = (id, cur, till) => { let n = 0; for (const e of store.where('expense', (x) => (x.account === id || x.to === id) && (!till || x.date <= till))) { if (!paidByMe(e)) continue; const v = inCur(e, e.amount, cur); if (v == null) continue; if (e.type === 'move') n += (e.to === id ? v : 0) - (e.account === id ? v : 0); else if (e.account === id) n += e.type === 'in' ? v : -v; } return n; };
export const balance = (a, till) => round((a.start || 0) + flows(a.id, a.currency || base(), till), a.currency || base());
export function saveAcc(id, { now, ...v }) { const cur = v.currency || base(), o = { ...v, title: v.title.trim(), ...(now != null && { start: round(now - (id ? flows(id, cur) : 0), cur) }) }; if (id) { store.update(id, o, { label: `改帳戶「${o.title}」` }); return store.peek(id); } return store.create('account', { ...o, order: accounts(true).length }, { label: `加帳戶「${o.title}」` }); }
/** 資產、負債、淨值。點數另外算，不加進來；due 是分帳裡別人欠我的減我欠的 */
export function worth(till, due = 0) { let plus = Math.max(0, due), minus = Math.max(0, -due), miss = 0; for (const a of accounts()) { if (isPoint(a.currency)) continue; const v = toBase({ currency: a.currency }, balance(a, till)); if (v == null) miss++; else if (v >= 0) plus += v; else minus -= v; } return { n: plus - minus, plus, minus, miss }; }
export const points = () => accounts().filter((a) => isPoint(a.currency));
export const groupsOf = () => [...new Set(accounts(true).map((a) => a.group).filter(Boolean))];
/** 信用卡這一期：上次結帳到今天刷的，和上一期還沒繳的 */
export function billOf(a) {
  if (a.type !== 'card' || !a.close) return null; const T = today(), dayIn = (d, n) => { const e = endOfMonth(d.slice(0, 8) + '01'), x = d.slice(0, 8) + String(n).padStart(2, '0'); return x > e ? e : x; };
  let last = dayIn(T, a.close); if (last >= T) last = dayIn(addMonths(T.slice(0, 8) + '01', -1), a.close); const next = dayIn(addMonths(last.slice(0, 8) + '01', 1), a.close); let due = a.due ? dayIn(last, a.due) : null; if (due && due <= last) due = dayIn(addMonths(last.slice(0, 8) + '01', 1), a.due);
  const owed = Math.max(0, -balance(a, last)), paid = store.where('expense', (e) => (e.to === a.id || (e.account === a.id && e.type === 'in')) && e.date > last).reduce((n, e) => n + (inCur(e, e.amount, a.currency || base()) || 0), 0), now = Math.max(0, -balance(a)); return { last, next, due, owed, left: round(Math.max(0, owed - paid), a.currency), fresh: round(Math.max(0, now - Math.max(0, owed - paid)), a.currency), now };
}

// ── 預算 ──
export const budgets = () => new Map(store.all('budget').map((b) => [b.cat, b]));
export function setBudget(cat, amount) { const b = store.where('budget', (x) => x.cat === cat)[0], n = Math.round(amount || 0); if (n > 0) return b ? store.update(b.id, { amount: n }, { label: '改預算' }) : store.create('budget', { cat, amount: n }, { label: '設預算' }); if (b) store.remove(b.id, { label: '拿掉預算' }); }
/** 這個月用了多少、還剩多少、照剩下的天數一天可以花多少；pace 是這個月過了幾成 */
export function budgetOf(cat, key = monthKey()) {
  const b = budgets().get(cat); if (!b) return null; const [from, to] = monthSpan(key), T = today(), list = pick({ from, to, ...(cat !== 'all' && { cat }) }), used = Math.max(0, total(list).out), days = diffDays(from, to) + 1, gone = T < from ? 0 : T > to ? days : diffDays(from, T) + 1, left = b.amount - used;
  return { cat, amount: b.amount, used, left, pace: gone / days, days: Math.max(0, days - gone + 1), day: gone >= days || left <= 0 ? null : left / (days - gone + 1), over: left < 0 };
}
/** 最近三個有紀錄的月份平均；都沒有就回 null，不猜 */
export function average(cat, key = monthKey()) { const v = []; for (let i = 1; i <= 3; i++) { const [from, to] = monthSpan(stepMonth(key, -i)); if (pick({ from, to, type: 'out' }).length) v.push(Math.max(0, total(pick({ from, to, ...(cat !== 'all' && { cat }) })).out)); } return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; }

// ── 固定收支 ──
export const UNITS = [{ v: 'week', label: '週' }, { v: 'month', label: '個月' }, { v: 'year', label: '年' }];
export const everyText = ({ unit, n = 1 }) => (n === 1 ? { week: '每週', month: '每月', year: '每年' }[unit] : `每 ${n} ${{ week: '週', month: '個月', year: '年' }[unit]}`);
/** 從第一次起的第 i 次是哪一天；月底的日子遇到短的月份用月底 */
export function nth(s, i) { const { unit, n = 1 } = s.every; if (unit === 'week') return addDays(s.start, 7 * n * i); const m = s.start.slice(0, 8) + '01', a = addMonths(m, (unit === 'year' ? 12 : 1) * n * i), e = endOfMonth(a); const d = a.slice(0, 8) + s.start.slice(8); return d > e ? e : d; }
export function after(s, date) { for (let i = 0; i < 2000; i++) { const d = nth(s, i); if (d > date) return s.end && d > s.end ? null : d; } return null; }
export const subs = () => store.all('sub', { archived: false });
/** 固定收支分三種：訂閱、分期、其他固定的。舊資料沒有寫，有期數的當分期 */
export const asOf = (s) => s.as || (s.times ? 'plan' : 'fixed');
export const live = (s) => !s.paused && !!s.next && (!s.end || s.next <= s.end);
export const dueSubs = (T = today()) => subs().filter((s) => live(s) && s.next <= T).sort((a, b) => a.next.localeCompare(b.next));
/** 接下來這段日子會有哪些 */
export function ahead(from, to) { const out = []; for (const s of subs()) { if (!live(s)) continue; let d = s.next; for (let i = 0; d && d <= to && i < 400; i++) { if (d >= from) out.push({ sub: s, date: d }); d = after(s, d); } } return out.sort((a, b) => a.date.localeCompare(b.date)); }
export const perMonth = (s) => { const v = toBase(s, myPart(s)); return v == null ? null : v * ({ week: 52 / 12, month: 1, year: 1 / 12 }[s.every.unit] / (s.every.n || 1)); };
export function saveSub(id, v) {
  const o = clean(v), start = v.start, s = { ...o, every: v.every, start, times: v.times || null, end: v.times ? nth({ ...v, start }, v.times - 1) : v.end || null, auto: !!v.auto, remind: v.remind ?? 1, paused: !!v.paused };
  const was = id && store.peek(id), same = was && was.start === start && JSON.stringify(was.every) === JSON.stringify(v.every); s.next = same ? (was.next && (!s.end || was.next <= s.end) ? was.next : after(s, was.last || addDays(start, -1))) : start >= today() ? start : after(s, addDays(today(), -1));
  // 已經扣過款的，改金額時把原本的價格記下來
  if (was && was.amount !== s.amount && was.last) s.prices = [...(was.prices || []), { at: today(), amount: was.amount, currency: was.currency }].slice(-24);
  if (id) { store.update(id, s, { label: `改「${nameOf(s)}」` }); return store.peek(id); } return store.create('sub', s, { label: `加「${nameOf(s)}」` });
}
/** 這一次記下來（或跳過），排到下一次。id 照日期固定，兩個分頁同時開也只會有一筆 */
export function settle(id, { skip, amount, date } = {}) {
  const s = store.peek(id); if (!s?.next) return null; const on = s.next, key = `expense_${id.slice(-10)}_${on.replace(/-/g, '')}`; let e = null;
  store.tx(skip ? `跳過「${nameOf(s)}」` : `記下「${nameOf(s)}」`, () => { if (!skip && !store.has(key)) e = store.create('expense', { id: key, type: s.type, amount: amount ?? (s.firstAmt && on === s.start ? s.firstAmt : s.amount), currency: s.currency, rate: s.currency === base() ? null : rateFor(s.currency), rateTo: s.currency === base() ? null : base(), category: s.category, account: s.account, to: s.to, title: s.title, note: s.note || '', date: date || on, fixId: id, ...(s.tags?.length && { tags: s.tags }), ...(s.type === 'out' && s.share?.length && { split: { mode: 'even', parts: Object.fromEntries(['me', ...s.share].map((k) => [k, 1])) }, payer: 'me' }) }); store.update(id, { next: after(s, on), last: on }); }); return e;
}
export function runAuto() { let n = 0; for (const s of dueSubs()) { if (!s.auto) continue; for (let i = 0; i < 60; i++) { const x = store.peek(s.id); if (!x?.next || x.next > today()) break; if (settle(s.id)) n++; } } return n; }
/** 分期：繳了幾期、繳了多少、還剩多少。paid0 是開始記之前就繳過的期數 */
export const chargesOf = (id) => store.where('expense', (e) => e.fixId === id).sort((a, b) => a.date.localeCompare(b.date));
export const countOf = (s) => (s.times ? { at: Math.min(s.times + (s.paid0 || 0), (s.paid0 || 0) + chargesOf(s.id).length), all: s.times + (s.paid0 || 0) } : null);
export function planOf(s) { const c = countOf(s); if (!c) return null; const l = chargesOf(s.id), paid = (s.paid0 || 0) * s.amount + l.reduce((n, e) => n + e.amount, 0), all = (s.paid0 || 0) * s.amount + (s.firstAmt || s.amount) + s.amount * (s.times - 1), done = c.at >= c.all || !!s.cleared; return { ...c, paid, total: all, left: done ? 0 : Math.max(0, all - paid), done, end: s.end }; }
/** 每次付的錢裡我要負擔的 */
export const myPart = (s) => (s.share?.length ? s.amount / (s.share.length + 1) : s.amount);
// 把每次的價錢換成一年，月繳和年繳才比得起來
export const perYear = ({ unit, n = 1 }, amount) => amount * ({ week: 52, month: 12, year: 1 }[unit] / n);

// ── 存錢目標 ── fund { title, goal, logs:[{ at, n, note }], due, look 蓋哪一棟, account, done }
export const funds = () => store.all('fund', { archived: false }).sort((a, b) => !!a.done - !!b.done || a.createdAt.localeCompare(b.createdAt));
export const savedOf = (f) => (f.logs || []).reduce((n, x) => n + x.n, 0);
export function fundOf(f) { const have = savedOf(f), left = Math.max(0, f.goal - have), months = f.due && f.due > today() ? Math.max(1, Math.ceil(diffDays(today(), f.due) / 30.4)) : 0; return { have, left, p: f.goal ? Math.max(0, Math.min(1, have / f.goal)) : 0, each: left && months ? Math.ceil(left / months) : 0, months }; }
export { daysOf, mine, paidByMe, sharesOf, meOf };
