/* WARMTH EATS 暖食：AI 點餐助手與點餐工具（warmth-food 工具組）。
   - 工具（TOOLS）照 MCP 的樣子寫：名字、說明、參數 JSON Schema、處理函式；同一組函式給 App 裡的助手用，
     也掛在 window.WarmthEatsTools 給之後的 warmth-food-mcp 轉送（見 docs/eats-mcp.md）。
   - 虛擬外賣：在新霓市的菜單上真的搜尋、比價、放進購物車；付款（confirm_order）一定要使用者在結帳頁自己按。
   - 現實外賣：餘溫還沒有任何平台的授權，所有現實下單工具都回傳 not_connected，不做假訂單、不做假成功。
   - 助手是規則式的：在這台裝置上直接算，不把偏好送出去；只用使用者自己填的偏好。 */
import * as D from './eats-data.js';
import * as S from './eats-store.js';
import { t, algName } from './eats-i18n.js';

const LS = (() => { try { return window.localStorage; } catch (e) { return null; } })();
const rd = (k, d) => { try { const v = JSON.parse((LS && LS.getItem(k)) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
const wr = (k, v) => { try { LS.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
const KD = 'warmth.eats.diet', KR = 'warmth.eats.remind';

// ---------------------------------------------------------------- 飲食偏好（只有使用者主動填的）
export function diet() { const d = rd(KD, {}); return { like: Array.isArray(d.like) ? d.like : [], avoid: Array.isArray(d.avoid) ? d.avoid : [], words: Array.isArray(d.words) ? d.words : [], budget: +d.budget > 0 ? +d.budget : 0 }; }
export function setDiet(p) { const d = Object.assign(diet(), p); d.words = (d.words || []).map((w) => String(w).trim().slice(0, 12)).filter(Boolean).slice(0, 20); wr(KD, d); return d; }
export const LIKE_TAGS = ['甜', '鹹', '辣', '酸甜', '清爽', '濃郁', '湯', '麵', '飯', '炸', '奶', '茶', '咖啡', '草莓', '抹茶', '巧克力', '水果', '冰', '熱', 'Q'];

// ---------------------------------------------------------------- 篩選與評分
const priceNow = (it) => D.priceOf(it, D.defaults(it));
function blocked(it, avoid, words) {
  const al = D.allergensOf(it).map((a) => a.id), txt = it.n + ' ' + it.d + ' ' + (it.tg || []).join(' ');
  const hitA = avoid.filter((a) => al.includes(a)), hitW = words.filter((w) => w && txt.includes(w));
  return hitA.length || hitW.length ? { a: hitA, w: hitW } : null;
}
function pool(q = {}, closed) {
  const dd = diet(), avoid = Array.from(new Set((q.avoid || []).concat(dd.avoid))), words = Array.from(new Set((q.words || []).concat(dd.words)));
  const budget = q.budget || dd.budget || 0, now = new Date();
  return D.ITEMS.filter((it) => D.available(it, now) && (closed || D.isOpen(D.REST[it.r], now)))
    .filter((it) => !blocked(it, avoid, words))
    .filter((it) => !budget || priceNow(it) <= budget)
    .filter((it) => !q.cat || D.REST[it.r].cat.includes(q.cat))
    .filter((it) => !q.r || it.r === q.r);
}
function score(it, like, seed) {
  const tg = it.tg || [], txt = it.n + it.d;
  let k = 0; like.forEach((w) => { if (tg.includes(w)) k += 2; else if (txt.includes(w)) k += 1; });
  if (it.sig) k += 0.6;
  return k + ((S.hashStr(it.id + seed) % 100) / 250);
}
const daySeed = () => S.today();

// ---------------------------------------------------------------- 工具（MCP 形式）
const ok = (data) => ({ ok: true, data });
const no = (reason, msg) => ({ ok: false, reason, message: msg });
const itemBrief = (it) => ({ item_id: it.id, name: it.n, restaurant_id: it.r, restaurant: D.REST[it.r].s, price: priceNow(it), currency: 'rainbow_coin', tags: it.tg || [], allergens: D.allergensOf(it).map((a) => a.id), virtual: true });
const REAL_NOTE = '餘溫還沒有取得任何現實外賣平台的下單授權；只能開啟官方網站讓使用者自己點餐付款。';
function realGuard(a) { return a && a.real ? no('not_connected', REAL_NOTE) : null; }

export const TOOLS = [
  { name: 'search_restaurants', description: '搜尋新霓市的虛擬餐廳（名稱、描述、分類）', input: { type: 'object', properties: { q: { type: 'string' }, category: { type: 'string' }, real: { type: 'boolean' } } },
    run(a = {}) { const g = realGuard(a); if (g) return g; const q = String(a.q || '').trim(); return ok(D.R.filter((r) => (!a.category || r.cat.includes(a.category)) && (!q || r.n.includes(q) || r.s.includes(q) || r.desc.includes(q))).map((r) => ({ restaurant_id: r.id, name: r.s, district: D.DIST[r.dist].n, open: D.isOpen(r), hours: D.hoursText(r), categories: r.cat, virtual: true }))); } },
  { name: 'get_menu', description: '取得一家虛擬餐廳的完整菜單', input: { type: 'object', properties: { restaurant_id: { type: 'string' } }, required: ['restaurant_id'] },
    run(a = {}) { const r = D.REST[a.restaurant_id]; if (!r) return no('not_found', '找不到這家餐廳'); return ok(D.ITEMS.filter((i) => i.r === r.id).map(itemBrief)); } },
  { name: 'get_food_details', description: '餐點詳細資訊：描述、客製選項、成分提示、價格', input: { type: 'object', properties: { item_id: { type: 'string' } }, required: ['item_id'] },
    run(a = {}) { const it = D.ITEM[a.item_id]; if (!it) return no('not_found', '找不到這道料理'); return ok(Object.assign(itemBrief(it), { description: it.d, options: D.optsOf(it).map((g) => ({ key: g.k, name: g.n, type: g.t, choices: (g.o || []).map((o) => ({ value: o[0], label: o[1], extra: o[2] || 0 })) })), available: D.available(it) })); } },
  { name: 'recommend_meal', description: '依使用者主動提供的口味、預算、不吃的東西推薦餐點', input: { type: 'object', properties: { like: { type: 'array', items: { type: 'string' } }, avoid: { type: 'array', items: { type: 'string', enum: ['milk', 'egg', 'gluten', 'soy', 'nut', 'seafood', 'sesame'] } }, words: { type: 'array', items: { type: 'string' } }, budget: { type: 'number' }, category: { type: 'string' }, n: { type: 'number' } } },
    run(a = {}) { const like = (a.like || []).concat(diet().like), L = pool({ avoid: a.avoid, words: a.words, budget: a.budget, cat: a.category }).map((it) => ({ it, k: score(it, like, daySeed() + (a.seed || '')) })).sort((x, y) => y.k - x.k); const seen = {}, out = []; L.forEach((x) => { if (out.length < (a.n || 4) && (seen[x.it.r] || 0) < 2) { seen[x.it.r] = (seen[x.it.r] || 0) + 1; out.push(itemBrief(x.it)); } }); return ok(out); } },
  { name: 'compare_prices', description: '比較餐點的實際總價（含預設客製與數量），由便宜到貴', input: { type: 'object', properties: { item_ids: { type: 'array', items: { type: 'string' } }, qty: { type: 'number' } } },
    run(a = {}) { const q = Math.max(1, Math.min(20, a.qty || 1)), L = (a.item_ids && a.item_ids.length ? a.item_ids.map((id) => D.ITEM[id]).filter(Boolean) : pool({})).map((it) => Object.assign(itemBrief(it), { total: priceNow(it) * q, delivery_fee: 0 })); return ok(L.sort((x, y) => x.total - y.total)); } },
  { name: 'add_to_cart', description: '把餐點放進虛擬購物車（不付款）', input: { type: 'object', properties: { item_id: { type: 'string' }, qty: { type: 'number' }, note: { type: 'string' }, replace_restaurant: { type: 'boolean' } }, required: ['item_id'] },
    run(a = {}) { const it = D.ITEM[a.item_id]; if (!it) return no('not_found', '找不到這道料理'); const sel = D.defaults(it); if (a.note) sel._note = String(a.note).slice(0, 40); const r = S.addToCart(it.id, sel, Math.max(1, Math.min(20, a.qty || 1)), !!a.replace_restaurant); if (r.conflict) return no('other_restaurant', '購物車裡是' + D.REST[r.conflict].s + '的餐點；一次只能點一家'); return r.ok ? ok({ cart_count: S.cartCount(), total: S.cartTotal() }) : no('rejected', r.err); } },
  { name: 'update_cart', description: '修改購物車某一行的數量（0 是拿掉）', input: { type: 'object', properties: { line_id: { type: 'string' }, qty: { type: 'number' } }, required: ['line_id', 'qty'] },
    run(a = {}) { S.setQty(a.line_id, Math.max(0, Math.min(20, a.qty | 0))); return ok({ cart_count: S.cartCount(), total: S.cartTotal() }); } },
  { name: 'get_delivery_quote', description: '虛擬配送的預計時間與運費', input: { type: 'object', properties: { real: { type: 'boolean' } } },
    run(a = {}) { const g = realGuard(a); if (g) return g; const c = S.cart(); if (!c.lines.length) return no('empty_cart', '購物車是空的'); const sec = S.travelSec(c.r); return ok({ restaurant: D.REST[c.r].s, eta_seconds: sec + 40, fee: 0, virtual: true }); } },
  { name: 'prepare_order', description: '整理成待確認的訂單（不付款）；使用者要在結帳頁自己按付款', input: { type: 'object', properties: { real: { type: 'boolean' } } },
    run(a = {}) { const g = realGuard(a); if (g) return g; const c = S.cart(); if (!c.lines.length) return no('empty_cart', '購物車是空的'); return ok({ status: 'awaiting_user_confirmation', restaurant: D.REST[c.r].s, lines: c.lines.map((l) => ({ line_id: l.lid, name: D.ITEM[l.id].n, qty: l.qty, total: S.lineTotal(l) })), total: S.cartTotal(c), currency: 'rainbow_coin', next: 'open_checkout' }); } },
  { name: 'confirm_order', description: '送出訂單。只能由使用者在結帳頁按「付款」完成，AI 呼叫一律不扣款', input: { type: 'object', properties: { real: { type: 'boolean' } } },
    run(a = {}) { const g = realGuard(a); if (g) return g; return no('needs_user_confirmation', '付款要使用者自己在結帳頁按下去；AI 不會替使用者扣款。'); } },
  { name: 'track_order', description: '查詢虛擬訂單的狀態與預計送達時間', input: { type: 'object', properties: { order_id: { type: 'string' } } },
    run(a = {}) { const o = a.order_id ? S.order(a.order_id) : S.active()[0]; if (!o) return no('not_found', '沒有進行中的訂單'); return ok({ order_id: o.id, status: S.status(o), label: S.LABEL[S.status(o)], eta: o.tl.delivered || 0, restaurant: D.REST[o.r].s, virtual: true }); } },
  { name: 'cancel_order', description: '申請取消訂單（要使用者在訂單頁確認）', input: { type: 'object', properties: { order_id: { type: 'string' } }, required: ['order_id'] },
    run(a = {}) { const o = S.order(a.order_id); if (!o) return no('not_found', '找不到訂單'); const tt = S.cancelTerms(o); return no('needs_user_confirmation', '要在訂單頁由使用者確認取消：' + tt.txt); } },
  { name: 'virtual_delivery', description: '虛擬世界配送說明：送到新霓市的住宅門口，到了會響門鈴，可以拿取、拆開、擺餐具、拍照、一起吃', input: { type: 'object', properties: {} },
    run() { return ok({ districts: D.DISTRICTS.map((d) => d.n), couriers: D.COURIERS.map((c) => c.n), modes: ['now', 'std', 'sched'] }); } },
  { name: 'save_food_diary', description: '在美食日記（FOOD ARCHIVE）替吃過的餐點評分、寫短評', input: { type: 'object', properties: { item_id: { type: 'string' }, stars: { type: 'number' }, note: { type: 'string' } }, required: ['item_id'] },
    run(a = {}) { if (!S.archive()[a.item_id]) return no('not_eaten', '這道還沒吃過，吃過才會進日記'); const x = S.rate(a.item_id, a.stars || 0, a.note); return x ? ok({ stars: x.stars, note: x.note }) : no('rejected', '沒有存成功'); } }
];
export function callTool(name, args) { const tl = TOOLS.find((x) => x.name === name); if (!tl) return no('unknown_tool', '沒有這個工具'); try { return tl.run(args || {}); } catch (e) { return no('error', e.message); } }
try { window.WarmthEatsTools = { list: () => TOOLS.map((x) => ({ name: x.name, description: x.description, inputSchema: x.input })), call: callTool }; } catch (e) { /* 略過 */ }

// ---------------------------------------------------------------- 提醒（App 開著時跳出；有原生通知就排程）
export function reminders() { return rd(KR, []).filter((r) => r.at > Date.now() - 60000); }
export function addReminder(at, txt) {
  const L = reminders().concat([{ id: 'M' + at.toString(36), at, txt }]).slice(-10); wr(KR, L);
  try { const N = (window.top && window.top.Capacitor && window.top.Capacitor.Plugins && window.top.Capacitor.Plugins.LocalNotifications) || null; if (N && N.schedule) N.schedule({ notifications: [{ id: at % 2147483647, title: 'WARMTH EATS 暖食', body: txt, schedule: { at: new Date(at) } }] }).catch(() => {}); } catch (e) { /* 略過 */ }
  return L;
}
export function dueReminders() { const now = Date.now(), L = rd(KR, []), due = L.filter((r) => r.at <= now && !r.done); if (due.length) { due.forEach((r) => { r.done = 1; }); wr(KR, L.filter((r) => r.at > now - 3600000)); } return due; }

// ---------------------------------------------------------------- 讀懂一句話
const AVOID_MAP = [['milk', /奶|乳/], ['egg', /蛋/], ['gluten', /麩質|小麥|麵粉/], ['soy', /大豆|黃豆/], ['nut', /堅果|花生|杏仁|核桃/], ['seafood', /海鮮|魚|蝦|蟹|貝/], ['sesame', /芝麻/]];
const CN = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十一: 11, 十二: 12 };
const KW = [['奶茶', { cat: 'drink' }], ['飲料', { cat: 'drink' }], ['手搖', { cat: 'drink' }], ['咖啡', { like: ['咖啡'] }], ['甜點', { cat: 'dessert' }], ['甜品', { cat: 'dessert' }], ['蛋糕', { like: ['蛋糕'] }],
  ['拉麵', { cat: 'noodle' }], ['麵', { like: ['麵'] }], ['飯', { like: ['飯'] }], ['便當', { cat: 'bento' }], ['漢堡', { cat: 'burger' }], ['炸雞', { like: ['炸'] }], ['韓式', { cat: 'kr' }], ['日式', { cat: 'jp' }], ['火鍋', { cat: 'hotpot' }],
  ['麵包', { cat: 'bakery' }], ['早餐', { cat: 'brunch' }], ['宵夜', { cat: 'night' }], ['零食', { cat: 'snack' }], ['冰淇淋', { cat: 'icecream' }], ['辣', { like: ['辣'] }], ['甜', { like: ['甜'] }], ['清爽', { like: ['清爽'] }],
  ['湯', { like: ['湯'] }], ['熱', { like: ['熱'] }], ['冰', { like: ['冰'] }], ['草莓', { like: ['草莓'] }], ['抹茶', { like: ['抹茶'] }], ['巧克力', { like: ['巧克力'] }], ['夢幻', { cat: 'dream' }]];

export function parse(text) {
  const s = String(text || '').trim(), q = { like: [], avoid: [], words: [], intent: 'pick' };
  if (/美團|餓了麼|uber|foodpanda|熊貓|現實|真的外賣|真實外賣|doordash|grab/i.test(s)) q.intent = 'real';
  else if (/提醒|叫我/.test(s) || /(\d{1,2}|[一二兩三四五六七八九十]+)\s*點.*吃/.test(s)) q.intent = 'remind';
  else if (/再點|上次|再來一[份單次]/.test(s)) q.intent = 'reorder';
  else if (/一起吃|陪我吃|跟.*吃飯/.test(s)) q.intent = 'eat';
  else if (/套餐|搭配|配一組|一套/.test(s)) q.intent = 'combo';
  else if (/便宜|划算|最省|比價|比較/.test(s)) q.intent = 'cheap';
  if (/幫我點|下單|點外賣|直接點/.test(s) && q.intent === 'pick') q.order = true;
  const bm = /(\d{2,5})\s*(?:虹幣|元|塊|块)?\s*(?:以內|以下|之內|內)|預算\s*(\d{2,5})/.exec(s); if (bm) q.budget = +(bm[1] || bm[2]);
  const re = /(?:不要|不吃|別加|不加|去掉|過敏|忌口)[:：\s]*([^，,。.！!？?]{1,20})/g; let m;
  while ((m = re.exec(s))) m[1].replace(/(的|，|的話).*$/, '').split(/[和跟及與、\/\s]+/).map((w) => w.replace(/^(吃|加|要)/, '').trim()).filter((w) => w && w.length <= 6).forEach((w) => { const a = AVOID_MAP.find((x) => x[1].test(w)); if (a) { if (!q.avoid.includes(a[0])) q.avoid.push(a[0]); } else if (!q.words.includes(w)) q.words.push(w); });
  KW.forEach(([k, v]) => { if (s.includes(k) && !q.words.includes(k)) { if (v.cat && !q.cat) q.cat = v.cat; if (v.like) q.like = q.like.concat(v.like); } });
  if (/早餐|早上/.test(s) && !q.cat) q.cat = 'brunch';
  if (q.intent === 'remind') {
    const tm = /(早上|上午|中午|下午|晚上|傍晚)?\s*(\d{1,2}|[一二兩三四五六七八九十]{1,3})\s*[點:：]\s*(\d{1,2}|半)?/.exec(s);
    if (tm) { let h = /\d/.test(tm[2]) ? +tm[2] : (CN[tm[2]] || 0); const mm = tm[3] === '半' ? 30 : (+tm[3] || 0); if (/下午|晚上|傍晚/.test(tm[1] || '') && h < 12) h += 12; if (!tm[1] && h >= 1 && h <= 6) h += 12; const d = new Date(); d.setHours(h, mm, 0, 0); if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1); q.at = d.getTime(); }
  }
  return q;
}

// 回答：{ say, items:[item], set:[item]（套餐）, act:[{a,label,..}], fine }
export function answer(text) {
  const q = parse(text), dd = diet(), like = q.like.concat(dd.like);
  const excl = q.avoid.map(algName).concat(q.words), extra = [];
  if (excl.length) extra.push(t('ai.excluded', { x: excl.join(t('sep')) }));
  if (q.budget) extra.push(t('ai.budget', { n: q.budget }));
  if (q.intent === 'real') return { say: t('ai.real'), act: [{ a: 'real', label: t('real.title') }] };
  if (q.intent === 'remind') {
    if (!q.at) return { say: t('ai.remind.ask') };
    const d = new Date(q.at), hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'), day = (d.getDate() === new Date().getDate() ? t('day.today') : t('day.tomorrow')) + ' ';
    addReminder(q.at, t('ai.remind.txt'));
    return { say: t('ai.remind.ok', { t: day + hm }), fine: t('ai.remind.fine') };
  }
  if (q.intent === 'reorder') {
    const o = S.orders()[0]; if (!o) return { say: t('ai.noorder') };
    return { say: t('ai.reorder'), items: o.lines.map((l) => D.ITEM[l.id]).filter(Boolean), act: [{ a: 'reorder', id: o.id, label: t('ai.addall') }] };
  }
  if (q.intent === 'eat') return { say: t('ai.eat.say'), act: [{ a: 'table', label: t('ai.eat') }], items: recommend(q, like, 3) };
  if (q.intent === 'combo') {
    const set = combo(q, like); if (!set) return { say: t('ai.none'), fine: extra.join(' · ') };
    return { say: t('ai.combo') + t('paren', { x: D.REST[set[0].r].s }), set, act: [{ a: 'addset', ids: set.map((x) => x.id), label: t('ai.addall') }], fine: [t('ai.order.note')].concat(extra).join(' · ') };
  }
  if (q.intent === 'cheap') {
    const L = (pool(q).length ? pool(q) : pool(q, true)).filter((it) => !like.length || score(it, like, '') >= 1).sort((a, b) => priceNow(a) - priceNow(b)).slice(0, 5);
    if (!L.length) return { say: t('ai.none'), fine: extra.join(' · ') };
    return { say: t('ai.cheap'), items: L, showPrice: true, fine: extra.join(' · ') };
  }
  const L = recommend(q, like, q.order ? 1 : 4);
  if (!L.length) return { say: t('ai.none'), fine: extra.join(' · ') };
  if (q.order) return { say: t('ai.pick'), items: L, act: [{ a: 'addgo', id: L[0].id, label: t('ai.add') + ' · ' + t('ai.tocheckout') }], fine: [t('ai.order.note')].concat(extra).join(' · ') };
  return { say: t('ai.pick'), items: L, fine: extra.join(' · ') };
}
// 先挑營業中的；不夠再補休息中的店（可以預約送達），畫面上會標出來
function recommend(q, like, n) {
  const pick = (L, out, seen) => L.map((it) => ({ it, k: score(it, like, daySeed() + q.cat) })).sort((a, b) => b.k - a.k).forEach((x) => { if (out.length < n && !out.includes(x.it) && (seen[x.it.r] || 0) < 2) { seen[x.it.r] = (seen[x.it.r] || 0) + 1; out.push(x.it); } });
  const out = [], seen = {}; pick(pool(q), out, seen); if (out.length < n) pick(pool(q, true), out, seen);
  return out;
}
// 套餐：同一家店（購物車一次只能一家）裡挑主食、配菜、飲品
const isMain = (it) => ['ramen', 'bento', 'burger', 'hotpot'].includes(it.t) || /飯|麵|三明治|堡/.test(it.n);
const isDrink = (it) => ['tea', 'coffee'].includes(it.t) || /奶昔|牛奶|綠茶|拿鐵|紅茶|可可|飲/.test(it.n);
function combo(q, like) {
  let P = pool(Object.assign({}, q, { budget: 0, cat: '' })); const by = {};
  P.forEach((it) => { (by[it.r] = by[it.r] || []).push(it); });
  let best = null;
  Object.keys(by).forEach((rid) => {
    const L = by[rid].map((it) => ({ it, k: score(it, like, daySeed()) })).sort((a, b) => b.k - a.k).map((x) => x.it);
    const main = L.find(isMain), drink = L.find((x) => isDrink(x) && x !== main), side = L.find((x) => x !== main && x !== drink && !isMain(x) && !isDrink(x));
    if (!main || !drink || !side) return;
    const set = [main, side, drink], tot = set.reduce((a, x) => a + priceNow(x), 0);
    if (q.budget && tot > q.budget) return;
    const k = set.reduce((a, x) => a + score(x, like, daySeed()), 0);
    if (!best || k > best.k) best = { set, k };
  });
  return best && best.set;
}
// 今日美食推薦：每天固定一批（跟著日期換），只放現在點得到的
export function todayPicks(n = 8) { const seed = daySeed(); return D.ITEMS.filter((it) => D.available(it)).map((it) => ({ it, k: S.hashStr(it.id + seed) })).sort((a, b) => a.k - b.k).map((x) => x.it).filter((it, i, A) => A.findIndex((y) => y.r === it.r) === i || i % 3 === 0).slice(0, n); }
